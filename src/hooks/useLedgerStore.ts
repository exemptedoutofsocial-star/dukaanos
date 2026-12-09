import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAX_LEDGER_ENTRIES,
  MAX_TRACE_ENTRIES,
  STORAGE_KEYS,
} from '../constants/config';
import { createInitialStores } from '../data/demoStores';
import type { TranslationKey } from '../i18n/useTranslation';
import { parseVoiceLedger, scanSupplierBill } from '../services/geminiService';
import {
  clearOfflineQueue,
  clearWorkspaceIdb,
  enqueueOfflineItem,
  getOfflineQueue,
  loadWorkspaceFromIdb,
  removeOfflineQueueItem,
  saveWorkspaceToIdb,
  updateOfflineQueueItem,
} from '../services/offlineSyncService';
import type {
  AiTraceEntry,
  AppLanguage,
  CustomerSupportReply,
  ExtractedBill,
  InventoryItem,
  OfflineQueueItem,
  ParsedVoiceAction,
  PromoCampaignPlan,
  StoreProfile,
} from '../types/domain';
import {
  applySupplierBillToStore,
  applyVoiceActionsToStore,
  recordPromoLaunchInStore,
  recordSupportReplyInStore,
  settleCustomerPayment,
  undoLedgerEntry,
} from '../utils/ledgerEngine';
import { safeGetStringStorage, safeSetStringStorage } from '../utils/safeStorage';
import type { WalkthroughProgress } from '../components/WalkthroughBar';

export interface UseLedgerStoreParams {
  /** Active interface language used for announcements and offline sync tags. */
  lang: AppLanguage;
  /** Translation lookup function. */
  t: (key: TranslationKey) => string;
  /** Current network connectivity status. */
  isOnline: boolean;
  /** Polite screen-reader and toast announcer callback. */
  announce: (message: string) => void;
}

/**
 * Centralizes DukaanOS workspace state, IndexedDB hydration/persistence,
 * offline synchronization queue, AI trace history, walkthrough progress,
 * and atomic ledger mutation callbacks.
 */
