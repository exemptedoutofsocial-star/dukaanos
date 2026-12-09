import type { AppLanguage } from '../types/domain';

export interface SampleBillAsset {
  id: 'handwritten' | 'gst';
  dataUrl: string;
  mimeType: string;
}

/**
 * Generates realistic Indian supplier invoice images directly on an offscreen HTML5 Canvas,
 * strictly rendered in either 100% English or 100% Devanagari Hindi (zero Hinglish).
 */
export function generateSampleBillCanvas(
  kind: 'handwritten' | 'gst',
  lang: AppLanguage = 'en'
): SampleBillAsset {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1140;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { id: kind, dataUrl: '', mimeType: 'image/jpeg' };
  }

  const isHi = lang === 'hi';

  if (kind === 'handwritten') {
    // Warm wholesale cash memo slip
    ctx.fillStyle = '#FCF9F0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle ruled lines
    ctx.strokeStyle = '#E8DFD0';
    ctx.lineWidth = 1;
    for (let y = 260; y < 980; y += 64) {
      ctx.beginPath();
      ctx.moveTo(56, y);
      ctx.lineTo(904, y);
      ctx.stroke();
    }

    // Border
    ctx.strokeStyle = '#3E3832';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 888, 1068);

    // Header
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 34px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      isHi ? 'श्री बालाजी थोक व्यापार केंद्र' : 'SHREE BALAJI WHOLESALE TRADERS',
      64,
      102
    );

    ctx.fillStyle = '#57534E';
    ctx.font = '20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      isHi ? 'नया बाज़ार, दिल्ली-110006 · नकद पर्ची (कैश मेमो)' : 'Naya Bazar, Delhi-110006 · Wholesale Cash Memo',
      64,
      138
    );

    const today = new Date().toISOString().slice(0, 10);
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 21px "Noto Sans Devanagari", "IBM Plex Mono", monospace';
    ctx.fillText(isHi ? `दिनांक: ${today}` : `Date: ${today}`, 64, 192);
    ctx.fillText(isHi ? 'पर्ची क्र.: WB-419' : 'Memo No: WB-419', 580, 192);

    // Table headers
    ctx.fillStyle = '#14532D';
    ctx.fillRect(56, 218, 848, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isHi ? 'वस्तु का नाम' : 'Item Description', 74, 247);
    ctx.fillText(isHi ? 'मात्रा' : 'Qty', 492, 247);
    ctx.fillText(isHi ? 'दर (₹)' : 'Rate (₹)', 620, 247);
    ctx.fillText(isHi ? 'कुल (₹)' : 'Total (₹)', 768, 247);

    // Items (includes wholesale cost hike on Flour from ₹218 -> ₹232)
    const rows = isHi
      ? [
          ['आशीर्वाद चक्की आटा 5 किग्रा (5% GST)', '12 पैकेट', '232', '2,784'],
          ['फॉर्च्यून सरसों तेल 1 लीटर (5% GST)', '15 बोतल', '146', '2,190'],
          ['टाटा टी गोल्ड 500 ग्राम (5% GST)', '10 पैकेट', '272', '2,720'],
          ['अमूल गोल्ड दूध 500 मिली (0% GST)', '24 पैकेट', '30', '720'],
        ]
      : [
          ['Aashirvaad Whole Wheat Flour 5kg (5% GST)', '12 pkt', '232', '2,784'],
          ['Fortune Mustard Oil 1L (5% GST)', '15 btl', '146', '2,190'],
          ['Tata Tea Gold 500g (5% GST)', '10 pkt', '272', '2,720'],
          ['Amul Gold Milk 500ml (0% GST)', '24 pkt', '30', '720'],
        ];

    ctx.fillStyle = '#1E293B';
    ctx.font = 'italic 22px "Noto Sans Devanagari", Georgia, serif';
    rows.forEach((row, i) => {
      const y = 312 + i * 96;
      ctx.fillText(row[0], 72, y);
      ctx.fillText(row[1], 492, y);
      ctx.fillText(`₹${row[2]}`, 620, y);
      ctx.fillText(`₹${row[3]}`, 768, y);
    });

    // Total box
    ctx.fillStyle = '#F2EFE9';
    ctx.fillRect(520, 810, 384, 120);
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 2;
    ctx.strokeRect(520, 810, 384, 120);

    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isHi ? 'कुल देय राशि:' : 'Grand Total:', 546, 862);
    ctx.fillStyle = '#14532D';
    ctx.font = 'bold 34px "IBM Plex Mono", monospace';
    ctx.fillText('₹8,414', 735, 864);

    ctx.fillStyle = '#57534E';
    ctx.font = '18px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      isHi ? 'नोट: आटे की थोक दर ₹14 बढ़ी है' : 'Note: Wholesale flour rate revised upward by ₹14/pkt',
      70,
      1020
    );
  } else {
    // Printed Formal GST Tax Invoice
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, 888, 1068);

    // Top Band
    ctx.fillStyle = '#14532D';
    ctx.fillRect(36, 36, 888, 118);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 32px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      isHi ? 'मेट्रो एफएमसीजी वितरण प्रा. लि.' : 'METRO FMCG DISTRIBUTORS PVT. LTD.',
      64,
      92
    );
    ctx.font = '19px "Noto Sans Devanagari", "IBM Plex Mono", monospace';
    ctx.fillText(
      isHi
        ? 'GSTIN: 07AABCM4510H1Z7 · कर बीजक (TAX INVOICE)'
        : 'GSTIN: 07AABCM4510H1Z7 · TAX INVOICE (B2B GSTR-2B)',
      64,
      128
    );

    const today = new Date().toISOString().slice(0, 10);
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isHi ? 'बीजक संख्या: INV-2026-882' : 'Invoice No: INV-2026-882', 64, 196);
    ctx.fillText(isHi ? `दिनांक: ${today}` : `Invoice Date: ${today}`, 620, 196);

    // Columns
    ctx.fillStyle = '#F2EFE9';
    ctx.fillRect(56, 228, 848, 48);
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 19px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isHi ? 'उत्पाद' : 'Product', 72, 259);
    ctx.fillText(isHi ? 'मात्रा' : 'Qty', 450, 259);
    ctx.fillText(isHi ? 'दर' : 'Rate', 555, 259);
    ctx.fillText(isHi ? 'GST%' : 'GST%', 670, 259);
    ctx.fillText(isHi ? 'राशि' : 'Amount', 775, 259);

    const rows = isHi
      ? [
          ['सर्फ एक्सेल मैटिक 2 किग्रा', '10 पैकेट', '375', '18%', '4,425'],
          ['प्रीमियम ड्राई फ्रूट मिक्स 400 ग्राम', '8 टिन', '305', '12%', '2,733'],
          ['फॉर्च्यून सरसों तेल 1 लीटर', '20 बोतल', '142', '5%', '2,982'],
        ]
      : [
          ['Surf Excel Matic 2kg', '10 pkt', '375', '18%', '4,425'],
          ['Premium Trail Mix Tin 400g', '8 tin', '305', '12%', '2,733'],
          ['Fortune Mustard Oil 1L', '20 btl', '142', '5%', '2,982'],
        ];

    ctx.font = '21px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    rows.forEach((r, idx) => {
      const y = 326 + idx * 88;
      ctx.fillStyle = '#1C1917';
      ctx.fillText(r[0], 72, y);
      ctx.fillText(r[1], 450, y);
      ctx.fillText(`₹${r[2]}`, 555, y);
      ctx.fillText(r[3], 675, y);
      ctx.fillText(`₹${r[4]}`, 775, y);
      ctx.strokeStyle = '#E5E0D8';
      ctx.beginPath();
      ctx.moveTo(56, y + 28);
      ctx.lineTo(904, y + 28);
      ctx.stroke();
    });

    // Tax summary box
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(490, 680, 414, 210);
    ctx.strokeStyle = '#DDD6CB';
    ctx.strokeRect(490, 680, 414, 210);

    ctx.fillStyle = '#44403C';
    ctx.font = '20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isHi ? 'कर योग्य राशि:' : 'Taxable Subtotal:', 514, 728);
    ctx.fillText('₹9,030', 784, 728);
    ctx.fillText(isHi ? 'CGST + SGST:' : 'Total CGST + SGST:', 514, 768);
    ctx.fillText('₹1,110', 784, 768);

    ctx.fillStyle = '#14532D';
    ctx.font = 'bold 28px "Noto Sans Devanagari", "IBM Plex Mono", monospace';
    ctx.fillText(isHi ? 'कुल देय:' : 'Grand Total:', 514, 838);
    ctx.fillText('₹10,140', 756, 838);
  }

  return {
    id: kind,
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    mimeType: 'image/jpeg',
  };
}
