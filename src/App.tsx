import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  IndianRupee,
  LayoutDashboard,
  Package,
  ReceiptIndianRupee,
  Tag,
} from 'lucide-react';
import { STORAGE_KEYS, TOAST_DISMISS_MS } from './constants/config';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useLedgerStore } from './hooks/useLedgerStore';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  LanguageContext,
  translate,
  useTranslation,
  type TranslationKey,
} from './i18n/useTranslation';
import type { AppLanguage, CustomerAccount, ModuleId } from './types/domain';
import {
  safeGetStringStorage,
  safeSetStringStorage,
  speakReadout,
  stopReadout,
} from './utils/safeStorage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TodaysDesk } from './components/TodaysDesk';
import { WalkthroughBar } from './components/WalkthroughBar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { SidebarRail, type NavItemConfig } from './components/layout/SidebarRail';
import { TopNavHeader } from './components/layout/TopNavHeader';
import type { PrintableReceiptData } from './components/PaymentReceiptModal';

const AuthPage = lazy(() =>
  import('./components/auth/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const BillVoiceCapture = lazy(() =>
  import('./components/BillVoiceCapture').then((m) => ({ default: m.BillVoiceCapture }))
);
const StockMargins = lazy(() =>
  import('./components/StockMargins').then((m) => ({ default: m.StockMargins }))
);
const CreditLedger = lazy(() =>
  import('./components/CreditLedger').then((m) => ({ default: m.CreditLedger }))
);
const WhatsAppPromos = lazy(() =>
  import('./components/WhatsAppPromos').then((m) => ({ default: m.WhatsAppPromos }))
);
const GstTaxDashboard = lazy(() =>
  import('./components/GstTaxDashboard').then((m) => ({ default: m.GstTaxDashboard }))
);
const UpiPaymentModal = lazy(() =>
  import('./components/UpiPaymentModal').then((m) => ({ default: m.UpiPaymentModal }))
);
const PaymentReceiptModal = lazy(() =>
  import('./components/PaymentReceiptModal').then((m) => ({ default: m.PaymentReceiptModal }))
);
const DailyClosingModal = lazy(() =>
  import('./components/DailyClosingModal').then((m) => ({ default: m.DailyClosingModal }))
);
const SystemDiagnosticsDrawer = lazy(() =>
  import('./components/SystemDiagnosticsDrawer').then((m) => ({
    default: m.SystemDiagnosticsDrawer,
  }))
);

function WorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="rounded-lg border border-[#DDD6CB] bg-white p-6 space-y-3 animate-pulse"
    >
      <div className="h-5 w-48 rounded bg-[#EAE5DC]" />
      <div className="h-24 w-full rounded bg-[#F7F5F0]" />
      <div className="h-24 w-full rounded bg-[#F7F5F0]" />
    </div>
  );
}

