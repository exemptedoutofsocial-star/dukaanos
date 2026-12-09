import QRCode from 'qrcode';
import { sanitizeText } from '../utils/security';

export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export function isValidUpiVpa(vpa: string): boolean {
  return UPI_VPA_REGEX.test(vpa.trim());
}

export function generateUpiTxnRef(prefix = 'DKOS'): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}${stamp}${rand}`;
}

export interface UpiPaymentLinkParams {
  merchantVpa: string;
  merchantName: string;
  amount: number;
  note: string;
  txnRef?: string;
}

/**
 * Generates an NPCI-compliant UPI payment deep-link URI.
 */
export function buildNpciUpiUri(params: UpiPaymentLinkParams): {
  uri: string;
  txnRef: string;
} {
  const vpa = params.merchantVpa.trim();
  if (!isValidUpiVpa(vpa)) {
    throw new Error('Invalid Merchant UPI VPA format. Expected format: name@bankhandle');
  }
  const amount = Math.round(params.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    throw new Error('UPI amount must be between ₹1 and ₹1,00,000.');
  }

  const txnRef = params.txnRef || generateUpiTxnRef();
  const safeName = sanitizeText(params.merchantName, 50) || 'Merchant';
  const safeNote = sanitizeText(params.note, 60) || 'Store Payment';

  const query = new URLSearchParams({
    pa: vpa,
    pn: safeName,
    tr: txnRef,
    tn: safeNote,
    am: amount.toFixed(2),
    cu: 'INR',
  });

  return {
    uri: `upi://pay?${query.toString()}`,
    txnRef,
  };
}

/**
 * Renders a crisp, scannable QR code PNG data URL purely client-side via qrcode.
 */
export async function generateUpiQrDataUrl(upiUri: string, width = 240): Promise<string> {
  return QRCode.toDataURL(upiUri, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1C1917',
      light: '#FFFFFF',
    },
  });
}
