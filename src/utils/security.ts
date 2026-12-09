import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_LINE_ITEM_QTY,
  MAX_TRANSACTION_INR,
  MAX_UPLOAD_BYTES,
} from '../constants/config';
import type {
  CustomerSupportReply,
  ExtractedBill,
  ExtractedBillLineItem,
  MarginAdvisorResponse,
  ParsedVoiceAction,
  ParsedVoiceResponse,
  PromoCampaignPlan,
} from '../types/domain';

/** Legacy alias preserved for external imports; backed by centralized `MAX_TRANSACTION_INR`. */
export const MAX_SINGLE_AMOUNT_INR = MAX_TRANSACTION_INR;

/** Validation outcome returned by `validateBillUploadFile`. */
export type BillUploadValidationResult =
  | { valid: true }
  | {
      valid: false;
      code: 'INVALID_TYPE' | 'FILE_TOO_LARGE' | 'EMPTY_FILE';
      message: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Strips control characters, angle brackets, and caps string length safely.
 */
export function sanitizeText(value: unknown, maxLength = 240): string {
  const str = typeof value === 'string' ? value : String(value ?? '');
  let cleaned = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    cleaned += code <= 31 || code === 127 ? ' ' : str[i];
  }
  return cleaned
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Isolates untrusted user text inside XML `<user_input>` delimiters and strips
 * nested angle brackets so injected closing tags cannot break prompt boundaries.
 */
export function wrapUntrustedInput(raw: string, maxLength = 500): string {
  const safe = sanitizeText(raw, maxLength);
  return `<user_input>${safe}</user_input>`;
}

/**
 * Validates a supplier bill upload file against a strict MIME allowlist
 * (`image/jpeg`, `image/png`, `image/webp`) and a hard 5 MB file-size limit
 * prior to FileReader or Canvas processing.
 */
export function validateBillUploadFile(file: {
  type: string;
  size: number;
}): BillUploadValidationResult {
  const normalizedType = file.type.toLowerCase().trim();
  const isAllowedMime = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedType);

  if (!isAllowedMime) {
    return {
      valid: false,
      code: 'INVALID_TYPE',
      message: 'Only JPEG, PNG, or WebP bill images are accepted.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'Selected image file is empty.',
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: 'Bill image exceeds the 5 MB upload limit.',
    };
  }
  return { valid: true };
}

/**
 * Audits client-side config/environment keys to guarantee private server secrets
 * (such as `PAYU_MERCHANT_SALT`, `GEMINI_API_KEY`, or Supabase `service_role`)
 * never leak into browser-exposed constants.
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
 * beginning with `=`, `+`, `-`, `@`, tab, or carriage return with a single quote,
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
 * Validates that a numeric rupee figure is finite, `>= min`, and `<= max`.
 */
export function validateRupeeAmount(
  value: unknown,
  min = 0,
  max = MAX_TRANSACTION_INR
): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || Number.isNaN(num)) return null;
  if (num < min || num > max) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Validates a URL scheme strictly against an allowlist to block `javascript:` and `data:` injection.
 */
