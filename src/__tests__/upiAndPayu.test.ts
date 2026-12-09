import { describe, expect, it } from 'vitest';
import {
  evaluatePayUSandboxVpa,
  executePayUSandboxCollect,
  generatePayUTxnId,
} from '../services/payuService';
import { buildNpciUpiUri, isValidUpiVpa } from '../services/upiService';

describe('UPI URI builder, VPA validation, and PayU Sandbox flows', () => {
  it('constructs a valid NPCI upi://pay URI with encoded special characters and 2-decimal INR', () => {
    const { uri, txnRef } = buildNpciUpiUri({
      merchantVpa: 'guptagrocery@okhdfcbank',
      merchantName: 'Gupta & Sons Kirana Store',
      amount: 1250.5,
      note: 'Invoice #42 & Credit Balance',
    });

    expect(txnRef.startsWith('DKOS')).toBe(true);
    expect(uri.startsWith('upi://pay?')).toBe(true);
    expect(uri).toContain('pa=guptagrocery%40okhdfcbank');
    expect(uri).toContain('am=1250.50');
    expect(uri).toContain('cu=INR');
    expect(uri).toContain('pn=Gupta+%26+Sons+Kirana+Store');
  });

  it('enforces strict UPI VPA regex and amount bounds', () => {
    expect(isValidUpiVpa('guptagrocery@okhdfcbank')).toBe(true);
    expect(isValidUpiVpa('success@upi')).toBe(true);
    expect(isValidUpiVpa('invalid-vpa')).toBe(false);
    expect(isValidUpiVpa('bad@1234')).toBe(false);
    expect(isValidUpiVpa('has space@okaxis')).toBe(false);

    expect(() =>
      buildNpciUpiUri({
        merchantVpa: 'not-a-vpa',
        merchantName: 'Test Store',
        amount: 200,
        note: 'Test',
      })
    ).toThrow(/Invalid Merchant UPI VPA/i);

    expect(() =>
      buildNpciUpiUri({
        merchantVpa: 'store@okaxis',
        merchantName: 'Test Store',
        amount: 0,
        note: 'Test',
      })
    ).toThrow(/between/i);

    expect(() =>
      buildNpciUpiUri({
        merchantVpa: 'store@okaxis',
        merchantName: 'Test Store',
        amount: 250000,
        note: 'Test',
      })
    ).toThrow(/between/i);
  });

  it('generates unique PayU transaction IDs even under rapid burst calls', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generatePayUTxnId()));
    expect(ids.size).toBe(100);
    for (const id of ids) {
      expect(id.startsWith('DKPAYU')).toBe(true);
    }
  });

  it('routes PayU sandbox test VPAs for success@upi, failure@upi, and pending@upi', async () => {
    expect(evaluatePayUSandboxVpa('success@upi')).toBe('success');
    expect(evaluatePayUSandboxVpa('failure@upi')).toBe('failure');
    expect(evaluatePayUSandboxVpa('pending@upi')).toBe('pending');

    const [successReceipt, failureReceipt, pendingReceipt] = await Promise.all([
      executePayUSandboxCollect({
        amount: 1450,
        vpa: 'success@upi',
        customerName: 'Rajesh Sharma',
        storeName: 'Gupta Grocery Store',
        storeGstin: '08AABCG1234F1Z5',
      }),
      executePayUSandboxCollect({
        amount: 500,
        vpa: 'failure@upi',
        customerName: 'Rajesh Sharma',
        storeName: 'Gupta Grocery Store',
        storeGstin: '08AABCG1234F1Z5',
      }),
      executePayUSandboxCollect({
        amount: 750,
        vpa: 'pending@upi',
        customerName: 'Rajesh Sharma',
        storeName: 'Gupta Grocery Store',
        storeGstin: '08AABCG1234F1Z5',
      }),
    ]);

    expect(successReceipt.status).toBe('success');
    expect(successReceipt.mode).toBe('PAYU_SANDBOX_PREVIEW');
    expect(successReceipt.utr.startsWith('UTR')).toBe(true);
    expect(failureReceipt.status).toBe('failure');
    expect(pendingReceipt.status).toBe('pending');
  });
});
