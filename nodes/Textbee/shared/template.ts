import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
} from 'n8n-workflow';

import { isObjectId } from './validation';

export type TemplateVariableInput = {
	name?: string;
	value?: string | number | boolean | null;
};

export const MAX_TEMPLATE_VARIABLES = 100;

/** Map the Variables fixedCollection to the send-sms `variables` object. */
export function buildTemplateVariables(
	entries: TemplateVariableInput[],
): Record<string, string | number | boolean | null> {
	// No prototype, so a variable named __proto__ is kept as a variable.
	const variables: Record<string, string | number | boolean | null> = Object.create(null);
	for (const [index, entry] of entries.entries()) {
		const name = String(entry.name ?? '').trim();
		if (!name) {
			throw new Error(`Variable ${index + 1} has no name`);
		}
		if (Object.prototype.hasOwnProperty.call(variables, name)) {
			throw new Error(`Variable "${name}" is set more than once`);
		}
		variables[name] = entry.value ?? '';
	}
	if (Object.keys(variables).length > MAX_TEMPLATE_VARIABLES) {
		throw new Error(`A send takes at most ${MAX_TEMPLATE_VARIABLES} variables`);
	}
	return variables;
}

function templateIdValue(raw: unknown): string {
	if (raw && typeof raw === 'object' && 'value' in raw) {
		return String((raw as { value?: unknown }).value ?? '').trim();
	}
	return String(raw ?? '').trim();
}

/**
 * preSend hook for Send. With Content set to Saved Template, the body gets
 * templateId, variables and strictVariables in place of message. With Message
 * Text, the body is left as it is.
 */
export async function templateSendPreSend(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	if (this.getNodeParameter('content', 'text') !== 'template') return requestOptions;

	const templateId = templateIdValue(this.getNodeParameter('templateId', ''));
	if (!isObjectId(templateId)) {
		throw new NodeOperationError(this.getNode(), '"templateId" must be a 24-character textbee ID');
	}

	const collection = this.getNodeParameter('variables', {}) as {
		variable?: TemplateVariableInput[];
	};
	let variables: Record<string, string | number | boolean | null>;
	try {
		variables = buildTemplateVariables(collection.variable ?? []);
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message);
	}

	const body = { ...((requestOptions.body ?? {}) as IDataObject) };
	delete body.message;
	body.templateId = templateId;
	if (Object.keys(variables).length > 0) body.variables = variables;
	if (this.getNodeParameter('strictVariables', false) === true) body.strictVariables = true;
	requestOptions.body = body;
	return requestOptions;
}
