import type { INodeProperties } from 'n8n-workflow';

import { templateCreateDescription, templateCreateRouting } from './create';
import { templateDeleteDescription, templateDeleteRouting } from './delete';
import { templateGetManyDescription, templateGetManyRouting } from './getAll';
import { templateUpdateDescription, templateUpdateRouting } from './update';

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
				name: 'Create',
				value: 'create',
				action: 'Create a template',
				description: 'Save a new message template. The plan sets how many an account can keep.',
				routing: templateCreateRouting,
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a template',
				description: 'Delete a saved template',
				routing: templateDeleteRouting,
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many templates',
				description: 'List saved message templates, last used first',
				routing: templateGetManyRouting,
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update a template',
				description: 'Change the name or text of a template',
				routing: templateUpdateRouting,
			},
		],
		default: 'getAll',
	},
	...templateCreateDescription,
	...templateDeleteDescription,
	...templateGetManyDescription,
	...templateUpdateDescription,
];
