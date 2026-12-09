/** Supported strict interface languages: 100% English or 100% Devanagari Hindi. */
export type AppLanguage = 'en' | 'hi';

/** Top-level workspace module identifiers for navigation and page titles. */
export type ModuleId = 'desk' | 'capture' | 'stock' | 'credit' | 'promos' | 'gst';

/** Supported payment settlement modes in Indian retail counter operations. */
export type PaymentMode = 'CASH' | 'UPI' | 'CREDIT';

/** Inventory health classification derived from reorder point and idle days. */
export type StockStatus = 'low' | 'dead' | 'healthy';

/** Customer credit repayment reliability tier. */
export type TrustScore = 'Regular' | 'Delayed' | 'Needs Follow-up';

/** Paired English and Devanagari Hindi copy string container. */
export interface BilingualText {
  en: string;
  hi: string;
}

/** Single stock-keeping unit (SKU) tracked in a store's live inventory. */
export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  nameHi: string;
  category: string;
  categoryHi: string;
  unit: string;
  unitHi: string;
  inStock: number;
  reorderPoint: number;
  maxCapacity: number;
  buyPrice: number;
  sellPrice: number;
  gstPercent: number;
  hsnCode: string;
  daysSinceLastSale: number;
}

/** Individual credit charge, payment settlement, or reminder log entry for a customer. */
export interface CreditTransaction {
  id: string;
  date: string;
  type: 'credit' | 'payment' | 'reminder';
  amount: number;
  note: string;
  noteHi?: string;
  mode?: PaymentMode;
  utr?: string;
}

/** Customer credit ledger account (khata) with balance, aging, and history. */
export interface CustomerAccount {
  id: string;
  name: string;
  nameHi: string;
  phone: string;
  email: string;
  pendingBalance: number;
  daysOverdue: number;
  trustScore: TrustScore;
  lastTransactionDate: string;
  lastTransactionNote: string;
  lastTransactionNoteHi: string;
  lastReminderSentAt?: string;
  history: CreditTransaction[];
}

/** Categorized operational event types recorded in the daily store ledger. */
export type LedgerEntryType =
  | 'STOCK_IN'
  | 'SALE'
  | 'CREDIT_ADD'
  | 'CREDIT_PAID'
  | 'BILL_SCAN'
  | 'STOCK_ADJUST'
  | 'REMINDER_SENT'
  | 'PROMO_LAUNCHED'
  | 'SUPPORT_REPLIED';

/** Point-in-time workspace snapshot captured before undoable ledger mutations. */
export interface UndoSnapshot {
  inventory: InventoryItem[];
  customers: CustomerAccount[];
  cashCollectedToday: number;
  estimatedSaved: number;
  gstRecords: GstTaxRecord[];
}

/** Auditable operational entry in the merchant's live ledger feed. */
export interface LedgerEntry {
  id: string;
  timestamp: string;
  type: LedgerEntryType;
  title: string;
  titleHi?: string;
  detail: string;
  detailHi?: string;
  amount?: number;
  gstPercent?: number;
  paymentMode?: PaymentMode;
  utr?: string;
  undoable?: boolean;
  undoSnapshot?: UndoSnapshot;
}

/** GSTR-1 output sale or GSTR-2B input purchase tax record. */
export interface GstTaxRecord {
  id: string;
  date: string;
  direction: 'OUTPUT_SALE' | 'INPUT_PURCHASE';
  invoiceNo: string;
  counterparty: string;
  counterpartyHi?: string;
  counterpartyGstin?: string;
  itemSummary: string;
  itemSummaryHi?: string;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
}

/** Complete merchant store workspace profile with inventory, credit accounts, and GST records. */
export interface StoreProfile {
  id: string;
  name: string;
  nameHi: string;
  shortName: string;
  shortNameHi: string;
  area: string;
  areaHi: string;
  businessType: string;
  businessTypeHi: string;
  ownerName: string;
  ownerNameHi: string;
  phone: string;
  upiId: string;
  gstin: string;
  cashCollectedToday: number;
  estimatedSaved: number;
  supportQueriesDrafted?: number;
  sampleCommands: {
    en: string[];
    hi: string[];
  };
  inventory: InventoryItem[];
  customers: CustomerAccount[];
  ledger: LedgerEntry[];
  gstRecords: GstTaxRecord[];
}

/** Single line item extracted from a supplier invoice via Gemini Vision OCR. */
export interface ExtractedBillLineItem {
  id: string;
  name: string;
  qty: number;
  unit: string;
  costPrice: number;
  suggestedSellingPrice: number;
  gstPercent: number;
  confidence: 'high' | 'medium' | 'low';
}

