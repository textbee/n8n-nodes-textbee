import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';

import { searchDevices } from './listSearch/searchDevices';
import { searchTemplates } from './listSearch/searchTemplates';
import { deviceDescription } from './resources/device';
import { messageDescription } from './resources/message';
import { statsDescription } from './resources/stats';
import { templateDescription } from './resources/template';
import { webhookDescription } from './resources/webhook';
import { baseUrlExpression } from './shared/baseUrl';

export class Textbee implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'textbee',
		name: 'textbee',
		icon: { light: 'file:../../icons/textbee.svg', dark: 'file:../../icons/textbee.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send and manage SMS through textbee',
		defaults: {
			name: 'textbee',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'textbeeApi',
				required: true,
			},
		],
		requestDefaults: {
			baseURL: baseUrlExpression,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Account',
						value: 'account',
					},
					{
						name: 'Device',
						value: 'device',
					},
					{
						name: 'Message',
						value: 'message',
					},
					{
						name: 'Template',
						value: 'template',
					},
					{
						name: 'Webhook Subscription',
						value: 'webhook',
					},
				],
				default: 'message',
			},
			...messageDescription,
			...deviceDescription,
			...statsDescription,
			...templateDescription,
			...webhookDescription,
		],
	};

	methods = {
		listSearch: {
			searchDevices,
			searchTemplates,
		},
	};
}
