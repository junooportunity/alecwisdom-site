const { Resend } = require('resend');

// Shared Stripe/RESOLVED customer email; keep the existing template and links.
async function sendLicenseEmail(customerEmail, licenseKey, idempotencyKey) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const message = {
          from: 'Aletheia <delivery@monosprosmonon.com>',
          replyTo: 'support@monosprosmonon.com',
          to: customerEmail,
          subject: 'Your Aletheia License Key',
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #ffffff;">
              <h1 style="color: #0a0a0a; font-size: 24px; margin-bottom: 24px;">Thank you for your purchase</h1>

              <p style="color: #333; font-size: 16px; line-height: 1.6;">
                Your <strong>Aletheia</strong> license is ready. One key unlocks all four plugins.
              </p>

              <div style="background: #f5f5f5; border-radius: 8px; padding: 24px; margin: 24px 0; text-align: center;">
                <p style="color: #666; font-size: 14px; margin: 0 0 8px 0;">Your License Key</p>
                <p style="color: #0a0a0a; font-size: 24px; font-family: monospace; font-weight: bold; margin: 0; letter-spacing: 2px;">
                  ${licenseKey}
                </p>
              </div>

              <div style="text-align: center; margin: 24px 0;">
                <a href="https://downloads.monosprosmonon.com/v1.1.1/Aletheia-Installer.pkg" style="display: inline-block; background: #0a0a0a; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 500;">
                  Download for macOS
                </a>
              </div>
              <div style="text-align: center; margin: 12px 0;">
                <a href="https://downloads.monosprosmonon.com/v1.1.1/Aletheia-Installer.exe" style="display: inline-block; background: #0a0a0a; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 500;">
                  Download for Windows
                </a>
              </div>

              <div style="background: #fafafa; border-radius: 8px; padding: 20px; margin: 24px 0;">
                <p style="color: #333; font-size: 14px; font-weight: bold; margin: 0 0 12px 0;">Getting Started</p>
                <ol style="color: #666; font-size: 14px; line-height: 1.8; margin: 0; padding-left: 20px;">
                  <li>Download the installer for your platform</li>
                  <li>Run the installer</li>
                  <li>Enter your license key when prompted</li>
                  <li>Restart DaVinci Resolve</li>
                  <li>Find Alpha, Phi, Helix, and Omega in Color page &rarr; OpenFX</li>
                </ol>
              </div>

              <p style="color: #666; font-size: 14px; margin-top: 32px;">
                Save your license key &mdash; you'll need it if you reinstall. Your key works on up to 2 machines.
              </p>

              <p style="color: #666; font-size: 14px;">
                Questions? Reply to this email.
              </p>

              <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;">

              <p style="color: #999; font-size: 12px;">
                &copy; Monos Pros Monon
              </p>
            </div>
          `
        };
  const headers = new Headers(resend.headers);
  headers.set('Idempotency-Key', idempotencyKey);
  // resend 2.x accepts fetch options, not the newer idempotencyKey option.
  const result = await resend.emails.send(message, { headers });
  if (result.error || !result.data?.id) throw new Error('License email was not accepted');
  return result.data;
}

module.exports = { sendLicenseEmail };
