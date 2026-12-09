import type { AppLanguage, PromoCampaignPlan, StoreProfile } from '../types/domain';
import { formatINR } from './formatters';
import { buildNpciUpiUri, generateUpiQrDataUrl } from '../services/upiService';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[n];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
  }
  return currentY;
}

/**
 * Renders a crisp, warm-ledger retail Promo Poster PNG with embedded scannable UPI QR code,
 * strictly respecting English or Devanagari Hindi.
 */
export async function renderPromoPosterCanvas(
  plan: PromoCampaignPlan,
  store: StoreProfile,
  lang: AppLanguage
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isHi = lang === 'hi';
  const storeName = isHi ? store.nameHi : store.name;
  const storeArea = isHi ? store.areaHi : store.area;

  // Warm paper background
  ctx.fillStyle = '#F7F5F0';
  ctx.fillRect(0, 0, 1080, 1080);

  // Outer editorial border
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, 1008, 1008);

  // Inner fine border
  ctx.strokeStyle = '#DDD6CB';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, 968, 968);

  // Top Header Band
  ctx.fillStyle = '#14532D';
  ctx.fillRect(56, 56, 968, 150);

  ctx.fillStyle = '#ECFDF5';
  ctx.font = 'bold 22px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    isHi ? 'सीमित समय का विशेष ऑफ़र' : 'LIMITED-TIME STORE OFFER',
    96,
    114
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 40px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(storeName.slice(0, 36), 96, 172);

  // Headline
  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 64px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  const afterHeadline = wrapText(ctx, plan.posterHeadline, 96, 305, 888, 76);

  // Subheadline
  ctx.fillStyle = '#44403C';
  ctx.font = '30px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  wrapText(ctx, plan.posterSubheadline, 96, afterHeadline + 54, 888, 42);

  // Price Comparison Card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(96, 540, 888, 220);
  ctx.strokeStyle = '#DDD6CB';
  ctx.lineWidth = 2;
  ctx.strokeRect(96, 540, 888, 220);

  // Regular MRP (struck through)
  ctx.fillStyle = '#78716C';
  ctx.font = '24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(isHi ? 'नियमित मूल्य' : 'REGULAR MRP', 140, 606);

  const mrpStr = formatINR(plan.originalBundlePrice);
  ctx.font = 'bold 46px "IBM Plex Mono", monospace';
  ctx.fillText(mrpStr, 140, 676);
  const mrpW = ctx.measureText(mrpStr).width;
  ctx.strokeStyle = '#991B1B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(136, 662);
  ctx.lineTo(144 + mrpW, 662);
  ctx.stroke();

  // Offer Price
  ctx.fillStyle = '#14532D';
  ctx.font = 'bold 24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(isHi ? 'ऑफ़र मूल्य' : 'OFFER PRICE', 540, 606);

  ctx.font = 'bold 80px "IBM Plex Mono", monospace';
  ctx.fillText(formatINR(plan.offerPrice), 540, 702);

  const savings = Math.max(0, plan.originalBundlePrice - plan.offerPrice);
  ctx.fillStyle = '#92400E';
  ctx.font = 'bold 24px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    isHi ? `सीधी बचत: ${formatINR(savings)}` : `YOU SAVE ${formatINR(savings)}`,
    140,
    728
  );

  // Footer with Embedded Scannable UPI QR Code
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(96, 796, 888, 188);
  ctx.strokeStyle = '#DDD6CB';
  ctx.strokeRect(96, 796, 888, 188);

  try {
    const { uri: upiUri } = buildNpciUpiUri({
      merchantVpa: store.upiId,
      merchantName: store.name,
      amount: plan.offerPrice,
      note: plan.campaignTitle,
    });
    const qrUrl = await generateUpiQrDataUrl(upiUri, 156);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = qrUrl;
    });
    ctx.drawImage(img, 118, 812, 156, 156);
  } catch {
    // Graceful skip if QR fails in non-browser environment
  }

  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 28px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    isHi ? 'तुरंत ऑर्डर या यूपीआई भुगतान करें' : 'Order on WhatsApp or Pay via UPI',
    304,
    854
  );

  ctx.fillStyle = '#14532D';
  ctx.font = 'bold 26px "IBM Plex Mono", monospace';
  ctx.fillText(`WhatsApp: +91 ${store.phone}`, 304, 900);

  ctx.fillStyle = '#44403C';
  ctx.font = '22px "IBM Plex Mono", monospace';
  ctx.fillText(`UPI: ${store.upiId}`, 304, 938);

  ctx.fillStyle = '#78716C';
  ctx.font = '20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(storeArea, 304, 970);

  return canvas.toDataURL('image/png');
}
