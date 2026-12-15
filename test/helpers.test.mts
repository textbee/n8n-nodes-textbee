import { createHmac } from 'crypto';
import type { IExecuteSingleFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import {
	InvalidScheduleError,
	buildBulkMessages,
	splitRecipients,
} from '../nodes/Textbee/shared/bulk';
import {
	InvalidRowsError,
	bulkJobAddRowsPostReceive,
	bulkJobCreatePreSend,
	parseBulkJobRows,
} from '../nodes/Textbee/shared/bulkJob';
import { simSlotExpressionBody } from '../nodes/Textbee/shared/descriptions';
import { baseUrlExpression, normalizeBaseUrl } from '../nodes/Textbee/shared/baseUrl';
import {
	computeSignature,
	generateSigningSecret,
	verifySignature,
	verifyTimestampedSignature,
} from '../nodes/Textbee/shared/signature';
import {
	isNotFoundError,
	planSubscription,
	resolveSigningSecret,
	subscriptionName,
} from '../nodes/Textbee/shared/subscription';
import { buildTemplateVariables, templateSendPreSend } from '../nodes/Textbee/shared/template';
import { isObjectId, stripSecrets } from '../nodes/Textbee/shared/validation';

describe('normalizeBaseUrl', () => {
	const cases: Array<[string, string]> = [
		['', 'https://api.textbee.dev/api/v1'],
		['   ', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev/', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev///', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev/api/v1', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev/api/v1/', 'https://api.textbee.dev/api/v1'],
		['https://api.textbee.dev/api/v1/gateway', 'https://api.textbee.dev/api/v1'],
		['https://sms.example.com/textbee', 'https://sms.example.com/textbee/api/v1'],
		['http://192.168.1.10:3001', 'http://192.168.1.10:3001/api/v1'],
	];

	it.each(cases)('normalizes %j', (input, expected) => {
		expect(normalizeBaseUrl(input)).toBe(expected);
	});

	it('matches the credential expression for every case', () => {
		const body = baseUrlExpression.replace(/^=\{\{/, '').replace(/\}\}$/, '');
		const evaluate = new Function('$credentials', `return ${body};`) as (c: {
			baseUrl: string;
		}) => string;
		for (const [input, expected] of cases) {
			expect(evaluate({ baseUrl: input })).toBe(expected);
		}
	});
});

describe('signature', () => {
	const secret = 'a-signing-secret-of-enough-length';
	const payload = { smsId: '664a9b8cd0e1f2a3b4c5d6e7', webhookEvent: 'MESSAGE_RECEIVED' };
	// The textbee API signs JSON.stringify(payload) and axios sends the same bytes.
	const body = Buffer.from(JSON.stringify(payload));
	const apiSignature = createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');

	it('computes the same digest as the textbee API', () => {
		expect(computeSignature(body, secret)).toBe(apiSignature);
	});

	it('accepts a valid signature, also in upper case or padded', () => {
		expect(verifySignature(body, apiSignature, secret)).toBe(true);
		expect(verifySignature(body, ` ${apiSignature.toUpperCase()} `, secret)).toBe(true);
	});

	it('rejects a wrong secret, a tampered body, and bad headers', () => {
		expect(verifySignature(body, apiSignature, 'another-secret-of-enough-length')).toBe(false);
		expect(verifySignature(Buffer.from('{"tampered":true}'), apiSignature, secret)).toBe(false);
		expect(verifySignature(body, undefined, secret)).toBe(false);
		expect(verifySignature(body, 'abc', secret)).toBe(false);
		expect(verifySignature(body, apiSignature, '')).toBe(false);
		expect(verifySignature(body, apiSignature, undefined)).toBe(false);
	});
});

describe('timestamped signature', () => {
	const secret = 'a-signing-secret-of-enough-length';
	const body = Buffer.from(JSON.stringify({ webhookEvent: 'MESSAGE_RECEIVED' }));
	const now = 1_793_000_000;
	const sign = (t: number, key = secret) =>
		createHmac('sha256', key).update(`${t}.`).update(body).digest('hex');
	const header = (t: number, ...v1: string[]) => [`t=${t}`, ...v1.map((v) => `v1=${v}`)].join(',');

	it('accepts a valid signature inside the tolerance', () => {
		expect(verifyTimestampedSignature(body, header(now, sign(now)), secret, now)).toBe(true);
		expect(verifyTimestampedSignature(body, header(now - 300, sign(now - 300)), secret, now)).toBe(
			true,
		);
		expect(verifyTimestampedSignature(body, header(now + 300, sign(now + 300)), secret, now)).toBe(
			true,
		);
		expect(
			verifyTimestampedSignature(body, ` t=${now} , v1=${sign(now).toUpperCase()} `, secret, now),
		).toBe(true);
	});

	it('rejects a timestamp more than 300 seconds away', () => {
		expect(verifyTimestampedSignature(body, header(now - 301, sign(now - 301)), secret, now)).toBe(
			false,
		);
		expect(verifyTimestampedSignature(body, header(now + 301, sign(now + 301)), secret, now)).toBe(
			false,
		);
		expect(
			verifyTimestampedSignature(body, header(now - 301, sign(now - 301)), secret, now, 600),
		).toBe(true);
	});

	it('rejects a wrong secret, a tampered body, and a signature for another timestamp', () => {
		const other = 'another-secret-of-enough-length';
		expect(verifyTimestampedSignature(body, header(now, sign(now, other)), secret, now)).toBe(
			false,
		);
		expect(
			verifyTimestampedSignature(
				Buffer.from('{"tampered":true}'),
				header(now, sign(now)),
				secret,
				now,
			),
		).toBe(false);
		expect(verifyTimestampedSignature(body, header(now, sign(now - 1)), secret, now)).toBe(false);
		expect(verifyTimestampedSignature(body, header(now, sign(now)), '', now)).toBe(false);
		expect(verifyTimestampedSignature(body, header(now, sign(now)), undefined, now)).toBe(false);
	});

	it.each([
		['missing', undefined],
		['empty', ''],
		['no timestamp', `v1=${'a'.repeat(64)}`],
		['no v1', `t=${now}`],
		['non-numeric timestamp', `t=abc,v1=${'a'.repeat(64)}`],
		['negative timestamp', `t=-${now},v1=${'a'.repeat(64)}`],
		['two timestamps', `t=${now},t=${now},v1=${'a'.repeat(64)}`],
		['garbage', 'not a signature header'],
	])('rejects a malformed header: %s', (_label, value) => {
		expect(verifyTimestampedSignature(body, value, secret, now)).toBe(false);
	});

	it('accepts any matching v1 among several and ignores unknown schemes', () => {
		expect(verifyTimestampedSignature(body, header(now, 'deadbeef', sign(now)), secret, now)).toBe(
			true,
		);
		expect(verifyTimestampedSignature(body, `t=${now},v0=abc,v1=${sign(now)}`, secret, now)).toBe(
			true,
		);
		expect(verifyTimestampedSignature(body, header(now, 'deadbeef', 'cafe'), secret, now)).toBe(
			false,
		);
	});

	it('also works with a string body', () => {
		expect(verifyTimestampedSignature(body.toString(), header(now, sign(now)), secret, now)).toBe(
			true,
		);
	});
});

describe('generateSigningSecret', () => {
	it('returns 64 random hex characters', () => {
		const a = generateSigningSecret();
		expect(a).toMatch(/^[a-f0-9]{64}$/);
		expect(generateSigningSecret()).not.toBe(a);
	});
});

describe('resolveSigningSecret', () => {
	it('prefers the credential secret, then the stored one', () => {
		expect(resolveSigningSecret('credential-secret', 'stored')).toBe('credential-secret');
		expect(resolveSigningSecret('', 'stored')).toBe('stored');
		expect(resolveSigningSecret(undefined, 'stored')).toBe('stored');
		expect(resolveSigningSecret('', '')).toBeUndefined();
		expect(resolveSigningSecret(undefined, undefined)).toBeUndefined();
	});
});

describe('subscriptionName', () => {
	const url = 'https://n8n.example.com/webhook/abc/webhook';

	it('adds the host of the delivery URL, with a port when set', () => {
		expect(subscriptionName('Inbound SMS', url)).toBe('n8n: Inbound SMS (n8n.example.com)');
		expect(subscriptionName('Inbound SMS', 'http://10.0.0.5:5678/webhook/x')).toBe(
			'n8n: Inbound SMS (10.0.0.5:5678)',
		);
	});

	it('shortens the workflow name first and stays within 64 characters', () => {
		const name = subscriptionName('A very long workflow name '.repeat(5), url);
		expect(name).toHaveLength(64);
		expect(name.startsWith('n8n: A very long workflow name')).toBe(true);
		expect(name.endsWith(' (n8n.example.com)')).toBe(true);
	});

	it('cuts the whole name when the host alone is too long', () => {
		const host = `${'h'.repeat(70)}.example.com`;
		const name = subscriptionName('Inbound SMS', `https://${host}/webhook/x`);
		expect(name).toHaveLength(64);
		expect(name.startsWith('n8n: Inbound SMS (hhh')).toBe(true);
	});

	it('falls back to the workflow name for an invalid URL', () => {
		expect(subscriptionName('Inbound SMS', 'not a url')).toBe('n8n: Inbound SMS');
		expect(subscriptionName('x'.repeat(80), 'not a url')).toHaveLength(64);
	});
});

describe('planSubscription', () => {
	const desired = {
		deliveryUrl: 'https://n8n.example.com/webhook/abc/webhook',
		events: ['MESSAGE_RECEIVED', 'MESSAGE_SENT'],
		signingSecret: 'a-signing-secret-of-enough-length',
	};
	const existing = {
		_id: '664a9b8cd0e1f2a3b4c5d6e7',
		isActive: true,
		deliveryUrl: desired.deliveryUrl,
		events: ['MESSAGE_SENT', 'MESSAGE_RECEIVED'],
		signingSecret: desired.signingSecret,
	};

	it('keeps a matching subscription regardless of event order', () => {
		expect(planSubscription(existing, desired)).toBe('keep');
	});

	it.each([
		['paused', { isActive: false }],
		['moved', { deliveryUrl: 'https://n8n.example.com/webhook/other' }],
		['different events', { events: ['MESSAGE_RECEIVED'] }],
		['rotated secret', { signingSecret: 'a-rotated-secret-of-enough-length' }],
	])('updates a %s subscription', (_label, change) => {
		expect(planSubscription({ ...existing, ...change }, desired)).toBe('update');
	});
});

describe('isNotFoundError', () => {
	it('detects 404 in the shapes n8n and axios use', () => {
		expect(isNotFoundError({ httpCode: '404' })).toBe(true);
		expect(isNotFoundError({ statusCode: 404 })).toBe(true);
		expect(isNotFoundError({ response: { status: 404 } })).toBe(true);
		expect(isNotFoundError({ cause: { response: { status: 404 } } })).toBe(true);
	});

	it('does not treat other errors as 404', () => {
		expect(isNotFoundError({ httpCode: '401' })).toBe(false);
		expect(isNotFoundError(new Error('socket hang up'))).toBe(false);
		expect(isNotFoundError(undefined)).toBe(false);
	});
});

describe('isObjectId', () => {
	it('accepts only 24-hex ids', () => {
		expect(isObjectId('664a9b8cd0e1f2a3b4c5d6e7')).toBe(true);
		expect(isObjectId('664A9B8CD0E1F2A3B4C5D6E7')).toBe(true);
		expect(isObjectId('../auth/api-keys/664a9b8cd0e1f2a3b4c5d6e7')).toBe(false);
		expect(isObjectId('664a9b8cd0e1f2a3b4c5d6e7?x=1')).toBe(false);
		expect(isObjectId('')).toBe(false);
		expect(isObjectId(123)).toBe(false);
	});
});

describe('bulk schedule validation', () => {
	it('names the entry with an invalid date', () => {
		expect(() =>
			buildBulkMessages([
				{ message: 'ok', recipients: '+15555550100' },
				{ message: 'bad', recipients: '+15555550101', scheduledAt: 'tomorrow-ish' },
			]),
		).toThrow(InvalidScheduleError);
	});
});

describe('stripSecrets', () => {
	it('removes signing secrets and push tokens, top level and nested', () => {
		const [item] = stripSecrets([
			{
				json: {
					_id: 'x',
					signingSecret: 's',
					webhookSubscriptionData: { name: 'n', signingSecret: 's' },
					deviceData: { model: 'Pixel', fcmToken: 't', serial: 'abc123' },
				},
			},
		]);
		expect(item.json).toEqual({
			_id: 'x',
			webhookSubscriptionData: { name: 'n' },
			deviceData: { model: 'Pixel' },
		});
	});
});

describe('bulk messages', () => {
	it('splits recipients on commas and newlines', () => {
		expect(splitRecipients(' +15555550100, +15555550101\n+15555550102,, ')).toEqual([
			'+15555550100',
			'+15555550101',
			'+15555550102',
		]);
		expect(splitRecipients(undefined)).toEqual([]);
	});

	it('sends simSlotIndex 0 and 1, and omits it for Default', () => {
		expect(
			buildBulkMessages([
				{ message: 'a', recipients: '+15555550100', simSlotIndex: 0 },
				{ message: 'b', recipients: '+15555550100', simSlotIndex: 1 },
				{ message: 'c', recipients: '+15555550100', simSlotIndex: '' },
				{ message: 'd', recipients: '+15555550100' },
				{ message: 'e', recipients: '+15555550100', simSlotIndex: '1' },
			]),
		).toEqual([
			{ message: 'a', recipients: ['+15555550100'], simSlotIndex: 0 },
			{ message: 'b', recipients: ['+15555550100'], simSlotIndex: 1 },
			{ message: 'c', recipients: ['+15555550100'] },
			{ message: 'd', recipients: ['+15555550100'] },
			{ message: 'e', recipients: ['+15555550100'], simSlotIndex: 1 },
		]);
	});

	it('sends a slot that is not a whole number unchanged so the API rejects it', () => {
		expect(
			buildBulkMessages([
				{ message: 'a', recipients: '+15555550100', simSlotIndex: 'SIM 2' },
				{ message: 'b', recipients: '+15555550100', simSlotIndex: 1.5 },
				{ message: 'c', recipients: '+15555550100', simSlotIndex: ' ' },
			]).map((m) => m.simSlotIndex),
		).toEqual(['SIM 2', 1.5, ' ']);
	});

	it('evaluates the single-send SIM expression', () => {
		const evaluate = (value: unknown) =>
			new Function('$value', `return ${simSlotExpressionBody}`)(value);
		expect(evaluate('')).toBeUndefined();
		expect(evaluate(undefined)).toBeUndefined();
		expect(evaluate(null)).toBeUndefined();
		expect(evaluate(0)).toBe(0);
		expect(evaluate(1)).toBe(1);
		expect(evaluate('1')).toBe(1);
		expect(evaluate('SIM 2')).toBe('SIM 2');
		expect(evaluate('abc')).toBe('abc');
		expect(evaluate(1.5)).toBe(1.5);
		expect(evaluate(' ')).toBe(' ');
	});

	it('builds the send-bulk-sms messages array', () => {
		expect(
			buildBulkMessages([
				{ message: 'Hi', recipients: '+15555550100', simSubscriptionId: 0, scheduledAt: '' },
				{
					message: 'Later',
					recipients: '+15555550101,+15555550102',
					simSubscriptionId: 2,
					scheduledAt: '2026-11-06T10:00:00+01:00',
				},
			]),
		).toEqual([
			{ message: 'Hi', recipients: ['+15555550100'] },
			{
				message: 'Later',
				recipients: ['+15555550101', '+15555550102'],
				simSubscriptionId: 2,
				scheduledAt: '2026-11-06T09:00:00.000Z',
			},
		]);
	});
});

describe('buildTemplateVariables', () => {
	it('maps name and value rows to an object and trims names', () => {
		expect(
			buildTemplateVariables([
				{ name: ' first_name ', value: 'Ana' },
				{ name: 'order_id', value: 'A-1042' },
				{ name: 'note' },
			]),
		).toEqual({ first_name: 'Ana', order_id: 'A-1042', note: '' });
	});

	it('keeps a variable named __proto__ and rejects it twice', () => {
		expect(Object.keys(buildTemplateVariables([{ name: '__proto__', value: 'Ana' }]))).toEqual([
			'__proto__',
		]);
		expect(() =>
			buildTemplateVariables([
				{ name: '__proto__', value: '1' },
				{ name: '__proto__', value: '2' },
			]),
		).toThrow('set more than once');
	});

	it('returns an empty object for no rows', () => {
		expect(buildTemplateVariables([])).toEqual({});
	});

	it('rejects a row without a name, a repeated name, and more than 100 rows', () => {
		expect(() => buildTemplateVariables([{ name: '  ', value: 'x' }])).toThrow('Variable 1 has no name');
		expect(() =>
			buildTemplateVariables([
				{ name: 'a', value: '1' },
				{ name: 'a', value: '2' },
			]),
		).toThrow('"a" is set more than once');
		const many = Array.from({ length: 101 }, (_, i) => ({ name: `v${i}`, value: 'x' }));
		expect(() => buildTemplateVariables(many)).toThrow('at most 100');
	});
});

describe('templateSendPreSend', () => {
	const TEMPLATE_ID = '664a9b8cd0e1f2a3b4c5d6e7';

	function context(parameters: Record<string, unknown>) {
		return {
			getNodeParameter: (name: string, fallback?: unknown) =>
				name in parameters ? parameters[name] : fallback,
			getNode: () => ({ name: 'textbee' }),
		} as unknown as IExecuteSingleFunctions;
	}

	const request = () => ({
		url: '/gateway/send-sms',
		body: { message: 'typed text', recipients: ['+15555550123'] },
	});

	it('leaves a text send unchanged', async () => {
		const options = await templateSendPreSend.call(context({ content: 'text' }), request());
		expect(options.body).toEqual({ message: 'typed text', recipients: ['+15555550123'] });
	});

	it('leaves a send from an older workflow without Content unchanged', async () => {
		const options = await templateSendPreSend.call(context({}), request());
		expect(options.body).toEqual({ message: 'typed text', recipients: ['+15555550123'] });
	});

	it('sends the template in place of message', async () => {
		const options = await templateSendPreSend.call(
			context({
				content: 'template',
				templateId: { mode: 'list', value: TEMPLATE_ID },
				variables: { variable: [{ name: 'first_name', value: 'Ana' }] },
				strictVariables: true,
			}),
			request(),
		);
		expect(options.body).toEqual({
			recipients: ['+15555550123'],
			templateId: TEMPLATE_ID,
			variables: { first_name: 'Ana' },
			strictVariables: true,
		});
	});

	it('omits variables and strictVariables when unset', async () => {
		const options = await templateSendPreSend.call(
			context({ content: 'template', templateId: { mode: 'id', value: TEMPLATE_ID } }),
			request(),
		);
		expect(options.body).toEqual({ recipients: ['+15555550123'], templateId: TEMPLATE_ID });
	});

	it('rejects a template ID that is not a textbee ID', async () => {
		await expect(
			templateSendPreSend.call(
				context({ content: 'template', templateId: { mode: 'id', value: 'not-an-id' } }),
				request(),
			),
		).rejects.toThrow('"templateId" must be a 24-character textbee ID');
	});
});

describe('parseBulkJobRows', () => {
	it('reads an array or a JSON string and sends var values as text', () => {
		const rows = parseBulkJobRows([
			{ phone: '+15555550123', vars: { name: 'Ana', visits: 3, vip: true, empty: null } },
			{ phone: 15555550124 },
		]);
		expect(rows).toEqual([
			{ phone: '+15555550123', vars: { name: 'Ana', visits: '3', vip: 'true' } },
			{ phone: '15555550124' },
		]);
		expect(parseBulkJobRows('[{"phone":"+15555550123"}]')).toEqual([{ phone: '+15555550123' }]);
	});

	it('refuses more than 100,000 recipients', () => {
		const rows = Array.from({ length: 100_001 }, () => ({ phone: '+15555550123' }));
		expect(() => parseBulkJobRows(rows)).toThrow('at most 100,000 recipients');
	});

	it.each([
		['not json', 'not valid JSON'],
		['{}', 'must be a JSON array'],
		['[]', 'is empty'],
		['[1]', 'Recipient 1 is not an object'],
		['[{"vars":{}}]', 'Recipient 1 has no phone'],
		['[{"phone":"1","vars":[1]}]', 'vars must be an object'],
	])('refuses %j', (input, message) => {
		expect(() => parseBulkJobRows(input)).toThrow(InvalidRowsError);
		expect(() => parseBulkJobRows(input)).toThrow(message);
	});
});

describe('bulk job create', () => {
	const JOB_ID = '664a9b8cd0e1f2a3b4c5d6e7';
	const TEMPLATE_ID = '774a9b8cd0e1f2a3b4c5d6e7';

	function context(parameters: Record<string, unknown>, http?: (options: IHttpRequestOptions) => unknown) {
		const calls: IHttpRequestOptions[] = [];
		const ctx = {
			getNodeParameter: (name: string, fallback?: unknown) =>
				name in parameters ? parameters[name] : fallback,
			getNode: () => ({ name: 'textbee' }),
			getCredentials: async () => ({ apiKey: 'k', baseUrl: 'https://api.textbee.dev' }),
			helpers: {
				httpRequestWithAuthentication: async (_name: string, options: IHttpRequestOptions) => {
					calls.push(options);
					return http ? http(options) : {};
				},
			},
		} as unknown as IExecuteSingleFunctions;
		return { ctx, calls };
	}

	it('sends the template id in place of the text', async () => {
		const { ctx } = context({
			content: 'template',
			templateId: { mode: 'list', value: TEMPLATE_ID },
			rows: [{ phone: '+15555550123' }],
		});
		const options = await bulkJobCreatePreSend.call(ctx, {
			url: '/gateway/bulk-jobs',
			body: { strictVariables: true },
		});
		expect(options.body).toEqual({ templateId: TEMPLATE_ID, strictVariables: true });
	});

	it('refuses a bad recipient list before the draft is made', async () => {
		const { ctx } = context({ content: 'text', rows: '[]' });
		await expect(bulkJobCreatePreSend.call(ctx, { url: '/gateway/bulk-jobs', body: {} })).rejects.toThrow(
			'Recipients is empty',
		);
	});

	it('adds the rows 5,000 per call and sums the counts', async () => {
		const rows = Array.from({ length: 5001 }, (_, i) => ({ phone: `+1555555${String(i).padStart(4, '0')}` }));
		let call = 0;
		const { ctx, calls } = context({ rows }, () => {
			call++;
			return call === 1
				? { accepted: 4999, duplicates: 1, invalid: [], totalRows: 5000 }
				: { accepted: 0, duplicates: 0, invalid: [{ index: 0, reason: 'Not a phone number' }], totalRows: 5001 };
		});

		const out = await bulkJobAddRowsPostReceive.call(ctx, [{ json: { id: JOB_ID, status: 'draft' } }]);

		expect(calls).toHaveLength(2);
		expect(calls[0]?.url).toBe(`/gateway/bulk-jobs/${JOB_ID}/rows`);
		expect(calls[0]?.baseURL).toBe('https://api.textbee.dev/api/v1');
		expect((calls[0]?.body as { rows: unknown[] }).rows).toHaveLength(5000);
		expect((calls[1]?.body as { rows: unknown[] }).rows).toHaveLength(1);
		expect(out[0]?.json).toEqual({
			id: JOB_ID,
			status: 'draft',
			accepted: 4999,
			duplicates: 1,
			invalid: [{ index: 5000, reason: 'Not a phone number' }],
			totalRows: 5001,
		});
	});

	it('cancels the draft when Recipients fails to read again', async () => {
		const { ctx, calls } = context({ rows: 'not json' }, () => ({
			data: { id: JOB_ID, status: 'cancelled' },
		}));

		await expect(
			bulkJobAddRowsPostReceive.call(ctx, [{ json: { id: JOB_ID, status: 'draft' } }]),
		).rejects.toThrow('Recipients is not valid JSON');
		expect(calls.map((c) => c.url)).toEqual([`/gateway/bulk-jobs/${JOB_ID}/cancel`]);
	});

	it('cancels the draft when the Recipients expression throws', async () => {
		const { ctx, calls } = context({}, () => ({ data: { id: JOB_ID, status: 'cancelled' } }));
		(ctx as unknown as { getNodeParameter: () => never }).getNodeParameter = () => {
			throw new Error('expression failed');
		};

		await expect(
			bulkJobAddRowsPostReceive.call(ctx, [{ json: { id: JOB_ID, status: 'draft' } }]),
		).rejects.toThrow();
		expect(calls.map((c) => c.url)).toEqual([`/gateway/bulk-jobs/${JOB_ID}/cancel`]);
	});

	it('cancels the draft when adding rows fails', async () => {
		const { ctx, calls } = context({ rows: [{ phone: '+15555550123' }] }, (options) => {
			if (String(options.url).endsWith('/rows')) throw new Error('limit reached');
			return { data: { id: JOB_ID, status: 'cancelled' } };
		});

		await expect(
			bulkJobAddRowsPostReceive.call(ctx, [{ json: { id: JOB_ID, status: 'draft' } }]),
		).rejects.toThrow();
		expect(calls.map((c) => c.url)).toEqual([
			`/gateway/bulk-jobs/${JOB_ID}/rows`,
			`/gateway/bulk-jobs/${JOB_ID}/cancel`,
		]);
	});
});