export function isSafeExternalUrl(
  url: string,
  allowedProtocols: readonly string[] = ['https:', 'upi:']
): boolean {
  try {
    const parsed = new URL(url);
    return allowedProtocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Runtime schema and numeric bounds validator for Gemini Vision extracted supplier bills.
 */
export function validateExtractedBill(raw: unknown): ExtractedBill {
  if (!isRecord(raw)) {
    throw new Error('Invalid supplier bill payload received from AI.');
  }
  const supplierName = sanitizeText(raw.supplierName, 120);
  if (!supplierName) {
    throw new Error('Extracted bill is missing a supplier name.');
  }

  const rawItems = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lineItems: ExtractedBillLineItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!isRecord(item)) continue;

    const name = sanitizeText(item.name, 120);
    const qty = validateRupeeAmount(item.qty, 1, MAX_LINE_ITEM_QTY);
    const costPrice = validateRupeeAmount(item.costPrice, 0, MAX_TRANSACTION_INR);
    const sellPrice = validateRupeeAmount(item.suggestedSellingPrice, 0, MAX_TRANSACTION_INR);
    const gstPercent = validateRupeeAmount(item.gstPercent, 0, 28);

    if (!name || qty === null || costPrice === null || sellPrice === null) {
      continue;
    }

    const confRaw = sanitizeText(item.confidence, 12).toLowerCase();
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

    lineItems.push({
      id: sanitizeText(item.id, 64) || `bill_item_${Date.now()}_${i}`,
      name,
      qty: Math.round(qty),
      unit: sanitizeText(item.unit, 20) || 'pcs',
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
  const validatedTotal = validateRupeeAmount(raw.grandTotal, 0, MAX_TRANSACTION_INR * 5);

  return {
    supplierName,
    supplierGstin: raw.supplierGstin ? sanitizeText(raw.supplierGstin, 20) : undefined,
    billDate: sanitizeText(raw.billDate, 20) || new Date().toISOString().slice(0, 10),
    invoiceNumber: sanitizeText(raw.invoiceNumber, 40) || 'INV-MANUAL',
    lineItems,
    grandTotal: validatedTotal && validatedTotal > 0 ? Math.round(validatedTotal) : computedTotal,
    notes: sanitizeText(raw.notes, 200),
  };
}

/**
 * Runtime schema and bounds validator for Gemini voice/text parsed actions.
 */
export function validateParsedVoiceResponse(raw: unknown): ParsedVoiceResponse {
  if (!isRecord(raw)) {
    throw new Error('Invalid voice extraction payload received from AI.');
  }
  const rawActions = Array.isArray(raw.actions) ? raw.actions : [];
  const actions: ParsedVoiceAction[] = [];

  for (let i = 0; i < rawActions.length; i++) {
    const a = rawActions[i];
    if (!isRecord(a)) continue;

    const rawType = sanitizeText(a.type, 24).toUpperCase();
    let type: ParsedVoiceAction['type'] | null = null;
    if (rawType === 'STOCK_IN') type = 'STOCK_IN';
    else if (rawType === 'SALE') type = 'SALE';
    else if (rawType === 'CREDIT_ADD' || rawType === 'UDHAAR_ADD') type = 'CREDIT_ADD';
    else if (rawType === 'CREDIT_PAID' || rawType === 'UDHAAR_PAID') type = 'CREDIT_PAID';

    if (!type) continue;

    const amount = validateRupeeAmount(a.amount, 0, MAX_TRANSACTION_INR);
    if (amount === null) {
      throw new Error('AI returned an out-of-bounds or invalid rupee amount.');
    }

    const qtyRaw =
      a.qty !== undefined && a.qty !== null
        ? validateRupeeAmount(a.qty, 1, MAX_LINE_ITEM_QTY)
        : null;
    const rawMode = sanitizeText(a.paymentMode, 16).toUpperCase();
    const paymentMode =
      rawMode === 'CASH' || rawMode === 'UPI' || rawMode === 'CREDIT'
        ? rawMode
        : rawMode === 'UDHAAR'
        ? 'CREDIT'
        : undefined;

    const confRaw = sanitizeText(a.confidence, 12).toLowerCase();
    const confidence = confRaw === 'high' || confRaw === 'low' ? confRaw : 'medium';

    actions.push({
      id: sanitizeText(a.id, 64) || `act_${Date.now()}_${i}`,
      type,
      itemName: a.itemName ? sanitizeText(a.itemName, 120) : undefined,
      qty: qtyRaw !== null ? Math.round(qtyRaw) : undefined,
      unit: a.unit ? sanitizeText(a.unit, 20) : undefined,
      amount: Math.round(amount),
      paymentMode,
      customerName: a.customerName ? sanitizeText(a.customerName, 80) : undefined,
      note: sanitizeText(a.note, 160),
      confidence,
    });
  }

  return {
    summary: sanitizeText(raw.summary, 200) || 'Parsed ledger entry',
    detectedLanguage: sanitizeText(raw.detectedLanguage, 32) || 'en',
    actions,
  };
}

/**
 * Runtime schema validator for Gemini Margin & Restock recommendations.
 */
export function validateMarginAdvisorResponse(raw: unknown): MarginAdvisorResponse {
  if (!isRecord(raw)) {
    throw new Error('Invalid inventory advisor payload.');
  }
  const recs = Array.isArray(raw.recommendations) ? raw.recommendations : [];

  const validatedRecs: MarginAdvisorResponse['recommendations'] = [];
  for (const r of recs) {
    if (!isRecord(r)) continue;
    const title = sanitizeText(r.title, 120);
    if (!title) continue;

    const impact = validateRupeeAmount(r.rupeeImpact, 0, MAX_TRANSACTION_INR) ?? 0;
    const cat = sanitizeText(r.category, 20).toUpperCase();
    const category: 'RESTOCK' | 'BUNDLE' | 'PRICE_ADJUST' =
      cat === 'BUNDLE' || cat === 'PRICE_ADJUST' ? cat : 'RESTOCK';

    validatedRecs.push({
      title,
      category,
      rupeeImpact: Math.round(impact),
      targetSku: sanitizeText(r.targetSku, 40) || 'SKU',
      rationale: sanitizeText(r.rationale, 280),
      suggestedAction: sanitizeText(r.suggestedAction, 180),
    });
  }

  if (validatedRecs.length === 0) {
    throw new Error('No valid recommendations returned.');
  }

  return {
    headline: sanitizeText(raw.headline, 200) || 'Inventory Action Brief',
    recommendations: validatedRecs.slice(0, 3),
  };
}

/**
 * Runtime schema validator for Gemini Promo Campaign plans enforcing break-even cost safety.
 */
export function validatePromoCampaignPlan(raw: unknown): PromoCampaignPlan {
  if (!isRecord(raw)) {
    throw new Error('Invalid campaign payload.');
  }
  const breakEvenCost = validateRupeeAmount(raw.breakEvenCost, 1, MAX_TRANSACTION_INR);
  const originalBundlePrice = validateRupeeAmount(raw.originalBundlePrice, 1, MAX_TRANSACTION_INR);
  const offerPrice = validateRupeeAmount(raw.offerPrice, 1, MAX_TRANSACTION_INR);

  if (breakEvenCost === null || originalBundlePrice === null || offerPrice === null) {
    throw new Error('Campaign pricing failed numeric bounds validation.');
  }

  const safeOffer = Math.max(Math.ceil(breakEvenCost * 1.03), Math.round(offerPrice));

  return {
    campaignTitle: sanitizeText(raw.campaignTitle, 100) || 'Clearance Bundle Offer',
    bundleStrategy: sanitizeText(raw.bundleStrategy, 360),
    originalBundlePrice: Math.round(originalBundlePrice),
    offerPrice: safeOffer,
    breakEvenCost: Math.round(breakEvenCost),
    estimatedCapitalFreed: Math.round(
      validateRupeeAmount(raw.estimatedCapitalFreed, 0, MAX_TRANSACTION_INR * 5) ?? 0
    ),
    posterHeadline: sanitizeText(raw.posterHeadline, 80) || 'Special Store Offer',
    posterSubheadline: sanitizeText(raw.posterSubheadline, 120),
    whatsappBroadcast: sanitizeText(raw.whatsappBroadcast, 500),
  };
}

/**
 * Runtime schema validator for Gemini Customer Support Auto-Responder payloads.
 */
export function validateCustomerSupportReply(raw: unknown): CustomerSupportReply {
  if (!isRecord(raw)) {
    throw new Error('Invalid customer support reply payload.');
  }

  const replyMessage = sanitizeText(raw.replyMessage, 600);
  if (!replyMessage) {
    throw new Error('Customer support reply is missing message text.');
  }

  const rawItems = Array.isArray(raw.matchedItems) ? raw.matchedItems : [];
  const matchedItems = rawItems
    .map((item) => sanitizeText(item, 80))
    .filter((item) => item.length > 0)
    .slice(0, 5);

  return {
    replyMessage,
    stockStatusSummary:
      sanitizeText(raw.stockStatusSummary, 160) || 'Checked against live inventory.',
    matchedItems,
    suggestedFollowUp:
      sanitizeText(raw.suggestedFollowUp, 160) || 'Confirm delivery address or UPI payment.',
  };
}
