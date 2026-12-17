Sent September 13, 2026 to team@resolvedtools.com
Subject: Re: Interested in partnering with RESOLVED?
Gmail message: 1a09bd61bd766474
Credential: NOT SENT; approval pending.

Hi Will,

The endpoint is now live, and I've tested license generation, customer email delivery, and retry handling.

Please have your developer send completed, paid Aletheia orders to:

POST https://aletheia-shop.vercel.app/webhooks/resolved/order

JSON:
{"email":"customer@example.com","order_id":"RES-12345","event_type":"order.fulfilled"}

email and order_id are required. event_type is optional; if included, it must be order.fulfilled. Each order represents one Aletheia suite license. Order IDs must be unique, case-sensitive strings and must never be recycled.

Required headers:
Content-Type: application/json
Resolved-Signature: t=<unix_timestamp_seconds>,v1=<hex_signature>

The signature is HMAC-SHA256 using the dedicated signing secret over:
<timestamp>.<exact raw JSON body>

Use the lowercase hexadecimal digest for v1. The timestamp must be within five minutes of our server time. Sign and send the exact same body bytes. The attached specification includes a runnable Node.js example.

A successful request returns HTTP 200:
{"status":"success","order_id":"RES-12345"}

An already completed order returns HTTP 200:
{"status":"already_processed","order_id":"RES-12345"}

Both mean you can stop retrying. My system emails the customer's license and download links directly; no license key is returned through the API.

Retry network errors, timeouts, 429s, and 5xx responses with exponential backoff and jitter starting at 60 seconds. Keep the order ID and email unchanged, and generate a fresh timestamp/signature for each attempt. Avoid overlapping attempts for the same order. A retry cannot create a second license for that order; a delayed recovery can resend a copy of the same key.

400 means the payload needs correction; 401 means the signature or timestamp is invalid; 409 means the order ID is already associated with a different email. Contact me about persistent failures or a 409 instead of assigning a replacement order ID. Full limits and failure responses are in the attachment.

The dedicated signing credential is configured on my end; I'll send it separately. Your developer should store it in the server environment as RESOLVED_WEBHOOK_SECRET and keep it out of browser code and source control. It authenticates this order webhook only and gives no access to the licensing administration, verification, or other internal APIs.

Once your developer connects it, let's run a checkout test before making Aletheia available for purchase.

Thanks,
Alec