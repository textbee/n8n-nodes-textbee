import type { INodeProperties } from 'n8n-workflow';

import { requireObjectIds } from '../../shared/validation';
import { successPostReceive, templateIdProperty } from '../../shared/descriptions';

const showOnlyForTemplateDelete = {
	operation: ['delete'],
	resource: ['template'],
};

export const templateDeleteDescription: INodeProperties[] = [
	{
		...templateIdProperty,
		description:
			'Template to delete. It cannot be undone. Messages and bulk jobs already sent with it keep their text.',
		displayOptions: {
			show: showOnlyForTemplateDelete,
		},
	},
];

export const templateDeleteRouting = {
	send: {
		preSend: [requireObjectIds('templateId')],
	},
	request: {
		method: 'DELETE' as const,
		url: '=/gateway/templates/{{$parameter.templateId.value}}',
	},
	output: {
		postReceive: [successPostReceive],
	},
};
