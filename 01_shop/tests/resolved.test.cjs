const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { Readable } = require('node:stream');
const Stripe = require('stripe');
const keygen = require('../api/lib/keygen');
const { COLS } = require('../api/lib/sheets');

function load(file, mocks = {}, env = process.env) {
  const filename = path.resolve(__dirname, '..', file);
  let src = fs.readFileSync(filename, 'utf8')
    .replace('export const config =', 'const config =')
    .replace('export default async function handler', 'module.exports = async function handler');
  const module = { exports: {} };
  vm.runInNewContext(src, {
    module, exports: module.exports, Buffer, Headers, console,
    process: { env }, require: name => mocks[name] || createRequire(filename)(name)
  }, { filename });
  return module.exports;
}
function fixture() {
  const rows = [];
  let sends = 0, appends = 0, failRead = false, failWrite = false, failSend = false, failUpdate = false, ambiguousAppend = false;
  const sheets = {
    COLS, ensureHeaders: async () => {}, markTrialConverted: async () => {},
    findBySource: async source => {
      if (failRead) throw Error('read failed');
      const i = rows.findIndex(row => row[COLS.SOURCE] === source);
      return i < 0 ? null : { rowIndex: i + 2, row: [...rows[i]] };
    },
    findByEmail: async email => {
      const i = rows.findIndex(row => row[COLS.EMAIL] === email);
      return i < 0 ? null : { rowIndex: i + 2, row: [...rows[i]] };
    },
    appendRow: async d => {
      if (failWrite) throw Error('write failed');
      appends++;
      rows.push([d.email, d.name, d.licenseKey, d.product, '', d.source, '', d.status, '']);
      if (ambiguousAppend) throw Error('timeout');
    },
    updateRow: async (i, updates) => {
      if (failUpdate) throw Error('update failed');
      Object.assign(rows[i - 2], updates);
    }
  };
  const deliveredKeys = [];
  const fulfillPurchase = load('api/lib/purchase.js', {
    './sheets': sheets,
    './delivery': { sendLicenseEmail: async (email, key) => {
      sends++;
      if (failSend) throw Error('email failed');
      deliveredKeys.push(key);
    } },
    resend: { Resend: class { emails = { send: async () => ({ data: { id: 'admin' } }) }; } }
  }).fulfillPurchase;
  return { rows, sheets, fulfillPurchase, deliveredKeys,
    get sends() { return sends; }, get appends() { return appends; },
    ambiguousAppend: () => { ambiguousAppend = true; },
    failRead: () => { failRead = true; }, failWrite: () => { failWrite = true; },
    failSend: v => { failSend = v; }, failUpdate: v => { failUpdate = v; }
  };
}
const purchase = { email: 'Customer@example.com', source: 'RESOLVED:R-123', provider: 'RESOLVED', product: { name: 'Aletheia', productCode: 'AT' } };

