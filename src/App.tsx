import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Compass,
  IndianRupee,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  ReceiptIndianRupee,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Store,
  Tag,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AiTraceEntry,
  AppLanguage,
  CustomerAccount,
  ExtractedBill,
  InventoryItem,
  ModuleId,
  OfflineQueueItem,
  ParsedVoiceAction,
  PromoCampaignPlan,
  StoreProfile,
} from './types/domain';
import { LanguageContext, translate, useTranslation, type TranslationKey } from './i18n/useTranslation';
import { AuthProvider, useAuth } from './context/AuthContext';
import { createInitialStores } from './data/demoStores';
import {
  applySupplierBillToStore,
  applyVoiceActionsToStore,
  settleCustomerPayment,
  undoLedgerEntry,
} from './utils/ledgerEngine';
import {
  clearOfflineQueue,
  clearWorkspaceIdb,
  enqueueOfflineItem,
  getOfflineQueue,
  loadWorkspaceFromIdb,
  removeOfflineQueueItem,
  saveWorkspaceToIdb,
  updateOfflineQueueItem,
} from './services/offlineSyncService';
import { parseVoiceLedger, scanSupplierBill } from './services/geminiService';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  safeGetStringStorage,
  safeSetStringStorage,
  speakReadout,
  stopReadout,
} from './utils/safeStorage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TodaysDesk } from './components/TodaysDesk';
import { BillVoiceCapture } from './components/BillVoiceCapture';
import { StockMargins } from './components/StockMargins';
import { CreditLedger } from './components/CreditLedger';
import { WhatsAppPromos } from './components/WhatsAppPromos';
import { GstTaxDashboard } from './components/GstTaxDashboard';
import { UpiPaymentModal } from './components/UpiPaymentModal';
import { SystemDiagnosticsDrawer } from './components/SystemDiagnosticsDrawer';
import { WalkthroughBar, type WalkthroughProgress } from './components/WalkthroughBar';
import {
  PaymentReceiptModal,
  type PrintableReceiptData,
} from './components/PaymentReceiptModal';
import { DailyClosingModal } from './components/DailyClosingModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthPage } from './components/auth/AuthPage';

const LANG_STORAGE_KEY = 'dukaanos_lang_v2';
const STORE_ID_KEY = 'dukaanos_active_store_v2';
const VOICE_READOUT_KEY = 'dukaanos_voice_readout_v1';
const LARGE_TEXT_KEY = 'dukaanos_large_text_v1';
const WALKTHROUGH_DISMISSED_KEY = 'dukaanos_walkthrough_dismissed_v1';

