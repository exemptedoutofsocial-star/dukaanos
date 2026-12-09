import type {
  ExtractedBill,
  ExtractedBillLineItem,
  MarginAdvisorResponse,
  ParsedVoiceAction,
  ParsedVoiceResponse,
  PromoCampaignPlan,
} from '../types/domain';

export const MAX_SINGLE_AMOUNT_INR = 1_000_000; // ₹10,00,000 guardrail

/**
 * Strips control characters, angle brackets, and caps string length safely.
 */
export function sanitizeText(value: unknown, maxLength = 240): string {
  const str = typeof value === 'string' ? value : String(value ?? '');
  return str
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Isolates untrusted user text inside XML <user_input> delimiters and strips
 * nested angle brackets so injected closing tags cannot break prompt boundaries.
 */
export function wrapUntrustedInput(raw: string, maxLength = 500): string {
  const safe = sanitizeText(raw, maxLength);
  return `<user_input>${safe}</user_input>`;
}

/**
 * Audits client-side config/environment keys to guarantee private server secrets
 * (such as PAYU_MERCHANT_SALT, GEMINI_API_KEY, or Supabase service_role) never
 * leak into browser-exposed constants.
 */
export function auditClientEnvKeys(envRecord: Record<string, unknown>): {
  safe: boolean;
  flaggedKeys: string[];
} {
  const forbiddenPatterns = [
    /PAYU_MERCHANT_SALT/i,
    /GEMINI_API_KEY/i,
    /SERVICE_ROLE/i,
    /PRIVATE_KEY/i,
  ];
  const flaggedKeys: string[] = [];
  for (const key of Object.keys(envRecord)) {
    if (key.startsWith('VITE_') && forbiddenPatterns.some((re) => re.test(key))) {
      flaggedKeys.push(key);
    }
  }
  return { safe: flaggedKeys.length === 0, flaggedKeys };
}

/**
 * Prevents spreadsheet formula injection (CSV Injection) by prefixing cells
 * beginning with =, +, -, @, tab, or carriage return with a single quote,
 * then applying standard RFC-4180 quoting.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  let str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Validates that a numeric rupee figure is finite, >= min, and <= max.
 */
export function validateRupeeAmount(
  value: unknown,
  min = 0,
  max = MAX_SINGLE_AMOUNT_INR
): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || Number.isNaN(num)) return null;
  if (num < min || num > max) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Validates a URL scheme strictly against an allowlist to block javascript:/data: injection.
 */
export function isSafeExternalUrl(url: string, allowedProtocols = ['https:', 'upi:']): boolean {
  try {
    const parsed = new URL(url);
    return allowedProtocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Runtime schema and bounds validator for Gemini Vision extracted supplier bills.
 */
export function validateExtractedBill(raw: unknown): ExtractedBill {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid supplier bill payload received from AI.');
  }
  const obj = raw as Record<string, unknown>;
  const supplierName = sanitizeText(obj.supplierName, 120);
  if (!supplierName) {
    throw new Error('Extracted bill is missing a supplier name.');
  }

  const rawItems = Array.isArray(obj.lineItems) ? obj.lineItems : [];
  const lineItems: ExtractedBillLineItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i] as Record<string, unknown>;
    const name = sanitizeText(item?.name, 120);
    const qty = validateRupeeAmount(item?.qty, 1, 50_000);
    const costPrice = validateRupeeAmount(item?.costPrice, 0, MAX_SINGLE_AMOUNT_INR);
    const sellPrice = validateRupeeAmount(item?.suggestedSellingPrice, 0, MAX_SINGLE_AMOUNT_INR);
    const gstPercent = validateRupeeAmount(item?.gstPercent, 0, 28);

    if (!name || qty === null || costPrice === null || sellPrice === null) {
      continue;
    }

    const confRaw = sanitizeText(item?.confidence, 12).toLowerCase();
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

    lineItems.push({
      id: sanitizeText(item?.id, 64) || `bill_item_${Date.now()}_${i}`,
      name,
      qty: Math.round(qty),
      unit: sanitizeText(item?.unit, 20) || 'pcs',
      costPrice: Math.round(costPrice),
      suggestedSellingPrice: Math.round(sellPrice || costPrice * 1.18),
      gstPercent: gstPercent ?? 5,
      confidence,
    });
  }

  if (lineItems.length === 0) {
    throw new Error('No valid positive-quantity line items found in extracted bill.');
  }

  const computedTotal = Math.round(
    lineItems.reduce((sum, li) => sum + li.qty * li.costPrice * (1 + li.gstPercent / 100), 0)
  );
  const validatedTotal = validateRupeeAmount(obj.grandTotal, 0, MAX_SINGLE_AMOUNT_INR * 5);

  return {
    supplierName,
    supplierGstin: obj.supplierGstin ? sanitizeText(obj.supplierGstin, 20) : undefined,
    billDate: sanitizeText(obj.billDate, 20) || new Date().toISOString().slice(0, 10),
    invoiceNumber: sanitizeText(obj.invoiceNumber, 40) || 'INV-MANUAL',
    lineItems,
    grandTotal: validatedTotal && validatedTotal > 0 ? Math.round(validatedTotal) : computedTotal,
    notes: sanitizeText(obj.notes, 200),
  };
}

/**
 * Runtime schema and bounds validator for Gemini voice/text parsed actions.
 */
