import type { INodeProperties } from 'n8n-workflow';

import { unwrapDataPostReceive } from '../../shared/descriptions';
import { conversationGetManyDescription, conversationGetManyRouting } from './getAll';
import { conversationMarkReadDescription, conversationMarkReadRouting } from './markRead';

const showOnlyForConversation = {
	resource: ['conversation'],
};

export const conversationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: showOnlyForConversation,
		},
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many conversations',
				description: 'List conversations, one per contact, newest first, with the newest message',
				routing: conversationGetManyRouting,
			},
			{
				name: 'Get Unread Count',
				value: 'getUnreadCount',
				action: 'Get the unread conversation count',
				description:
					'Count conversations with a message that came in after they were last marked read, up to 100',
				routing: {
					request: {
						method: 'GET' as const,
						url: '/gateway/conversations/unread-count',
					},
					output: {
						postReceive: unwrapDataPostReceive,
					},
				},
			},
			{
				name: 'Mark Read',
				value: 'markRead',
				action: 'Mark a conversation read',
				description: 'Mark the conversation with one contact read',
				routing: conversationMarkReadRouting,
			},
		],
		default: 'getAll',
	},
	...conversationGetManyDescription,
	...conversationMarkReadDescription,
];