test('stable order keys retain the existing validator and random callers', () => {
  const a = keygen.generateLicenseKey('AT', purchase.source);
  assert.equal(a, keygen.generateLicenseKey('AT', purchase.source));
  assert.notEqual(a, keygen.generateLicenseKey('AT', 'RESOLVED:other'));
  assert.equal(keygen.validateKey(a).valid, true);
  assert.equal(keygen.validateKey(keygen.generateLicenseKey('AT')).valid, true);
});
test('new order writes source/email/key, delivers, and sequential retries do nothing', async () => {
  const f = fixture();
  assert.equal((await f.fulfillPurchase(purchase)).status, 'success');
  assert.equal(f.rows[0][COLS.SOURCE], purchase.source);
  assert.equal(f.rows[0][COLS.EMAIL], 'customer@example.com');
  assert.equal(f.rows[0][COLS.STATUS], 'Delivered');
  assert.equal((await f.fulfillPurchase(purchase)).status, 'already_processed');
  assert.equal(f.appends, 1); assert.equal(f.sends, 1);
});
test('same order with another email conflicts without delivering', async () => {
  const f = fixture(); await f.fulfillPurchase(purchase);
  await assert.rejects(f.fulfillPurchase({ ...purchase, email: 'other@example.com' }), { code: 'order_email_conflict' });
  assert.equal(f.sends, 1);
});
for (const failure of ['failRead', 'failWrite']) test(`${failure} cannot deliver an untracked key`, async () => {
  const f = fixture(); f[failure]();
  await assert.rejects(f.fulfillPurchase(purchase)); assert.equal(f.sends, 0);
});
test('email failure keeps the saved key for retry', async () => {
  const f = fixture(); f.failSend(true);
  await assert.rejects(f.fulfillPurchase(purchase), { code: 'delivery_failed' });
  const key = f.rows[0][COLS.LICENSE_KEY];
  assert.equal(f.rows[0][COLS.STATUS], 'Pending');
  f.failSend(false); await f.fulfillPurchase(purchase);
  assert.equal(f.appends, 1); assert.equal(f.deliveredKeys[0], key);
});
test('ambiguous append success followed by timeout reuses recorded license', async () => {
  const f = fixture(); f.ambiguousAppend();
  await assert.rejects(f.fulfillPurchase(purchase));
  assert.equal(f.sends, 0);
  await f.fulfillPurchase(purchase); assert.equal(f.appends, 1);
});
test('status update failure retries same key without another record', async () => {
  const f = fixture(); f.failUpdate(true);
  await assert.rejects(f.fulfillPurchase(purchase));
  f.failUpdate(false); await f.fulfillPurchase(purchase);
  assert.equal(f.appends, 1); assert.equal(new Set(f.deliveredKeys).size, 1);
});
test('concurrent requests, including separate instances, cannot issue different licenses', async () => {
  const f = fixture();
  await Promise.all(Array.from({ length: 8 }, () => f.fulfillPurchase(purchase)));
  assert.equal(new Set(f.rows.map(r => r[COLS.LICENSE_KEY])).size, 1);
  assert.equal(new Set(f.deliveredKeys).size, 1);
  const other = fixture(); await other.fulfillPurchase(purchase);
  assert.equal(other.rows[0][COLS.LICENSE_KEY], f.rows[0][COLS.LICENSE_KEY]);
});
for (const status of ['Activated', 'Revoked', 'Deactivated']) test(`retry preserves ${status}`, async () => {
  const f = fixture(); await f.fulfillPurchase(purchase);
  f.rows[0][COLS.STATUS] = status;
  assert.equal((await f.fulfillPurchase(purchase)).status, 'already_processed');
  assert.equal(f.rows[0][COLS.STATUS], status); assert.equal(f.sends, 1);
});
test('Stripe repeat customer retains their existing key and records new transaction', async () => {
  const f = fixture(); await f.fulfillPurchase(purchase);
  await f.fulfillPurchase({ ...purchase, provider: 'Stripe', source: 'cs_paid' });
  assert.equal(f.rows[0][COLS.LICENSE_KEY], f.rows[1][COLS.LICENSE_KEY]);
  assert.equal(f.rows[1][COLS.SOURCE], 'cs_paid');
});

