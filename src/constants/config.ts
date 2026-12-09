/**
 * Centralized operational, security, and UI configuration constants for DukaanOS.
 * Eliminates magic numbers across business logic, validators, and React components.
 */

/** Minimum days since last sale before an inventory item is classified as slow/dead stock. */
export const DEAD_STOCK_DAYS = 21;

/** Minimum days overdue before a customer credit balance is flagged as critical overdue. */
export const OVERDUE_DAYS_THRESHOLD = 7;

/** Maximum allowed file upload size in bytes for supplier bill images (5 MB). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Maximum single ledger or invoice transaction amount in INR (₹10,00,000 guardrail). */
export const MAX_TRANSACTION_INR = 1_000_000;

/** Maximum single NPCI UPI P2P/P2M payment collection amount in INR (₹1,00,000 limit). */
export const MAX_UPI_INR = 100_000;

/** Maximum quantity permitted on a single extracted invoice or voice ledger line item. */
export const MAX_LINE_ITEM_QTY = 50_000;

/** Maximum number of ledger activity entries retained per store profile. */
export const MAX_LEDGER_ENTRIES = 60;

/** Maximum number of AI trace telemetry records kept in-memory for diagnostics. */
export const MAX_TRACE_ENTRIES = 30;

/** Strict allowlist of image MIME types accepted by the Supplier Bill Scanner. */
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

/** Target maximum pixel width for client-side Canvas bill compression before Vision OCR. */
export const IMAGE_MAX_WIDTH = 1280;

/** Target JPEG compression quality (0–1) for client-side Canvas bill compression. */
export const IMAGE_COMPRESSION_QUALITY = 0.82;

/** Standard debounce delay in milliseconds for inventory and credit ledger search inputs. */
export const SEARCH_DEBOUNCE_MS = 220;

/** Maximum consecutive failed sign-in attempts before temporary client-side lockout. */
export const AUTH_MAX_FAILED_ATTEMPTS = 5;

/** Client-side sign-in lockout cooldown window in seconds. */
export const AUTH_COOLDOWN_SECONDS = 30;

/** Duration in milliseconds before polite status toast banners auto-dismiss. */
export const TOAST_DISMISS_MS = 4500;

/** Persistent localStorage keys used by DukaanOS workspace preferences. */
export const STORAGE_KEYS = {
  language: 'dukaanos_lang_v2',
  activeStoreId: 'dukaanos_active_store_v2',
  voiceReadout: 'dukaanos_voice_readout_v1',
  largeText: 'dukaanos_large_text_v1',
  walkthroughDismissed: 'dukaanos_walkthrough_dismissed_v1',
} as const;
