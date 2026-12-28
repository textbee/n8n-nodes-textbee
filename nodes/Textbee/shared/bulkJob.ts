import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type INodeExecutionData,
} from 'n8n-workflow';

import { isObjectId } from './validation';

/** The most rows the API takes in one call. */
export const MAX_ROWS_PER_CALL = 5000;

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
	if (value.length > MAX_ROWS_PER_CALL) {
		throw new InvalidRowsError(
			`Recipients holds at most ${MAX_ROWS_PER_CALL.toLocaleString('en-US')} entries per run. Split a longer list and add the parts one after the other with Loop Over Items.`,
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

/** preSend for Bulk Job Add Rows: the recipients as the request body. */
export async function bulkJobAddRowsPreSend(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	try {
		requestOptions.body = { rows: parseBulkJobRows(this.getNodeParameter('rows', '[]')) };
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message);
	}
	return requestOptions;
}

/** postReceive for Bulk Job Add Rows: put the job id on the output, so Start can use it. */
export async function bulkJobAddRowsPostReceive(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const id = String(this.getNodeParameter('jobId', ''));
	return items.map((item) => ({ ...item, json: { id, ...item.json } }));
}
