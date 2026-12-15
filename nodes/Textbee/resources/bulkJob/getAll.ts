import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';

const showOnlyForBulkJobGetMany = {
	operation: ['getAll'],
	resource: ['bulkJob'],
};

export const bulkJobStatusOptions = [
	{ name: 'Cancelled', value: 'cancelled' },
	{ name: 'Completed', value: 'completed' },
	{ name: 'Failed', value: 'failed' },
	{ name: 'Paused', value: 'paused' },
	{ name: 'Queued', value: 'queued' },
	{ name: 'Running', value: 'running' },
];

export const bulkJobGetManyDescription: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: {
			show: showOnlyForBulkJobGetMany,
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
						// Status is repeated so no page loses the filter.
						request: {
							qs: {
								page: '={{ $response.body?.meta?.page ? Number($response.body.meta.page) + 1 : Number($parameter.filters?.page || 1) }}',
								limit: 100,
								status: '={{ $parameter.filters?.status || undefined }}',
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
				...showOnlyForBulkJobGetMany,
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
			show: showOnlyForBulkJobGetMany,
		},
		options: [
			{
				displayName: 'Page',
				name: 'page',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 10000,
				},
				default: 1,
				description:
					'Page to return, from 1. With Return All, the page to start from. A page above 10,000 gets a 400.',
				routing: {
					send: {
						type: 'query',
						property: 'page',
					},
				},
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: bulkJobStatusOptions,
				default: 'running',
				description: 'Only jobs with this status. Drafts are never listed.',
				routing: {
					send: {
						type: 'query',
						property: 'status',
					},
				},
			},
		],
	},
];

export const bulkJobGetManyRouting = {
	request: {
		method: 'GET' as const,
		url: '/gateway/bulk-jobs',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
