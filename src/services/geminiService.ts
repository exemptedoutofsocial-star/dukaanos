import type {
  AiTraceEntry,
  AppLanguage,
  CreditReminderDraft,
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
  validateExtractedBill,
  validateMarginAdvisorResponse,
  validateParsedVoiceResponse,
  validatePromoCampaignPlan,
} from '../utils/security';

export interface GeminiResult<T> {
  data: T;
  trace: AiTraceEntry;
}

const sessionCache = new Map<string, GeminiResult<unknown>>();
const inFlightRequests = new Map<string, Promise<GeminiResult<unknown>>>();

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

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload as GeminiResult<T>;
}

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
      data: cached.data as ExtractedBill,
      trace: {
        ...cached.trace,
        id: `tr_cache_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        latencyMs: 1,
        cached: true,
        compressionSummary: params.compressionSummary ?? cached.trace.compressionSummary,
      },
    };
  }

  return withInFlightLock(lockKey, async () => {
    const result = await postJson<ExtractedBill>('/api/gemini/scan-bill', {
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
      data: cached.data as ParsedVoiceResponse,
      trace: {
        ...cached.trace,
        id: `tr_cache_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        latencyMs: 1,
        cached: true,
      },
    };
  }

  return withInFlightLock(cacheKey, async () => {
    const result = await postJson<ParsedVoiceResponse>('/api/gemini/parse-voice', {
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
      data: cached.data as MarginAdvisorResponse,
      trace: {
        ...cached.trace,
        id: `tr_cache_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        latencyMs: 1,
        cached: true,
      },
    };
  }

  const result = await postJson<MarginAdvisorResponse>('/api/gemini/inventory-advisor', {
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
}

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
      trace: {
        ...cached.trace,
        id: `tr_cache_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        latencyMs: 1,
        cached: true,
      },
    };
  }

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
}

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
      data: cached.data as PromoCampaignPlan,
      trace: {
        ...cached.trace,
        id: `tr_cache_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        latencyMs: 1,
        cached: true,
      },
    };
  }

  const result = await postJson<PromoCampaignPlan>('/api/gemini/promo-campaign', {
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
}
