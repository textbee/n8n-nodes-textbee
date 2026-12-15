import type { INodeProperties } from 'n8n-workflow';

import { successPostReceive } from '../../shared/descriptions';

const showOnlyForConversationMarkRead = {
	operation: ['markRead'],
	resource: ['conversation'],
};

export const conversationMarkReadDescription: INodeProperties[] = [
	{
		displayName: 'Contact',
		name: 'contact',
		type: 'string',
		default: '',
		required: true,
		placeholder: '+15555550123',
		description:
			'The contact from Conversation Get Many, as returned there. A sender name matches in any case.',
		displayOptions: {
			show: showOnlyForConversationMarkRead,
		},
		routing: {
			send: {
				type: 'body',
				property: 'contact',
			},
		},
	},
	{
		displayName: 'Read At',
		name: 'readAt',
		type: 'dateTime',
		default: '',
		description:
			'Mark read up to this time, for example the time of the newest message you handled. Empty means now. A message that comes in later makes the conversation unread again.',
		displayOptions: {
			show: showOnlyForConversationMarkRead,
		},
		routing: {
			send: {
				type: 'body',
				property: 'readAt',
				value: '={{ $value ? new Date($value).toISOString() : undefined }}',
			},
		},
	},
];

export const conversationMarkReadRouting = {
	request: {
		method: 'POST' as const,
		url: '/gateway/conversations/read',
	},
	output: {
		postReceive: [successPostReceive],
	},
};
