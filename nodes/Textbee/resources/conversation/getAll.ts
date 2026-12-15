import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';

const showOnlyForConversationGetMany = {
	operation: ['getAll'],
	resource: ['conversation'],
};

export const conversationGetManyDescription: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: {
			show: showOnlyForConversationGetMany,
		},
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		routing: {
			send: {
				paginate: '={{ $value }}',
				type: 'query',
				property: 'limit',
				value: '50',
			},
			operations: {
				pagination: {
					type: 'generic',
					properties: {
						continue: '={{ Boolean($response.body?.hasMore && $response.body?.nextCursor) }}',
						// Filters are repeated so no page loses them.
						request: {
							qs: {
								cursor:
									'={{ $response.body?.nextCursor || $parameter.filters?.cursor || undefined }}',
								limit: 50,
								search: '={{ $parameter.filters?.search || undefined }}',
								deviceIds: '={{ $parameter.filters?.deviceIds || undefined }}',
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
				...showOnlyForConversationGetMany,
				returnAll: [false],
			},
		},
		typeOptions: {
			minValue: 1,
			maxValue: 50,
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
			show: showOnlyForConversationGetMany,
		},
		options: [
			{
				displayName: 'Cursor',
				name: 'cursor',
				type: 'string',
				default: '',
				description: 'The nextCursor of an earlier page, to continue from there',
				routing: {
					send: {
						type: 'query',
						property: 'cursor',
					},
				},
			},
			{
				displayName: 'Device IDs',
				name: 'deviceIds',
				type: 'string',
				default: '',
				description:
					'Comma-separated device IDs. Only conversations with a message on one of them.',
				routing: {
					send: {
						type: 'query',
						property: 'deviceIds',
					},
				},
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description:
					'Only contacts whose number or sender name contains this text. Numbers match on digits. At most 64 characters.',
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

export const conversationGetManyRouting = {
	request: {
		method: 'GET' as const,
		url: '/gateway/conversations',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
