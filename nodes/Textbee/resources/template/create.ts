import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';

const showOnlyForTemplateCreate = {
	operation: ['create'],
	resource: ['template'],
};

export const templateNameDescription =
	'Template name, 1 to 60 characters. Each name is used once per account.';

export const templateBodyDescription =
	'The message text, 1 to 1600 characters. {{ name }} is a variable, and {{ name | there }} uses "there" when the value is empty. Keep this field in Fixed mode: in Expression mode, n8n reads {{ }} itself.';

export const templateCreateDescription: INodeProperties[] = [
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		description: templateNameDescription,
		displayOptions: {
			show: showOnlyForTemplateCreate,
		},
		routing: {
			send: {
				type: 'body',
				property: 'name',
			},
		},
	},
	{
		displayName: 'Body',
		name: 'body',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		default: '',
		required: true,
		description: templateBodyDescription,
		displayOptions: {
			show: showOnlyForTemplateCreate,
		},
		routing: {
			send: {
				type: 'body',
				property: 'body',
			},
		},
	},
];

export const templateCreateRouting = {
	request: {
		method: 'POST' as const,
		url: '/gateway/templates',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
