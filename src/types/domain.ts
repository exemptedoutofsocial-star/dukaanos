export type AppLanguage = 'en' | 'hi';

export type ModuleId = 'desk' | 'capture' | 'stock' | 'credit' | 'promos' | 'gst';

export type PaymentMode = 'CASH' | 'UPI' | 'CREDIT';

export type StockStatus = 'low' | 'dead' | 'healthy';

export type TrustScore = 'Regular' | 'Delayed' | 'Needs Follow-up';

export interface BilingualText {
  en: string;
  hi: string;
}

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

export type LedgerEntryType =
  | 'STOCK_IN'
  | 'SALE'
  | 'CREDIT_ADD'
  | 'CREDIT_PAID'
  | 'BILL_SCAN'
  | 'STOCK_ADJUST'
  | 'REMINDER_SENT'
  | 'PROMO_LAUNCHED';

export interface UndoSnapshot {
  inventory: InventoryItem[];
  customers: CustomerAccount[];
  cashCollectedToday: number;
  estimatedSaved: number;
  gstRecords: GstTaxRecord[];
}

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
  sampleCommands: {
    en: string[];
    hi: string[];
  };
  inventory: InventoryItem[];
  customers: CustomerAccount[];
  ledger: LedgerEntry[];
  gstRecords: GstTaxRecord[];
}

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

export interface ExtractedBill {
  supplierName: string;
  supplierGstin?: string;
  billDate: string;
  invoiceNumber: string;
  lineItems: ExtractedBillLineItem[];
  grandTotal: number;
  notes: string;
}

export type VoiceActionType = 'STOCK_IN' | 'SALE' | 'CREDIT_ADD' | 'CREDIT_PAID';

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

export interface ParsedVoiceResponse {
  summary: string;
  detectedLanguage: string;
  actions: ParsedVoiceAction[];
}

export interface MarginRecommendation {
  title: string;
  category: 'RESTOCK' | 'BUNDLE' | 'PRICE_ADJUST';
  rupeeImpact: number;
  targetSku: string;
  rationale: string;
  suggestedAction: string;
}

export interface MarginAdvisorResponse {
  headline: string;
  recommendations: MarginRecommendation[];
}

export type ReminderTone = 'polite' | 'standard' | 'firm';

export interface CreditReminderDraft {
  message: string;
  subjectHint: string;
  bestSendTime: string;
}

export type PromoHook =
  | 'Weekend Combo'
  | 'Flash Clearance'
  | 'Festival Special'
  | 'VIP Customer Offer';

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

export interface ImageCompressionMetrics {
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  width: number;
  height: number;
}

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