const secret = 'test-resolved-secret-with-at-least-32-characters';
async function request(body = { email: 'customer@example.com', order_id: 'R-123', event_type: 'order.fulfilled' }, options = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  let calls = 0;
  const handler = load('api/resolved-order.js', {
    './lib/purchase': { fulfillPurchase: async data => {
      calls++; assert.equal(data.source, 'RESOLVED:R-123');
      if (options.error) throw options.error;
      return { status: options.duplicate ? 'already_processed' : 'success' };
    } }
  }, { RESOLVED_WEBHOOK_SECRET: options.disabled ? '' : secret });
  const req = Readable.from([Buffer.from(raw)]);
  req.method = options.method || 'POST';
  req.headers = { 'content-type': options.contentType || 'application/json',
    'resolved-signature': options.signature === undefined ? Stripe.webhooks.generateTestHeaderString({ payload: raw, secret, timestamp: options.timestamp }) : options.signature };
  const res = { status(code) { this.code = code; return this; }, setHeader() {}, json(data) { this.body = data; return this; } };
  await handler(req, res); return { ...res, calls };
}
test('authentic raw JSON reaches shared fulfillment without exposing license', async () => {
  const r = await request(); assert.equal(r.code, 200); assert.equal(r.body.status, 'success');
  assert.deepEqual(Object.keys(r.body).sort(), ['order_id', 'status']); assert.equal(r.calls, 1);
});
test('event_type is optional and retries return already_processed', async () => {
  const r = await request({ email: 'customer@example.com', order_id: 'R-123' }, { duplicate: true });
  assert.equal(r.body.status, 'already_processed');
});
for (const [name, opts] of Object.entries({ missing: { signature: '' }, wrong: { signature: 't=1,v1=bad' }, stale: { timestamp: Math.floor(Date.now()/1000)-301 }, future: { timestamp: Math.floor(Date.now()/1000)+301 } })) {
  test(`${name} signature rejected before fulfillment`, async () => {
    const r = await request(undefined, opts); assert.equal(r.code, 401); assert.equal(r.calls, 0);
  });
}
for (const [name, body, code] of [
  ['malformed JSON', '{', 400], ['array', [], 400], ['null', null, 400],
  ['unsupported event', { email: 'a@example.com', order_id: 'R-123', event_type: 'order.cancelled' }, 400],
  ['invalid email', { email: 'bad\r\n@example.com', order_id: 'R-123' }, 400],
  ['numeric ID', { email: 'a@example.com', order_id: 123 }, 400],
  ['missing ID', { email: 'a@example.com' }, 400], ['oversized', 'x'.repeat(8193), 413]
]) test(name, async () => { const r = await request(body); assert.equal(r.code, code); assert.equal(r.calls, 0); });
test('configuration/method/content-type failures', async () => {
  assert.equal((await request(undefined, { disabled: true })).code, 503);
  assert.equal((await request(undefined, { method: 'GET' })).code, 405);
  assert.equal((await request(undefined, { contentType: 'text/plain' })).code, 415);
});
test('upstream errors are sanitized and conflicts retain 409', async () => {
  const r = await request(undefined, { error: Error('private credentials') });
  assert.equal(r.code, 503); assert.equal(r.body.error, 'fulfillment_failed');
  assert.equal((await request(undefined, { error: Object.assign(Error(), { code: 'order_email_conflict', status: 409 }) })).code, 409);
});
test('delivery sends idempotency header through installed Resend SDK; handles returned errors', async () => {
  const oldFetch = global.fetch; const oldKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 're_test';
  try {
    const { sendLicenseEmail } = require('../api/lib/delivery');
    global.fetch = async (url, opts) => {
      assert.equal(url, 'https://api.resend.com/emails');
      assert.equal(opts.headers.get('Idempotency-Key'), 'license/test');
      assert.equal(opts.headers.get('Authorization'), 'Bearer re_test');
      assert.equal(JSON.parse(opts.body).to, 'customer@example.com');
      return { ok: true, json: async () => ({ id: 'email-1' }) };
    };
    await sendLicenseEmail('customer@example.com', keygen.generateLicenseKey('AT'), 'license/test');
    global.fetch = async () => ({ ok: false, json: async () => ({ name: 'validation_error', message: 'failed', statusCode: 422 }) });
    await assert.rejects(sendLicenseEmail('customer@example.com', 'key', 'license/test'));
  } finally { global.fetch = oldFetch; if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey; }
});
test('existing Stripe signature, product lookup and success response still work', async () => {
  const stripeSecret = 'stripe-signing-secret';
  let calls = 0;
  class FakeStripe {
    webhooks = Stripe.webhooks;
    checkout = { sessions: { listLineItems: async () => ({ data: [{ price: { product: 'prod_U1o4n9sa3udqOi' } }] }) } };
  }
  const handler = load('api/webhook.js', { stripe: FakeStripe, './lib/purchase': { fulfillPurchase: async p => {
    calls++; assert.equal(p.source, 'cs_paid'); assert.equal(p.product.productCode, 'AT');
  } } }, { STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: stripeSecret });
  const raw = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_paid', customer_details: { email: 'customer@example.com' } } } });
  const req = Readable.from([Buffer.from(raw)]); req.method = 'POST';
  req.headers = { 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload: raw, secret: stripeSecret }) };
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await handler(req, res); assert.equal(res.code, 200); assert.equal(res.body.received, true); assert.equal(calls, 1);
});
test('tampering with a signed payload is rejected', async () => {
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: '{}', secret });
  const r = await request(undefined, { signature });
  assert.equal(r.code, 401); assert.equal(r.calls, 0);
});
test('a damaged Pending record cannot cause an unrecorded replacement key', async () => {
  const f = fixture(); f.failSend(true); await assert.rejects(f.fulfillPurchase(purchase));
  f.rows[0][COLS.LICENSE_KEY] = '';
  f.failSend(false);
  await assert.rejects(f.fulfillPurchase(purchase), { code: 'license_record_invalid' });
  assert.equal(f.sends, 1); assert.equal(f.appends, 1);
});
test('different RESOLVED orders for one email retain independent transaction references', async () => {
  const f = fixture(); await f.fulfillPurchase(purchase);
  await f.fulfillPurchase({ ...purchase, source: 'RESOLVED:R-124' });
  assert.equal(f.rows.length, 2);
  assert.notEqual(f.rows[0][COLS.SOURCE], f.rows[1][COLS.SOURCE]);
  assert.equal((await f.fulfillPurchase(purchase)).status, 'already_processed');
});
