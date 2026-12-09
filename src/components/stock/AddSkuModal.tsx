import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useTranslation } from '../../i18n/useTranslation';
import type { InventoryItem } from '../../types/domain';

export interface AddSkuModalProps {
  /** Controls dialog visibility. */
  isOpen: boolean;
  /** Dismisses the dialog. */
  onClose: () => void;
  /** Saves a newly created SKU into store inventory. */
  onSave: (item: Omit<InventoryItem, 'id'>) => void;
}

/**
 * Accessible modal dialog for adding a new SKU to the merchant's inventory.
 */
export function AddSkuModal({ isOpen, onClose, onSave }: AddSkuModalProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLFormElement | null>(null);
  useFocusTrap(dialogRef, isOpen, onClose);

  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('General');
  const [newUnit, setNewUnit] = useState('pkt');
  const [newStock, setNewStock] = useState('10');
  const [newReorder, setNewReorder] = useState('5');
  const [newGst, setNewGst] = useState('5');
  const [newBuy, setNewBuy] = useState('100');
  const [newSell, setNewSell] = useState('125');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const buy = Math.max(1, Number(newBuy) || 1);
    const sell = Math.max(buy, Number(newSell) || Math.round(buy * 1.2));
    const stock = Math.max(0, Number(newStock) || 0);
    const reorder = Math.max(1, Number(newReorder) || 4);
    onSave({
      sku: `SKU-${Math.floor(400 + Math.random() * 599)}`,
      name: newName.trim(),
      nameHi: newName.trim(),
      category: newCat.trim() || 'General',
      categoryHi: newCat.trim() || 'सामान्य',
      unit: newUnit.trim() || 'pcs',
      unitHi: newUnit.trim() || 'नग',
      inStock: stock,
      reorderPoint: reorder,
      maxCapacity: Math.max(20, stock * 2),
      buyPrice: buy,
      sellPrice: sell,
      gstPercent: Number(newGst) || 0,
      hsnCode: '9999',
      daysSinceLastSale: 0,
    });
    setNewName('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sku-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg border border-[#DDD6CB] bg-white p-5 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="add-sku-title" className="text-sm font-bold text-[#1C1917]">
            {t('addSkuModalTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="p-1 rounded text-[#57534E] hover:bg-[#F7F5F0]"
          >
            <X className="w-4 h-4" aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label htmlFor="sku-name" className="block font-semibold text-[#1C1917] mb-1">
              {t('productNameLabel')}
            </label>
            <input
              id="sku-name"
              required
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded border border-[#DDD6CB] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sku-cat" className="block font-semibold text-[#1C1917] mb-1">
                {t('categoryLabel')}
              </label>
              <input
                id="sku-cat"
                type="text"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="sku-unit" className="block font-semibold text-[#1C1917] mb-1">
                {t('unitLabel')}
              </label>
              <input
                id="sku-unit"
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="sku-stock" className="block font-semibold text-[#1C1917] mb-1">
                {t('openingStockLabel')}
              </label>
              <input
                id="sku-stock"
                type="number"
                min={0}
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label htmlFor="sku-reorder" className="block font-semibold text-[#1C1917] mb-1">
                {t('reorderPointLabel')}
              </label>
              <input
                id="sku-reorder"
                type="number"
                min={1}
                value={newReorder}
                onChange={(e) => setNewReorder(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label htmlFor="sku-gst" className="block font-semibold text-[#1C1917] mb-1">
                {t('gstRateLabel')}
              </label>
              <select
                id="sku-gst"
                value={newGst}
                onChange={(e) => setNewGst(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2 py-1.5 font-mono bg-white"
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sku-buy" className="block font-semibold text-[#1C1917] mb-1">
                {t('buyPriceLabel')}
              </label>
              <input
                id="sku-buy"
                type="number"
                min={1}
                value={newBuy}
                onChange={(e) => setNewBuy(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label htmlFor="sku-sell" className="block font-semibold text-[#1C1917] mb-1">
                {t('sellPriceLabel')}
              </label>
              <input
                id="sku-sell"
                type="number"
                min={1}
                value={newSell}
                onChange={(e) => setNewSell(e.target.value)}
                className="w-full rounded border border-[#DDD6CB] px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDD6CB] px-3 py-2 text-xs font-semibold text-[#44403C]"
          >
            {t('cancelBtn')}
          </button>
          <button
            type="submit"
            className="rounded-md bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3D21]"
          >
            {t('saveSkuBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
