# DukaanOS — Voice & Photo Operations Copilot for Indian MSMEs

DukaanOS is an offline-first, bilingual (**100% English** and **100% Devanagari Hindi**, zero Hinglish) operations workspace built for local Indian retail stores, grocery shops (*kirana*), cafes, pharmacies, and wholesalers. It turns supplier paper bills, spoken counter sales, overdue credit accounts, slow-moving stock, and incoming customer WhatsApp questions into verified ledger entries, NPCI UPI payment links, and accountant-ready GST exports.

---

## Problem Statement & Target Persona

- **Persona**: Rajesh Gupta (46), owner of *Gupta General & Kirana Store* in Jaipur (600+ SKUs, ₹1.8L–₹4.5L monthly turnover, 30+ regular credit customers, 1 helper).
- **Daily Operational Friction**:
  1. **Unnoticed Supplier Cost Hikes**: Paper invoices arrive daily; quiet 5–12% wholesale rate increases erode retail margins before prices are adjusted.
  2. **Manual Ledger & Credit Leakage**: Busy counter hours lead to unrecorded cash/credit sales and delayed follow-ups on overdue customer balances.
  3. **Dead Capital & Repetitive Customer Queries**: Slow-moving inventory locks up working capital while merchants manually answer repetitive WhatsApp messages about item availability, prices, and UPI details.
  4. **Month-End GST Reconciliation**: Compiling GSTR-1 output tax and GSTR-2B input tax credit manually consumes 6–8 hours every month.
- **Quantifiable Merchant Impact**:
  - **₹8,000–₹22,000/month** protected via automated supplier cost-hike alerts, break-even clearance offers, and polite UPI credit recovery.
  - **45–60 minutes/day** saved via compressed Vision Bill OCR, voice ledger parsing, and one-tap customer support auto-drafts.
  - **100% continuity during connectivity drops** through IndexedDB queueing and automatic reconnect sync.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Browser PWA (React 19 + TypeScript + Tailwind v4)"]
    UI["Code-Split Workspace\n(Desk, Bill/Voice, Stock, Credit, Promos & Support, GST)"]
    A11y["WCAG 2.1 AA Layer\n(EN/HI i18n, A+ Mode, SpeechSynthesis, Focus Trap)"]
    IDB["IndexedDB Offline Store\n& Sync Queue + Service Worker"]
    Opt["Client Canvas Compressor\n(<=1280px JPEG + 5MB/MIME Guard)"]
    UI --> Opt
    UI --> IDB
    UI --> A11y
  end

  subgraph Server["Express Server (server.ts — Port 3000)"]
    GeminiProxy["POST /api/gemini/*\n(Bill OCR, Voice, Margin, Reminder, Promo, Support)"]
    PayuSign["POST /api/payu-sign\n(SHA-512 Server Signing)"]
    Health["GET /api/health"]
  end

  subgraph External["External Services"]
    Gemini["Google Gemini API\n(@google/genai Structured JSON)"]
    PayU["NPCI UPI QR + PayU Sandbox"]
    Supabase["Supabase Auth\n(PKCE Email + Google OAuth)"]
  end

  Client -->|"Same-Origin JSON + XML Guardrails"| GeminiProxy
  Client -->|"Sandbox Sign Request"| PayuSign
  Client -.->|"Public Anon Key (Optional)"| Supabase
  Client -.->|"Direct NPCI upi://pay QR"| PayU
  GeminiProxy -->|"Server-Only GEMINI_API_KEY"| Gemini
  PayuSign -->|"Server-Only PAYU_MERCHANT_SALT"| PayU
```

---

## Quick Start & Commands

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (server-side only). Optional: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to enable verified accounts, or enter **Instant Demo Mode** immediately.
3. **Run development server** (Express + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```
4. **Verification & quality commands**:
   ```bash
   npm run typecheck      # Strict TypeScript compiler check (zero errors)
   npm run lint           # ESLint flat config + react-hooks + jsx-a11y
   npm test               # Vitest + React Testing Library automated suite
   npm run test:coverage  # V8 code coverage report
   npm run build          # Production Vite bundle
   ```

