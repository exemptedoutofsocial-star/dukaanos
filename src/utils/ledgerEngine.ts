import {
  DEAD_STOCK_DAYS,
  MAX_LEDGER_ENTRIES,
  OVERDUE_DAYS_THRESHOLD,
} from '../constants/config';
import type {
  AppLanguage,
  CustomerAccount,
  CustomerSupportReply,
  ExtractedBill,
  InventoryItem,
  LedgerEntry,
  ParsedVoiceAction,
  PaymentMode,
  PromoCampaignPlan,
  StockStatus,
  StoreProfile,
} from '../types/domain';
import { computeExclusiveGst, splitInclusiveGst } from './gstEngine';

/** Aggregated top-level operational KPIs for a merchant store. */
export interface StoreKPIs {
  cashCollectedToday: number;
  overdueCreditTotal: number;
  overdueCustomerCount: number;
  slowStockCapital: number;
  slowStockCount: number;
  lowStockCount: number;
  estimatedSaved: number;
  supportQueriesDrafted: number;
}

/** Prioritized actionable alert displayed on the merchant's Today's Desk. */
export interface PriorityAlert {
  id: string;
  severity: 'critical' | 'warning';
  category: 'credit' | 'stockout' | 'deadstock';
  title: string;
  detail: string;
  rupeeValue: number;
  ctaLabelKey: 'alertDraftReminder' | 'alertReorder' | 'alertComboOffer';
  targetModule: 'credit' | 'stock' | 'promos';
  targetEntityId?: string;
}

/**
 * Classifies an inventory item as `low` (at or below reorder threshold),
 * `dead` (idle for at least `DEAD_STOCK_DAYS`), or `healthy`.
 */
export function getStockStatus(item: InventoryItem): StockStatus {
  if (item.inStock <= item.reorderPoint) return 'low';
  if (item.daysSinceLastSale >= DEAD_STOCK_DAYS) return 'dead';
  return 'healthy';
}

/**
 * Computes gross margin percentage `((sellPrice - buyPrice) / sellPrice) * 100`.
 * Returns `0` when selling price is zero or negative.
 */
export function getGrossMarginPct(item: InventoryItem): number {
  if (item.sellPrice <= 0) return 0;
  return ((item.sellPrice - item.buyPrice) / item.sellPrice) * 100;
}

/**
 * Derives daily KPI totals (cash collected, overdue credit, slow-stock capital,
 * low-stock count, estimated savings, and customer queries drafted) from a store profile.
 */
export function computeStoreKPIs(store: StoreProfile): StoreKPIs {
  const overdueCustomers = store.customers.filter(
    (c) => c.pendingBalance > 0 && c.daysOverdue > OVERDUE_DAYS_THRESHOLD
  );
  const overdueCreditTotal = overdueCustomers.reduce((sum, c) => sum + c.pendingBalance, 0);

  const slowItems = store.inventory.filter(
    (i) => i.daysSinceLastSale >= DEAD_STOCK_DAYS && i.inStock > 0
  );
  const slowStockCapital = slowItems.reduce((sum, i) => sum + i.buyPrice * i.inStock, 0);
  const lowStockCount = store.inventory.filter((i) => i.inStock <= i.reorderPoint).length;
  const ledgerSupportCount = store.ledger.filter((e) => e.type === 'SUPPORT_REPLIED').length;
  const supportQueriesDrafted = Math.max(store.supportQueriesDrafted ?? 0, ledgerSupportCount);

  return {
    cashCollectedToday: store.cashCollectedToday,
    overdueCreditTotal,
    overdueCustomerCount: overdueCustomers.length,
    slowStockCapital,
    slowStockCount: slowItems.length,
    lowStockCount,
    estimatedSaved: store.estimatedSaved,
    supportQueriesDrafted,
  };
}

/**
 * Builds up to 5 ranked priority operational alerts (overdue credit, low stock,
 * and idle inventory) localized to the requested language.
 */
