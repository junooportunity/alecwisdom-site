const crypto = require('crypto');
const { Resend } = require('resend');
const { generateLicenseKey, validateKey } = require('./keygen');
const { sendLicenseEmail } = require('./delivery');
const { findBySource, findByEmail, appendRow, updateRow, ensureHeaders, markTrialConverted, COLS } = require('./sheets');

function purchaseError(code, status = 503) {
  return Object.assign(new Error(code), { code, status });
}

// Single fulfillment path for authenticated purchase adapters. Source is the ledger ID.
async function fulfillPurchase({ email, name = '', product, source, provider }) {
  email = email.trim().toLowerCase();
  await ensureHeaders();
  let found = await findBySource(source); // Fail closed if Sheets cannot be read.
  if (found && String(found.row[COLS.EMAIL]).trim().toLowerCase() !== email) {
    throw purchaseError('order_email_conflict', 409);
  }
  if (found && (!found.row[COLS.LICENSE_KEY] || !validateKey(found.row[COLS.LICENSE_KEY]).valid)) {
    throw purchaseError('license_record_invalid');
  }
  if (found && !['Pending', 'EmailFailed'].includes(found.row[COLS.STATUS])) {
    return { status: 'already_processed' }; // Includes activated/revoked licenses: never reissue.
  }

  let licenseKey = found?.row[COLS.LICENSE_KEY];
  let existingCustomer = false;
  // Retain Stripe's existing email-based license reuse for repeat customers.
  // RESOLVED orders own their row so each order ID remains permanently discoverable.
  if (!found && provider === 'Stripe') {
    const existing = await findByEmail(email);
    licenseKey = existing?.row[COLS.LICENSE_KEY];
    existingCustomer = Boolean(licenseKey);
  }
  if (!licenseKey) licenseKey = generateLicenseKey(product.productCode, source);
  if (!validateKey(licenseKey).valid) throw purchaseError('license_record_invalid');

  if (!found) {
    await appendRow({ email, name, product: product.name, licenseKey, source, status: 'Pending' });
    // Re-read after append (including an overlapping request) and use the persisted record.
    found = await findBySource(source);
    if (!found) throw purchaseError('purchase_record_unavailable');
    if (String(found.row[COLS.EMAIL]).trim().toLowerCase() !== email) {
      throw purchaseError('order_email_conflict', 409);
    }
    licenseKey = found.row[COLS.LICENSE_KEY];
    if (!licenseKey || !validateKey(licenseKey).valid) throw purchaseError('license_record_invalid');
    if (!['Pending', 'EmailFailed'].includes(found.row[COLS.STATUS])) {
      return { status: 'already_processed' };
    }
  }

  const deliveryId = 'license/' + crypto.createHash('sha256').update(source).digest('hex');
  try {
    await sendLicenseEmail(email, licenseKey, deliveryId);
  } catch (err) {
    // Leave Pending rather than overwriting a concurrent delivery/activation status.
    await notifyAdmin({ email, name, licenseKey, source, provider, failed: true });
    throw purchaseError('delivery_failed');
  }
  // Do not erase an activation or revocation that happened during email delivery.
  const latest = await findBySource(source);
  if (!latest) throw purchaseError('purchase_record_unavailable');
  if (['Pending', 'EmailFailed'].includes(latest.row[COLS.STATUS])) {
    await updateRow(latest.rowIndex, { [COLS.STATUS]: 'Delivered' });
  }
  await notifyAdmin({ email, name, licenseKey, source, provider, existingCustomer });
  try { await markTrialConverted(email); } catch (_) {
    console.error('Trial conversion tracking failed');
  }
  return { status: 'success' };
}

async function notifyAdmin({ email, name, licenseKey, source, provider, failed, existingCustomer }) {
  try {
    const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: 'Aletheia Licenses <delivery@monosprosmonon.com>',
      to: 'support@monosprosmonon.com',
      subject: `${failed ? 'DELIVERY EMAIL FAILED' : 'License Delivered'}: ${email}`,
      text: [
        `Customer: ${name || 'N/A'} (${email})`, `License Key: ${licenseKey}`,
        'Product: Aletheia', `Provider: ${provider}`, `Order: ${source}`,
        `Existing Customer: ${existingCustomer ? 'Yes' : 'No'}`,
        failed ? 'Delivery failed. The saved key will be reused on retry.' : 'Delivery accepted by Resend.'
      ].join('\n')
    });
    if (result.error) console.error('Admin notification failed');
  } catch (_) { console.error('Admin notification failed'); }
}

module.exports = { fulfillPurchase };
