import type { INodeProperties } from 'n8n-workflow';

import { templateGetManyDescription, templateGetManyRouting } from './getAll';

const showOnlyForTemplate = {
	resource: ['template'],
};

export const templateDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: showOnlyForTemplate,
		},
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many templates',
				description: 'List saved message templates, last used first',
				routing: templateGetManyRouting,
			},
		],
		default: 'getAll',
	},
	...templateGetManyDescription,
];
