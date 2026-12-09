import type { GstTaxRecord } from '../types/domain';
import { sanitizeCsvCell } from './security';

export interface GstSlabSummary {
  rate: number;
  taxableSales: number;
  outputCgst: number;
  outputSgst: number;
  outputTotalTax: number;
  taxablePurchases: number;
  inputCgst: number;
  inputSgst: number;
  inputTotalItc: number;
  netTaxLiability: number;
}

export interface GstDashboardSummary {
  totalTaxableSales: number;
  totalOutputCgst: number;
  totalOutputSgst: number;
  totalOutputTax: number;
  totalTaxablePurchases: number;
  totalInputCgst: number;
  totalInputSgst: number;
  totalInputItc: number;
  netGstPayable: number; // Positive = payable to govt, Negative = net ITC credit carry-forward
  salesInvoiceCount: number;
  purchaseBillCount: number;
  slabs: GstSlabSummary[];
}

const STANDARD_SLABS = [0, 5, 12, 18, 28];

/**
 * Computes CGST and SGST from a gross GST-inclusive amount or taxable base.
 */
export function splitInclusiveGst(grossAmount: number, gstRate: number): {
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
} {
  if (gstRate <= 0 || grossAmount <= 0) {
    return {
      taxableValue: Math.round(grossAmount * 100) / 100,
      cgstAmount: 0,
      sgstAmount: 0,
    };
  }
  const taxable = grossAmount / (1 + gstRate / 100);
  const totalTax = grossAmount - taxable;
  const cgst = Math.round((totalTax / 2) * 100) / 100;
  const sgst = Math.round((totalTax - cgst) * 100) / 100;
  return {
    taxableValue: Math.round(taxable * 100) / 100,
    cgstAmount: cgst,
    sgstAmount: sgst,
  };
}

/**
 * Computes CGST and SGST on top of an exclusive taxable value (e.g. supplier tax invoice).
 */
export function computeExclusiveGst(taxableValue: number, gstRate: number): {
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
} {
  if (gstRate <= 0 || taxableValue <= 0) {
    return {
      cgstAmount: 0,
      sgstAmount: 0,
      totalAmount: Math.round(taxableValue * 100) / 100,
    };
  }
  const totalTax = (taxableValue * gstRate) / 100;
  const cgst = Math.round((totalTax / 2) * 100) / 100;
  const sgst = Math.round((totalTax - cgst) * 100) / 100;
  return {
    cgstAmount: cgst,
    sgstAmount: sgst,
    totalAmount: Math.round((taxableValue + cgst + sgst) * 100) / 100,
  };
}

/**
 * Aggregates GSTR-1 output liability and GSTR-2B input tax credit across all slabs.
 */
