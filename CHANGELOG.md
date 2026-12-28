# Changelog

## 1.6.0 (2026-12-28)

- New Bulk Job operation: Add Rows adds up to 5,000 recipients to a draft. For a longer list, run it once per part with Loop Over Items.

### Changed

- Bulk Job Create now only makes the draft. It has no Recipients field. **Workflows that use Bulk Job Create from 1.5.0 need a change.** Until then, Start stops with "Job has no valid rows" and nothing is sent.
- To change a 1.5.0 workflow:
  1. Copy the Recipients value from Create before you update. The field is gone after the update.
  2. Add a textbee node with Bulk Job Add Rows between Create and Start. Set its Bulk Job ID to `{{ $json.id }}`.
  3. Paste the value into Recipients there. If it uses `$input` or `$json`, point it at the node that holds your contacts, for example `$('Contacts').all()` in place of `$input.all()`. See [Send a bulk job](README.md#send-a-bulk-job).
- When adding recipients fails, the draft stays, so you can fix the list and run Add Rows again. A draft not started in 24 hours is deleted.

## 1.5.0 (2026-12-15)

- New Bulk Job resource: Create makes a draft with one text or saved template and its recipients, with nothing sent. Start, Get Many, Get, Pause, Resume and Cancel follow and control it.
- New Conversation resource: Get Many, Get Unread Count and Mark Read.
- Template can Create, Update and Delete templates, next to Get Many.
- Account has a new Get Usage operation: the plan, its limits, and what is used.
- Message Get Many has a Contact filter for the thread with one person.

### Fixed

- Message Get Many with Return All keeps its filters on every page. Before, pages after the first dropped them.

## 1.4.0 (2026-12-15)

- Send can send a saved template. Set **Content** to **Saved Template**, pick the template, and give a value for each variable. **Strict Variables** refuses the send when a variable without a default has no value.
- New Template resource with a Get Many operation: list your saved templates with Return All, Limit, Search and Page.
- Send works as before when **Content** is **Message Text**, the default.
- The textbee Trigger, Create Webhook and Get Notifications support the `DEVICE_OFFLINE` and `DEVICE_ONLINE` events. textbee sends them when a device stops sending heartbeats and when it sends them again.
- Message Get Many can filter on the `cancelled` status.

## 1.3.0 (2026-11-15)

- Requests to the textbee API name the node and its version.

## 1.2.0 (2026-11-13)

- New SIM option on Send and Send Bulk. Pick SIM 1 or SIM 2 by its slot in the phone. Default lets the phone decide and sends nothing. An expression that returns 0 or 1 also works.
- The SIM Subscription ID field is now named SIM Subscription ID (Older). It still works, but the SIM option wins when both are set.

## 1.1.0 (2026-11-05)

- The Webhook Signing Secret on the credential is now optional. When it is empty, the textbee Trigger creates a separate random secret for each workflow and stores it with the workflow. A secret set on the credential still works as before.
- The trigger verifies the new timestamped `X-Textbee-Signature` header and rejects deliveries older than 5 minutes. When the textbee API reports timestamped signatures, deliveries with only the legacy `X-Signature` are rejected. Older textbee versions keep working with `X-Signature`.
- Webhook subscriptions are named `n8n: <workflow name> (<n8n host>)`, within the 64 character limit.
- The trigger notice explains that publishing creates the webhook in textbee, so no dashboard setup is needed.

## 1.0.0 (2026-11-05)

First release as the official `@textbee/n8n-nodes-textbee` package. The nodes were first built by [Julius Haring](https://github.com/JuliusHaring) and published as `@aixrun/n8n-nodes-textbee`, which is no longer available.

- textbee node: send SMS, send bulk SMS, read messages and send batches, list devices, account stats, manage webhook subscriptions.
- textbee Trigger node: start workflows on received, sent, delivered and failed SMS. The trigger updates its webhook subscription in place, so it does not leave unused subscriptions behind.
- IDs used in request paths are validated before the request is sent.
- Webhook signing secrets and device push tokens are removed from node output.
