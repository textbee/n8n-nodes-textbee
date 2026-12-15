import type { INodeProperties } from 'n8n-workflow';

import { templateSendPreSend } from '../../shared/template';
import { requireObjectIds } from '../../shared/validation';
import { deviceIdProperty, simSlotExpressionBody, unwrapDataPostReceive } from '../../shared/descriptions';

const showOnlyForMessageSend = {
	operation: ['send'],
	resource: ['message'],
};

export const messageSendDescription: INodeProperties[] = [
	{
		displayName: 'Content',
		name: 'content',
		type: 'options',
		noDataExpression: true,
		options: [
			{
				name: 'Message Text',
				value: 'text',
				description: 'Type the text of the SMS',
			},
			{
				name: 'Saved Template',
				value: 'template',
				description: 'Send a template saved in textbee, with its variables filled in',
			},
		],
		default: 'text',
		displayOptions: {
			show: showOnlyForMessageSend,
		},
	},
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		default: '',
		required: true,
		description: 'Text of the SMS. Long messages are split into segments by the carrier.',
		displayOptions: {
			show: {
				...showOnlyForMessageSend,
				content: ['text'],
			},
		},
		routing: {
			send: {
				type: 'body',
				property: 'message',
			},
		},
	},
	{
		displayName: 'Template',
		name: 'templateId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description:
			'Template to send. textbee fills in its variables and sends the result. The template counts one use when the send is accepted.',
		displayOptions: {
			show: {
				...showOnlyForMessageSend,
				content: ['template'],
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select a template…',
				typeOptions: {
					searchListMethod: 'searchTemplates',
					searchable: true,
				},
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: '664a9b8cd0e1f2a3b4c5d6e7',
				validation: [
					{
						type: 'regex',
						properties: {
							regex: '^[a-fA-F0-9]{24}$',
							errorMessage: 'Not a valid textbee template ID',
						},
					},
				],
			},
		],
	},
	{
		displayName: 'Variables',
		name: 'variables',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		placeholder: 'Add Variable',
		default: {},
		description:
			'Values for the template variables, by name. A variable with no value, or an empty one, gets its default from {{ name | default }}, or becomes empty text. At most 100.',
		displayOptions: {
			show: {
				...showOnlyForMessageSend,
				content: ['template'],
			},
		},
		options: [
			{
				displayName: 'Variable',
				name: 'variable',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						placeholder: 'first_name',
						description: 'Variable name as written in the template, without the braces',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'Text to put in place of the variable',
					},
				],
			},
		],
	},
	{
		displayName: 'Strict Variables',
		name: 'strictVariables',
		type: 'boolean',
		default: false,
		description:
			'Whether to refuse the send when a variable without a default has no value. When on, nothing is sent and the error names the variables. When off, such a variable becomes empty text.',
		displayOptions: {
			show: {
				...showOnlyForMessageSend,
				content: ['template'],
			},
		},
	},
	{
		displayName: 'Recipients',
		name: 'recipients',
		type: 'string',
		default: '',
		required: true,
		placeholder: '+12015550123, +12015550124',
		description:
			'Phone numbers or short codes. International format, for example +15555550123, reaches any country. Local numbers and short codes reach recipients in the same country as the sending phone. Separate multiple recipients with commas. Each recipient counts as one message against your plan.',
		displayOptions: {
			show: showOnlyForMessageSend,
		},
		routing: {
			send: {
				type: 'body',
				property: 'recipients',
				value: '={{ String($value).split(/[,\\n]/).map((r) => r.trim()).filter(Boolean) }}',
			},
		},
	},
	{
		...deviceIdProperty,
		displayOptions: {
			show: showOnlyForMessageSend,
		},
		routing: {
			send: {
				type: 'body',
				property: 'deviceId',
				value: '={{ $value && $value.value ? $value.value : undefined }}',
			},
		},
	},
	{
		displayName: 'SIM',
		name: 'simSlotIndex',
		type: 'options',
		options: [
			{
				name: 'Default (Phone Decides)',
				value: '',
				description: 'Do not choose a SIM. The phone uses its default SIM.',
			},
			{
				name: 'SIM 1',
				value: 0,
			},
			{
				name: 'SIM 2',
				value: 1,
			},
		],
		default: '',
		description:
			'Which SIM sends the message, by its slot in the phone. Default lets the phone decide. If the slot has no active SIM, the message fails and is never sent from another SIM. You can also switch to Expression and return 0 for SIM 1 or 1 for SIM 2.',
		displayOptions: {
			show: showOnlyForMessageSend,
		},
		routing: {
			send: {
				type: 'body',
				property: 'simSlotIndex',
				value: `={{ ${simSlotExpressionBody} }}`,
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: showOnlyForMessageSend,
		},
		options: [
			{
				displayName: 'SIM Subscription ID (Older)',
				name: 'simSubscriptionId',
				type: 'number',
				default: 0,
				description:
					'Older way to choose a SIM, by its Android subscription ID. The ID can change after a SIM swap. The SIM option is preferred and wins when both are set.',
				routing: {
					send: {
						type: 'body',
						property: 'simSubscriptionId',
					},
				},
			},
			{
				displayName: 'Scheduled At',
				name: 'scheduledAt',
				type: 'dateTime',
				default: '',
				description:
					'ISO 8601 time to send the message (must be in the future, up to 72 hours ahead). Omit to send now.',
				routing: {
					send: {
						type: 'body',
						property: 'scheduledAt',
						value: '={{ $value ? new Date($value).toISOString() : undefined }}',
					},
				},
			},
		],
	},
	{
		displayName:
			'A 200 response means textbee accepted and queued the message. It is not a delivery confirmation. Use Get Batch or List with smsBatchId to follow status.',
		name: 'sendNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: showOnlyForMessageSend,
		},
	},
];

export const messageSendRouting = {
	send: {
		preSend: [requireObjectIds('deviceId?'), templateSendPreSend],
	},
	request: {
		method: 'POST' as const,
		url: '/gateway/send-sms',
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};
