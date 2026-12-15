import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';

const showOnlyForTemplateGetMany = {
	operation: ['getAll'],
	resource: ['template'],
};

export const templateGetManyDescription: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: {
			show: showOnlyForTemplateGetMany,
		},
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		routing: {
			send: {
				paginate: '={{ $value }}',
				type: 'query',
				property: 'limit',
				value: '100',
			},
			operations: {
				pagination: {
					type: 'generic',
					properties: {
						continue:
							'={{ Number($response.body?.meta?.page ?? 0) < Number($response.body?.meta?.totalPages ?? 0) }}',
						// Resolved before the first request too, when $response has no body yet.
						// Search is repeated so no page loses the filter.
						request: {
							qs: {
								page: '={{ $response.body?.meta?.page ? Number($response.body.meta.page) + 1 : Number($parameter.filters?.page || 1) }}',
								limit: 100,
								search: '={{ $parameter.filters?.search || undefined }}',
							},
						},
					},
				},
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: {
			show: {
				...showOnlyForTemplateGetMany,
				returnAll: [false],
			},
		},
		typeOptions: {
			minValue: 1,
			maxValue: 100,
		},
		default: 50,
		description: 'Max number of results to return',
		routing: {
			send: {
				type: 'query',
				property: 'limit',
			},
			output: {
				maxResults: '={{$value}}',
			},
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: showOnlyForTemplateGetMany,
		},
		options: [
			{
				displayName: 'Page',
				name: 'page',
				type: 'number',
				typeOptions: {
					minValue: 1,
				},
				default: 1,
				description: 'Page to return, from 1. With Return All, the page to start from.',
				routing: {
					send: {
						type: 'query',
						property: 'page',
					},
				},
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description:
					'Only templates whose name contains this text, case ignored. At most 60 characters.',
				routing: {
					send: {
						type: 'query',
						property: 'search',
					},
				},
			},
		],
	},
];

export const templateGetManyRouting = {
	request: {
		method: 'GET' as const,
		url: '/gateway/templates',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
