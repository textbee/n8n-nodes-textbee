import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type INodeExecutionData,
} from 'n8n-workflow';

import { textbeeApiRequest, toNodeApiError } from './transport';
import { isObjectId } from './validation';

export const MAX_ROWS_PER_CALL = 5000;
/** The most rows a job holds on any plan. The plan's bulk limit may be lower. */
export const MAX_JOB_ROWS = 100_000;

export type BulkJobRow = { phone: string; vars?: Record<string, string> };

export class InvalidRowsError extends Error {}

const NOT_JSON = Symbol('not JSON');

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return NOT_JSON;
	}
}

/**
 * Read the Recipients parameter: a JSON array, or a string holding one, of
 * { phone, vars }. Var values are sent as text; an empty value is left out.
 */
export function parseBulkJobRows(raw: unknown): BulkJobRow[] {
	const value = typeof raw === 'string' ? parseJson(raw) : raw;
	if (value === NOT_JSON) throw new InvalidRowsError('Recipients is not valid JSON');
	if (!Array.isArray(value)) {
		throw new InvalidRowsError('Recipients must be a JSON array of { "phone", "vars" } objects');
	}
	if (value.length === 0) throw new InvalidRowsError('Recipients is empty');
	if (value.length > MAX_JOB_ROWS) {
		throw new InvalidRowsError(
			`A bulk job holds at most ${MAX_JOB_ROWS.toLocaleString('en-US')} recipients`,
		);
	}
	return value.map((entry, index) => {
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
			throw new InvalidRowsError(`Recipient ${index + 1} is not an object`);
		}
		const { phone, vars } = entry as { phone?: unknown; vars?: unknown };
		if (typeof phone !== 'string' && typeof phone !== 'number') {
			throw new InvalidRowsError(`Recipient ${index + 1} has no phone`);
		}
		const row: BulkJobRow = { phone: String(phone) };
		if (vars !== undefined && vars !== null) {
			if (typeof vars !== 'object' || Array.isArray(vars)) {
				throw new InvalidRowsError(`Recipient ${index + 1}: vars must be an object`);
			}
			// No prototype, so a variable named __proto__ is kept as a variable.
			const values: Record<string, string> = Object.create(null);
			for (const [name, v] of Object.entries(vars as Record<string, unknown>)) {
				if (v === undefined || v === null) continue;
				values[name] = typeof v === 'object' ? JSON.stringify(v) : String(v);
			}
			if (Object.keys(values).length > 0) row.vars = values;
		}
		return row;
	});
}

function locatorValue(raw: unknown): string {
	if (raw && typeof raw === 'object' && 'value' in raw) {
		return String((raw as { value?: unknown }).value ?? '').trim();
	}
	return String(raw ?? '').trim();
}

/** preSend for Bulk Job Create: the draft body, from the text or the template, and the options. */
export async function bulkJobCreatePreSend(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	// Checked here, before the draft exists, so a bad list creates nothing.
	try {
		parseBulkJobRows(this.getNodeParameter('rows', '[]'));
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message);
	}

	const body = { ...((requestOptions.body ?? {}) as IDataObject) };
	if (this.getNodeParameter('content', 'text') === 'template') {
		const templateId = locatorValue(this.getNodeParameter('templateId', ''));
		if (!isObjectId(templateId)) {
			throw new NodeOperationError(
				this.getNode(),
				'"templateId" must be a 24-character textbee ID',
			);
		}
		delete body.messageTemplate;
		body.templateId = templateId;
	}
	requestOptions.body = body;
	return requestOptions;
}

type RowsResult = {
	accepted?: number;
	duplicates?: number;
	invalid?: Array<{ index: number; reason: string }>;
	totalRows?: number;
};

/**
 * postReceive for Bulk Job Create: add the recipients to the new draft, 5,000
 * per call. When a call fails, the draft is cancelled so nothing is left over.
 */
export async function bulkJobAddRowsPostReceive(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const job = (items[0]?.json ?? {}) as IDataObject;
	const id = String(job.id ?? '');
	if (!isObjectId(id)) {
		throw new NodeOperationError(this.getNode(), 'textbee did not return the bulk job id');
	}
	let accepted = 0;
	let duplicates = 0;
	let totalRows = 0;
	const invalid: Array<{ index: number; reason: string }> = [];
	try {
		// Read again here; an expression that fails now must still cancel the draft.
		const rows = parseBulkJobRows(this.getNodeParameter('rows', '[]'));
		for (let start = 0; start < rows.length; start += MAX_ROWS_PER_CALL) {
			const result = (await textbeeApiRequest.call(this, 'POST', `/gateway/bulk-jobs/${id}/rows`, {
				rows: rows.slice(start, start + MAX_ROWS_PER_CALL),
			})) as RowsResult;
			accepted += Number(result.accepted ?? 0);
			duplicates += Number(result.duplicates ?? 0);
			totalRows = Number(result.totalRows ?? totalRows);
			for (const row of result.invalid ?? []) {
				invalid.push({ index: start + Number(row.index), reason: row.reason });
			}
		}
	} catch (error) {
		await textbeeApiRequest
			.call(this, 'POST', `/gateway/bulk-jobs/${id}/cancel`)
			.catch(() => undefined);
		if (error instanceof InvalidRowsError) {
			throw new NodeOperationError(this.getNode(), error.message);
		}
		throw toNodeApiError(this.getNode(), error);
	}

	return [{ json: { id, status: 'draft', accepted, duplicates, invalid, totalRows } }];
}