/** Structured supplier invoice extracted by Gemini Vision OCR. */
export interface ExtractedBill {
  supplierName: string;
  supplierGstin?: string;
  billDate: string;
  invoiceNumber: string;
  lineItems: ExtractedBillLineItem[];
  grandTotal: number;
  notes: string;
}

/** Action variants parsed from natural-language voice or text ledger commands. */
export type VoiceActionType = 'STOCK_IN' | 'SALE' | 'CREDIT_ADD' | 'CREDIT_PAID';

/** Structured single ledger operation parsed from merchant speech or text. */
export interface ParsedVoiceAction {
  id: string;
  type: VoiceActionType;
  itemName?: string;
  qty?: number;
  unit?: string;
  amount: number;
  paymentMode?: PaymentMode;
  customerName?: string;
  note: string;
  confidence: 'high' | 'medium' | 'low';
}

/** Complete structured output returned by the voice/text ledger parser. */
export interface ParsedVoiceResponse {
  summary: string;
  detectedLanguage: string;
  actions: ParsedVoiceAction[];
}

/** Single actionable restock, bundle, or margin recommendation. */
export interface MarginRecommendation {
  title: string;
  category: 'RESTOCK' | 'BUNDLE' | 'PRICE_ADJUST';
  rupeeImpact: number;
  targetSku: string;
  rationale: string;
  suggestedAction: string;
}

/** Structured Margin & Restock Advisor brief from Gemini. */
export interface MarginAdvisorResponse {
  headline: string;
  recommendations: MarginRecommendation[];
}

/** Tone calibration for customer credit collection reminders. */
export type ReminderTone = 'polite' | 'standard' | 'firm';

/** Generated WhatsApp payment reminder message and timing guidance. */
export interface CreditReminderDraft {
  message: string;
  subjectHint: string;
  bestSendTime: string;
}

/** Promotional campaign framing options for dead-stock clearance. */
export type PromoHook =
  | 'Weekend Combo'
  | 'Flash Clearance'
  | 'Festival Special'
  | 'VIP Customer Offer';

/** Structured clearance campaign plan with break-even cost protection. */
export interface PromoCampaignPlan {
  campaignTitle: string;
  bundleStrategy: string;
  originalBundlePrice: number;
  offerPrice: number;
  breakEvenCost: number;
  estimatedCapitalFreed: number;
  posterHeadline: string;
  posterSubheadline: string;
  whatsappBroadcast: string;
}

/** Structured WhatsApp customer support reply grounded in live inventory and UPI details. */
export interface CustomerSupportReply {
  replyMessage: string;
  stockStatusSummary: string;
  matchedItems: string[];
  suggestedFollowUp: string;
}

/** Metrics summarizing client-side image compression savings prior to Vision OCR. */
export interface ImageCompressionMetrics {
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  width: number;
  height: number;
}

/** Diagnostic trace record for inspecting Gemini model latency, caching, and JSON output. */
export interface AiTraceEntry {
  id: string;
  timestamp: string;
  feature: string;
  model: string;
  latencyMs: number;
  cached?: boolean;
  compressionSummary?: string;
  inputSummary: string;
  promptStrategy: string;
  rawJsonOutput: unknown;
}

/** Deferred voice or bill capture item queued in IndexedDB while offline. */
export type OfflineQueueItem =
  | {
      id: string;
      createdAt: string;
      storeId: string;
      lang: AppLanguage;
      kind: 'VOICE_COMMAND';
      utterance: string;
      status: 'queued' | 'syncing' | 'failed';
      errorMessage?: string;
    }
  | {
      id: string;
      createdAt: string;
      storeId: string;
      lang: AppLanguage;
      kind: 'BILL_IMAGE';
      imageBase64: string;
      mimeType: string;
      label: string;
      compressionSummary?: string;
      status: 'queued' | 'syncing' | 'failed';
      errorMessage?: string;
    };

/** Parameters required to sign and initiate a PayU UPI Collect request. */
export interface PayUCheckoutParams {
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

/** Verified or simulated UPI/PayU transaction settlement receipt. */
export interface PayUReceipt {
  txnid: string;
  mihpayid: string;
  utr: string;
  amount: number;
  vpa: string;
  customerName: string;
  storeName: string;
  storeGstin: string;
  status: 'success' | 'failure' | 'pending';
  timestamp: string;
  mode: 'PAYU_SANDBOX_PREVIEW' | 'PAYU_LIVE_SIGNED' | 'NPCI_UPI_DIRECT';
}
