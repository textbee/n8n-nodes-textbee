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
				/^=?\/(gateway|webhooks)(\/|$)/,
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
		expect(templateOps.map((o) => o.name)).toEqual(['Get Many']);
		expect(templateOps[0]?.routing?.request?.url).toBe('/gateway/templates');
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
