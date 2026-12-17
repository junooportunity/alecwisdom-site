# RESOLVED → Aletheia integration

Deployed and configured in production on September 13, 2026. Live fulfillment, Gmail delivery, duplicate retry, authentication, and conflicting-email checks passed. The existing Vercel project is `aletheia-shop` (project ID `prj_hXVSpbFM1DfOhWI8RzG3K2jEkrsf`); the local `.vercel/project.json` still has its former name, `color-grading-shop`. Deploy from this `01_shop` directory, not the duplicate under `00_site`.

## Developer specification

**Live URL:** `https://aletheia-shop.vercel.app/webhooks/resolved/order`

**Method:** `POST`. Send only completed, paid Aletheia orders. This endpoint trusts RESOLVED's authenticated assertion of fulfillment; it does not query RESOLVED for payment status. One order represents one Aletheia suite license, not quantities or other products.

**Required headers:**

```http
Content-Type: application/json
Resolved-Signature: t=<unix_timestamp_seconds>,v1=<lowercase_hex_hmac_sha256>
```

Authentication uses the same timestamped HMAC verification implementation as the existing Stripe webhook, with a separate RESOLVED-only signing secret. Compute HMAC-SHA256 using that secret over the UTF-8 bytes of `<timestamp>.<exact raw JSON body>`. Timestamps must be within 300 seconds of server time, including future timestamps. Keep clocks synchronized and generate a fresh timestamp/signature for every retry. The dedicated secret does not authorize activation, admin, Google Sheets, Stripe, or Resend APIs.

**Exact payload example:**

```json
{"email":"customer@example.com","order_id":"RES-12345","event_type":"order.fulfilled"}
```

- `email`: required string, maximum 254 characters; ordinary ASCII email address. Trimmed and lowercased for tracking/delivery. Internationalized addresses are not supported by this endpoint.
- `order_id`: required case-sensitive string, 1–128 characters; starts with an ASCII letter/digit, followed by letters, digits, `.`, `_`, `:`, or `-`. Preserve leading zeros by sending a string. IDs must be unique across RESOLVED's Aletheia orders and must never be recycled.
- `event_type`: optional; if present, must be exactly `order.fulfilled`. Omitting it asserts the same fulfilled-order meaning. Other event types are rejected without issuing a license.
- Maximum raw body size: 8 KiB. Product/license/key/recipient override fields are not supported.

**Runnable sample request (Node.js 18+):** set `RESOLVED_WEBHOOK_SECRET` in the sender's server environment to the privately supplied secret, then run:

