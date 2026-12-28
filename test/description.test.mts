import { readFileSync } from 'fs';
import { join } from 'path';
import type { INodeProperties } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { Textbee } from '../nodes/Textbee/Textbee.node';
import { TextbeeTrigger } from '../nodes/TextbeeTrigger/TextbeeTrigger.node';
import { TextbeeApi } from '../credentials/TextbeeApi.credentials';
import { CLIENT_NAME } from '../nodes/Textbee/shared/client';

const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
	name: string;
	version: string;
};

function codex(path: string): { node: string } {
	return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

type RoutedOption = {
	name: string;
	action?: string;
	routing?: { request?: { url?: string }; send?: { preSend?: unknown[] } };
};

const node = new Textbee();
const operations = node.description.properties
	.filter((p: INodeProperties) => p.name === 'operation')
	.flatMap((p) => (p.options ?? []) as RoutedOption[]);

describe('node descriptions', () => {
	it('codex node ids match the package name and node names', () => {
		expect(codex('nodes/Textbee/Textbee.node.json').node).toBe(
			`${pkg.name}.${node.description.name}`,
		);
		expect(codex('nodes/TextbeeTrigger/TextbeeTrigger.node.json').node).toBe(
			`${pkg.name}.${new TextbeeTrigger().description.name}`,
		);
	});

	it('every operation has an action and an API route', () => {
		expect(operations.length).toBeGreaterThan(10);
		for (const operation of operations) {
			expect(operation.action, operation.name).toBeTruthy();
			expect(operation.routing?.request?.url, operation.name).toMatch(
				/^=?\/(gateway|webhooks|billing)(\/|$)/,
			);
		}
	});

	it('every route that interpolates a parameter validates it first', () => {
		for (const operation of operations) {
			const url = operation.routing?.request?.url ?? '';
			if (url.includes('$parameter')) {
				expect(operation.routing?.send?.preSend?.length, url).toBeGreaterThan(0);
			}
		}
	});
});

describe('client name', () => {
	it('matches the package version', () => {
		expect(CLIENT_NAME).toBe(`textbee-n8n/${pkg.version}`);
	});

	it('is sent with every authenticated request', () => {
		const headers = new TextbeeApi().authenticate.properties.headers as Record<string, string>;
		expect(headers['x-sdk-client']).toBe(CLIENT_NAME);
	});
});

describe('templates', () => {
	it('lists templates with page-based Return All', () => {
		const templateOps = node.description.properties
			.filter((p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('template'))
			.flatMap((p) => (p.options ?? []) as RoutedOption[]);
		expect(templateOps.map((o) => o.name)).toEqual(['Create', 'Delete', 'Get Many', 'Update']);
		expect(templateOps[2]?.routing?.request?.url).toBe('/gateway/templates');
	});

	it('keeps the start page and the search on every Return All request', () => {
		const returnAll = node.description.properties.find(
			(p) => p.name === 'returnAll' && p.displayOptions?.show?.resource?.includes('template'),
		);
		const qs = (
			returnAll?.routing?.operations?.pagination as {
				properties: { request: { qs: Record<string, string> } };
			}
		).properties.request.qs;
		const expression = (value: string) => value.replace(/^=\{\{/, '').replace(/\}\}$/, '');
		const evaluate = (value: string, $response: unknown, $parameter: unknown) =>
			new Function('$response', '$parameter', `return ${expression(value)};`)($response, $parameter);

		const filters = { filters: { page: 3, search: 'invoice' } };
		expect(evaluate(qs.page, {}, filters)).toBe(3);
		expect(evaluate(qs.page, { body: { meta: { page: 3 } } }, filters)).toBe(4);
		expect(evaluate(qs.page, {}, { filters: {} })).toBe(1);
		expect(evaluate(qs.search, {}, filters)).toBe('invoice');
		expect(evaluate(qs.search, {}, { filters: {} })).toBeUndefined();
	});

	it('shows Message only for typed text and the template fields only for a template', () => {
		const send = (name: string) =>
			node.description.properties.find(
				(p) => p.name === name && p.displayOptions?.show?.operation?.includes('send'),
			);
		expect(send('content')?.default).toBe('text');
		expect(send('message')?.displayOptions?.show?.content).toEqual(['text']);
		for (const name of ['templateId', 'variables', 'strictVariables']) {
			expect(send(name)?.displayOptions?.show?.content, name).toEqual(['template']);
		}
	});

	it('offers the template list search', () => {
		expect(typeof node.methods.listSearch.searchTemplates).toBe('function');
	});
});

describe('message status filter', () => {
	it('offers every status the API accepts', () => {
		const status = node.description.properties
			.find((p) => p.name === 'filters' && p.displayOptions?.show?.resource?.includes('message'))
			?.options?.find((o) => 'name' in o && o.name === 'status') as INodeProperties | undefined;
		expect(((status?.options ?? []) as { value: string }[]).map((o) => o.value).sort()).toEqual([
			'cancelled',
			'delivered',
			'dispatched',
			'failed',
			'pending',
			'received',
			'sent',
			'unknown',
		]);
	});
});

function opsFor(resource: string): RoutedOption[] {
	return node.description.properties
		.filter((p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes(resource))
		.flatMap((p) => (p.options ?? []) as RoutedOption[]);
}

function routeOf(resource: string, name: string) {
	const op = opsFor(resource).find((o) => o.name === name) as
		| { routing?: { request?: { method?: string; url?: string } } }
		| undefined;
	return `${op?.routing?.request?.method} ${op?.routing?.request?.url}`;
}

describe('resources', () => {
	it('lists resources and operations in alphabetical order', () => {
		const resource = node.description.properties.find((p) => p.name === 'resource');
		const names = ((resource?.options ?? []) as { name: string }[]).map((o) => o.name);
		expect(names).toEqual([...names].sort());
		expect(names).toEqual([
			'Account',
			'Bulk Job',
			'Conversation',
			'Device',
			'Message',
			'Template',
			'Webhook Subscription',
		]);
		for (const resource of ['account', 'bulkJob', 'conversation', 'template']) {
			const ops = opsFor(resource).map((o) => o.name);
			expect(ops, resource).toEqual([...ops].sort());
		}
	});

	it('routes the template writes', () => {
		expect(routeOf('template', 'Create')).toBe('POST /gateway/templates');
		expect(routeOf('template', 'Update')).toBe('PATCH =/gateway/templates/{{$parameter.templateId.value}}');
		expect(routeOf('template', 'Delete')).toBe('DELETE =/gateway/templates/{{$parameter.templateId.value}}');
	});

	it('routes the conversation operations', () => {
		expect(routeOf('conversation', 'Get Many')).toBe('GET /gateway/conversations');
		expect(routeOf('conversation', 'Get Unread Count')).toBe('GET /gateway/conversations/unread-count');
		expect(routeOf('conversation', 'Mark Read')).toBe('POST /gateway/conversations/read');
	});

	it('routes the bulk job operations', () => {
		expect(routeOf('bulkJob', 'Create')).toBe('POST /gateway/bulk-jobs');
		expect(routeOf('bulkJob', 'Get Many')).toBe('GET /gateway/bulk-jobs');
		expect(routeOf('bulkJob', 'Get')).toBe('GET =/gateway/bulk-jobs/{{$parameter.jobId}}');
		expect(routeOf('bulkJob', 'Add Rows')).toBe(
			'POST =/gateway/bulk-jobs/{{$parameter.jobId}}/rows',
		);
		for (const action of ['Start', 'Pause', 'Resume', 'Cancel']) {
			expect(routeOf('bulkJob', action)).toBe(
				`POST =/gateway/bulk-jobs/{{$parameter.jobId}}/${action.toLowerCase()}`,
			);
		}
	});

	it('makes a bulk job with one request and takes the recipients in Add Rows', () => {
		const create = opsFor('bulkJob').find((o) => o.name === 'Create') as {
			routing?: { output?: unknown };
		};
		expect(create.routing?.output).toBeUndefined();

		const shownFor = (name: string) =>
			node.description.properties
				.filter((p) => p.name === name && p.displayOptions?.show?.resource?.includes('bulkJob'))
				.flatMap((p) => p.displayOptions?.show?.operation ?? []);
		expect(shownFor('rows')).toEqual(['addRows']);
		expect(shownFor('jobId')).toContain('addRows');
	});

	it('routes Account Get Usage', () => {
		expect(routeOf('account', 'Get Usage')).toBe('GET /billing/usage');
	});

	it('keeps the conversation filters and follows the cursor on every Return All request', () => {
		const returnAll = node.description.properties.find(
			(p) => p.name === 'returnAll' && p.displayOptions?.show?.resource?.includes('conversation'),
		);
		const pagination = returnAll?.routing?.operations?.pagination as {
			properties: { continue: string; request: { qs: Record<string, string> } };
		};
		const expression = (value: string) => value.replace(/^=\{\{/, '').replace(/\}\}$/, '');
		const evaluate = (value: string, $response: unknown, $parameter: unknown) =>
			new Function('$response', '$parameter', `return ${expression(value)};`)($response, $parameter);
		const qs = pagination.properties.request.qs;
		const filters = { filters: { search: '555', deviceIds: 'd1,d2' } };

		expect(evaluate(qs.cursor, {}, filters)).toBeUndefined();
		expect(evaluate(qs.cursor, { body: { nextCursor: 'c2' } }, filters)).toBe('c2');
		expect(evaluate(qs.search, {}, filters)).toBe('555');
		expect(evaluate(qs.deviceIds, {}, filters)).toBe('d1,d2');
		expect(evaluate(pagination.properties.continue, { body: { hasMore: true, nextCursor: 'c2' } }, filters)).toBe(true);
		expect(evaluate(pagination.properties.continue, { body: { hasMore: false, nextCursor: null } }, filters)).toBe(false);
	});

	it('keeps the message filters on every Return All page', () => {
		const returnAll = node.description.properties.find(
			(p) => p.name === 'returnAll' && p.displayOptions?.show?.resource?.includes('message'),
		);
		const pagination = returnAll?.routing?.operations?.pagination as {
			properties: { request: { qs: Record<string, string | number> } };
		};
		const expression = (value: string) => value.replace(/^=\{\{/, '').replace(/\}\}$/, '');
		const evaluate = (value: string | number, $response: unknown, $parameter: unknown) =>
			typeof value === 'number'
				? value
				: new Function('$response', '$parameter', `return ${expression(value)};`)($response, $parameter);
		const filters = {
			filters: {
				contact: '+15550100123',
				deviceIds: 'd1',
				direction: 'received',
				from: '2026-12-01T00:00:00Z',
				order: 'asc',
				page: 2,
				search: 'code',
				smsBatchId: 'b1',
				status: 'received',
				to: '2026-12-15T00:00:00Z',
			},
		};
		const page2 = { body: { meta: { nextCursor: 'c2', hasMore: true } } };
		const qs = Object.fromEntries(
			Object.entries(pagination.properties.request.qs).map(([key, value]) => [
				key,
				evaluate(value, page2, filters),
			]),
		);

		expect(qs).toEqual({
			cursor: 'c2',
			limit: 100,
			contact: '+15550100123',
			deviceIds: 'd1',
			direction: 'received',
			from: '2026-12-01T00:00:00.000Z',
			order: 'asc',
			search: 'code',
			smsBatchId: 'b1',
			status: 'received',
			to: '2026-12-15T00:00:00.000Z',
		});
		const sentFilters = filters.filters as Record<string, unknown>;
		const sendsAsQuery = Object.keys(sentFilters).filter((key) => key !== 'page');
		expect(Object.keys(qs).sort()).toEqual(['cursor', 'limit', ...sendsAsQuery].sort());
		const none = pagination.properties.request.qs;
		expect(evaluate(none.contact, page2, { filters: {} })).toBeUndefined();
		expect(evaluate(none.from, page2, { filters: {} })).toBeUndefined();
		expect(evaluate(none.cursor, {}, { filters: {} })).toBeUndefined();
	});

	it('offers the contact filter on Message Get Many', () => {
		const filters = node.description.properties.find(
			(p) => p.name === 'filters' && p.displayOptions?.show?.resource?.includes('message'),
		);
		expect(filters?.options?.some((o) => 'name' in o && o.name === 'contact')).toBe(true);
	});
});