export function validateParsedVoiceResponse(raw: unknown): ParsedVoiceResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid voice extraction payload received from AI.');
  }
  const obj = raw as Record<string, unknown>;
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  const validTypes = new Set(['STOCK_IN', 'SALE', 'CREDIT_ADD', 'CREDIT_PAID']);
  const actions: ParsedVoiceAction[] = [];

  for (let i = 0; i < rawActions.length; i++) {
    const a = rawActions[i] as Record<string, unknown>;
    const rawType = sanitizeText(a?.type, 24).toUpperCase();
    // Normalize any legacy token gracefully
    const type =
      rawType === 'UDHAAR_ADD'
        ? 'CREDIT_ADD'
        : rawType === 'UDHAAR_PAID'
        ? 'CREDIT_PAID'
        : rawType;

    if (!validTypes.has(type)) continue;

    const amount = validateRupeeAmount(a?.amount, 0, MAX_SINGLE_AMOUNT_INR);
    if (amount === null) {
      throw new Error('AI returned an out-of-bounds or invalid rupee amount.');
    }

    const qtyRaw = a?.qty !== undefined && a?.qty !== null ? validateRupeeAmount(a.qty, 1, 50_000) : null;
    const rawMode = sanitizeText(a?.paymentMode, 16).toUpperCase();
    const paymentMode =
      rawMode === 'CASH' || rawMode === 'UPI' || rawMode === 'CREDIT'
        ? rawMode
        : rawMode === 'UDHAAR'
        ? 'CREDIT'
        : undefined;

    const confRaw = sanitizeText(a?.confidence, 12).toLowerCase();
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

    actions.push({
      id: sanitizeText(a?.id, 64) || `act_${Date.now()}_${i}`,
      type: type as ParsedVoiceAction['type'],
      itemName: a?.itemName ? sanitizeText(a.itemName, 120) : undefined,
      qty: qtyRaw !== null ? Math.round(qtyRaw) : undefined,
      unit: a?.unit ? sanitizeText(a.unit, 20) : undefined,
      amount: Math.round(amount),
      paymentMode,
      customerName: a?.customerName ? sanitizeText(a.customerName, 80) : undefined,
      note: sanitizeText(a?.note, 160),
      confidence,
    });
  }

  return {
    summary: sanitizeText(obj.summary, 200) || 'Parsed ledger entry',
    detectedLanguage: sanitizeText(obj.detectedLanguage, 32) || 'en',
    actions,
  };
}

/**
 * Runtime schema validator for Gemini Margin & Restock recommendations.
 */
export function validateMarginAdvisorResponse(raw: unknown): MarginAdvisorResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid inventory advisor payload.');
  }
  const obj = raw as Record<string, unknown>;
  const recs = Array.isArray(obj.recommendations) ? obj.recommendations : [];
  const allowedCats = new Set(['RESTOCK', 'BUNDLE', 'PRICE_ADJUST']);

  const validatedRecs = recs
    .map((r) => {
      const rec = r as Record<string, unknown>;
      const impact = validateRupeeAmount(rec?.rupeeImpact, 0, MAX_SINGLE_AMOUNT_INR) ?? 0;
      const cat = sanitizeText(rec?.category, 20).toUpperCase();
      return {
        title: sanitizeText(rec?.title, 120),
        category: (allowedCats.has(cat) ? cat : 'RESTOCK') as 'RESTOCK' | 'BUNDLE' | 'PRICE_ADJUST',
        rupeeImpact: Math.round(impact),
        targetSku: sanitizeText(rec?.targetSku, 40) || 'SKU',
        rationale: sanitizeText(rec?.rationale, 280),
        suggestedAction: sanitizeText(rec?.suggestedAction, 180),
      };
    })
    .filter((r) => r.title.length > 0);

  if (validatedRecs.length === 0) {
    throw new Error('No valid recommendations returned.');
  }

  return {
    headline: sanitizeText(obj.headline, 200) || 'Inventory Action Brief',
    recommendations: validatedRecs.slice(0, 3),
  };
}

/**
 * Runtime schema validator for Gemini Promo Campaign plans enforcing break-even cost safety.
 */
export function validatePromoCampaignPlan(raw: unknown): PromoCampaignPlan {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid campaign payload.');
  }
  const obj = raw as Record<string, unknown>;
  const breakEvenCost = validateRupeeAmount(obj.breakEvenCost, 1, MAX_SINGLE_AMOUNT_INR);
  const originalBundlePrice = validateRupeeAmount(obj.originalBundlePrice, 1, MAX_SINGLE_AMOUNT_INR);
  const offerPrice = validateRupeeAmount(obj.offerPrice, 1, MAX_SINGLE_AMOUNT_INR);

  if (breakEvenCost === null || originalBundlePrice === null || offerPrice === null) {
    throw new Error('Campaign pricing failed numeric bounds validation.');
  }

  const safeOffer = Math.max(Math.ceil(breakEvenCost * 1.03), Math.round(offerPrice));

  return {
    campaignTitle: sanitizeText(obj.campaignTitle, 100) || 'Clearance Bundle Offer',
    bundleStrategy: sanitizeText(obj.bundleStrategy, 360),
    originalBundlePrice: Math.round(originalBundlePrice),
    offerPrice: safeOffer,
    breakEvenCost: Math.round(breakEvenCost),
    estimatedCapitalFreed: Math.round(
      validateRupeeAmount(obj.estimatedCapitalFreed, 0, MAX_SINGLE_AMOUNT_INR * 5) ?? 0
    ),
    posterHeadline: sanitizeText(obj.posterHeadline, 80) || 'Special Store Offer',
    posterSubheadline: sanitizeText(obj.posterSubheadline, 120),
    whatsappBroadcast: sanitizeText(obj.whatsappBroadcast, 500),
  };
}