export function buildPriorityAlerts(
  store: StoreProfile,
  lang: AppLanguage = 'en'
): PriorityAlert[] {
  const alerts: PriorityAlert[] = [];

  const overdueList = [...store.customers]
    .filter((c) => c.pendingBalance > 0 && c.daysOverdue > OVERDUE_DAYS_THRESHOLD)
    .sort((a, b) => b.pendingBalance - a.pendingBalance);

  for (const cust of overdueList.slice(0, 2)) {
    const custName = lang === 'hi' ? cust.nameHi : cust.name;
    alerts.push({
      id: `alert-credit-${cust.id}`,
      severity: 'critical',
      category: 'credit',
      title: custName,
      detail: lang === 'hi' ? `${cust.daysOverdue} दिन बकाया` : `${cust.daysOverdue}d overdue`,
      rupeeValue: cust.pendingBalance,
      ctaLabelKey: 'alertDraftReminder',
      targetModule: 'credit',
      targetEntityId: cust.id,
    });
  }

  const lowList = [...store.inventory]
    .filter((i) => i.inStock <= i.reorderPoint)
    .sort((a, b) => a.inStock - b.inStock);

  for (const item of lowList.slice(0, 2)) {
    const itemName = lang === 'hi' ? item.nameHi : item.name;
    const unit = lang === 'hi' ? item.unitHi : item.unit;
    const suggestedQty = Math.max(5, item.reorderPoint * 2 - item.inStock);
    alerts.push({
      id: `alert-low-${item.id}`,
      severity: 'critical',
      category: 'stockout',
      title: itemName,
      detail:
        lang === 'hi'
          ? `${item.inStock} ${unit} शेष · न्यूनतम ${item.reorderPoint}`
          : `${item.inStock} ${unit} left · min ${item.reorderPoint}`,
      rupeeValue: suggestedQty * item.buyPrice,
      ctaLabelKey: 'alertReorder',
      targetModule: 'stock',
      targetEntityId: item.id,
    });
  }

  const deadList = [...store.inventory]
    .filter((i) => i.daysSinceLastSale >= DEAD_STOCK_DAYS && i.inStock > 0)
    .sort((a, b) => b.buyPrice * b.inStock - a.buyPrice * a.inStock);

  if (deadList[0]) {
    const item = deadList[0];
    const itemName = lang === 'hi' ? item.nameHi : item.name;
    alerts.push({
      id: `alert-dead-${item.id}`,
      severity: 'warning',
      category: 'deadstock',
      title: itemName,
      detail:
        lang === 'hi'
          ? `${item.inStock} यूनिट · ${item.daysSinceLastSale} दिन निष्क्रिय`
          : `${item.inStock} units · ${item.daysSinceLastSale}d idle`,
      rupeeValue: item.buyPrice * item.inStock,
      ctaLabelKey: 'alertComboOffer',
      targetModule: 'promos',
      targetEntityId: item.id,
    });
  }

  return alerts;
}

/**
 * Finds the best matching inventory SKU by exact or substring match on English/Hindi names.
 */
export function findMatchingInventoryItem(
  inventory: InventoryItem[],
  queryName?: string
): InventoryItem | undefined {
  if (!queryName) return undefined;
  const q = queryName.toLowerCase().trim();
  if (!q) return undefined;
  const exact = inventory.find(
    (i) => i.name.toLowerCase() === q || i.nameHi.toLowerCase() === q
  );
  if (exact) return exact;
  return inventory.find(
    (i) =>
      i.name.toLowerCase().includes(q) ||
      q.includes(i.name.toLowerCase().split(' ')[0]) ||
      i.nameHi.toLowerCase().includes(q)
  );
}

/**
 * Finds a matching customer credit account by exact or partial English/Hindi name match.
 */
export function findMatchingCustomer(
  customers: CustomerAccount[],
  queryName?: string
): CustomerAccount | undefined {
  if (!queryName) return undefined;
  const q = queryName.toLowerCase().trim();
  if (!q) return undefined;
  return customers.find(
    (c) =>
      c.name.toLowerCase() === q ||
      c.nameHi.toLowerCase() === q ||
      c.name.toLowerCase().includes(q) ||
      q.includes(c.name.toLowerCase().split(' ')[0]) ||
      c.nameHi.toLowerCase().includes(q)
  );
}