```js
const { createHmac } = require('node:crypto');

async function main() {
  const secret = process.env.RESOLVED_WEBHOOK_SECRET;
  if (!secret) throw new Error('RESOLVED_WEBHOOK_SECRET is required');
  const body = JSON.stringify({
    email: 'customer@example.com',
    order_id: 'RES-12345',
    event_type: 'order.fulfilled'
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${body}`, 'utf8').digest('hex');
  const response = await fetch('https://aletheia-shop.vercel.app/webhooks/resolved/order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Resolved-Signature': `t=${timestamp},v1=${signature}`
    },
    body
  });
  console.log(response.status, await response.text());
}
main().catch(console.error);
```

**Success:** HTTP 200:

```json
{"status":"success","order_id":"RES-12345"}
```

The license is recorded and Resend has accepted the customer email; this does not guarantee inbox delivery. No license key is returned to RESOLVED.

**Already completed:** HTTP 200:

```json
{"status":"already_processed","order_id":"RES-12345"}
```

No new license or customer delivery is initiated. Activated, deactivated, or revoked licenses also remain unchanged on replay.

**Failures:** JSON bodies use `{"error":"<code>"}`.

| HTTP | Codes | Action |
|---|---|---|
| 400 | `invalid_request_body`, `invalid_json`, `invalid_payload`, `invalid_email`, `invalid_order_id`, `unsupported_event_type` | Correct request before resubmitting. |
| 401 | `invalid_signature` | Check shared secret, exact body bytes, signature, and clock. |
| 405 | `method_not_allowed` | Use POST. Response includes `Allow: POST`. |
| 409 | `order_email_conflict` | Order is already associated with another email. Contact Alec; do not invent a replacement order ID. |
| 413 | `payload_too_large` | Reduce body to ≤8 KiB. |
| 415 | `application_json_required` | Set the required Content-Type. |
| 503 | `integration_not_configured` | Contact Alec; signing secret is not configured. |
| 503 | `fulfillment_failed`, `delivery_failed`, `purchase_record_unavailable`, `license_record_invalid` | Retry; escalate persistent failures to Alec. Fulfillment failures include `Retry-After: 60`. |

Retry network failures, timeouts, HTTP 429, and 5xx with exponential backoff and jitter, starting at 60 seconds. Keep the same order ID and email, but regenerate the signature. Stop on either 200 response. Avoid overlapping attempts for the same order. Escalate persistent failures after 24 hours; do not drop the order or generate a new ID. A timeout may mean a record or email already succeeded; replay is the recovery mechanism.

## Existing architecture and implementation

The active system is the Vercel Node shop, not the older Python/Airtable server. Before this change:

- `api/webhook.js` authenticated Stripe with `stripe.webhooks.constructEvent`, selected the Aletheia Stripe product and extracted customer details.
- `api/lib/sheets.js` authenticated to Google with the existing service account JWT and tracked licenses in the existing `Signups` sheet, columns A:I. Column F, `Source`, holds the Stripe checkout session ID. `findBySource` was already used by the checkout success page.
- The webhook looked up licenses by email; the generator created `AT10` keys with the existing checksum/validator. Email association lives in the sheet, not inside the key.
- Resend sent the customer license/download email and a support notification; trial conversion was recorded in the existing trial sheet.
- Email-based reuse offered partial retry protection, but lookup/write exceptions were swallowed. Transaction-level deduplication was absent in the webhook, repeat deliveries could occur, and returned Resend errors were not checked.

Both ingress routes now call `api/lib/purchase.js`. It uses the existing Sheets helpers, generator/validator, customer delivery template extracted into `api/lib/delivery.js`, support notification, and trial conversion tracking. A `Pending` row is saved before delivery; acceptance changes it to `Delivered`. Failures return retryable responses. No new sheet, columns, database, ledger, auth service, or dependencies were added.

RESOLVED records have `Source = RESOLVED:<order_id>` and `Type = Aletheia`. This combines the provider and transaction ID in the existing column and prevents collision with Stripe session IDs. Each distinct RESOLVED order owns a row and a license, even for an existing email. Stripe retains its email-based key reuse; repeat purchases also retain their own transaction row. Stripe's signature secret, endpoint, product mapping, checkout success response, activation routes and customer email content remain intact.

The generator accepts optional stable order entropy using the existing internal salt/checksum/key format. Repeated or concurrent issuance for a RESOLVED source produces the same license even if an append response is lost or two instances race. Never share the generator's internal salt; only share the RESOLVED webhook secret. Rotating the RESOLVED webhook secret does not change generated keys.

**Sheets limitation:** Google Sheets has no unique row constraint or transactional compare-and-set in this implementation. Simultaneous requests can append duplicate rows containing the same order/license; normal sequential retries do not. The first matching row is canonical. This prevents a second license for the same RESOLVED order, but does not promise exactly one sheet row under concurrency. Do not sort/delete these duplicate records during active fulfillment without review.

Customer email uses a stable Resend idempotency header derived from the source. Resend retains this protection for [24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys). Recorded completion prevents later re-sends. If Resend accepts an email but saving completion fails and the next retry occurs after that window, the customer may receive another copy of the **same** license; no replacement license is generated. Pending records and persistent failures require support follow-up.

## Deployment/configuration

1. Add **one new server environment variable**, `RESOLVED_WEBHOOK_SECRET`, to the existing Vercel project. Generate at least 32 random bytes (for example, `openssl rand -hex 32`) and store the resulting string as the secret. The route fails closed if it is absent or shorter than 32 characters. Share it privately with RESOLVED's server developer; never share `ACTIVATION_SECRET`, Stripe credentials, Google credentials, Resend credentials, or the internal license salt.
2. Existing `GOOGLE_SERVICE_ACCOUNT_KEY` and `RESEND_API_KEY` continue to be used. Existing Stripe and activation configuration remains required and unchanged. No schema migration or new Google permissions are required.
3. Deploy this `01_shop` directory to the existing `aletheia-shop` project. `vercel.json` now maps `/webhooks/resolved/order` to `/api/resolved-order`. The direct API path also uses the same authentication.
4. Test a signed order using a controlled real inbox, then retry the same order and check the existing sheet/email. Live testing will create a real license and send a real email. Local automated tests use mocks and have not done this.
5. Notify Will once deployed and the shared secret is configured. For staging, use a separate secret and isolated test Sheets/Resend fixtures; never send test fulfillment requests to production unintentionally.

Validation: `npm test` covers raw-body signatures/tampering/expiry, validation, duplicate/conflicting orders, overlapping requests, saved-key recovery after Sheets/email failures, existing license statuses, installed Resend SDK headers/error returns, and the existing Stripe route. All 34 local tests pass. Live checks also confirmed HTTP 200 success, Gmail receipt, HTTP 200 already_processed on replay, and HTTP 409 for a changed recipient. The labeled test order is INTEGRATION-TEST-20260913-ALEC-01. RESOLVED must still connect and test its checkout.
