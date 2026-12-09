import type {
  AiTraceEntry,
  AppLanguage,
  CreditReminderDraft,
  CustomerSupportReply,
  ExtractedBill,
  InventoryItem,
  MarginAdvisorResponse,
  ParsedVoiceResponse,
  PromoCampaignPlan,
  PromoHook,
  ReminderTone,
  StoreProfile,
} from '../types/domain';
import {
  validateCustomerSupportReply,
  validateExtractedBill,
  validateMarginAdvisorResponse,
  validateParsedVoiceResponse,
  validatePromoCampaignPlan,
} from '../utils/security';

/** Typed response wrapper combining validated AI payload with latency/model trace metadata. */
export interface GeminiResult<T> {
  data: T;
  trace: AiTraceEntry;
}

const sessionCache = new Map<string, GeminiResult<unknown>>();
const inFlightRequests = new Map<string, Promise<GeminiResult<unknown>>>();

/**
 * Clears the in-session Gemini response cache and active in-flight lock map.
 * Primarily used by automated tests and workspace reset routines.
 */
export function clearGeminiSessionCache(): void {
  sessionCache.clear();
  inFlightRequests.clear();
}

function makeCachedTrace(
  trace: AiTraceEntry,
  compressionSummary?: string
): AiTraceEntry {
  return {
    ...trace,
    id: `tr_cache_${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    latencyMs: 1,
    cached: true,
    compressionSummary: compressionSummary ?? trace.compressionSummary,
  };
}

async function withInFlightLock<T>(
  lockKey: string,
  fn: () => Promise<GeminiResult<T>>
): Promise<GeminiResult<T>> {
  const existing = inFlightRequests.get(lockKey);
  if (existing) {
    return existing as Promise<GeminiResult<T>>;
  }
  const promise = fn().finally(() => {
    inFlightRequests.delete(lockKey);
  });
  inFlightRequests.set(lockKey, promise as Promise<GeminiResult<unknown>>);
  return promise;
}

async function postJson<T>(url: string, body: unknown): Promise<GeminiResult<T>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T;
    trace?: AiTraceEntry;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  if (!payload || payload.data === undefined || !payload.trace) {
    throw new Error('Malformed AI response payload received from server.');
  }
  return {
    data: payload.data,
    trace: payload.trace,
  };
}

/**
 * Extracts structured line items, wholesale rates, and GST slabs from a compressed
 * supplier bill image using the server-side Gemini Vision proxy with session caching.
 */
export async function scanSupplierBill(params: {
  imageBase64: string;
  mimeType: string;
  store: StoreProfile;
  lang: AppLanguage;
  compressionSummary?: string;
}): Promise<GeminiResult<ExtractedBill>> {
  const lockKey = `bill:${params.store.id}:${params.lang}:${params.imageBase64.slice(0, 64)}:${params.imageBase64.length}`;
  const cached = sessionCache.get(lockKey);
  if (cached) {
    return {
      data: validateExtractedBill(cached.data),
      trace: makeCachedTrace(cached.trace, params.compressionSummary),
    };
  }

  return withInFlightLock(lockKey, async () => {
    const result = await postJson<unknown>('/api/gemini/scan-bill', {
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      storeName: params.lang === 'hi' ? params.store.nameHi : params.store.name,
      businessType: params.lang === 'hi' ? params.store.businessTypeHi : params.store.businessType,
      lang: params.lang,
    });

    const validated: GeminiResult<ExtractedBill> = {
      data: validateExtractedBill(result.data),
      trace: {
        ...result.trace,
        compressionSummary: params.compressionSummary,
      },
    };
    sessionCache.set(lockKey, validated);
    return validated;
  });
}

/**
 * Parses a natural-language English or Hindi retail utterance into atomic stock,
 * sale, or customer credit ledger actions via the server-side Gemini proxy.
 */
export async function parseVoiceLedger(params: {
  utterance: string;
  store: StoreProfile;
  lang: AppLanguage;
}): Promise<GeminiResult<ParsedVoiceResponse>> {
  const normalizedInput = params.utterance.trim().toLowerCase();
  const cacheKey = `voice:${params.store.id}:${params.lang}:${normalizedInput}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) {
    return {
      data: validateParsedVoiceResponse(cached.data),
      trace: makeCachedTrace(cached.trace),
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<unknown>('/api/gemini/parse-voice', {
      utterance: params.utterance,
      storeName: params.lang === 'hi' ? params.store.nameHi : params.store.name,
      lang: params.lang,
      inventoryContext: params.store.inventory.map((i) => ({
        name: params.lang === 'hi' ? i.nameHi : i.name,
        unit: params.lang === 'hi' ? i.unitHi : i.unit,
        buyPrice: i.buyPrice,
        sellPrice: i.sellPrice,
      })),
      customersContext: params.store.customers.map((c) => ({
        name: params.lang === 'hi' ? c.nameHi : c.name,
        pendingBalance: c.pendingBalance,
      })),
    });

    const validated: GeminiResult<ParsedVoiceResponse> = {
      data: validateParsedVoiceResponse(result.data),
      trace: result.trace,
    };
    sessionCache.set(cacheKey, validated);
    return validated;
  });
}

/**
 * Generates up to 3 quantified restock, bundle, and margin recommendations
 * grounded in the store's live inventory metrics.
 */
