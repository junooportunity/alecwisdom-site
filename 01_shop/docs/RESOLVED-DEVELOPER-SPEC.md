# Aletheia: RESOLVED webhook integration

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