export function computeGstSummary(records: GstTaxRecord[]): GstDashboardSummary {
  const slabMap = new Map<number, GstSlabSummary>();
  for (const rate of STANDARD_SLABS) {
    slabMap.set(rate, {
      rate,
      taxableSales: 0,
      outputCgst: 0,
      outputSgst: 0,
      outputTotalTax: 0,
      taxablePurchases: 0,
      inputCgst: 0,
      inputSgst: 0,
      inputTotalItc: 0,
      netTaxLiability: 0,
    });
  }

  let totalTaxableSales = 0;
  let totalOutputCgst = 0;
  let totalOutputSgst = 0;
  let totalTaxablePurchases = 0;
  let totalInputCgst = 0;
  let totalInputSgst = 0;
  let salesInvoiceCount = 0;
  let purchaseBillCount = 0;

  for (const rec of records) {
    const rate = STANDARD_SLABS.includes(rec.gstRate) ? rec.gstRate : rec.gstRate;
    if (!slabMap.has(rate)) {
      slabMap.set(rate, {
        rate,
        taxableSales: 0,
        outputCgst: 0,
        outputSgst: 0,
        outputTotalTax: 0,
        taxablePurchases: 0,
        inputCgst: 0,
        inputSgst: 0,
        inputTotalItc: 0,
        netTaxLiability: 0,
      });
    }
    const bucket = slabMap.get(rate)!;
    if (rec.direction === 'OUTPUT_SALE') {
      salesInvoiceCount += 1;
      bucket.taxableSales += rec.taxableValue;
      bucket.outputCgst += rec.cgstAmount;
      bucket.outputSgst += rec.sgstAmount;
      totalTaxableSales += rec.taxableValue;
      totalOutputCgst += rec.cgstAmount;
      totalOutputSgst += rec.sgstAmount;
    } else {
      purchaseBillCount += 1;
      bucket.taxablePurchases += rec.taxableValue;
      bucket.inputCgst += rec.cgstAmount;
      bucket.inputSgst += rec.sgstAmount;
      totalTaxablePurchases += rec.taxableValue;
      totalInputCgst += rec.cgstAmount;
      totalInputSgst += rec.sgstAmount;
    }
  }

  const slabs = Array.from(slabMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((s) => {
      const outputTotalTax = Math.round((s.outputCgst + s.outputSgst) * 100) / 100;
      const inputTotalItc = Math.round((s.inputCgst + s.inputSgst) * 100) / 100;
      return {
        ...s,
        taxableSales: Math.round(s.taxableSales * 100) / 100,
        outputCgst: Math.round(s.outputCgst * 100) / 100,
        outputSgst: Math.round(s.outputSgst * 100) / 100,
        outputTotalTax,
        taxablePurchases: Math.round(s.taxablePurchases * 100) / 100,
        inputCgst: Math.round(s.inputCgst * 100) / 100,
        inputSgst: Math.round(s.inputSgst * 100) / 100,
        inputTotalItc,
        netTaxLiability: Math.round((outputTotalTax - inputTotalItc) * 100) / 100,
      };
    });

  const totalOutputTax = Math.round((totalOutputCgst + totalOutputSgst) * 100) / 100;
  const totalInputItc = Math.round((totalInputCgst + totalInputSgst) * 100) / 100;

  return {
    totalTaxableSales: Math.round(totalTaxableSales * 100) / 100,
    totalOutputCgst: Math.round(totalOutputCgst * 100) / 100,
    totalOutputSgst: Math.round(totalOutputSgst * 100) / 100,
    totalOutputTax,
    totalTaxablePurchases: Math.round(totalTaxablePurchases * 100) / 100,
    totalInputCgst: Math.round(totalInputCgst * 100) / 100,
    totalInputSgst: Math.round(totalInputSgst * 100) / 100,
    totalInputItc,
    netGstPayable: Math.round((totalOutputTax - totalInputItc) * 100) / 100,
    salesInvoiceCount,
    purchaseBillCount,
    slabs,
  };
}

/**
 * Generates an accountant-ready, formula-injection-safe CSV for GSTR-1, GSTR-2B, or full GST reconciliation.
 */
export function buildGstCsv(
  records: GstTaxRecord[],
  storeMeta: { name: string; gstin: string },
  mode: 'GSTR1' | 'GSTR2B' | 'SUMMARY'
): string {
  if (mode === 'SUMMARY') {
    const summary = computeGstSummary(records);
    const lines: string[][] = [
      ['Store Name', storeMeta.name, 'GSTIN', storeMeta.gstin],
      [],
      [
        'GST Slab (%)',
        'GSTR-1 Taxable Sales (INR)',
        'Output CGST (INR)',
        'Output SGST (INR)',
        'Total Output Tax (INR)',
        'GSTR-2B Taxable Purchases (INR)',
        'Eligible Input Tax Credit (INR)',
        'Net GST Payable / Credit (INR)',
      ],
      ...summary.slabs.map((s) => [
        `${s.rate}%`,
        s.taxableSales.toFixed(2),
        s.outputCgst.toFixed(2),
        s.outputSgst.toFixed(2),
        s.outputTotalTax.toFixed(2),
        s.taxablePurchases.toFixed(2),
        s.inputTotalItc.toFixed(2),
        s.netTaxLiability.toFixed(2),
      ]),
      [
        'TOTAL',
        summary.totalTaxableSales.toFixed(2),
        summary.totalOutputCgst.toFixed(2),
        summary.totalOutputSgst.toFixed(2),
        summary.totalOutputTax.toFixed(2),
        summary.totalTaxablePurchases.toFixed(2),
        summary.totalInputItc.toFixed(2),
        summary.netGstPayable.toFixed(2),
      ],
    ];
    return lines.map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
  }

  const filtered = records.filter((r) =>
    mode === 'GSTR1' ? r.direction === 'OUTPUT_SALE' : r.direction === 'INPUT_PURCHASE'
  );
  const headers = [
    'Return Type',
    'Date',
    'Invoice / Bill No',
    'Counterparty Name',
    'Counterparty GSTIN',
    'Description',
    'GST Rate (%)',
    'Taxable Value (INR)',
    'CGST (INR)',
    'SGST (INR)',
    'Total GST (INR)',
    'Gross Invoice Total (INR)',
  ];

  const rows = filtered.map((r) => [
    mode === 'GSTR1' ? 'GSTR-1' : 'GSTR-2B',
    r.date,
    r.invoiceNo,
    r.counterparty,
    r.counterpartyGstin || 'B2C / Unregistered',
    r.itemSummary,
    `${r.gstRate}%`,
    r.taxableValue.toFixed(2),
    r.cgstAmount.toFixed(2),
    r.sgstAmount.toFixed(2),
    (r.cgstAmount + r.sgstAmount).toFixed(2),
    r.totalAmount.toFixed(2),
  ]);

  return [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
}
