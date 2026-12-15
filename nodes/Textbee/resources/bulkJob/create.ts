import type { INodeProperties } from 'n8n-workflow';

import { bulkJobAddRowsPostReceive, bulkJobCreatePreSend } from '../../shared/bulkJob';
import { requireObjectIds } from '../../shared/validation';
import {
	deviceIdProperty,
	simSlotExpressionBody,
	templateIdProperty,
} from '../../shared/descriptions';

const showOnlyForBulkJobCreate = {
	operation: ['create'],
	resource: ['bulkJob'],
};

export const bulkJobCreateDescription: INodeProperties[] = [
	{
		displayName:
			'This makes a draft and adds the recipients. Nothing is sent until Bulk Job Start. A draft not started in 24 hours is deleted. The node runs once per input item, so to put every item in one job, turn on Execute Once in the node settings and build Recipients from all items.',
		name: 'bulkJobCreateNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: showOnlyForBulkJobCreate,
		},
	},
	{
		displayName: 'Content',
		name: 'content',
		type: 'options',
		options: [
			{
				name: 'Message Text',
				value: 'text',
				description: 'Type the text, with variables as {{ name }}',
			},
			{
				name: 'Saved Template',
				value: 'template',
				description: 'Use a template saved in textbee',
			},
		],
		default: 'text',
		displayOptions: {
			show: showOnlyForBulkJobCreate,
		},
	},
	{
		displayName: 'Message',
		name: 'messageTemplate',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		default: '',
		required: true,
		description:
			'The text of every message. {{ name }} takes the value from the vars of each recipient, and {{ name | there }} uses "there" when the value is empty. Keep this field in Fixed mode: in Expression mode, n8n reads {{ }} itself.',
		displayOptions: {
			show: {
				...showOnlyForBulkJobCreate,
				content: ['text'],
			},
		},
		routing: {
			send: {
				type: 'body',
				property: 'messageTemplate',
			},
		},
	},
	{
		...templateIdProperty,
		description:
			'Template to send. The job keeps the template text as it is now. The template counts one use.',
		displayOptions: {
			show: {
				...showOnlyForBulkJobCreate,
				content: ['template'],
			},
		},
	},
	{
		displayName: 'Recipients',
		name: 'rows',
		type: 'json',
		default: '[\n  { "phone": "+15555550123", "vars": { "name": "Ana" } }\n]',
		required: true,
		description:
			'A JSON array of { "phone", "vars" }, up to the bulk limit of your plan, and never more than 100,000. vars holds the values for the variables in the text, by name. Build it from earlier items with an expression; the README has an example.',
		displayOptions: {
			show: showOnlyForBulkJobCreate,
		},
	},
	{
		...deviceIdProperty,
		displayOptions: {
			show: showOnlyForBulkJobCreate,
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
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: showOnlyForBulkJobCreate,
		},
		options: [
			{
				displayName: 'Scheduled At',
				name: 'scheduledAt',
				type: 'dateTime',
				default: '',
				description:
					'Send at this time instead of right after the start. Must be in the future at create and at start.',
				routing: {
					send: {
						type: 'body',
						property: 'scheduledAt',
						value: '={{ $value ? new Date($value).toISOString() : undefined }}',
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
				description: 'Which SIM sends the messages, by its slot in the phone',
				routing: {
					send: {
						type: 'body',
						property: 'simSlotIndex',
						value: `={{ ${simSlotExpressionBody} }}`,
					},
				},
			},
			{
				displayName: 'Strict Variables',
				name: 'strictVariables',
				type: 'boolean',
				default: false,
				description:
					'Whether a recipient with no value for a variable without a default is invalid. An invalid recipient gets no message and is not counted.',
				routing: {
					send: {
						type: 'body',
						property: 'strictVariables',
					},
				},
			},
		],
	},
];

export const bulkJobCreateRouting = {
	send: {
		preSend: [requireObjectIds('deviceId?'), bulkJobCreatePreSend],
	},
	request: {
		method: 'POST' as const,
		url: '/gateway/bulk-jobs',
	},
	output: {
		postReceive: [bulkJobAddRowsPostReceive],
	},
};
