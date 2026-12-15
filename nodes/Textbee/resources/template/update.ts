import type { INodeProperties } from 'n8n-workflow';

import { requireObjectIds } from '../../shared/validation';
import { templateIdProperty, unwrapDataPostReceive } from '../../shared/descriptions';
import { templateBodyDescription, templateNameDescription } from './create';

const showOnlyForTemplateUpdate = {
	operation: ['update'],
	resource: ['template'],
};

export const templateUpdateDescription: INodeProperties[] = [
	{
		...templateIdProperty,
		description: 'Template to change',
		displayOptions: {
			show: showOnlyForTemplateUpdate,
		},
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description: 'Fields left out keep their value. Messages already sent keep their old text.',
		displayOptions: {
			show: showOnlyForTemplateUpdate,
		},
		options: [
			{
				displayName: 'Body',
				name: 'body',
				type: 'string',
				typeOptions: {
					rows: 4,
				},
				default: '',
				description: templateBodyDescription,
				routing: {
					send: {
						type: 'body',
						property: 'body',
					},
				},
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: templateNameDescription,
				routing: {
					send: {
						type: 'body',
						property: 'name',
					},
				},
			},
		],
	},
];

export const templateUpdateRouting = {
	send: {
		preSend: [requireObjectIds('templateId')],
	},
	request: {
		method: 'PATCH' as const,
		url: '=/gateway/templates/{{$parameter.templateId.value}}',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