function makeUndoSnapshot(store: StoreProfile) {
  return {
    inventory: store.inventory.map((i) => ({ ...i })),
    customers: store.customers.map((c) => ({ ...c, history: [...c.history] })),
    cashCollectedToday: store.cashCollectedToday,
    estimatedSaved: store.estimatedSaved,
    gstRecords: store.gstRecords.map((g) => ({ ...g })),
  };
}

/**
 * Applies one or more parsed voice/text ledger actions atomically to a store snapshot,
 * updating inventory, customer balances, GSTR-1/GSTR-2B records, and undo history.
 */
export function applyVoiceActionsToStore(
  store: StoreProfile,
  actions: ParsedVoiceAction[]
): { updatedStore: StoreProfile; addedEntries: LedgerEntry[] } {
  if (actions.length === 0) {
    return { updatedStore: store, addedEntries: [] };
  }

  const snapshot = makeUndoSnapshot(store);
  const inventory = store.inventory.map((i) => ({ ...i }));
  const customers = store.customers.map((c) => ({ ...c, history: [...c.history] }));
  const gstRecords = store.gstRecords.map((g) => ({ ...g }));
  let cashCollectedToday = store.cashCollectedToday;
  let estimatedSaved = store.estimatedSaved;
  const addedEntries: LedgerEntry[] = [];
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);

  actions.forEach((act, idx) => {
    const safeAmount = Number.isFinite(act.amount) && act.amount > 0 ? Math.round(act.amount) : 0;
    const entryId = `le_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;

    if (act.type === 'STOCK_IN') {
      const qty = Math.max(1, act.qty || 1);
      const matched = findMatchingInventoryItem(inventory, act.itemName);
      const unitCost = safeAmount > 0 ? Math.round(safeAmount / qty) : matched?.buyPrice || 0;
      const gstRate = matched?.gstPercent ?? 5;

      if (matched) {
        matched.inStock += qty;
        if (unitCost > 0) matched.buyPrice = unitCost;
      } else {
        inventory.unshift({
          id: `sku_${Date.now()}_${idx}`,
          sku: `NEW-${Math.floor(400 + Math.random() * 500)}`,
          name: act.itemName || 'New Stock Item',
          nameHi: act.itemName || 'नया स्टॉक आइटम',
          category: 'General',
          categoryHi: 'सामान्य',
          unit: act.unit || 'pcs',
          unitHi: act.unit || 'नग',
          inStock: qty,
          reorderPoint: 5,
          maxCapacity: Math.max(20, qty * 2),
          buyPrice: unitCost || 100,
          sellPrice: Math.round((unitCost || 100) * 1.18),
          gstPercent: gstRate,
          hsnCode: '9999',
          daysSinceLastSale: 0,
        });
      }

      if (safeAmount > 0 && gstRate > 0) {
        const split = splitInclusiveGst(safeAmount, gstRate);
        gstRecords.unshift({
          id: `gst_in_${Date.now()}_${idx}`,
          date: todayStr,
          direction: 'INPUT_PURCHASE',
          invoiceNo: `STK-${Date.now().toString().slice(-4)}`,
          counterparty: 'Supplier Stock Intake',
          counterpartyHi: 'आपूर्तिकर्ता स्टॉक प्राप्ति',
          itemSummary: `${qty}x ${act.itemName || 'Stock'}`,
          itemSummaryHi: `${qty}x ${act.itemName || 'स्टॉक'}`,
          taxableValue: split.taxableValue,
          gstRate,
          cgstAmount: split.cgstAmount,
          sgstAmount: split.sgstAmount,
          totalAmount: safeAmount,
        });
      }

      estimatedSaved += 120;
      addedEntries.push({
        id: entryId,
        timestamp: nowIso,
        type: 'STOCK_IN',
        title: `Stock In — ${act.itemName || 'Inventory Item'}`,
        titleHi: `स्टॉक प्राप्ति — ${act.itemName || 'आइटम'}`,
        detail: `+${qty} ${act.unit || matched?.unit || 'pcs'} logged (${act.note || 'Voice/Text entry'})`,
        detailHi: `+${qty} ${act.unit || matched?.unitHi || 'नग'} दर्ज (${act.note || 'वॉइस प्रविष्टि'})`,
        amount: safeAmount,
        gstPercent: gstRate,
        undoable: idx === 0,
        undoSnapshot: idx === 0 ? snapshot : undefined,
      });
    } else if (act.type === 'SALE') {
      const qty = Math.max(1, act.qty || 1);
      const matched = findMatchingInventoryItem(inventory, act.itemName);
      const saleAmount = safeAmount > 0 ? safeAmount : (matched?.sellPrice || 100) * qty;
      const gstRate = matched?.gstPercent ?? 5;

      if (matched) {
        matched.inStock = Math.max(0, matched.inStock - qty);
        matched.daysSinceLastSale = 0;
      }

      const mode: PaymentMode = act.paymentMode || 'CASH';
      if (mode === 'CASH' || mode === 'UPI') {
        cashCollectedToday += saleAmount;
      } else if (mode === 'CREDIT' && act.customerName) {
        const cust = findMatchingCustomer(customers, act.customerName);
        if (cust) {
          cust.pendingBalance += saleAmount;
          cust.lastTransactionDate = todayStr;
          cust.lastTransactionNote = act.note || `${qty}x ${act.itemName || 'Sale'}`;
          cust.history.unshift({
            id: `ct_${Date.now()}_${idx}`,
            date: todayStr,
            type: 'credit',
            amount: saleAmount,
            note: act.note || `${qty}x ${act.itemName || 'Sale'}`,
            mode: 'CREDIT',
          });
        }
      }

      const split = splitInclusiveGst(saleAmount, gstRate);
      gstRecords.unshift({
        id: `gst_out_${Date.now()}_${idx}`,
        date: todayStr,
        direction: 'OUTPUT_SALE',
        invoiceNo: `INV-${Date.now().toString().slice(-4)}`,
        counterparty: act.customerName || 'Walk-in Counter Sale',
        counterpartyHi: act.customerName || 'काउंटर खुदरा बिक्री',
        itemSummary: `${qty}x ${act.itemName || 'Counter Sale'}`,
        itemSummaryHi: `${qty}x ${act.itemName || 'काउंटर बिक्री'}`,
        taxableValue: split.taxableValue,
        gstRate,
        cgstAmount: split.cgstAmount,
        sgstAmount: split.sgstAmount,
        totalAmount: saleAmount,
      });

      addedEntries.push({
        id: entryId,
        timestamp: nowIso,
        type: 'SALE',
        title: `Sale — ${act.itemName || 'Counter Item'}`,
        titleHi: `बिक्री — ${act.itemName || 'काउंटर आइटम'}`,
        detail: `${qty} ${act.unit || matched?.unit || 'pcs'} sold via ${mode}`,
        detailHi: `${qty} ${act.unit || matched?.unitHi || 'नग'} की बिक्री (${mode})`,
        amount: saleAmount,
        gstPercent: gstRate,
        paymentMode: mode,
        undoable: idx === 0,
        undoSnapshot: idx === 0 ? snapshot : undefined,
      });
    } else if (act.type === 'CREDIT_ADD') {
      if (safeAmount <= 0) return;
      const custName = act.customerName || 'Walk-in Customer';
      const existing = findMatchingCustomer(customers, custName);
      if (existing) {
        existing.pendingBalance += safeAmount;
        existing.lastTransactionDate = todayStr;
        existing.lastTransactionNote = act.note || 'Credit added via voice entry';
        existing.lastTransactionNoteHi = act.note || 'वॉइस प्रविष्टि द्वारा उधार जोड़ा गया';
        existing.history.unshift({
          id: `ct_${Date.now()}_${idx}`,
          date: todayStr,
          type: 'credit',
          amount: safeAmount,
          note: act.note || 'Credit added',
          mode: 'CREDIT',
        });
      } else {
        customers.unshift({
          id: `cust_${Date.now()}_${idx}`,
          name: custName,
          nameHi: custName,
          phone: '9810000000',
          email: 'customer@example.in',
          pendingBalance: safeAmount,
          daysOverdue: 0,
          trustScore: 'Regular',
          lastTransactionDate: todayStr,
          lastTransactionNote: act.note || 'New credit account',
          lastTransactionNoteHi: act.note || 'नया उधार खाता',
          history: [
            {
              id: `ct_${Date.now()}_${idx}`,
              date: todayStr,
              type: 'credit',
              amount: safeAmount,
              note: act.note || 'New credit account',
              mode: 'CREDIT',
            },
          ],
        });
      }

      addedEntries.push({
        id: entryId,
        timestamp: nowIso,
        type: 'CREDIT_ADD',
        title: `Credit Added — ${existing?.name || custName}`,
        titleHi: `उधार दर्ज — ${existing?.nameHi || custName}`,
        detail: act.note || 'Added to customer credit ledger',
        detailHi: act.note || 'ग्राहक उधार खाते में जोड़ा गया',
        amount: safeAmount,
        paymentMode: 'CREDIT',
        undoable: idx === 0,
        undoSnapshot: idx === 0 ? snapshot : undefined,
      });
    } else if (act.type === 'CREDIT_PAID') {
      if (safeAmount <= 0) return;
      const custName = act.customerName || 'Customer';
      const existing = findMatchingCustomer(customers, custName);
      const mode: PaymentMode = act.paymentMode === 'CASH' ? 'CASH' : 'UPI';
      const settled = existing ? Math.min(existing.pendingBalance, safeAmount) : safeAmount;

      if (existing) {
        existing.pendingBalance = Math.max(0, existing.pendingBalance - settled);
        if (existing.pendingBalance === 0) {
          existing.daysOverdue = 0;
          existing.trustScore = 'Regular';
        }
        existing.lastTransactionDate = todayStr;
        existing.lastTransactionNote = `Paid ₹${settled} via ${mode}`;
        existing.lastTransactionNoteHi = `${mode} द्वारा ₹${settled} प्राप्त`;
        existing.history.unshift({
          id: `ct_${Date.now()}_${idx}`,
          date: todayStr,
          type: 'payment',
          amount: settled,
          note: act.note || `Settled via ${mode}`,
          mode,
        });
      }

      cashCollectedToday += settled;
      estimatedSaved += Math.round(settled * 0.05);

      addedEntries.push({
        id: entryId,
        timestamp: nowIso,
        type: 'CREDIT_PAID',
        title: `Credit Settled — ${existing?.name || custName}`,
        titleHi: `उधार चुकता — ${existing?.nameHi || custName}`,
        detail: act.note || `Payment received via ${mode}`,
        detailHi: act.note || `${mode} द्वारा भुगतान प्राप्त`,
        amount: settled,
        paymentMode: mode,
        undoable: idx === 0,
        undoSnapshot: idx === 0 ? snapshot : undefined,
      });
    }
  });

  return {
    updatedStore: {
      ...store,
      inventory,
      customers,
      gstRecords,
      cashCollectedToday,
      estimatedSaved,
      ledger: [...addedEntries, ...store.ledger].slice(0, MAX_LEDGER_ENTRIES),
    },
    addedEntries,
  };
}

/**
 * Posts a verified supplier invoice to inventory and GSTR-2B input tax records,
 * returning wholesale cost-hike alerts when a supplier's unit cost exceeds prior buy price.
 */
export function applySupplierBillToStore(
  store: StoreProfile,
  bill: ExtractedBill
): { updatedStore: StoreProfile; priceAlerts: string[] } {
  const snapshot = makeUndoSnapshot(store);
  const inventory = store.inventory.map((i) => ({ ...i }));
  const gstRecords = store.gstRecords.map((g) => ({ ...g }));
  const priceAlerts: string[] = [];
  let computedTotal = 0;

  bill.lineItems.forEach((line, idx) => {
    const lineTaxable = line.qty * line.costPrice;
    const taxCalc = computeExclusiveGst(lineTaxable, line.gstPercent);
    computedTotal += taxCalc.totalAmount;

    const matched = findMatchingInventoryItem(inventory, line.name);
    if (matched) {
      if (line.costPrice > matched.buyPrice) {
        const diff = line.costPrice - matched.buyPrice;
        priceAlerts.push(`${matched.name}: +₹${diff}/${matched.unit}`);
      }
      matched.inStock += line.qty;
      matched.buyPrice = line.costPrice;
      if (line.suggestedSellingPrice > matched.sellPrice) {
        matched.sellPrice = line.suggestedSellingPrice;
      }
      matched.gstPercent = line.gstPercent;
    } else {
      inventory.unshift({
        id: `sku_bill_${Date.now()}_${idx}`,
        sku: `SUP-${Math.floor(500 + Math.random() * 499)}`,
        name: line.name,
        nameHi: line.name,
        category: 'Supplier Intake',
        categoryHi: 'आपूर्तिकर्ता स्टॉक',
        unit: line.unit || 'pcs',
        unitHi: line.unit || 'नग',
        inStock: line.qty,
        reorderPoint: Math.max(4, Math.floor(line.qty * 0.4)),
        maxCapacity: Math.max(20, line.qty * 2),
        buyPrice: line.costPrice,
        sellPrice: line.suggestedSellingPrice || Math.round(line.costPrice * 1.18),
        gstPercent: line.gstPercent,
        hsnCode: '9999',
        daysSinceLastSale: 0,
      });
    }

    gstRecords.unshift({
      id: `gst_bill_${Date.now()}_${idx}`,
      date: bill.billDate || new Date().toISOString().slice(0, 10),
      direction: 'INPUT_PURCHASE',
      invoiceNo: bill.invoiceNumber || 'SUP-BILL',
      counterparty: bill.supplierName,
      counterpartyHi: bill.supplierName,
      counterpartyGstin: bill.supplierGstin || undefined,
      itemSummary: `${line.qty}x ${line.name}`,
      itemSummaryHi: `${line.qty}x ${line.name}`,
      taxableValue: Math.round(lineTaxable * 100) / 100,
      gstRate: line.gstPercent,
      cgstAmount: taxCalc.cgstAmount,
      sgstAmount: taxCalc.sgstAmount,
      totalAmount: taxCalc.totalAmount,
    });
  });

  const billAmount = Math.round(bill.grandTotal > 0 ? bill.grandTotal : computedTotal);
  const newEntry: LedgerEntry = {
    id: `le_bill_${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: 'BILL_SCAN',
    title: `Supplier Bill Posted — ${bill.supplierName}`,
    titleHi: `आपूर्तिकर्ता बिल दर्ज — ${bill.supplierName}`,
    detail: `${bill.lineItems.length} items added to stock & GSTR-2B (${bill.invoiceNumber})`,
    detailHi: `${bill.lineItems.length} आइटम स्टॉक व GSTR-2B में दर्ज (${bill.invoiceNumber})`,
    amount: billAmount,
    undoable: true,
    undoSnapshot: snapshot,
  };

  return {
    updatedStore: {
      ...store,
      inventory,
      gstRecords,
      estimatedSaved: store.estimatedSaved + 350 + priceAlerts.length * 250,
      ledger: [newEntry, ...store.ledger].slice(0, MAX_LEDGER_ENTRIES),
    },
    priceAlerts,
  };
}

/**
 * Reverts an undoable ledger entry by restoring its captured inventory,
 * customer credit, cash collected, and GST record snapshot.
 */
export function undoLedgerEntry(store: StoreProfile, entryId: string): StoreProfile {
  const target = store.ledger.find((e) => e.id === entryId);
  if (!target || !target.undoable || !target.undoSnapshot) {
    return store;
  }

  return {
    ...store,
    inventory: target.undoSnapshot.inventory,
    customers: target.undoSnapshot.customers,
    cashCollectedToday: target.undoSnapshot.cashCollectedToday,
    estimatedSaved: target.undoSnapshot.estimatedSaved,
    gstRecords: target.undoSnapshot.gstRecords,
    ledger: store.ledger.filter((e) => e.id !== entryId),
  };
}

/**
 * Settles a customer credit balance via UPI or Cash while rejecting non-positive
 * amounts and capping settlement so customer balances never drop below zero.
 */
export function settleCustomerPayment(
  store: StoreProfile,
  params: {
    customerId: string;
    amount: number;
    mode: 'UPI' | 'CASH';
    utr?: string;
    note?: string;
  }
): StoreProfile {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return store;
  }

  const targetCustomer = store.customers.find((c) => c.id === params.customerId);
  if (!targetCustomer || targetCustomer.pendingBalance <= 0) {
    return store;
  }

  const settledAmount = Math.min(targetCustomer.pendingBalance, Math.round(params.amount));
  if (settledAmount <= 0) {
    return store;
  }

  const snapshot = makeUndoSnapshot(store);
  const todayStr = new Date().toISOString().slice(0, 10);
  const customers = store.customers.map((c) => {
    if (c.id !== params.customerId) return c;
    const nextBalance = Math.max(0, c.pendingBalance - settledAmount);
    return {
      ...c,
      pendingBalance: nextBalance,
      daysOverdue: nextBalance === 0 ? 0 : c.daysOverdue,
      trustScore: nextBalance === 0 ? ('Regular' as const) : c.trustScore,
      lastTransactionDate: todayStr,
      lastTransactionNote: params.utr
        ? `Paid ₹${settledAmount} via ${params.mode} (UTR ${params.utr})`
        : `Paid ₹${settledAmount} via ${params.mode}`,
      lastTransactionNoteHi: params.utr
        ? `${params.mode} द्वारा ₹${settledAmount} प्राप्त (UTR ${params.utr})`
        : `${params.mode} द्वारा ₹${settledAmount} प्राप्त`,
      history: [
        {
          id: `ct_pay_${Date.now()}`,
          date: todayStr,
          type: 'payment' as const,
          amount: settledAmount,
          note: params.note || `Payment settled via ${params.mode}`,
          mode: params.mode,
          utr: params.utr,
        },
        ...c.history,
      ],
    };
  });

  const entry: LedgerEntry = {
    id: `le_pay_${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: 'CREDIT_PAID',
    title: `Credit Settled — ${targetCustomer.name}`,
    titleHi: `उधार चुकता — ${targetCustomer.nameHi}`,
    detail: params.utr
      ? `Collected via ${params.mode} · Ref ${params.utr}`
      : `Collected via ${params.mode}`,
    detailHi: params.utr
      ? `${params.mode} द्वारा प्राप्त · संदर्भ ${params.utr}`
      : `${params.mode} द्वारा प्राप्त`,
    amount: settledAmount,
    paymentMode: params.mode,
    utr: params.utr,
    undoable: true,
    undoSnapshot: snapshot,
  };

  return {
    ...store,
    customers,
    cashCollectedToday: store.cashCollectedToday + settledAmount,
    estimatedSaved: store.estimatedSaved + Math.round(settledAmount * 0.05),
    ledger: [entry, ...store.ledger].slice(0, MAX_LEDGER_ENTRIES),
  };
}

/**
 * Records a drafted customer support reply in the store ledger and increments
 * the `supportQueriesDrafted` KPI counter.
 */
export function recordSupportReplyInStore(
  store: StoreProfile,
  queryPreview: string,
  reply: CustomerSupportReply
): StoreProfile {
  const cleanQuery = queryPreview.trim().slice(0, 60) || 'Customer inquiry';
  const entry: LedgerEntry = {
    id: `le_sup_${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: 'SUPPORT_REPLIED',
    title: `Support Reply — ${cleanQuery}`,
    titleHi: `ग्राहक उत्तर — ${cleanQuery}`,
    detail: reply.stockStatusSummary.slice(0, 90),
    detailHi: reply.stockStatusSummary.slice(0, 90),
  };

  return {
    ...store,
    supportQueriesDrafted: (store.supportQueriesDrafted ?? 0) + 1,
    estimatedSaved: store.estimatedSaved + 80,
    ledger: [entry, ...store.ledger].slice(0, MAX_LEDGER_ENTRIES),
  };
}

/**
 * Records a launched clearance promo campaign in the store ledger.
 */
export function recordPromoLaunchInStore(
  store: StoreProfile,
  plan: PromoCampaignPlan
): StoreProfile {
  return {
    ...store,
    estimatedSaved: store.estimatedSaved + Math.round(plan.estimatedCapitalFreed * 0.15),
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
      ...store.ledger,
    ].slice(0, MAX_LEDGER_ENTRIES),
  };
}