export function useLedgerStore({ lang, t, isOnline, announce }: UseLedgerStoreParams) {
  const [stores, setStores] = useState<StoreProfile[]>(() => createInitialStores());
  const [idbLoaded, setIdbLoaded] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState<string>(() =>
    safeGetStringStorage(STORAGE_KEYS.activeStoreId, 'gupta-grocery')
  );
  const [traces, setTraces] = useState<AiTraceEntry[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [walkthroughProgress, setWalkthroughProgress] = useState<WalkthroughProgress>({
    billScanned: false,
    voiceParsed: false,
    upiTested: false,
    testsOpened: false,
  });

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
      // Ignore IndexedDB quota limits gracefully
    });
  }, [stores, idbLoaded]);

  useEffect(() => {
    safeSetStringStorage(STORAGE_KEYS.activeStoreId, activeStoreId);
  }, [activeStoreId]);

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
    setTraces((prev) => [trace, ...prev].slice(0, MAX_TRACE_ENTRIES));
    if (trace.feature === 'Vision Bill OCR') {
      setWalkthroughProgress((p) => ({ ...p, billScanned: true }));
    } else if (trace.feature === 'Voice & Text Ledger Parser') {
      setWalkthroughProgress((p) => ({ ...p, voiceParsed: true }));
    }
  }, []);

  const clearTraces = useCallback(() => setTraces([]), []);

  const markWalkthroughStep = useCallback((key: keyof WalkthroughProgress) => {
    setWalkthroughProgress((p) => ({ ...p, [key]: true }));
  }, []);

  const queueOfflineVoice = useCallback(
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

  const queueOfflineBill = useCallback(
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
    if (!isOnline || !offlineQueue.some((q) => q.status === 'queued')) return;
    const timer = window.setTimeout(() => {
      void syncOfflineQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOnline, offlineQueue, syncOfflineQueue]);

  const commitVoiceActions = useCallback(
    (actions: ParsedVoiceAction[]) => {
      updateStoreById(activeStore.id, (prev) => applyVoiceActionsToStore(prev, actions).updatedStore);
      setWalkthroughProgress((p) => ({ ...p, voiceParsed: true }));
      announce(
        lang === 'hi'
          ? `${actions.length} प्रविष्टियाँ बही-खाते में दर्ज की गईं।`
          : `Committed ${actions.length} ledger actions to workspace.`
      );
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const postSupplierBill = useCallback(
    (bill: ExtractedBill) => {
      updateStoreById(activeStore.id, (prev) => applySupplierBillToStore(prev, bill).updatedStore);
      setWalkthroughProgress((p) => ({ ...p, billScanned: true }));
      announce(
        lang === 'hi'
          ? `बिल दर्ज हुआ। ${bill.lineItems.length} आइटम स्टॉक में जोड़े गए, कुल ₹${bill.grandTotal}।`
          : `Bill posted. ${bill.lineItems.length} items added to inventory totaling ₹${bill.grandTotal}.`
      );
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const undoEntry = useCallback(
    (entryId: string) => {
      updateStoreById(activeStore.id, (prev) => undoLedgerEntry(prev, entryId));
      announce(lang === 'hi' ? 'अंतिम प्रविष्टि पूर्ववत की गई।' : 'Ledger entry undone.');
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const adjustStock = useCallback(
    (itemId: string, delta: number) => {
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
          ].slice(0, MAX_LEDGER_ENTRIES),
        };
      });
    },
    [activeStore.id, updateStoreById]
  );

  const addItem = useCallback(
    (item: Omit<InventoryItem, 'id'>) => {
      updateStoreById(activeStore.id, (prev) => ({
        ...prev,
        inventory: [{ ...item, id: `sku_${Date.now()}` }, ...prev.inventory],
      }));
      announce(lang === 'hi' ? 'नया आइटम इन्वेंटरी में जोड़ा गया।' : 'New item added to inventory.');
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const addCredit = useCallback(
    (customerId: string, amount: number, note: string) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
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
          ].slice(0, MAX_LEDGER_ENTRIES),
        };
      });
    },
    [activeStore.id, updateStoreById]
  );

  const recordUpiOrCashPayment = useCallback(
    (payload: {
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
        const customerId = payload.customerId;
        updateStoreById(activeStore.id, (prev) =>
          settleCustomerPayment(prev, {
            customerId,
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
              title: 'Quick UPI Counter Collection',
              titleHi: 'त्वरित यूपीआई काउंटर भुगतान',
              detail: `${payload.note} · ${payload.utr}`,
              detailHi: `${payload.note} · ${payload.utr}`,
              amount: payload.amount,
              paymentMode: 'UPI' as const,
              utr: payload.utr,
            },
            ...prev.ledger,
          ].slice(0, MAX_LEDGER_ENTRIES),
        }));
      }
      announce(
        lang === 'hi'
          ? `₹${payload.amount} का भुगतान सफलतापूर्वक दर्ज किया गया।`
          : `Recorded ₹${payload.amount} payment to live ledger.`
      );
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const updateStoreVpa = useCallback(
    (newVpa: string) => {
      updateStoreById(activeStore.id, (prev) => ({ ...prev, upiId: newVpa }));
      announce(lang === 'hi' ? 'स्टोर यूपीआई आईडी अपडेट की गई।' : 'Store UPI VPA updated.');
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const logReminderSent = useCallback(
    (customerId: string, message: string) => {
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
          ].slice(0, MAX_LEDGER_ENTRIES),
        };
      });
    },
    [activeStore.id, updateStoreById]
  );

  const logPromoLaunched = useCallback(
    (plan: PromoCampaignPlan) => {
      updateStoreById(activeStore.id, (prev) => recordPromoLaunchInStore(prev, plan));
    },
    [activeStore.id, updateStoreById]
  );

  const logSupportReply = useCallback(
    (queryPreview: string, reply: CustomerSupportReply) => {
      updateStoreById(activeStore.id, (prev) =>
        recordSupportReplyInStore(prev, queryPreview, reply)
      );
      announce(
        lang === 'hi'
          ? 'ग्राहक उत्तर तैयार होकर बही-खाते में दर्ज हो गया।'
          : 'Customer support reply drafted and logged.'
      );
    },
    [activeStore.id, updateStoreById, lang, announce]
  );

  const resetDemo = useCallback(async () => {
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
  }, [lang, announce]);

  return {
    stores,
    activeStore,
    activeStoreId,
    setActiveStoreId,
    traces,
    addTrace,
    clearTraces,
    offlineQueue,
    isSyncing,
    walkthroughProgress,
    markWalkthroughStep,
    queueOfflineVoice,
    queueOfflineBill,
    syncOfflineQueue,
    commitVoiceActions,
    postSupplierBill,
    undoEntry,
    adjustStock,
    addItem,
    addCredit,
    recordUpiOrCashPayment,
    updateStoreVpa,
    logReminderSent,
    logPromoLaunched,
    logSupportReply,
    resetDemo,
  };
}
