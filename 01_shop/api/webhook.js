const Stripe = require('stripe');
const { fulfillPurchase } = require('./lib/purchase');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Product ID to config mapping
// IMPORTANT: Replace 'REPLACE_WITH_STRIPE_PRODUCT_ID' with the actual Stripe product ID
// after creating the Aletheia product in the Stripe Dashboard.
const PRODUCTS = {
  'prod_U1o4n9sa3udqOi': {
    name: 'Aletheia',
    productCode: 'AT',
  },
};

export const config = {
  api: {
    bodyParser: false,
  },
};

async function buffer(readable) {
  const chunks = [];
  for await (const chunk of readable) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const buf = await buffer(req);
  const sig = req.headers['stripe-signature'];

  let event;

  try {
    event = stripe.webhooks.constructEvent(
      buf,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;

    const customerEmail = session.customer_details?.email;
    const customerName = session.customer_details?.name;

    if (!customerEmail) {
      console.error('No customer email found');
      return res.status(400).json({ error: 'No customer email' });
    }

    const lineItems = await stripe.checkout.sessions.listLineItems(session.id);

    for (const item of lineItems.data) {
      const productId = item.price?.product;
      const product = PRODUCTS[productId];

      if (!product) {
        console.error('Unknown product:', productId);
        continue;
      }

      try {
        await fulfillPurchase({
          email: customerEmail,
          name: customerName || '',
          product,
          source: session.id,
          provider: 'Stripe'
        });
      } catch (err) {
        console.error('Purchase fulfillment failed:', err.code || 'fulfillment_failed');
        return res.status(err.status || 503).json({ error: err.code || 'fulfillment_failed' });
      }
    }
  }

  res.status(200).json({ received: true });
}
