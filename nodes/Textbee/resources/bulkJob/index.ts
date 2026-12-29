import type { INodeProperties } from 'n8n-workflow';

import { bulkJobAddRowsDescription, bulkJobAddRowsRouting } from './addRows';
import {
	bulkJobActionRouting,
	bulkJobGetRouting,
	bulkJobIdDescription,
	bulkJobStartRouting,
} from './byId';
import { bulkJobCreateDescription, bulkJobCreateRouting } from './create';
import { bulkJobGetManyDescription, bulkJobGetManyRouting } from './getAll';

const showOnlyForBulkJob = {
	resource: ['bulkJob'],
};

export const bulkJobDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: showOnlyForBulkJob,
		},
		options: [
			{
				name: 'Add Rows',
				value: 'addRows',
				action: 'Add rows to a bulk job',
				description: 'Add up to 5,000 recipients to a draft. Nothing is sent yet.',
				routing: bulkJobAddRowsRouting,
			},
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel a bulk job',
				description:
					'Stop every message the phone does not have yet. Cancelled messages are not sent or counted.',
				routing: bulkJobActionRouting('cancel'),
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create a bulk job',
				description:
					'Make an empty draft with one text or template. Nothing is sent yet.',
				routing: bulkJobCreateRouting,
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a bulk job',
				description: 'Get a bulk job with its text and live counts',
				routing: bulkJobGetRouting,
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many bulk jobs',
				description: 'List started bulk jobs, newest first',
				routing: bulkJobGetManyRouting,
			},
			{
				name: 'Pause',
				value: 'pause',
				action: 'Pause a bulk job',
				description: 'Stop new waves. Messages the phone already has still send.',
				routing: bulkJobActionRouting('pause'),
			},
			{
				name: 'Resume',
				value: 'resume',
				action: 'Resume a bulk job',
				description: 'Send the rest of a paused job',
				routing: bulkJobActionRouting('resume'),
			},
			{
				name: 'Start',
				value: 'start',
				action: 'Start a bulk job',
				description:
					'Start a draft. Every valid recipient gets a message and counts against the plan.',
				routing: bulkJobStartRouting,
			},
		],
		default: 'getAll',
	},
	...bulkJobCreateDescription,
	...bulkJobGetManyDescription,
	...bulkJobIdDescription,
	...bulkJobAddRowsDescription,
];