export async function runMarginAdvisor(
  store: StoreProfile,
  lang: AppLanguage
): Promise<GeminiResult<MarginAdvisorResponse>> {
  const cacheKey = `advisor:${store.id}:${lang}:${store.inventory
    .map((i) => `${i.id}:${i.inStock}:${i.buyPrice}:${i.sellPrice}`)
    .join('|')}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) {
    return {
      data: validateMarginAdvisorResponse(cached.data),
      trace: makeCachedTrace(cached.trace),
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<unknown>('/api/gemini/inventory-advisor', {
      storeName: lang === 'hi' ? store.nameHi : store.name,
      businessType: lang === 'hi' ? store.businessTypeHi : store.businessType,
      lang,
      inventory: store.inventory.map((i) => ({
        sku: i.sku,
        name: lang === 'hi' ? i.nameHi : i.name,
        inStock: i.inStock,
        reorderPoint: i.reorderPoint,
        buyPrice: i.buyPrice,
        sellPrice: i.sellPrice,
        daysSinceLastSale: i.daysSinceLastSale,
      })),
    });

    const validated: GeminiResult<MarginAdvisorResponse> = {
      data: validateMarginAdvisorResponse(result.data),
      trace: result.trace,
    };
    sessionCache.set(cacheKey, validated);
    return validated;
  });
}

/**
 * Drafts a tone-calibrated WhatsApp credit reminder embedding the store's UPI ID.
 */
export async function draftCreditReminder(params: {
  store: StoreProfile;
  customerName: string;
  pendingBalance: number;
  daysOverdue: number;
  tone: ReminderTone;
  lang: AppLanguage;
  upiLink: string;
}): Promise<GeminiResult<CreditReminderDraft>> {
  const cacheKey = `reminder:${params.store.id}:${params.customerName}:${params.pendingBalance}:${params.tone}:${params.lang}:${params.store.upiId}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) {
    return {
      data: cached.data as CreditReminderDraft,
      trace: makeCachedTrace(cached.trace),
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<CreditReminderDraft>('/api/gemini/credit-reminder', {
      storeName: params.lang === 'hi' ? params.store.nameHi : params.store.name,
      ownerName: params.lang === 'hi' ? params.store.ownerNameHi : params.store.ownerName,
      upiId: params.store.upiId,
      upiLink: params.upiLink,
      customerName: params.customerName,
      pendingBalance: params.pendingBalance,
      daysOverdue: params.daysOverdue,
      tone: params.tone,
      lang: params.lang,
    });

    sessionCache.set(cacheKey, result);
    return result;
  });
}

/**
 * Generates a break-even-guarded clearance bundle offer, WhatsApp broadcast,
 * and poster copy for selected slow-moving SKUs.
 */
export async function generatePromoCampaign(params: {
  store: StoreProfile;
  hook: PromoHook;
  lang: AppLanguage;
  selectedItems: InventoryItem[];
}): Promise<GeminiResult<PromoCampaignPlan>> {
  const fastMovers = params.store.inventory
    .filter((i) => i.daysSinceLastSale <= 2)
    .slice(0, 4)
    .map((i) => ({
      name: params.lang === 'hi' ? i.nameHi : i.name,
      sellPrice: i.sellPrice,
      buyPrice: i.buyPrice,
    }));

  const cacheKey = `promo:${params.store.id}:${params.hook}:${params.lang}:${params.selectedItems
    .map((i) => i.id)
    .sort()
    .join(',')}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) {
    return {
      data: validatePromoCampaignPlan(cached.data),
      trace: makeCachedTrace(cached.trace),
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<unknown>('/api/gemini/promo-campaign', {
      storeName: params.lang === 'hi' ? params.store.nameHi : params.store.name,
      area: params.lang === 'hi' ? params.store.areaHi : params.store.area,
      phone: params.store.phone,
      upiId: params.store.upiId,
      hook: params.hook,
      lang: params.lang,
      selectedItems: params.selectedItems.map((i) => ({
        name: params.lang === 'hi' ? i.nameHi : i.name,
        inStock: i.inStock,
        buyPrice: i.buyPrice,
        sellPrice: i.sellPrice,
        daysSinceLastSale: i.daysSinceLastSale,
      })),
      fastMovers,
    });

    const validated: GeminiResult<PromoCampaignPlan> = {
      data: validatePromoCampaignPlan(result.data),
      trace: result.trace,
    };
    sessionCache.set(cacheKey, validated);
    return validated;
  });
}

/**
 * Drafts a stock- and price-grounded WhatsApp reply to an incoming customer
 * support inquiry using live inventory levels and store UPI details.
 */
export async function draftCustomerSupportReply(params: {
  store: StoreProfile;
  customerQuery: string;
  lang: AppLanguage;
}): Promise<GeminiResult<CustomerSupportReply>> {
  const normalizedQuery = params.customerQuery.trim().toLowerCase();
  const invSig = params.store.inventory.map((i) => `${i.id}:${i.inStock}:${i.sellPrice}`).join('|');
  const cacheKey = `support:${params.store.id}:${params.lang}:${normalizedQuery}:${invSig}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) {
    return {
      data: validateCustomerSupportReply(cached.data),
      trace: makeCachedTrace(cached.trace),
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<unknown>('/api/gemini/customer-support', {
      storeName: params.lang === 'hi' ? params.store.nameHi : params.store.name,
      area: params.lang === 'hi' ? params.store.areaHi : params.store.area,
      phone: params.store.phone,
      upiId: params.store.upiId,
      customerQuery: params.customerQuery,
      lang: params.lang,
      inventory: params.store.inventory.map((i) => ({
        name: params.lang === 'hi' ? i.nameHi : i.name,
        inStock: i.inStock,
        unit: params.lang === 'hi' ? i.unitHi : i.unit,
        sellPrice: i.sellPrice,
      })),
    });

    const validated: GeminiResult<CustomerSupportReply> = {
      data: validateCustomerSupportReply(result.data),
      trace: result.trace,
    };
    sessionCache.set(cacheKey, validated);
    return validated;
  });
}
