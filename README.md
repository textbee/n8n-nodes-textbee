# @textbee/n8n-nodes-textbee

[![npm](https://img.shields.io/npm/v/@textbee/n8n-nodes-textbee.svg)](https://www.npmjs.com/package/@textbee/n8n-nodes-textbee)
[![CI](https://github.com/textbee/n8n-nodes-textbee/actions/workflows/ci.yml/badge.svg)](https://github.com/textbee/n8n-nodes-textbee/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE.md)

Official [n8n](https://n8n.io) nodes for [textbee.dev](https://textbee.dev), the open-source SMS gateway. Send and receive SMS in your workflows through your own Android phone.

- **textbee** node: send SMS (one message or bulk), run bulk jobs, read message history and conversations, list devices, manage templates and webhook subscriptions, and see plan usage.
- **textbee Trigger** node: start a workflow when your phone receives an SMS, or when a sent SMS is sent, delivered, or fails.

The textbee node can also be used as a tool by the n8n AI Agent.

## Installation

### From the nodes panel (n8n Cloud and self-hosted)

n8n has verified the nodes, so an instance owner or admin can install them from the editor:

1. Open a workflow and open the nodes panel (select **+** or press **N**).
2. Search for `textbee`.
3. Select textbee under **More from the community**.
4. Select **Install**.

After that, every member of the instance can use the nodes. If textbee is not in the results, check that verified community nodes are on for your instance. See [Install verified community nodes](https://docs.n8n.io/integrations/community-nodes/installation-and-management/install-verified-community-nodes) in the n8n docs.

### By package name (self-hosted n8n)

Use this method to install a specific version from npm. On n8n 3.0 and later, first set `N8N_UNVERIFIED_PACKAGES_ENABLED=true`. Without it, the **Community Nodes** settings page has no **Install** button.

1. Go to **Settings > Community Nodes**.
2. Select **Install**.
3. Enter `@textbee/n8n-nodes-textbee` for the latest version. For a specific version, add it at the end, for example `@textbee/n8n-nodes-textbee@1.6.0`.
4. Agree to the risks and install.

Or install it from the environment when n8n starts (n8n 2.21.0 or later). The list is a JSON array:

```bash
N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV=true
N8N_COMMUNITY_PACKAGES='[{"name":"@textbee/n8n-nodes-textbee"}]'
```

List every community package you use. n8n uninstalls the packages that are not in the list. While this is on, you cannot install, update or remove packages in the n8n editor.

To pin a version, add a `version` field next to `name`. On n8n 3.0 and later, a version that n8n has not verified also needs a `checksum` field or `N8N_UNVERIFIED_PACKAGES_ENABLED=true`.

Restart n8n after you set the variables. See [installing with environment variables](https://docs.n8n.io/integrations/community-nodes/installation-and-management/environment-variable-installation/) in the n8n docs.

## Credentials

Create a **Textbee API** credential:

| Field                      | Required | Description                                                                                                                                                                                    |
| -------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **API Key**                | Yes      | From the [textbee dashboard](https://app.textbee.dev/dashboard). See [API keys](https://textbee.dev/docs/getting-started/api-keys).                                                            |
| **Base URL**               | No       | Defaults to `https://api.textbee.dev`. Change it for [self-hosted](https://textbee.dev/docs/self-hosting) instances. The `/api/v1` suffix is added automatically.                              |
| **Webhook Signing Secret** | No       | Leave it empty: the textbee Trigger creates a separate secret for each workflow. Set it (at least 20 characters) only if you need the same secret across workflows. If set, it is always used. |

## Operations

### textbee

| Resource             | Operations                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------- |
| Account              | Get (totals for sent and received SMS, devices, API keys), Get Usage (plan, limits and usage) |
| Bulk Job             | Create, Add Rows, Start, Get Many, Get, Pause, Resume, Cancel                                 |
| Conversation         | Get Many, Get Unread Count, Mark Read                                                         |
| Device               | Get Many, Get                                                                                 |
| Message              | Send, Send Bulk, Get Many, Get, Get Batch                                                     |
| Template             | Create, Update, Delete, Get Many                                                              |
| Webhook Subscription | Create, Get, Get Many, Update, Delete, Get Notifications                                      |

### textbee Trigger

Starts a workflow on these events: `MESSAGE_RECEIVED`, `MESSAGE_SENT`, `MESSAGE_DELIVERED`, `MESSAGE_FAILED`, `UNKNOWN_STATE`, `DEVICE_OFFLINE`, `DEVICE_ONLINE`. The two device events have their own payload with `deviceId`, `deviceName`, `lastHeartbeat`, `offlineSince` and `occurredAt`, and no message fields.

No setup in the textbee dashboard is needed. When you publish the workflow, the trigger creates a webhook subscription in textbee that points at the n8n production webhook URL. When you unpublish it, the trigger deletes the subscription. If the URL, the events, or the signing secret change, the trigger updates the existing subscription instead of creating a new one. If events stop arriving, publish the workflow again.

The subscription is named `n8n: <workflow name> (<n8n host>)`, so you can see in the textbee dashboard which n8n instance owns it.

A textbee account can have 5 webhook subscriptions by default. The limit depends on your plan. Each published workflow with a textbee Trigger uses one.

#### Signing secret

When the credential **Webhook Signing Secret** is empty, the trigger creates a random secret for each workflow and keeps it in the workflow's static data in n8n. Each workflow then has its own secret, and the secret never appears in node output. When the credential secret is set, every trigger on that credential uses it, and the trigger also checks that each delivery belongs to its own subscription.

#### Signature checks and replay protection

textbee signs every delivery. Requests with a missing or wrong signature get HTTP 401.

- `X-Textbee-Signature: t=<unix seconds>,v1=<hex>`: `v1` is the HMAC-SHA256 of `<t>.<raw body>`. The trigger rejects a timestamp more than 5 minutes away from the current time, so a captured request cannot be replayed later. `X-Textbee-Timestamp` carries the same timestamp.
- `X-Signature`: the HMAC-SHA256 of the raw body, without a timestamp. textbee still sends it for older integrations.

When the textbee API reports timestamped signatures for the subscription, the trigger requires a valid `X-Textbee-Signature` and rejects requests that only carry `X-Signature`. Older and self-hosted textbee versions that do not send the timestamped header are still accepted with `X-Signature`.

Notes:

- After you upgrade this package, publish your textbee Trigger workflows again (or restart n8n). The trigger learns that the API supports timestamped signatures when the workflow is published.
- The n8n server clock must be correct (use NTP). A clock that is more than 5 minutes off makes every delivery fail.
- If you change the credential signing secret, publish the workflows again so textbee uses the new secret.

## Usage

### Send an SMS

1. Add a **textbee** node.
2. Set Resource to **Message** and Operation to **Send**.
3. Enter the **Message** and the **Recipients** (phone numbers or short codes, comma-separated). International format, for example `+15555550123`, reaches any country. Local numbers and short codes reach recipients in the sending phone's country.
4. Optionally pick a **Device**. Without one, textbee uses your default device.
5. Optionally pick a **SIM**. **SIM 1** and **SIM 2** are the slots in the phone. **Default (Phone Decides)** sends no SIM choice, so the phone uses its default SIM. An expression that returns `0` (SIM 1) or `1` (SIM 2) also works.

If the slot has no active SIM, the message fails with the error code `SIM_SLOT_EMPTY`. textbee never sends it from another SIM. The older **SIM Subscription ID (Older)** field still works, but Android can change that ID after a SIM swap. When you set both, the **SIM** option wins.

In **Send Bulk**, each message entry has its own **SIM** field.

A successful response means textbee accepted and queued the message. It is not a delivery confirmation. To follow the status, use **Get Many** with the `smsBatchId` filter, or a **textbee Trigger** on **Message Delivered** and **Message Failed**.

### Send a saved template

1. Save a template in the textbee dashboard. `{{ name }}` in the text is a variable. `{{ name | there }}` uses `there` when the value is empty.
2. In a **textbee** node with Operation **Send**, set **Content** to **Saved Template**.
3. Pick the **Template** from the list, or give its ID.
4. Under **Variables**, add a name and a value for each variable, for example `first_name` and `{{ $json.firstName }}`. A variable with no value gets its default, or becomes empty text.
5. Turn on **Strict Variables** to refuse the send when a variable without a default has no value. Then nothing is sent, and the error names the variables.

To list your templates and their variable names, use Resource **Template** and Operation **Get Many**. It has **Return All**, **Limit**, and the filters **Search** (part of the name) and **Page**.

To save, change or delete templates from a workflow, use **Template** with **Create**, **Update** or **Delete**. Keep the template **Body** field in Fixed mode: in Expression mode, n8n reads `{{ }}` itself. Your plan sets how many templates you can keep.

### Send a bulk job

A bulk job sends one text, or a saved template, to a long list. textbee sends in paced waves, and you can pause, resume or cancel it.

1. Add a **textbee** node with Resource **Bulk Job** and Operation **Create**. In the node settings, turn on **Execute Once**, so you get one job and not one per input item.
2. Set **Content** to **Message Text** and write the text, for example `Hi {{ name | there }}, your code is {{ code }}`, or pick a **Saved Template**. The output has the job `id`.
3. Add a second **textbee** node with Operation **Add Rows** and **Bulk Job ID** `{{ $json.id }}`. Set **Recipients** to an expression that builds the list from the node that holds your contacts, here named `Contacts`:

   ```
   {{ $('Contacts').all().map(item => ({ phone: item.json.phone, vars: { name: item.json.name, code: item.json.code } })) }}
   ```

   The output has the job `id`, the `accepted` count, `duplicates`, and each `invalid` row with its reason. Nothing is sent yet. A draft not started in 24 hours is deleted.

4. Add a third **textbee** node with Operation **Start** and **Bulk Job ID** `{{ $json.id }}`. Each valid recipient counts as one message against your plan.

**More than 5,000 recipients:** Add Rows takes up to 5,000 per run, and a job takes one Add Rows call at a time.

1. After **Create**, add a **Code** node that returns one item per part:

   ```js
   const id = $input.first().json.id;
   const rows = $('Contacts')
   	.all()
   	.map(({ json }) => ({ phone: json.phone, vars: { name: json.name, code: json.code } }));
   const parts = [];
   for (let i = 0; i < rows.length; i += 5000)
   	parts.push({ json: { id, rows: rows.slice(i, i + 5000) } });
   return parts;
   ```

2. Add **Loop Over Items** with a batch size of 1. Connect its **loop** output to **Add Rows**, with **Bulk Job ID** `{{ $json.id }}` and **Recipients** `{{ $json.rows }}`, and connect **Add Rows** back to **Loop Over Items**.
3. Connect the **done** output to **Start**, and turn on **Execute Once** on **Start**.

The `index` of an `invalid` row counts from 0 within its part.

A job holds at most the bulk limit of your plan, and never more than 100,000 recipients.

Use **Get** to follow the counts, and **Pause**, **Resume** or **Cancel** to control the job. Cancelled messages are not sent or counted. Under **Options**, **Strict Variables** makes a recipient with no value for a variable without a default invalid.

### Read conversations

**Conversation Get Many** lists one item per contact, newest first, with the newest message and an `unread` flag. To read the full thread, use **Message Get Many** with the **Contact** filter set to `{{ $json.contact }}`. **Mark Read** marks a conversation read, and **Get Unread Count** counts the unread ones, up to 100.

### Reply to incoming SMS

1. In the textbee Android app, turn on **Receive SMS**.
2. Add a **textbee Trigger** and select **Message Received**.
3. Connect a **textbee** node with Operation **Send**. Set Recipients to `{{ $json.sender }}` and write the reply in Message.
4. Publish the workflow. The production webhook URL must be public, because textbee does not deliver to localhost or private addresses. In development, use a tunnel.

textbee retries failed deliveries. Use the `idempotencyKey` field of the payload to skip duplicates.

## Resources

- [n8n guide for textbee](https://textbee.dev/docs/agents/n8n)
- [textbee API reference](https://textbee.dev/docs/api-reference)
- [Webhooks](https://textbee.dev/docs/webhooks)
- [Self-hosting textbee](https://textbee.dev/docs/self-hosting)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## Development

This project uses pnpm.

```bash
pnpm install
pnpm dev        # starts n8n on http://localhost:5678 with these nodes loaded
pnpm test       # unit tests
pnpm lint       # n8n community node linter
pnpm build
```

Releases are driven by the `version` field in `package.json`. Bump it in a pull request. When the pull request is merged to `main`, the [publish workflow](.github/workflows/publish.yml) publishes the package to npm with a provenance attestation, then tags the commit and creates the GitHub release.

## Credits

[Julius Haring](https://github.com/JuliusHaring) ([aixRun](https://www.aixrun.de)) built the first version of these nodes and handed the project over to textbee. Thank you, Julius.

## License

[MIT](./LICENSE.md). Third-party notices are in [NOTICE.md](./NOTICE.md).
