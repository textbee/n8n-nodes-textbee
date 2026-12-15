import type {
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
} from 'n8n-workflow';

import { textbeeApiRequest } from '../shared/transport';

type TemplateDto = {
	id: string;
	name?: string;
	variables?: string[];
};

type TemplatesResponse = {
	data?: TemplateDto[];
	meta?: { page?: number; totalPages?: number };
};

export async function searchTemplates(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = Number(paginationToken) > 0 ? Number(paginationToken) : 1;
	const search = (filter ?? '').trim().slice(0, 60);
	const qs: Record<string, string | number> = { page, limit: 100 };
	if (search) qs.search = search;

	const response = (await textbeeApiRequest.call(
		this,
		'GET',
		'/gateway/templates',
		undefined,
		qs,
	)) as TemplatesResponse;

	const results: INodeListSearchItems[] = (response.data ?? []).map((template) => ({
		name: template.name || template.id,
		value: template.id,
		description: template.variables?.length
			? `Variables: ${template.variables.join(', ')}`
			: 'No variables',
	}));

	const totalPages = response.meta?.totalPages ?? 1;
	return page < totalPages ? { results, paginationToken: String(page + 1) } : { results };
}
