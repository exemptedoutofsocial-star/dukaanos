import type { InventoryItem } from '../types/domain';
import { sanitizeCsvCell } from './security';

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const formatted = showDecimals
    ? inrDecimalFormatter.format(abs)
    : inrWholeFormatter.format(Math.round(abs));
  return `${isNeg ? '-₹' : '₹'}${formatted}`;
}

export function formatPercent(val: number): string {
  if (!Number.isFinite(val)) return '0.0%';
  return `${val.toFixed(1)}%`;
}

export function formatTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return iso;
  }
}

export function inventoryToCsv(items: InventoryItem[], lang: 'en' | 'hi' = 'en'): string {
  const headers = [
    'SKU',
    'Product Name',
    'Category',
    'HSN Code',
    'Unit',
    'In Stock',
    'Reorder Point',
    'Buy Price (INR)',
    'Sell Price (INR)',
    'GST %',
    'Gross Margin %',
    'Days Since Last Sale',
  ];

  const rows = items.map((item) => {
    const margin =
      item.sellPrice > 0 ? ((item.sellPrice - item.buyPrice) / item.sellPrice) * 100 : 0;
    return [
      item.sku,
      lang === 'hi' ? item.nameHi : item.name,
      lang === 'hi' ? item.categoryHi : item.category,
      item.hsnCode,
      lang === 'hi' ? item.unitHi : item.unit,
      String(item.inStock),
      String(item.reorderPoint),
      String(item.buyPrice),
      String(item.sellPrice),
      String(item.gstPercent),
      margin.toFixed(1),
      String(item.daysSinceLastSale),
    ];
  });

  return [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
}

export function downloadTextFile(content: string, filename: string, mime = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