function DukaanWorkspace() {
  const { lang, t } = useTranslation();
  const { accessMode, isPasswordRecovery } = useAuth();
  const { isOnline, simulatedOffline, toggleSimulatedOffline } = useOnlineStatus();

  const [activeModule, setActiveModule] = useState<ModuleId>('desk');
  const [focusedEntityId, setFocusedEntityId] = useState<string | undefined>(undefined);
  const [voiceReadoutEnabled, setVoiceReadoutEnabled] = useState<boolean>(
    () => safeGetStringStorage(STORAGE_KEYS.voiceReadout, 'off') === 'on'
  );
  const [largeTextEnabled, setLargeTextEnabled] = useState<boolean>(
    () => safeGetStringStorage(STORAGE_KEYS.largeText, 'off') === 'on'
  );
  const [walkthroughOpen, setWalkthroughOpen] = useState<boolean>(
    () => safeGetStringStorage(STORAGE_KEYS.walkthroughDismissed, 'open') !== 'dismissed'
  );
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [dailyClosingOpen, setDailyClosingOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);
  const [upiModalState, setUpiModalState] = useState<{
    open: boolean;
    customer: CustomerAccount | null;
  }>({ open: false, customer: null });
  const [announcement, setAnnouncement] = useState('');

  const announce = useCallback(
    (msg: string) => {
      setAnnouncement(msg);
      if (voiceReadoutEnabled) speakReadout(msg, lang);
    },
    [voiceReadoutEnabled, lang]
  );

  const store = useLedgerStore({ lang, t, isOnline, announce });

  useEffect(() => {
    document.documentElement.classList.toggle('a11y-large-text', largeTextEnabled);
    safeSetStringStorage(STORAGE_KEYS.largeText, largeTextEnabled ? 'on' : 'off');
  }, [largeTextEnabled]);

  useEffect(() => {
    safeSetStringStorage(STORAGE_KEYS.voiceReadout, voiceReadoutEnabled ? 'on' : 'off');
    if (!voiceReadoutEnabled) stopReadout();
  }, [voiceReadoutEnabled]);

  useEffect(() => {
    if (!announcement) return;
    const timer = setTimeout(() => setAnnouncement(''), TOAST_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [announcement]);

  const navItems: NavItemConfig[] = useMemo(
    () => [
      { id: 'desk', label: t('navDesk'), shortLabel: t('navDeskShort'), icon: LayoutDashboard },
      { id: 'capture', label: t('navCapture'), shortLabel: t('navCaptureShort'), icon: Camera },
      { id: 'stock', label: t('navStock'), shortLabel: t('navStockShort'), icon: Package },
      { id: 'credit', label: t('navCredit'), shortLabel: t('navCreditShort'), icon: IndianRupee },
      { id: 'promos', label: t('navPromos'), shortLabel: t('navPromosShort'), icon: Tag },
      { id: 'gst', label: t('navGst'), shortLabel: t('navGstShort'), icon: ReceiptIndianRupee },
    ],
    [t]
  );

  // Sync dynamic WCAG page title to active language, auth state, and workspace module
  useEffect(() => {
    if (accessMode === 'signed_out' || isPasswordRecovery) {
      document.title = `${t('authSignInTab')} — ${t('appName')}`;
      return;
    }
    const current = navItems.find((item) => item.id === activeModule);
    document.title = current ? `${current.label} — ${t('appName')}` : t('appName');
  }, [accessMode, isPasswordRecovery, activeModule, navItems, t]);

  const handleSelectModule = useCallback((moduleId: ModuleId) => {
    setActiveModule(moduleId);
    setFocusedEntityId(undefined);
  }, []);

  const handleWalkthroughStep = (step: 1 | 2 | 3 | 4) => {
    if (step === 1) setActiveModule('capture');
    else if (step === 2) setActiveModule('desk');
    else if (step === 3) {
      const overdue = store.activeStore.customers.find((c) => c.pendingBalance > 0) ?? null;
      setActiveModule('credit');
      if (overdue) setFocusedEntityId(overdue.id);
      setUpiModalState({ open: true, customer: overdue });
    } else {
      setDiagnosticsOpen(true);
      store.markWalkthroughStep('testsOpened');
    }
  };

  if (accessMode === 'signed_out' || isPasswordRecovery) {
    return (
      <Suspense fallback={<WorkspaceSkeleton />}>
        <AuthPage />
      </Suspense>
    );
  }

  const isPrintModalActive = Boolean(activeReceipt || dailyClosingOpen);

  return (
    <ErrorBoundary lang={lang} onRestoreCleanState={store.resetDemo}>
      <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex flex-col">
        <div className={isPrintModalActive ? 'no-print flex-1 flex flex-col' : 'flex-1 flex flex-col'}>
          <a
            href="#workspace-main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#14532D] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
          >
            {t('skipToMain')}
          </a>

          <div role="status" aria-live="polite" className="sr-only">
            {announcement}
          </div>
          {announcement && (
            <div className="no-print fixed bottom-20 lg:bottom-5 right-5 z-40 max-w-sm rounded-md border border-[#14532D] bg-[#1C1917] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
              {announcement}
            </div>
          )}

          <TopNavHeader
            stores={store.stores}
            activeStore={store.activeStore}
            onSelectStore={store.setActiveStoreId}
            voiceReadoutEnabled={voiceReadoutEnabled}
            onToggleVoiceReadout={() => setVoiceReadoutEnabled((prev) => !prev)}
            largeTextEnabled={largeTextEnabled}
            onToggleLargeText={() => setLargeTextEnabled((prev) => !prev)}
            walkthroughOpen={walkthroughOpen}
            onReopenWalkthrough={() => {
              setWalkthroughOpen(true);
              safeSetStringStorage(STORAGE_KEYS.walkthroughDismissed, 'open');
            }}
            isOnline={isOnline}
            simulatedOffline={simulatedOffline}
            onToggleSimulatedOffline={toggleSimulatedOffline}
            offlineQueueLength={store.offlineQueue.length}
            isSyncing={store.isSyncing}
            onSyncNow={store.syncOfflineQueue}
            diagnosticsOpen={diagnosticsOpen}
            onOpenDiagnostics={() => setDiagnosticsOpen(true)}
            onResetDemo={store.resetDemo}
          />

          {walkthroughOpen && (
            <WalkthroughBar
              progress={store.walkthroughProgress}
              onSelectStep={handleWalkthroughStep}
              onDismiss={() => {
                setWalkthroughOpen(false);
                safeSetStringStorage(STORAGE_KEYS.walkthroughDismissed, 'dismissed');
              }}
            />
          )}

          <div className="flex-1 flex min-h-0">
            <SidebarRail
              navItems={navItems}
              activeModule={activeModule}
              activeStore={store.activeStore}
              onSelectModule={handleSelectModule}
            />

            <main
              id="workspace-main"
              tabIndex={-1}
              className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1360px] w-full mx-auto"
            >
              {activeModule === 'desk' && (
                <TodaysDesk
                  store={store.activeStore}
                  isOnline={isOnline}
                  onCommitVoiceActions={store.commitVoiceActions}
                  onQueueOfflineVoice={store.queueOfflineVoice}
                  onUndoEntry={store.undoEntry}
                  onAddTrace={store.addTrace}
                  onNavigate={(mod, entityId) => {
                    setActiveModule(mod);
                    setFocusedEntityId(entityId);
                  }}
                  onOpenQuickUpi={() => setUpiModalState({ open: true, customer: null })}
                  onOpenDailyClosing={() => setDailyClosingOpen(true)}
                />
              )}

              <Suspense fallback={<WorkspaceSkeleton />}>
                {activeModule === 'capture' && (
                  <BillVoiceCapture
                    store={store.activeStore}
                    isOnline={isOnline}
                    onPostSupplierBill={store.postSupplierBill}
                    onCommitVoiceActions={store.commitVoiceActions}
                    onQueueOfflineVoice={store.queueOfflineVoice}
                    onQueueOfflineBill={store.queueOfflineBill}
                    onAddTrace={store.addTrace}
                  />
                )}
                {activeModule === 'stock' && (
                  <StockMargins
                    store={store.activeStore}
                    isOnline={isOnline}
                    onAdjustStock={store.adjustStock}
                    onAddItem={store.addItem}
                    onLaunchPromoForItem={(itemId) => {
                      setFocusedEntityId(itemId);
                      setActiveModule('promos');
                    }}
                    onAddTrace={store.addTrace}
                  />
                )}
                {activeModule === 'credit' && (
                  <CreditLedger
                    store={store.activeStore}
                    isOnline={isOnline}
                    initialCustomerId={focusedEntityId}
                    onAddCredit={store.addCredit}
                    onRecordCashPayment={(customerId, amount) => {
                      const cust = store.activeStore.customers.find((c) => c.id === customerId);
                      store.recordUpiOrCashPayment({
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
                    onLogReminderSent={store.logReminderSent}
                    onAddTrace={store.addTrace}
                  />
                )}
                {activeModule === 'promos' && (
                  <WhatsAppPromos
                    store={store.activeStore}
                    isOnline={isOnline}
                    initialItemId={focusedEntityId}
                    onLogPromoLaunched={store.logPromoLaunched}
                    onLogSupportReply={store.logSupportReply}
                    onAddTrace={store.addTrace}
                  />
                )}
                {activeModule === 'gst' && (
                  <GstTaxDashboard store={store.activeStore} onAnnounce={announce} />
                )}
              </Suspense>
            </main>
          </div>

          <MobileBottomNav
            navItems={navItems}
            activeModule={activeModule}
            onSelectModule={handleSelectModule}
          />
        </div>

        <Suspense fallback={null}>
          {upiModalState.open && (
            <UpiPaymentModal
              isOpen={upiModalState.open}
              onClose={() => setUpiModalState({ open: false, customer: null })}
              store={store.activeStore}
              customer={upiModalState.customer}
              onUpdateStoreVpa={store.updateStoreVpa}
              onPaymentConfirmed={(payload) =>
                store.recordUpiOrCashPayment({ ...payload, mode: 'UPI' })
              }
              onOpenPrintableReceipt={(receipt) => setActiveReceipt(receipt)}
            />
          )}
          {activeReceipt && (
            <PaymentReceiptModal
              isOpen={Boolean(activeReceipt)}
              onClose={() => setActiveReceipt(null)}
              store={store.activeStore}
              receipt={activeReceipt}
            />
          )}
          {dailyClosingOpen && (
            <DailyClosingModal
              isOpen={dailyClosingOpen}
              onClose={() => setDailyClosingOpen(false)}
              store={store.activeStore}
            />
          )}
          {diagnosticsOpen && (
            <SystemDiagnosticsDrawer
              isOpen={diagnosticsOpen}
              onClose={() => setDiagnosticsOpen(false)}
              traces={store.traces}
              onClearTraces={store.clearTraces}
              offlineQueue={store.offlineQueue}
              isOnline={isOnline}
              onSyncNow={store.syncOfflineQueue}
              onTestsRun={() => store.markWalkthroughStep('testsOpened')}
            />
          )}
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}

/**
 * Root DukaanOS application shell managing language context, auth state, and workspace routing.
 */
export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    const saved = safeGetStringStorage(STORAGE_KEYS.language, 'en');
    return saved === 'hi' ? 'hi' : 'en';
  });

  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
    safeSetStringStorage(STORAGE_KEYS.language, lang);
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