function DukaanWorkspace() {
  const { lang, setLang, t } = useTranslation();
  const { accessMode, profile, isPasswordRecovery, openAuthScreen, signOut } = useAuth();

  const [stores, setStores] = useState<StoreProfile[]>(() => createInitialStores());
  const [idbLoaded, setIdbLoaded] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState<string>(() =>
    safeGetStringStorage(STORE_ID_KEY, 'gupta-grocery')
  );
  const [activeModule, setActiveModule] = useState<ModuleId>('desk');
  const [focusedEntityId, setFocusedEntityId] = useState<string | undefined>(undefined);

  // Accessibility Preferences (Voice Readout + High-Contrast A+ Mode)
  const [voiceReadoutEnabled, setVoiceReadoutEnabled] = useState<boolean>(
    () => safeGetStringStorage(VOICE_READOUT_KEY, 'off') === 'on'
  );
  const [largeTextEnabled, setLargeTextEnabled] = useState<boolean>(
    () => safeGetStringStorage(LARGE_TEXT_KEY, 'off') === 'on'
  );

  // Guided Demo Mode (Evaluator Walkthrough)
  const [walkthroughOpen, setWalkthroughOpen] = useState<boolean>(
    () => safeGetStringStorage(WALKTHROUGH_DISMISSED_KEY, 'open') !== 'dismissed'
  );
  const [walkthroughProgress, setWalkthroughProgress] = useState<WalkthroughProgress>({
    billScanned: false,
    voiceParsed: false,
    upiTested: false,
    testsOpened: false,
  });

  // Diagnostics & Modals
  const [traces, setTraces] = useState<AiTraceEntry[]>([]);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [dailyClosingOpen, setDailyClosingOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);
  const [upiModalState, setUpiModalState] = useState<{
    open: boolean;
    customer: CustomerAccount | null;
  }>({ open: false, customer: null });

  // Offline-first Sync Layer
  const { isOnline, simulatedOffline, toggleSimulatedOffline } = useOnlineStatus();
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Live polite screen-reader announcer & toast banner
  const [announcement, setAnnouncement] = useState('');

  const announce = useCallback(
    (msg: string) => {
      setAnnouncement(msg);
      if (voiceReadoutEnabled) {
        speakReadout(msg, lang);
      }
    },
    [voiceReadoutEnabled, lang]
  );

  // Sync High-Contrast Large Text mode to root HTML element
  useEffect(() => {
    document.documentElement.classList.toggle('a11y-large-text', largeTextEnabled);
    safeSetStringStorage(LARGE_TEXT_KEY, largeTextEnabled ? 'on' : 'off');
  }, [largeTextEnabled]);

  // Persist voice readout preference
  useEffect(() => {
    safeSetStringStorage(VOICE_READOUT_KEY, voiceReadoutEnabled ? 'on' : 'off');
    if (!voiceReadoutEnabled) {
      stopReadout();
    }
  }, [voiceReadoutEnabled]);

  // Load persisted workspace & sync queue from IndexedDB on boot
  useEffect(() => {
    let active = true;
    Promise.all([loadWorkspaceFromIdb(), getOfflineQueue()]).then(([savedStores, queue]) => {
      if (!active) return;
      if (savedStores && savedStores.length > 0 && savedStores[0].gstRecords) {
        setStores(savedStores);
      }
      setOfflineQueue(queue);
      setIdbLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace to IndexedDB whenever stores update
  useEffect(() => {
    if (!idbLoaded) return;
    saveWorkspaceToIdb(stores).catch(() => {
      // ignore IndexedDB quota issues
    });
  }, [stores, idbLoaded]);

  useEffect(() => {
    safeSetStringStorage(STORE_ID_KEY, activeStoreId);
  }, [activeStoreId]);

  // Auto-dismiss visual toast after 4.5s
  useEffect(() => {
    if (!announcement) return;
    const timer = setTimeout(() => setAnnouncement(''), 4500);
    return () => clearTimeout(timer);
  }, [announcement]);

  const activeStore = useMemo(
    () => stores.find((s) => s.id === activeStoreId) || stores[0],
    [stores, activeStoreId]
  );

  const updateStoreById = useCallback(
    (storeId: string, updater: (prev: StoreProfile) => StoreProfile) => {
      setStores((prev) => prev.map((s) => (s.id === storeId ? updater(s) : s)));
    },
    []
  );

  const addTrace = useCallback((trace: AiTraceEntry) => {
    setTraces((prev) => [trace, ...prev].slice(0, 30));
    if (trace.feature === 'Vision Bill OCR') {
      setWalkthroughProgress((p) => ({ ...p, billScanned: true }));
    } else if (trace.feature === 'Voice & Text Ledger Parser') {
      setWalkthroughProgress((p) => ({ ...p, voiceParsed: true }));
    }
  }, []);

  // Queue items offline in IndexedDB
  const handleQueueOfflineVoice = useCallback(
    async (utterance: string) => {
      const item: OfflineQueueItem = {
        id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
        storeId: activeStore.id,
        lang,
        kind: 'VOICE_COMMAND',
        utterance,
        status: 'queued',
      };
      await enqueueOfflineItem(item);
      setOfflineQueue((prev) => [...prev, item]);
      announce(t('queuedOfflineNotice'));
    },
    [activeStore.id, lang, announce, t]
  );

  const handleQueueOfflineBill = useCallback(
    async (payload: {
      imageBase64: string;
      mimeType: string;
      label: string;
      compressionSummary?: string;
    }) => {
      const item: OfflineQueueItem = {
        id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
        storeId: activeStore.id,
        lang,
        kind: 'BILL_IMAGE',
        imageBase64: payload.imageBase64,
        mimeType: payload.mimeType,
        label: payload.label,
        compressionSummary: payload.compressionSummary,
        status: 'queued',
      };
      await enqueueOfflineItem(item);
      setOfflineQueue((prev) => [...prev, item]);
      announce(t('queuedOfflineNotice'));
    },
    [activeStore.id, lang, announce, t]
  );

  // Sync offline IndexedDB queue to Gemini & local state once online
  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline || isSyncing) return;
    const queue = await getOfflineQueue();
    if (queue.length === 0) return;

    setIsSyncing(true);
    let syncedCount = 0;

    for (const item of queue) {
      const targetStore = stores.find((s) => s.id === item.storeId) || stores[0];
      const syncingItem: OfflineQueueItem = { ...item, status: 'syncing' };
      await updateOfflineQueueItem(syncingItem);
      setOfflineQueue((prev) => prev.map((q) => (q.id === item.id ? syncingItem : q)));

      try {
        if (item.kind === 'VOICE_COMMAND') {
          const res = await parseVoiceLedger({
            utterance: item.utterance,
            store: targetStore,
            lang: item.lang,
          });
          addTrace(res.trace);
          if (res.data.actions.length > 0) {
            updateStoreById(targetStore.id, (prev) =>
              applyVoiceActionsToStore(prev, res.data.actions).updatedStore
            );
          }
        } else {
          const res = await scanSupplierBill({
            imageBase64: item.imageBase64,
            mimeType: item.mimeType,
            store: targetStore,
            lang: item.lang,
            compressionSummary: item.compressionSummary,
          });
          addTrace(res.trace);
          updateStoreById(targetStore.id, (prev) =>
            applySupplierBillToStore(prev, res.data).updatedStore
          );
        }

        await removeOfflineQueueItem(item.id);
        setOfflineQueue((prev) => prev.filter((q) => q.id !== item.id));
        syncedCount += 1;
      } catch (err) {
        const failedItem: OfflineQueueItem = {
          ...item,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Sync failed',
        };
        await updateOfflineQueueItem(failedItem);
        setOfflineQueue((prev) => prev.map((q) => (q.id === item.id ? failedItem : q)));
      }
    }

    setIsSyncing(false);
    if (syncedCount > 0) {
      announce(t('syncedSuccessToast'));
    }
  }, [isOnline, isSyncing, stores, addTrace, updateStoreById, announce, t]);

  useEffect(() => {
    if (isOnline && offlineQueue.some((q) => q.status === 'queued')) {
      syncOfflineQueue();
    }
  }, [isOnline, offlineQueue, syncOfflineQueue]);

  // If signed out or returning from password recovery, render the AuthPage
  if (accessMode === 'signed_out' || isPasswordRecovery) {
    return <AuthPage />;
  }

  // Store mutation handlers
  const handleCommitVoiceActions = (actions: ParsedVoiceAction[]) => {
    updateStoreById(activeStore.id, (prev) => applyVoiceActionsToStore(prev, actions).updatedStore);
    setWalkthroughProgress((p) => ({ ...p, voiceParsed: true }));
    announce(
      lang === 'hi'
        ? `${actions.length} प्रविष्टियाँ बही-खाते में दर्ज की गईं।`
        : `Committed ${actions.length} ledger actions to workspace.`
    );
  };

  const handlePostSupplierBill = (bill: ExtractedBill) => {
    updateStoreById(activeStore.id, (prev) => applySupplierBillToStore(prev, bill).updatedStore);
    setWalkthroughProgress((p) => ({ ...p, billScanned: true }));
    announce(
      lang === 'hi'
        ? `बिल दर्ज हुआ। ${bill.lineItems.length} आइटम स्टॉक में जोड़े गए, कुल ₹${bill.grandTotal}।`
        : `Bill posted. ${bill.lineItems.length} items added to inventory totaling ₹${bill.grandTotal}.`
    );
  };

  const handleUndoEntry = (entryId: string) => {
    updateStoreById(activeStore.id, (prev) => undoLedgerEntry(prev, entryId));
    announce(lang === 'hi' ? 'अंतिम प्रविष्टि पूर्ववत की गई।' : 'Ledger entry undone.');
  };

  const handleAdjustStock = (itemId: string, delta: number) => {
    updateStoreById(activeStore.id, (prev) => {
      const target = prev.inventory.find((i) => i.id === itemId);
      if (!target) return prev;
      const nextStock = Math.max(0, target.inStock + delta);
      return {
        ...prev,
        inventory: prev.inventory.map((i) =>
          i.id === itemId ? { ...i, inStock: nextStock } : i
        ),
        ledger: [
          {
            id: `le_adj_${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'STOCK_ADJUST' as const,
            title: `Stock Adjusted — ${target.name}`,
            titleHi: `स्टॉक समायोजन — ${target.nameHi}`,
            detail: `${delta > 0 ? `+${delta}` : delta} ${target.unit} (now ${nextStock})`,
            detailHi: `${delta > 0 ? `+${delta}` : delta} ${target.unitHi} (अब ${nextStock})`,
          },
          ...prev.ledger,
        ].slice(0, 60),
      };
    });
  };

  const handleAddItem = (item: Omit<InventoryItem, 'id'>) => {
    updateStoreById(activeStore.id, (prev) => ({
      ...prev,
      inventory: [{ ...item, id: `sku_${Date.now()}` }, ...prev.inventory],
    }));
    announce(lang === 'hi' ? 'नया आइटम इन्वेंटरी में जोड़ा गया।' : 'New item added to inventory.');
  };

  const handleAddCredit = (customerId: string, amount: number, note: string) => {
    const today = new Date().toISOString().slice(0, 10);
    updateStoreById(activeStore.id, (prev) => {
      const cust = prev.customers.find((c) => c.id === customerId);
      if (!cust) return prev;
      return {
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                pendingBalance: c.pendingBalance + amount,
                lastTransactionDate: today,
                lastTransactionNote: note,
                lastTransactionNoteHi: note,
                history: [
                  {
                    id: `ct_${Date.now()}`,
                    date: today,
                    type: 'credit' as const,
                    amount,
                    note,
                    mode: 'CREDIT' as const,
                  },
                  ...c.history,
                ],
              }
            : c
        ),
        ledger: [
          {
            id: `le_cr_${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'CREDIT_ADD' as const,
            title: `Credit Added — ${cust.name}`,
            titleHi: `उधार दर्ज — ${cust.nameHi}`,
            detail: note,
            detailHi: note,
            amount,
            paymentMode: 'CREDIT' as const,
          },
          ...prev.ledger,
        ].slice(0, 60),
      };
    });
  };

  const handleUpiOrCashPayment = (payload: {
    customerId?: string;
    amount: number;
    utr: string;
    note: string;
    mode: 'UPI' | 'CASH';
  }) => {
    if (payload.mode === 'UPI') {
      setWalkthroughProgress((p) => ({ ...p, upiTested: true }));
    }
    if (payload.customerId) {
      updateStoreById(activeStore.id, (prev) =>
        settleCustomerPayment(prev, {
          customerId: payload.customerId!,
          amount: payload.amount,
          mode: payload.mode,
          utr: payload.utr,
          note: payload.note,
        })
      );
    } else {
      updateStoreById(activeStore.id, (prev) => ({
        ...prev,
        cashCollectedToday: prev.cashCollectedToday + payload.amount,
        ledger: [
          {
            id: `le_qpay_${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'SALE' as const,
            title: `Quick UPI Counter Collection`,
            titleHi: `त्वरित यूपीआई काउंटर भुगतान`,
            detail: `${payload.note} · ${payload.utr}`,
            detailHi: `${payload.note} · ${payload.utr}`,
            amount: payload.amount,
            paymentMode: 'UPI' as const,
            utr: payload.utr,
          },
          ...prev.ledger,
        ].slice(0, 60),
      }));
    }
    announce(
      lang === 'hi'
        ? `₹${payload.amount} का भुगतान सफलतापूर्वक दर्ज किया गया।`
        : `Recorded ₹${payload.amount} payment to live ledger.`
    );
  };

  const handleLogReminderSent = (customerId: string, message: string) => {
    const now = new Date().toISOString();
    updateStoreById(activeStore.id, (prev) => {
      const cust = prev.customers.find((c) => c.id === customerId);
      if (!cust) return prev;
      return {
        ...prev,
        estimatedSaved: prev.estimatedSaved + 150,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, lastReminderSentAt: now } : c
        ),
        ledger: [
          {
            id: `le_rem_${Date.now()}`,
            timestamp: now,
            type: 'REMINDER_SENT' as const,
            title: `WhatsApp Reminder — ${cust.name}`,
            titleHi: `व्हाट्सएप रिमाइंडर — ${cust.nameHi}`,
            detail: message.slice(0, 80),
            detailHi: message.slice(0, 80),
          },
          ...prev.ledger,
        ].slice(0, 60),
      };
    });
  };

  const handleLogPromoLaunched = (plan: PromoCampaignPlan) => {
    updateStoreById(activeStore.id, (prev) => ({
      ...prev,
      estimatedSaved: prev.estimatedSaved + Math.round(plan.estimatedCapitalFreed * 0.15),
      ledger: [
        {
          id: `le_promo_${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'PROMO_LAUNCHED' as const,
          title: `Clearance Offer — ${plan.campaignTitle}`,
          titleHi: `क्लियरेंस ऑफ़र — ${plan.campaignTitle}`,
          detail: `Offer ₹${plan.offerPrice} (Break-even ₹${plan.breakEvenCost})`,
          detailHi: `ऑफ़र ₹${plan.offerPrice} (न्यूनतम लागत ₹${plan.breakEvenCost})`,
          amount: plan.offerPrice,
        },
        ...prev.ledger,
      ].slice(0, 60),
    }));
  };

  const handleResetDemo = async () => {
    await clearWorkspaceIdb();
    await clearOfflineQueue();
    setStores(createInitialStores());
    setOfflineQueue([]);
    setTraces([]);
    setWalkthroughProgress({
      billScanned: false,
      voiceParsed: false,
      upiTested: false,
      testsOpened: false,
    });
    announce(lang === 'hi' ? 'डेमो डेटा रीसेट कर दिया गया है।' : 'Workspace demo data reset.');
  };

  const handleWalkthroughStep = (step: 1 | 2 | 3 | 4) => {
    if (step === 1) {
      setActiveModule('capture');
    } else if (step === 2) {
      setActiveModule('desk');
    } else if (step === 3) {
      const overdue = activeStore.customers.find((c) => c.pendingBalance > 0) ?? null;
      setActiveModule('credit');
      if (overdue) setFocusedEntityId(overdue.id);
      setUpiModalState({ open: true, customer: overdue });
    } else {
      setDiagnosticsOpen(true);
      setWalkthroughProgress((p) => ({ ...p, testsOpened: true }));
    }
  };

  const navItems: Array<{
    id: ModuleId;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'desk', label: t('navDesk'), shortLabel: t('navDeskShort'), icon: LayoutDashboard },
    { id: 'capture', label: t('navCapture'), shortLabel: t('navCaptureShort'), icon: Camera },
    { id: 'stock', label: t('navStock'), shortLabel: t('navStockShort'), icon: Package },
    { id: 'credit', label: t('navCredit'), shortLabel: t('navCreditShort'), icon: IndianRupee },
    { id: 'promos', label: t('navPromos'), shortLabel: t('navPromosShort'), icon: Tag },
    { id: 'gst', label: t('navGst'), shortLabel: t('navGstShort'), icon: ReceiptIndianRupee },
  ];

  const isPrintModalActive = Boolean(activeReceipt || dailyClosingOpen);

  return (
    <ErrorBoundary lang={lang} onRestoreCleanState={handleResetDemo}>
      <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex flex-col">
        {/* Main App Chrome (hidden on print when receipt/closing modal is open) */}
        <div className={isPrintModalActive ? 'no-print flex-1 flex flex-col' : 'flex-1 flex flex-col'}>
          {/* WCAG 2.1 AA Skip Link */}
          <a
            href="#workspace-main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#14532D] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
          >
            {t('skipToMain')}
          </a>

          {/* Screen-Reader Live Region + Subtle Toast */}
          <div role="status" aria-live="polite" className="sr-only">
            {announcement}
          </div>
          {announcement && (
            <div className="no-print fixed bottom-20 lg:bottom-5 right-5 z-40 max-w-sm rounded-md border border-[#14532D] bg-[#1C1917] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
              {announcement}
            </div>
          )}

          {/* Top Bar */}
          <header className="sticky top-0 z-30 border-b border-[#DDD6CB] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              {/* Brand + Store Switcher */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-8 h-8 rounded-md bg-[#14532D] flex items-center justify-center text-white font-bold text-sm font-mono">
                    D
                  </div>
                  <span className="font-bold text-sm tracking-tight text-[#1C1917]">
                    {t('appName')}
                  </span>
                </div>

                <div className="h-5 w-px bg-[#DDD6CB] hidden sm:block" aria-hidden="true" />

                <div className="flex items-center gap-1.5 min-w-0">
                  <Store
                    className="w-4 h-4 text-[#57534E] shrink-0 hidden sm:block"
                    aria-hidden="true"
                  />
                  <select
                    aria-label={t('switchStoreAria')}
                    value={activeStore.id}
                    onChange={(e) => setActiveStoreId(e.target.value)}
                    className="max-w-[180px] sm:max-w-[220px] truncate rounded-md border border-[#DDD6CB] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {lang === 'hi' ? s.shortNameHi : s.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Right Utility Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Strict Language Toggle: English | हिन्दी */}
                <div
                  role="group"
                  aria-label={t('languageToggleAria')}
                  className="inline-flex rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-0.5 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={lang === 'en'}
                    onClick={() => setLang('en')}
                    className={`rounded px-2 py-1 font-semibold transition-colors ${
                      lang === 'en'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#44403C] hover:text-[#1C1917]'
                    }`}
                  >
                    {t('langEnglish')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={lang === 'hi'}
                    onClick={() => setLang('hi')}
                    className={`rounded px-2 py-1 font-semibold transition-colors ${
                      lang === 'hi'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#44403C] hover:text-[#1C1917]'
                    }`}
                  >
                    {t('langHindi')}
                  </button>
                </div>

                {/* Spoken Voice Readout Toggle */}
                <button
                  type="button"
                  aria-pressed={voiceReadoutEnabled}
                  aria-label={
                    voiceReadoutEnabled ? t('voiceReadoutOnAria') : t('voiceReadoutOffAria')
                  }
                  title={voiceReadoutEnabled ? t('voiceReadoutOnAria') : t('voiceReadoutOffAria')}
                  onClick={() => {
                    const next = !voiceReadoutEnabled;
                    setVoiceReadoutEnabled(next);
                    if (next) {
                      speakReadout(
                        lang === 'hi' ? 'बोलकर सुनाना चालू है।' : 'Voice readout enabled.',
                        lang
                      );
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    voiceReadoutEnabled
                      ? 'border-[#14532D] bg-[#ECFDF5] text-[#14532D]'
                      : 'border-[#DDD6CB] bg-white text-[#57534E] hover:bg-[#F7F5F0]'
                  }`}
                >
                  {voiceReadoutEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden xl:inline">{t('voiceReadoutLabel')}</span>
                </button>

                {/* High-Contrast / Large Text (A+) Toggle */}
                <button
                  type="button"
                  aria-pressed={largeTextEnabled}
                  aria-label={t('largeTextToggleAria')}
                  title={t('largeTextToggleAria')}
                  onClick={() => setLargeTextEnabled((prev) => !prev)}
                  className={`rounded-md border px-2 py-1.5 text-xs font-bold font-mono transition-colors ${
                    largeTextEnabled
                      ? 'border-[#14532D] bg-[#14532D] text-white'
                      : 'border-[#DDD6CB] bg-white text-[#44403C] hover:bg-[#F7F5F0]'
                  }`}
                >
                  {t('largeTextLabel')}
                </button>

                {/* Guided Demo reopen button (only if dismissed) */}
                {!walkthroughOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setWalkthroughOpen(true);
                      safeSetStringStorage(WALKTHROUGH_DISMISSED_KEY, 'open');
                    }}
                    aria-label={t('walkthroughToggleBtn')}
                    title={t('walkthroughToggleBtn')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
                  >
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden xl:inline">{t('walkthroughToggleBtn')}</span>
                  </button>
                )}

                {/* Offline-First Connectivity & Sync Control */}
                <button
                  type="button"
                  onClick={toggleSimulatedOffline}
                  aria-label={simulatedOffline ? t('goOnlineLabel') : t('simulateOfflineLabel')}
                  title={simulatedOffline ? t('goOnlineLabel') : t('simulateOfflineLabel')}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    isOnline
                      ? 'border-[#DDD6CB] bg-white text-[#14532D] hover:bg-[#F7F5F0]'
                      : 'border-[#92400E] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  {isOnline ? (
                    <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden lg:inline">
                    {isOnline ? t('onlineStatus') : t('offlineStatus')}
                  </span>
                  {offlineQueue.length > 0 && (
                    <span className="font-mono text-[11px] font-bold">({offlineQueue.length})</span>
                  )}
                </button>

                {offlineQueue.length > 0 && isOnline && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={syncOfflineQueue}
                    className="inline-flex items-center gap-1 rounded-md bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3D21] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isSyncing ? t('syncingLabel') : t('syncNowBtn')}</span>
                  </button>
                )}

                <PWAInstallButton />

                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                  <span className="hidden md:inline">{t('diagnosticsBtn')}</span>
                  <span className="md:hidden">{t('diagnosticsShort')}</span>
                </button>

                {/* Auth Badge & Sign In / Sign Out */}
                {accessMode === 'verified' && profile ? (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] pl-2.5 pr-1 py-1 text-xs">
                    <UserCheck className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" />
                    <span className="hidden xl:inline font-semibold text-[#14532D] max-w-[110px] truncate">
                      {profile.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      aria-label={t('authSignOutBtn')}
                      title={t('authSignOutBtn')}
                      className="inline-flex items-center gap-1 rounded bg-white border border-[#BBF7D0] px-2 py-0.5 text-[11px] font-semibold text-[#14532D] hover:bg-[#F7F5F0]"
                    >
                      <LogOut className="w-3 h-3" aria-hidden="true" />
                      <span className="hidden sm:inline">{t('authSignOutBtn')}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={openAuthScreen}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F7F5F0]"
                    title={t('authDemoBadge')}
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                    <span className="hidden sm:inline">{t('authSwitchAccountBtn')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetDemo}
                  aria-label={t('resetDemoBtn')}
                  title={t('resetDemoBtn')}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DDD6CB] bg-white px-2 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F7F5F0]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Offline Mode Banner when offline or queue pending */}
            {(!isOnline || offlineQueue.length > 0) && (
              <div
                role="status"
                className="border-t border-[#FDE68A] bg-[#FFFBEB] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]"
              >
                <div className="flex items-center gap-2 font-medium">
                  <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {!isOnline
                      ? `${t('offlineModeBanner')} — ${offlineQueue.length} ${t('queuedCountLabel')}`
                      : `${offlineQueue.length} ${t('queuedCountLabel')}`}
                  </span>
                </div>
                {!isOnline && (
                  <button
                    type="button"
                    onClick={toggleSimulatedOffline}
                    className="font-semibold underline hover:text-[#78350F]"
                  >
                    {t('goOnlineLabel')}
                  </button>
                )}
              </div>
            )}
          </header>

          {/* Dismissible 90-Second Guided Demo Mode Walkthrough Bar */}
          {walkthroughOpen && (
            <WalkthroughBar
              progress={walkthroughProgress}
              onSelectStep={handleWalkthroughStep}
              onDismiss={() => {
                setWalkthroughOpen(false);
                safeSetStringStorage(WALKTHROUGH_DISMISSED_KEY, 'dismissed');
              }}
            />
          )}

          {/* Body Layout: Left Nav Rail (Desktop) + Workspace Main */}
          <div className="flex-1 flex min-h-0">
            <aside className="hidden lg:flex lg:flex-col w-[232px] shrink-0 border-r border-[#DDD6CB] bg-white p-3 justify-between">
              <nav aria-label="Workspace navigation" className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        setActiveModule(item.id);
                        setFocusedEntityId(undefined);
                      }}
                      className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#14532D] text-white'
                          : 'text-[#44403C] hover:bg-[#F7F5F0] hover:text-[#1C1917]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="rounded-md border border-[#DDD6CB] bg-[#F7F5F0] p-3 text-[11px] space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#1C1917] truncate">
                    {accessMode === 'verified' && profile
                      ? profile.displayName
                      : lang === 'hi'
                      ? activeStore.ownerNameHi
                      : activeStore.ownerName}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-semibold shrink-0 ${
                      accessMode === 'verified'
                        ? 'bg-[#ECFDF5] text-[#14532D]'
                        : 'bg-white text-[#57534E] border border-[#DDD6CB]'
                    }`}
                  >
                    {accessMode === 'verified' ? t('authVerifiedBadge') : t('authDemoBadge')}
                  </span>
                </div>
                <div className="font-mono text-[#14532D] truncate">{activeStore.upiId}</div>
                <div className="font-mono text-[#57534E]">GSTIN: {activeStore.gstin}</div>
              </div>
            </aside>

            {/* Main Workspace */}
            <main
              id="workspace-main"
              tabIndex={-1}
              className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1360px] w-full mx-auto"
            >
              {activeModule === 'desk' && (
                <TodaysDesk
                  store={activeStore}
                  isOnline={isOnline}
                  onCommitVoiceActions={handleCommitVoiceActions}
                  onQueueOfflineVoice={handleQueueOfflineVoice}
                  onUndoEntry={handleUndoEntry}
                  onAddTrace={addTrace}
                  onNavigate={(mod, entityId) => {
                    setActiveModule(mod);
                    setFocusedEntityId(entityId);
                  }}
                  onOpenQuickUpi={() => setUpiModalState({ open: true, customer: null })}
                  onOpenDailyClosing={() => setDailyClosingOpen(true)}
                />
              )}

              {activeModule === 'capture' && (
                <BillVoiceCapture
                  store={activeStore}
                  isOnline={isOnline}
                  onPostSupplierBill={handlePostSupplierBill}
                  onCommitVoiceActions={handleCommitVoiceActions}
                  onQueueOfflineVoice={handleQueueOfflineVoice}
                  onQueueOfflineBill={handleQueueOfflineBill}
                  onAddTrace={addTrace}
                />
              )}

              {activeModule === 'stock' && (
                <StockMargins
                  store={activeStore}
                  isOnline={isOnline}
                  onAdjustStock={handleAdjustStock}
                  onAddItem={handleAddItem}
                  onLaunchPromoForItem={(itemId) => {
                    setFocusedEntityId(itemId);
                    setActiveModule('promos');
                  }}
                  onAddTrace={addTrace}
                />
              )}

              {activeModule === 'credit' && (
                <CreditLedger
                  store={activeStore}
                  isOnline={isOnline}
                  initialCustomerId={focusedEntityId}
                  onAddCredit={handleAddCredit}
                  onRecordCashPayment={(customerId, amount) => {
                    const cust = activeStore.customers.find((c) => c.id === customerId);
                    handleUpiOrCashPayment({
                      customerId,
                      amount,
                      utr: '',
                      note: lang === 'hi' ? 'नकद भुगतान' : 'Cash settlement',
                      mode: 'CASH',
                    });
                    setActiveReceipt({
                      receiptNumber: `CSH-${Date.now().toString().slice(-6)}`,
                      timestamp: new Date().toISOString(),
                      customerName: cust
                        ? lang === 'hi'
                          ? cust.nameHi
                          : cust.name
                        : lang === 'hi'
                        ? 'ग्राहक'
                        : 'Customer',
                      paymentMode: 'CASH',
                      utr: 'CASH-COUNTER',
                      description: lang === 'hi' ? 'नकद उधार भुगतान' : 'Cash credit settlement',
                      amount,
                      status: 'PAID',
                    });
                  }}
                  onOpenUpiCollect={(customer) => setUpiModalState({ open: true, customer })}
                  onLogReminderSent={handleLogReminderSent}
                  onAddTrace={addTrace}
                />
              )}

              {activeModule === 'promos' && (
                <WhatsAppPromos
                  store={activeStore}
                  isOnline={isOnline}
                  initialItemId={focusedEntityId}
                  onLogPromoLaunched={handleLogPromoLaunched}
                  onAddTrace={addTrace}
                />
              )}

              {activeModule === 'gst' && (
                <GstTaxDashboard store={activeStore} onAnnounce={announce} />
              )}
            </main>
          </div>

          {/* Mobile Bottom Tab Bar (WCAG 44px touch targets) */}
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#DDD6CB] bg-white grid grid-cols-6"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveModule(item.id);
                    setFocusedEntityId(undefined);
                  }}
                  className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                    active ? 'text-[#14532D] bg-[#ECFDF5]/60' : 'text-[#57534E]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* UPI & PayU Collection Modal */}
        <UpiPaymentModal
          isOpen={upiModalState.open}
          onClose={() => setUpiModalState({ open: false, customer: null })}
          store={activeStore}
          customer={upiModalState.customer}
          onUpdateStoreVpa={(newVpa) => {
            updateStoreById(activeStore.id, (prev) => ({ ...prev, upiId: newVpa }));
            announce(lang === 'hi' ? 'स्टोर यूपीआई आईडी अपडेट की गई।' : 'Store UPI VPA updated.');
          }}
          onPaymentConfirmed={(payload) =>
            handleUpiOrCashPayment({ ...payload, mode: 'UPI' })
          }
          onOpenPrintableReceipt={(receipt) => setActiveReceipt(receipt)}
        />

        {/* Printable GST & UPI Payment Receipt Modal */}
        <PaymentReceiptModal
          isOpen={Boolean(activeReceipt)}
          onClose={() => setActiveReceipt(null)}
          store={activeStore}
          receipt={activeReceipt}
        />

        {/* Daily Closing Summary Modal */}
        <DailyClosingModal
          isOpen={dailyClosingOpen}
          onClose={() => setDailyClosingOpen(false)}
          store={activeStore}
        />

        {/* System Health, Automated Tests & AI Trace Drawer */}
        <SystemDiagnosticsDrawer
          isOpen={diagnosticsOpen}
          onClose={() => setDiagnosticsOpen(false)}
          traces={traces}
          onClearTraces={() => setTraces([])}
          offlineQueue={offlineQueue}
          isOnline={isOnline}
          onSyncNow={syncOfflineQueue}
          onTestsRun={() => setWalkthroughProgress((p) => ({ ...p, testsOpened: true }))}
        />
      </div>
    </ErrorBoundary>
  );
}

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    const saved = safeGetStringStorage(LANG_STORAGE_KEY, 'en');
    return saved === 'hi' ? 'hi' : 'en';
  });

  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
    safeSetStringStorage(LANG_STORAGE_KEY, lang);
  }, [lang]);

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);
  const langCtxValue = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  return (
    <LanguageContext.Provider value={langCtxValue}>
      <AuthProvider>
        <DukaanWorkspace />
      </AuthProvider>
    </LanguageContext.Provider>
  );
}
