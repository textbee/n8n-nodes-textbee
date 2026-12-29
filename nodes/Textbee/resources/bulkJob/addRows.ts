import type { INodeProperties } from 'n8n-workflow';

import { bulkJobAddRowsPostReceive, bulkJobAddRowsPreSend } from '../../shared/bulkJob';
import { requireObjectIds } from '../../shared/validation';

const showOnlyForBulkJobAddRows = {
	operation: ['addRows'],
	resource: ['bulkJob'],
};

export const bulkJobAddRowsDescription: INodeProperties[] = [
	{
		displayName:
			'This adds up to 5,000 recipients to a draft. Nothing is sent until Bulk Job Start. Put all recipients in one run. For a longer list, split it and use Loop Over Items with a batch size of 1, because a job takes one Add Rows call at a time.',
		name: 'bulkJobAddRowsNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: showOnlyForBulkJobAddRows,
		},
	},
	{
		displayName: 'Recipients',
		name: 'rows',
		type: 'json',
		default: '[\n  { "phone": "+15555550123", "vars": { "name": "Ana" } }\n]',
		required: true,
		description:
			'A JSON array of { "phone", "vars" }, up to 5,000 per run. vars holds the values for the variables in the text, by name. Build it from earlier items with an expression; the README has an example.',
		displayOptions: {
			show: showOnlyForBulkJobAddRows,
		},
	},
];

export const bulkJobAddRowsRouting = {
	send: {
		preSend: [requireObjectIds('jobId'), bulkJobAddRowsPreSend],
	},
	request: {
		method: 'POST' as const,
		url: '=/gateway/bulk-jobs/{{$parameter.jobId}}/rows',
	},
	output: {
		postReceive: [bulkJobAddRowsPostReceive],
	},
};
