const Stripe = require('stripe');
const { fulfillPurchase } = require('./lib/purchase');

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const secret = process.env.RESOLVED_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) {
    return res.status(503).json({ error: 'integration_not_configured' });
  }
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return res.status(415).json({ error: 'application_json_required' });
  }
  let payload;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > 8192) return res.status(413).json({ error: 'payload_too_large' });
      chunks.push(bytes);
    }
    payload = Buffer.concat(chunks);
  } catch (_) {
    return res.status(400).json({ error: 'invalid_request_body' });
  }
  // Same timestamped HMAC verifier as Stripe; dedicated credential, no API access.
  const signature = req.headers['resolved-signature'];
  try {
    const timestamp = /(?:^|,)t=(\d+)(?:,|$)/.exec(signature || '');
    if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp[1])) > 300) throw new Error();
    Stripe.webhooks.signature.verifyHeader(payload, signature, secret, 300);
  } catch (_) {
    return res.status(401).json({ error: 'invalid_signature' });
  }
  let data;
  try { data = JSON.parse(payload.toString('utf8')); } catch (_) {
    return res.status(400).json({ error: 'invalid_json' });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return res.status(400).json({ error: 'invalid_payload' });
  }
  if (data.event_type !== undefined && data.event_type !== 'order.fulfilled') {
    return res.status(400).json({ error: 'unsupported_event_type' });
  }
  if (typeof data.email !== 'string' || data.email.length > 254 ||
      !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(data.email.trim())) {
    return res.status(400).json({ error: 'invalid_email' });
  }
  if (typeof data.order_id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(data.order_id)) {
    return res.status(400).json({ error: 'invalid_order_id' });
  }
  try {
    const result = await fulfillPurchase({
      email: data.email, source: `RESOLVED:${data.order_id}`, provider: 'RESOLVED',
      product: { name: 'Aletheia', productCode: 'AT' }
    });
    return res.status(200).json({ ...result, order_id: data.order_id });
  } catch (err) {
    console.error('RESOLVED fulfillment failed:', err.code || 'fulfillment_failed');
    if (!err.status || err.status >= 500) res.setHeader('Retry-After', '60');
    return res.status(err.status || 503).json({ error: err.code || 'fulfillment_failed' });
  }
}