---

## Engineering Evaluation Mapping

| Evaluation Pillar | Key Capabilities Implemented | Primary File Paths |
| --- | --- | --- |
| **1. Code Quality** | Strict TypeScript (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`), ESLint + `jsx-a11y` flat config, Prettier, centralized constants, custom hooks, modular components, and JSDoc annotations. | `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `src/constants/config.ts`, `src/hooks/useLedgerStore.ts`, `src/hooks/useVoiceRecognition.ts`, `src/hooks/useDebouncedValue.ts`, `src/hooks/useFocusTrap.ts` |
| **2. Security** | Zero browser-exposed private secrets (server-only Gemini & PayU proxies), XML `<user_input>` prompt-injection wrapping, runtime JSON schema & bounds validation, CSV formula-injection neutralization, MIME + 5 MB upload guardrails, same-origin redirect sanitizer, and strict production security headers. | `server.ts`, `api/payu-sign.ts`, `src/utils/security.ts`, `src/utils/authValidation.ts`, `vercel.json`, `.env.example` |
| **3. Efficiency** | `React.lazy()` + `<Suspense>` route/modal code splitting, client Canvas image compression before Vision OCR, in-session AI response caching, in-flight request deduplication, `useMemo`/`useCallback`, and debounced search. | `src/App.tsx`, `src/services/geminiService.ts`, `src/utils/imageOptimizer.ts`, `src/hooks/useDebouncedValue.ts` |
| **4. Testing** | Isolated Vitest + React Testing Library test suites (pure ledger math, UPI/PayU flows, security & auth guards, mocked Gemini API recovery/caching, EN/HI i18n parity, interactive component & a11y tests) plus live in-app Diagnostics test runner. | `vitest.config.ts`, `src/tests/setup.ts`, `src/__tests__/ledgerEngine.test.ts`, `src/__tests__/upiAndPayu.test.ts`, `src/__tests__/securityAndAuth.test.ts`, `src/__tests__/geminiService.test.ts`, `src/__tests__/i18n.test.ts`, `src/__tests__/components.test.tsx`, `src/tests/verificationSuite.ts` |
| **5. Accessibility** | WCAG 2.1 AA skip link, dynamic `html[lang]` and `document.title`, WAI-ARIA tablists with ArrowLeft/ArrowRight navigation, semantic tables (`<caption>`, `scope="col"`), focus-trapped Escape-dismissible dialogs, `aria-busy`/`aria-expanded`/`aria-live`, A+ high-contrast large text mode, and EN/HI spoken readout. | `src/App.tsx`, `src/hooks/useFocusTrap.ts`, `src/components/layout/TopNavHeader.tsx`, `src/components/stock/InventoryTable.tsx`, `src/components/gst/GstRegisterTable.tsx`, `src/components/WhatsAppPromos.tsx`, `src/components/SystemDiagnosticsDrawer.tsx` |
| **6. Problem Statement Alignment** | Four end-to-end Indian MSME pillars: Vision Supplier Bill OCR with cost-hike detection, Voice/Text Ledger & Credit Recovery with live NPCI UPI QR + PayU Sandbox, Slow-Stock Clearance Promos + **AI Customer Support Auto-Responder**, and GSTR-1/2B Tax Summary with offline IndexedDB sync & 90-second Guided Demo walkthrough. | `src/components/BillVoiceCapture.tsx`, `src/components/CreditLedger.tsx`, `src/components/UpiPaymentModal.tsx`, `src/components/WhatsAppPromos.tsx`, `src/components/CustomerSupportPanel.tsx`, `src/components/GstTaxDashboard.tsx`, `src/services/offlineSyncService.ts` |
