import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runVerificationSuite } from '../tests/verificationSuite';
import { handlePayUSignRequest, verifyPayUCallbackHash } from '../../api/payu-sign';
import crypto from 'node:crypto';

describe('DukaanOS Full Verification Suite', () => {
  const results = runVerificationSuite();
  for (const r of results) {
    it(`[${r.category}] ${r.name}`, () => {
      assert.equal(r.passed, true, r.detail);
    });
  }

  it('[Security] Server PayU signing rejects missing credentials safely with sandbox preview mode', () => {
    const prevKey = process.env.PAYU_MERCHANT_KEY;
    const prevSalt = process.env.PAYU_MERCHANT_SALT;
    delete process.env.PAYU_MERCHANT_KEY;
    delete process.env.PAYU_MERCHANT_SALT;

    const resp = handlePayUSignRequest({
      txnid: 'DKTEST1234',
      amount: '500.00',
      productinfo: 'Store Payment',
      firstname: 'Rajesh',
      email: 'rajesh@example.in',
      phone: '9810234511',
      vpa: 'success@upi',
      surl: 'http://localhost:3000/?payu=success',
      furl: 'http://localhost:3000/?payu=failure',
    });

    assert.equal(resp.status, 200);
    assert.equal(resp.body.configured, false);
    assert.equal(resp.body.mode, 'PAYU_SANDBOX_PREVIEW');

    if (prevKey) process.env.PAYU_MERCHANT_KEY = prevKey;
    if (prevSalt) process.env.PAYU_MERCHANT_SALT = prevSalt;
  });

  it('[Security] Server PayU SHA-512 hash & timing-safe callback verification', () => {
    process.env.PAYU_MERCHANT_KEY = 'gtKFFx';
    process.env.PAYU_MERCHANT_SALT = 'eCwWELxi';

    const resp = handlePayUSignRequest({
      txnid: 'DKTEST999',
      amount: '1250.00',
      productinfo: 'Grocery Credit',
      firstname: 'Rajesh',
      email: 'rajesh@example.in',
      phone: '9810234511',
      vpa: 'success@upi',
      surl: 'http://localhost:3000/?payu=success',
      furl: 'http://localhost:3000/?payu=failure',
    });

    assert.equal(resp.status, 200);
    assert.equal(resp.body.configured, true);
    assert.equal(resp.body.mode, 'PAYU_LIVE_SIGNED');
    assert.equal(typeof resp.body.hash, 'string');
    assert.equal(resp.body.hash!.length, 128);

    const reverseStr = 'eCwWELxi|success|||||||||||rajesh@example.in|Rajesh|Grocery Credit|1250.00|DKTEST999|gtKFFx';
    const expectedReverseHash = crypto.createHash('sha512').update(reverseStr).digest('hex');

    assert.equal(
      verifyPayUCallbackHash(
        {
          status: 'success',
          txnid: 'DKTEST999',
          amount: '1250.00',
          productinfo: 'Grocery Credit',
          firstname: 'Rajesh',
          email: 'rajesh@example.in',
          key: 'gtKFFx',
          hash: expectedReverseHash,
        },
        'eCwWELxi'
      ),
      true
    );

    assert.equal(
      verifyPayUCallbackHash(
        {
          status: 'success',
          txnid: 'DKTEST999',
          amount: '1250.00',
          productinfo: 'Grocery Credit',
          firstname: 'Rajesh',
          email: 'rajesh@example.in',
          key: 'gtKFFx',
          hash: '0'.repeat(128),
        },
        'eCwWELxi'
      ),
      false
    );

    delete process.env.PAYU_MERCHANT_KEY;
    delete process.env.PAYU_MERCHANT_SALT;
  });
});
