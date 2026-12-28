import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';
import { requireObjectIds } from '../../shared/validation';

export const bulkJobIdDescription: INodeProperties[] = [
	{
		displayName: 'Bulk Job ID',
		name: 'jobId',
		type: 'string',
		default: '',
		required: true,
		placeholder: '664a9b8cd0e1f2a3b4c5d6e7',
		description: 'The ID from Bulk Job Create or Bulk Job Get Many',
		displayOptions: {
			show: {
				operation: ['addRows', 'cancel', 'get', 'pause', 'resume', 'start'],
				resource: ['bulkJob'],
			},
		},
	},
];

const jobUrl = '=/gateway/bulk-jobs/{{$parameter.jobId}}';

export const bulkJobStartRouting = {
	send: {
		preSend: [requireObjectIds('jobId')],
	},
	request: {
		method: 'POST' as const,
		url: `${jobUrl}/start`,
	},
};

export const bulkJobGetRouting = {
	send: {
		preSend: [requireObjectIds('jobId')],
	},
	request: {
		method: 'GET' as const,
		url: jobUrl,
	},
	output: {
		postReceive: unwrapDataPostReceive,
	},
};

/** Pause, resume or cancel: each answers with the job. */
export function bulkJobActionRouting(action: 'pause' | 'resume' | 'cancel') {
	return {
		send: {
			preSend: [requireObjectIds('jobId')],
		},
		request: {
			method: 'POST' as const,
			url: `${jobUrl}/${action}`,
		},
		output: {
			postReceive: unwrapDataPostReceive,
		},
	};
}
