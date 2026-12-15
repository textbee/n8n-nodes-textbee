import type { INodeProperties } from 'n8n-workflow';

import { statsGetDescription, statsGetRouting } from './get';

const showOnlyForStats = {
	resource: ['account'],
};

export const statsDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: showOnlyForStats,
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get account stats',
				description: 'Get account totals for sent/received SMS, devices, and API keys',
				routing: statsGetRouting,
			},
			{
				name: 'Get Usage',
				value: 'getUsage',
				action: 'Get plan and usage',
				description:
					'Get the plan, its limits, and the messages, devices, webhooks and templates used. A limit of -1 means unlimited.',
				routing: {
					request: {
						method: 'GET' as const,
						url: '/billing/usage',
					},
				},
			},
		],
		default: 'get',
	},
	...statsGetDescription,
];
