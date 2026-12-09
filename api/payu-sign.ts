/**
 * Reference Serverless Handler for PayU India SHA-512 Payment Signing & Callback Verification.
 *
 * SECURITY ARCHITECTURE:
 * - PAYU_MERCHANT_KEY and PAYU_MERCHANT_SALT are read strictly from server environment variables.
 * - Never expose PAYU_MERCHANT_SALT to client-side bundles or VITE_* variables.
 *
 * Request Hash Formula (PayU v2):
 *   sha512(key|txnid|amount|productinfo|firstname|email|||||||||||salt)
 *
 * Callback / Webhook Verification Formula (Reverse Hash):
 *   sha512(salt|status|||||||||||email|firstname|productinfo|amount|txnid|key)
 */
import crypto from 'crypto';

export interface PayUSignPayload {
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  vpa: string;
  surl: string;
  furl: string;
}

export function computePayURequestHash(
  payload: PayUSignPayload,
  merchantKey: string,
  merchantSalt: string
): string {
  const hashString = [
    merchantKey,
    payload.txnid,
    payload.amount,
    payload.productinfo,
    payload.firstname,
    payload.email,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    merchantSalt,
  ].join('|');

  return crypto.createHash('sha512').update(hashString).digest('hex');
}

export function verifyPayUCallbackHash(
  callback: {
    status: string;
    email: string;
    firstname: string;
    productinfo: string;
    amount: string;
    txnid: string;
    key: string;
    hash: string;
  },
  merchantSalt: string
): boolean {
  const reverseString = [
    merchantSalt,
    callback.status,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    callback.email,
    callback.firstname,
    callback.productinfo,
    callback.amount,
    callback.txnid,
    callback.key,
  ].join('|');

  const expected = crypto.createHash('sha512').update(reverseString).digest('hex');
  if (expected.length !== callback.hash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(callback.hash));
}

/**
 * Standard serverless request handler (Vercel / Cloudflare / Express compatible).
 */
export function handlePayUSignRequest(body: Partial<PayUSignPayload>) {
  const merchantKey = process.env.PAYU_MERCHANT_KEY || '';
  const merchantSalt = process.env.PAYU_MERCHANT_SALT || '';

  if (!merchantKey || !merchantSalt) {
    return {
      status: 200,
      body: {
        configured: false,
        mode: 'PAYU_SANDBOX_PREVIEW' as const,
        message:
          'PAYU_MERCHANT_KEY / PAYU_MERCHANT_SALT not set in server environment. Running Sandbox Preview Mode.',
      },
    };
  }

  const txnid = String(body.txnid || '').trim();
  const amount = String(body.amount || '').trim();
  const productinfo = String(body.productinfo || 'Store Payment').trim().slice(0, 100);
  const firstname = String(body.firstname || 'Customer').trim().slice(0, 60);
  const email = String(body.email || 'customer@example.com').trim().slice(0, 80);
  const phone = String(body.phone || '9999999999').replace(/\D/g, '').slice(0, 10);
  const vpa = String(body.vpa || '').trim();
  const surl = String(body.surl || '').trim();
  const furl = String(body.furl || '').trim();

  const amountNum = Number(amount);
  if (!txnid || !Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 100000) {
    return {
      status: 400,
      body: { configured: true, error: 'Invalid PayU txnid or amount.' },
    };
  }

  const payload: PayUSignPayload = {
    txnid,
    amount: amountNum.toFixed(2),
    productinfo,
    firstname,
    email,
    phone,
    vpa,
    surl,
    furl,
  };

  const hash = computePayURequestHash(payload, merchantKey, merchantSalt);

  return {
    status: 200,
    body: {
      configured: true,
      mode: 'PAYU_LIVE_SIGNED' as const,
      actionUrl: 'https://test.payu.in/_payment',
      key: merchantKey,
      hash,
      fields: {
        key: merchantKey,
        txnid: payload.txnid,
        amount: payload.amount,
        productinfo: payload.productinfo,
        firstname: payload.firstname,
        email: payload.email,
        phone: payload.phone,
        surl: payload.surl,
        furl: payload.furl,
        pg: 'UPI',
        bankcode: 'UPI',
        vpa: payload.vpa,
        hash,
      },
    },
  };
}
