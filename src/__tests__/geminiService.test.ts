import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialStores } from '../data/demoStores';
import {
  clearGeminiSessionCache,
  draftCustomerSupportReply,
  parseVoiceLedger,
  scanSupplierBill,
} from '../services/geminiService';

describe('geminiService mocked API tests, error recovery & session caching', () => {
  const store = createInitialStores()[0];
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearGeminiSessionCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('extracts and validates structured supplier bill OCR responses cleanly', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          supplierName: 'Shree Balaji Wholesale',
          supplierGstin: '08AAACS9912E1Z2',
          billDate: '2026-12-09',
          invoiceNumber: 'INV-501',
          grandTotal: 2520,
          notes: 'Paid via NEFT',
          lineItems: [
            {
              id: 'b1',
              name: 'Aashirvaad Whole Wheat Flour 5kg',
              qty: 10,
              unit: 'pkt',
              costPrice: 240,
              suggestedSellingPrice: 275,
              gstPercent: 5,
              confidence: 'high',
            },
          ],
        },
        trace: {
          id: 'tr_1',
          timestamp: new Date().toISOString(),
          feature: 'Vision Bill OCR',
          model: 'gemini-3-flash-preview',
          latencyMs: 320,
          inputSummary: 'Sample bill',
          promptStrategy: 'Structured OCR',
          rawJsonOutput: {},
        },
      }),
    });

    const result = await scanSupplierBill({
      imageBase64: 'ZmFrZS1pbWFnZS1kYXRh',
      mimeType: 'image/jpeg',
      store,
      lang: 'en',
      compressionSummary: 'Compressed 1.2 MB -> 180 KB (85% saved)',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.data.supplierName).toBe('Shree Balaji Wholesale');
    expect(result.data.lineItems).toHaveLength(1);
    expect(result.trace.compressionSummary).toContain('85% saved');
  });

  it('rejects malformed structured JSON payloads from the API safely', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          supplierName: 'Broken Bill',
          lineItems: [],
        },
        trace: {
          id: 'tr_bad',
          timestamp: new Date().toISOString(),
          feature: 'Vision Bill OCR',
          model: 'gemini-3-flash-preview',
          latencyMs: 110,
          inputSummary: 'Malformed',
          promptStrategy: 'Structured OCR',
          rawJsonOutput: {},
        },
      }),
    });

    await expect(
      scanSupplierBill({
        imageBase64: 'ZmFrZQ==',
        mimeType: 'image/jpeg',
        store,
        lang: 'en',
      })
    ).rejects.toThrow();
  });

  it('handles HTTP 429 rate-limit and network failures gracefully with clean messages', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Rate limit exceeded. Please retry shortly.' }),
    });

    await expect(
      parseVoiceLedger({
        utterance: 'Sold 2 packets of milk for 120 cash',
        store,
        lang: 'en',
      })
    ).rejects.toThrow(/Rate limit exceeded/i);

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      parseVoiceLedger({
        utterance: 'Sold 2 packets of milk for 120 cash',
        store,
        lang: 'en',
      })
    ).rejects.toThrow(/Failed to fetch/i);
  });

  it('serves repeat identical customer-support queries from the in-session cache without refetching', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          replyMessage: 'Yes, Aashirvaad 5kg flour is in stock at ₹265. Pay via guptagrocery@okhdfcbank.',
          stockStatusSummary: '1 item in stock · ₹265',
          matchedItems: ['Aashirvaad Whole Wheat Flour 5kg'],
          suggestedFollowUp: 'Confirm delivery time',
        },
        trace: {
          id: 'tr_sup_1',
          timestamp: new Date().toISOString(),
          feature: 'AI Customer Support Auto-Responder',
          model: 'gemini-3-flash-preview',
          latencyMs: 280,
          inputSummary: 'Is Aashirvaad 5kg flour in stock?',
          promptStrategy: 'Inventory-grounded reply',
          rawJsonOutput: {},
        },
      }),
    });

    const first = await draftCustomerSupportReply({
      store,
      customerQuery: 'Is Aashirvaad 5kg flour in stock?',
      lang: 'en',
    });
    const second = await draftCustomerSupportReply({
      store,
      customerQuery: 'Is Aashirvaad 5kg flour in stock?',
      lang: 'en',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.trace.cached).toBeUndefined();
    expect(second.trace.cached).toBe(true);
    expect(second.data.replyMessage).toBe(first.data.replyMessage);
  });
});
