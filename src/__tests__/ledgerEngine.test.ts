import { describe, expect, it } from 'vitest';
import { createInitialStores } from '../data/demoStores';
import type { StoreProfile } from '../types/domain';
import { formatINR } from '../utils/formatters';
import {
  applySupplierBillToStore,
  applyVoiceActionsToStore,
  computeStoreKPIs,
  getStockStatus,
  recordPromoLaunchInStore,
  recordSupportReplyInStore,
  settleCustomerPayment,
  undoLedgerEntry,
} from '../utils/ledgerEngine';

describe('ledgerEngine & Indian currency formatting', () => {
  it('formats Indian Rupee lakh and crore groupings including negatives', () => {
    expect(formatINR(124500)).toBe('₹1,24,500');
    expect(formatINR(10000000)).toBe('₹1,00,00,000');
    expect(formatINR(480)).toBe('₹480');
    expect(formatINR(-12500)).toBe('-₹12,500');
  });

  it('applies supplier bill stock-in, detects wholesale cost hikes, and logs GSTR-2B ITC', () => {
    const store = createInitialStores()[0];
    const flourBefore = store.inventory.find((i) => i.name.includes('Aashirvaad'))!;
    const beforeGstCount = store.gstRecords.length;

    const { updatedStore, priceAlerts } = applySupplierBillToStore(store, {
      supplierName: 'Shree Balaji Wholesale',
      supplierGstin: '07AAACS9912E1Z2',
      billDate: '2026-12-09',
      invoiceNumber: 'INV-881',
      grandTotal: 2923,
      notes: 'Regular weekly restock',
      lineItems: [
        {
          id: 'li-1',
          name: flourBefore.name,
          qty: 12,
          unit: 'pkt',
          costPrice: flourBefore.buyPrice + 18,
          suggestedSellingPrice: flourBefore.sellPrice + 15,
          gstPercent: 5,
          confidence: 'high',
        },
      ],
    });

    const flourAfter = updatedStore.inventory.find((i) => i.id === flourBefore.id)!;
    expect(flourAfter.inStock).toBe(flourBefore.inStock + 12);
    expect(flourAfter.buyPrice).toBe(flourBefore.buyPrice + 18);
    expect(priceAlerts.length).toBe(1);
    expect(updatedStore.gstRecords.length).toBeGreaterThan(beforeGstCount);
  });

  it('classifies low-stock, dead-stock, and healthy SKUs accurately', () => {
    const store = createInitialStores()[0];
    const lowItem = { ...store.inventory[0], inStock: 2, reorderPoint: 8, daysSinceLastSale: 1 };
    const deadItem = { ...store.inventory[0], inStock: 18, reorderPoint: 5, daysSinceLastSale: 35 };
    const healthyItem = { ...store.inventory[0], inStock: 25, reorderPoint: 5, daysSinceLastSale: 2 };

    expect(getStockStatus(lowItem)).toBe('low');
    expect(getStockStatus(deadItem)).toBe('dead');
    expect(getStockStatus(healthyItem)).toBe('healthy');
  });

  it('rejects negative or zero payments and caps overpayment at zero remaining balance', () => {
    const store = createInitialStores()[0];
    const target = store.customers[0];

    const unchangedZero = settleCustomerPayment(store, {
      customerId: target.id,
      amount: 0,
      mode: 'UPI',
    });
    expect(unchangedZero.customers[0].pendingBalance).toBe(target.pendingBalance);

    const unchangedNegative = settleCustomerPayment(store, {
      customerId: target.id,
      amount: -750,
      mode: 'CASH',
    });
    expect(unchangedNegative.customers[0].pendingBalance).toBe(target.pendingBalance);

    const partial = settleCustomerPayment(store, {
      customerId: target.id,
      amount: 1000,
      mode: 'UPI',
      utr: 'UTR123456789',
    });
    expect(partial.customers[0].pendingBalance).toBe(target.pendingBalance - 1000);
    expect(partial.cashCollectedToday).toBe(store.cashCollectedToday + 1000);

    const capped = settleCustomerPayment(partial, {
      customerId: target.id,
      amount: 999999,
      mode: 'UPI',
    });
    expect(capped.customers[0].pendingBalance).toBe(0);
    expect(capped.customers[0].daysOverdue).toBe(0);
  });

  it('handles empty-store edge cases cleanly without NaN KPIs', () => {
    const emptyStore: StoreProfile = {
      ...createInitialStores()[0],
      inventory: [],
      customers: [],
      ledger: [],
      gstRecords: [],
      cashCollectedToday: 0,
      estimatedSaved: 0,
      supportQueriesDrafted: 0,
    };

    const kpis = computeStoreKPIs(emptyStore);
    expect(kpis.cashCollectedToday).toBe(0);
    expect(kpis.overdueCreditTotal).toBe(0);
    expect(kpis.overdueCustomerCount).toBe(0);
    expect(kpis.lowStockCount).toBe(0);
    expect(kpis.slowStockCount).toBe(0);
    expect(kpis.supportQueriesDrafted).toBe(0);
  });

  it('supports compound voice ledger updates, atomic undo, promo launches, and support query KPIs', () => {
    const initial = createInitialStores()[0];
    const milkBefore = initial.inventory.find((i) => i.sku === 'GRO-103')!.inStock;

    const { updatedStore, addedEntries } = applyVoiceActionsToStore(initial, [
      {
        id: 'va1',
        type: 'STOCK_IN',
        itemName: 'Amul Gold Milk 500ml',
        qty: 15,
        unit: 'pkt',
        amount: 450,
        note: 'Morning crate',
        confidence: 'high',
      },
    ]);
    expect(updatedStore.inventory.find((i) => i.sku === 'GRO-103')!.inStock).toBe(milkBefore + 15);

    const undone = undoLedgerEntry(updatedStore, addedEntries[0].id);
    expect(undone.inventory.find((i) => i.sku === 'GRO-103')!.inStock).toBe(milkBefore);

    const withSupport = recordSupportReplyInStore(initial, 'Is wheat flour in stock?', {
      replyMessage: 'Yes, Aashirvaad 5kg flour is in stock at ₹265.',
      stockStatusSummary: 'In stock · ₹265',
      matchedItems: ['Aashirvaad Whole Wheat Flour 5kg'],
      suggestedFollowUp: 'Confirm home delivery slot',
    });
    expect(computeStoreKPIs(withSupport).supportQueriesDrafted).toBe(
      (initial.supportQueriesDrafted ?? 0) + 1
    );
    expect(withSupport.ledger[0].type).toBe('SUPPORT_REPLIED');

    const withPromo = recordPromoLaunchInStore(withSupport, {
      campaignTitle: 'Weekend Pantry Combo',
      bundleStrategy: 'Pair slow pantry staples with fast-moving snacks',
      originalBundlePrice: 320,
      offerPrice: 280,
      breakEvenCost: 245,
      estimatedCapitalFreed: 4000,
      posterHeadline: 'Save ₹40 on Family Pack',
      posterSubheadline: 'Valid till Sunday',
      whatsappBroadcast: 'Weekend offer available today!',
    });
    expect(withPromo.ledger[0].type).toBe('PROMO_LAUNCHED');
    expect(withPromo.estimatedSaved).toBeGreaterThan(withSupport.estimatedSaved);
  });
});
