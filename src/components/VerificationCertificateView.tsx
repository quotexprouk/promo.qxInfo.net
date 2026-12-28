import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Lock,
  LogOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  playCheckClick,
  playCompleteSuccess,
  playSealBounceVfx,
  unlockAudio,
} from '../utils/soundEffects';

export interface VerificationProfileData {
  firstName: string;
  lastName: string;
  email: string;
  telegramUsername: string;
  signatureData: string;
}

interface VerificationCertificateViewProps {
  initialData: VerificationProfileData;
  onComplete: (finalData: VerificationProfileData) => Promise<void>;
  onRequestRedraw?: () => void;
  onSignOut: () => Promise<void>;
  errorMessage?: string | null;
}

const AGREEMENT_BG_SRC = '/assets/aistudio/8825fb307053b1bb4693bfbd458ce9d2_f19214dc.jpg';
export const VERIFIED_SEAL_SRC = '/assets/aistudio/Verified_Certified_Administrators_Seal_799ea8d8.png';

const CONFIRMATION_TEXT =
  'I confirm that my information is accurate, I have read and understood the Administrator Agreement, and I voluntarily accept all terms, conditions, and financial obligations, including the $200 monthly server fee and 30% revenue-sharing policy.';

let cachedTransparentSealUrl: string | null = null;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Extracts only the vibrant red stamp pixels from the uploaded seal PNG,
 * removing its baked-in light gray/white checkerboard background and tightly
 * auto-cropping transparent margins for crisp display and PNG export.
 */
export async function extractTransparentSeal(src: string): Promise<string> {
  if (cachedTransparentSealUrl) return cachedTransparentSealUrl;
  const img = await loadImage(src);
  if (!img) return src;

  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    if (!ctx) return src;

    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < h; y += 1) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += 1) {
        const i = rowOffset + x * 4;
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const redness = r - Math.max(g, b);

        if (redness <= 14) {
          px[i + 3] = 0;
        } else {
          const alpha =
            redness >= 68
              ? 255
              : Math.round(((redness - 14) / (68 - 14)) * 255);
          px[i + 3] = alpha;

          // Keep edge colors clean red without gray halo spill
          if (alpha < 255) {
            px[i] = Math.min(255, Math.round(r * 1.02));
            px[i + 1] = Math.max(0, Math.round(g * 0.55));
            px[i + 2] = Math.max(0, Math.round(b * 0.55));
          }

          if (alpha > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    if (maxX <= minX || maxY <= minY) {
      return src;
    }

    const pad = 12;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, maxX - minX + pad * 2);
    const ch = Math.min(h - cy, maxY - minY + pad * 2);

    const cropped = document.createElement('canvas');
    cropped.width = cw;
    cropped.height = ch;
    const cctx = cropped.getContext('2d');
    if (!cctx) return src;
    cctx.drawImage(work, cx, cy, cw, ch, 0, 0, cw, ch);

    const dataUrl = cropped.toDataURL('image/png');
    cachedTransparentSealUrl = dataUrl;
    return dataUrl;
  } catch {
    return src;
  }
}

/**
 * Strips solid white/near-white background from the signature pad data URL
 * so ONLY the drawn ink strokes appear directly above the Admin Signature line.
 */
export async function extractTransparentSignature(src: string): Promise<HTMLCanvasElement | null> {
  const img = await loadImage(src);
  if (!img) return null;

  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < h; y += 1) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += 1) {
        const i = rowOffset + x * 4;
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const a = px[i + 3];
        if (a < 15) {
          px[i + 3] = 0;
          continue;
        }
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luminance >= 242) {
          px[i + 3] = 0;
        } else {
          if (luminance > 180) {
            const factor = (242 - luminance) / (242 - 180);
            px[i + 3] = Math.round(a * factor);
          }
          if (px[i + 3] > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    if (maxX <= minX || maxY <= minY) {
      return work;
    }

    const pad = 8;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, maxX - minX + pad * 2);
    const ch = Math.min(h - cy, maxY - minY + pad * 2);

    const cropped = document.createElement('canvas');
    cropped.width = cw;
    cropped.height = ch;
    const cctx = cropped.getContext('2d');
    if (!cctx) return work;
    cctx.drawImage(work, cx, cy, cw, ch, 0, 0, cw, ch);
    return cropped;
  } catch {
    return null;
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = `${line}${words[i]} `;
    if (ctx.measureText(testLine).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = `${words[i]} `;
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currY);
    currY += lineHeight;
  }
  return currY;
}

/**
 * Generates a single-page landscape A4-ratio official certificate PNG
 * matching the on-screen Verified Certificate view 1:1.
 */
function drawCertificateFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cornerSize: number,
): void {
  // Base white paper
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric corner accents matching site theme
  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(cornerSize + 70, 0);
  ctx.lineTo(0, cornerSize);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W, H);
  ctx.lineTo(W - (cornerSize + 90), H);
  ctx.lineTo(W, H - (cornerSize + 10));
  ctx.closePath();
  ctx.fill();

  // Official double certificate border
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(46, 46, W - 92, H - 92);
}

function drawCheckedMarkBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.fillStyle = '#2563EB';
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, size, size);
  ctx.strokeRect(x, y, size, size);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2.5, size * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + size * 0.22, y + size * 0.52);
  ctx.lineTo(x + size * 0.42, y + size * 0.72);
  ctx.lineTo(x + size * 0.78, y + size * 0.28);
  ctx.stroke();
}

async function drawCenteredSeal(
  ctx: CanvasRenderingContext2D,
  sealDataUrl: string,
  W: number,
  H: number,
  maxW: number,
  maxH: number,
): Promise<void> {
  const sealImg = await loadImage(sealDataUrl);
  if (!sealImg) return;
  const cx = W / 2;
  const cy = H / 2;
  const sScale = Math.min(maxW / sealImg.width, maxH / sealImg.height);
  const dw = sealImg.width * sScale;
  const dh = sealImg.height * sScale;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.drawImage(sealImg, cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.restore();
}

/**
 * Generates a single-page landscape desktop certificate (1240x880)
 * OR portrait mobile certificate (900x1360) matching the user's viewport 1:1.
 */
export async function generateSinglePageCertificatePng(
  data: VerificationProfileData,
  sealDataUrl: string,
  issuedDateLabel: string,
  isMobile: boolean,
): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (isMobile) {
    // ── Mobile Portrait Single-Page Certificate (900 x 1360) ──
    const W = 900;
    const H = 1360;
    const cx = W / 2;
    canvas.width = W;
    canvas.height = H;

    drawCertificateFrame(ctx, W, H, 240);

    // Header
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2563EB';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('qxInfo.net  ·  Official Verification Portal', cx, 114);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
    ctx.fillText('ADMINISTRATOR', cx, 168);
    ctx.fillText('VERIFICATION', cx, 214);

    ctx.fillStyle = '#475569';
    ctx.font = '19px system-ui, -apple-system, sans-serif';
    wrapCanvasText(
      ctx,
      'Verified administrator agreement record with locked credentials and authorized signature.',
      cx,
      258,
      W - 180,
      27,
    );

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, 316);
    ctx.lineTo(W - 80, 316);
    ctx.stroke();

    // Section 1: ADMIN DETAILS (stacked single-column matching mobile layout)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('ADMIN DETAILS', 80, 362);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('Saved & locked', W - 80, 362);

    const boxX = 80;
    const boxY = 384;
    const boxW = W - 160;
    const rowH = 86;
    const rows = [
      { label: 'First Name', value: data.firstName || '—' },
      { label: 'Last Name', value: data.lastName || '—' },
      { label: 'Email', value: data.email || '—' },
      { label: 'Telegram Username', value: data.telegramUsername || '—' },
    ];

    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.fillRect(boxX, boxY, boxW, rowH * rows.length);
    ctx.strokeRect(boxX, boxY, boxW, rowH * rows.length);

    rows.forEach((row, idx) => {
      const ry = boxY + idx * rowH;
      if (idx > 0) {
        ctx.beginPath();
        ctx.moveTo(boxX, ry);
        ctx.lineTo(boxX + boxW, ry);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = '600 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(row.label, boxX + 26, ry + 32);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(row.value.slice(0, 36), boxX + 26, ry + 66);
    });

    // Section 2: Pre-checked AGREEMENT CONFIRMATION
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('AGREEMENT CONFIRMATION', 80, 778);

    ctx.fillStyle = '#EFF6FF';
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 1.5;
    ctx.fillRect(80, 798, boxW, 168);
    ctx.strokeRect(80, 798, boxW, 168);

    drawCheckedMarkBox(ctx, 102, 822, 26);

    ctx.fillStyle = '#334155';
    ctx.font = '18.5px system-ui, -apple-system, sans-serif';
    wrapCanvasText(ctx, CONFIRMATION_TEXT, 144, 840, boxW - 86, 28);

    // Section 3: Issued Date & Pure Handwritten Signature (stacked neatly)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('ISSUED DATE', 80, 1018);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(issuedDateLabel, 80, 1050);

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, 1066);
    ctx.lineTo(W - 80, 1066);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('Verification Record · Verified', 80, 1092);

    // Right/bottom pure handwritten signature strokes directly above Admin Signature line
    const sigBaselineY = 1178;
    if (data.signatureData) {
      const cleanSigCanvas = await extractTransparentSignature(data.signatureData);
      if (cleanSigCanvas) {
        const maxW = 340;
        const maxH = 78;
        const scale = Math.min(maxW / cleanSigCanvas.width, maxH / cleanSigCanvas.height);
        const sw = cleanSigCanvas.width * scale;
        const sh = cleanSigCanvas.height * scale;
        ctx.drawImage(
          cleanSigCanvas,
          cx - sw / 2,
          sigBaselineY - sh - 6,
          sw,
          sh,
        );
      }
    }

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(210, sigBaselineY);
    ctx.lineTo(W - 210, sigBaselineY);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillText('Admin Signature', cx, sigBaselineY + 28);

    // Footer
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(80, 1236);
    ctx.lineTo(W - 80, 1236);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = 'italic 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'Your information, signature, and agreement acceptance are recorded.',
      cx,
      1264,
    );

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('© 2026 qxInfo.net. All Rights Reserved.', cx, 1290);

    ctx.fillStyle = '#64748B';
    ctx.font = 'italic 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('Official Administrator Agreement & Verification Portal', cx, 1312);

    // Dead-center 50%-opacity uploaded red seal stamp
    await drawCenteredSeal(ctx, sealDataUrl, W, H, 540, 400);

    return canvas.toDataURL('image/png');
  }

  // ── Desktop Landscape Single-Page Certificate (1240 x 880) ──
  const W = 1240;
  const H = 880;
  const cx = W / 2;
  canvas.width = W;
  canvas.height = H;

  drawCertificateFrame(ctx, W, H, 290);

  // Title & subtitle (drawn before the 50%-opacity stamp overlay so text stays crisp)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2563EB';
  ctx.font = '600 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('qxInfo.net  ·  Official Verification Portal', cx, 108);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('ADMINISTRATOR VERIFICATION', cx, 162);

  ctx.fillStyle = '#475569';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Verified administrator agreement record with locked credentials and authorized signature.',
    cx,
    198,
  );

  // Thin header divider
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(92, 232);
  ctx.lineTo(W - 92, 232);
  ctx.stroke();

  // Section 1: ADMIN DETAILS (clean 2x2 locked grid)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('ADMIN DETAILS', 96, 276);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Saved & locked', W - 96, 276);

  const gridX = 96;
  const gridY = 296;
  const gridW = W - 192;
  const gridH = 166;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.25;
  ctx.fillRect(gridX, gridY, gridW, gridH);
  ctx.strokeRect(gridX, gridY, gridW, gridH);

  ctx.beginPath();
  ctx.moveTo(gridX + gridW / 2, gridY);
  ctx.lineTo(gridX + gridW / 2, gridY + gridH);
  ctx.moveTo(gridX, gridY + gridH / 2);
  ctx.lineTo(gridX + gridW, gridY + gridH / 2);
  ctx.stroke();

  const cells = [
    { label: 'First Name', value: data.firstName || '—', x: gridX + 26, y: gridY + 30 },
    { label: 'Last Name', value: data.lastName || '—', x: gridX + gridW / 2 + 26, y: gridY + 30 },
    { label: 'Email', value: data.email || '—', x: gridX + 26, y: gridY + gridH / 2 + 30 },
    { label: 'Telegram Username', value: data.telegramUsername || '—', x: gridX + gridW / 2 + 26, y: gridY + gridH / 2 + 30 },
  ];

  ctx.textAlign = 'left';
  cells.forEach((cell) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(cell.label, cell.x, cell.y);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(cell.value.slice(0, 38), cell.x, cell.y + 30);
  });

  // Section 2: Pre-checked AGREEMENT CONFIRMATION
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('AGREEMENT CONFIRMATION', 96, 504);

  ctx.fillStyle = '#EFF6FF';
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 1.5;
  ctx.fillRect(96, 520, gridW, 100);
  ctx.strokeRect(96, 520, gridW, 100);

  drawCheckedMarkBox(ctx, 116, 544, 22);

  ctx.fillStyle = '#334155';
  ctx.font = '16.5px system-ui, -apple-system, sans-serif';
  wrapCanvasText(ctx, CONFIRMATION_TEXT, 152, 560, gridW - 76, 25);

  // Section 3: Issued Date (left) & Pure Handwritten Signature (right)
  const sigBaselineY = 720;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('ISSUED DATE', 96, sigBaselineY - 46);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(issuedDateLabel, 96, sigBaselineY - 18);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, sigBaselineY);
  ctx.lineTo(380, sigBaselineY);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Verification Record · Verified', 96, sigBaselineY + 24);

  const sigLineStart = W - 406;
  const sigLineEnd = W - 96;
  const sigCenterX = (sigLineStart + sigLineEnd) / 2;

  if (data.signatureData) {
    const cleanSigCanvas = await extractTransparentSignature(data.signatureData);
    if (cleanSigCanvas) {
      const maxW = 290;
      const maxH = 84;
      const scale = Math.min(maxW / cleanSigCanvas.width, maxH / cleanSigCanvas.height);
      const sw = cleanSigCanvas.width * scale;
      const sh = cleanSigCanvas.height * scale;
      ctx.drawImage(
        cleanSigCanvas,
        sigCenterX - sw / 2,
        sigBaselineY - sh - 6,
        sw,
        sh,
      );
    }
  }

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(sigLineStart, sigBaselineY);
  ctx.lineTo(sigLineEnd, sigBaselineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Admin Signature', sigCenterX, sigBaselineY + 24);

  // Footer
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(92, 774);
  ctx.lineTo(W - 92, 774);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = 'italic 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Your information, signature, and agreement acceptance are recorded for administrative verification.',
    cx,
    799,
  );

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('© 2026 qxInfo.net. All Rights Reserved.', cx, 822);

  ctx.fillStyle = '#64748B';
  ctx.font = 'italic 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Official Administrator Agreement & Verification Portal', cx, 840);

  // Overlaid dead-center red Verified Certified Administrators seal at 50% opacity
  await drawCenteredSeal(ctx, sealDataUrl, W, H, 520, 380);

  return canvas.toDataURL('image/png');
}

export function VerificationCertificateView({
  initialData,
  onComplete,
  onSignOut,
  errorMessage,
}: VerificationCertificateViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadedOnce, setDownloadedOnce] = useState(false);
  const [showDownloadBtn, setShowDownloadBtn] = useState(false);
  const [sealReadyUrl, setSealReadyUrl] = useState<string>(cachedTransparentSealUrl || '');
  const [cleanSigUrl, setCleanSigUrl] = useState<string>('');
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const bouncePlayedRef = useRef(false);

  const issuedDateLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    [],
  );

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Extract transparent red stamp (removes baked-in checkerboard) + pure signature strokes
  useEffect(() => {
    let active = true;
    void extractTransparentSeal(VERIFIED_SEAL_SRC).then((url) => {
      if (active) setSealReadyUrl(url);
    });
    if (initialData.signatureData) {
      void extractTransparentSignature(initialData.signatureData).then((canvas) => {
        if (active && canvas) {
          setCleanSigUrl(canvas.toDataURL('image/png'));
        }
      });
    } else {
      setCleanSigUrl('');
    }
    return () => {
      active = false;
    };
  }, [initialData.signatureData]);

  // Play stamp drop + impact VFX sound as soon as transparent seal is ready, then reveal Download button
  useEffect(() => {
    if (!sealReadyUrl || bouncePlayedRef.current) return;
    bouncePlayedRef.current = true;
    let active = true;
    void unlockAudio().then(() => {
      if (active) {
        playSealBounceVfx(mutedRef.current);
      }
    });
    const timer = window.setTimeout(() => {
      if (active) setShowDownloadBtn(true);
    }, 880);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sealReadyUrl]);

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
    }
  };

  const handleDownloadCertificate = async () => {
    void unlockAudio();
    setDownloading(true);
    try {
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      const sealUrl = await extractTransparentSeal(VERIFIED_SEAL_SRC);
      const pngUrl = await generateSinglePageCertificatePng(
        initialData,
        sealUrl,
        issuedDateLabel,
        isMobile,
      );
      if (!pngUrl) return;
      const link = document.createElement('a');
      link.href = pngUrl;
      const safeName = (initialData.firstName || 'Admin').replace(/[^a-zA-Z0-9_-]/g, '');
      const variant = isMobile ? 'Mobile' : 'Desktop';
      link.download = `qxInfo-Administrator-Certificate-${safeName}-${variant}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadedOnce(true);
      playCompleteSuccess(mutedRef.current);
    } finally {
      setDownloading(false);
    }
  };

  const handleContinue = async () => {
    void unlockAudio();
    setSubmitting(true);
    try {
      await onComplete({
        firstName: initialData.firstName.trim(),
        lastName: initialData.lastName.trim(),
        email: initialData.email.trim(),
        telegramUsername: initialData.telegramUsername.trim(),
        signatureData: initialData.signatureData,
      });
      playCompleteSuccess(mutedRef.current);
    } finally {
      setSubmitting(false);
    }
  };

  const sigDisplaySrc = cleanSigUrl || initialData.signatureData;

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-white text-slate-900">
      <img
        src={AGREEMENT_BG_SRC}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />
      <div aria-hidden="true" className="fixed inset-0 bg-white/35 pointer-events-none" />

      <div
        className="relative z-10 w-full h-full overflow-y-auto no-scrollbar overscroll-contain flex flex-col justify-between px-3 sm:px-6 py-3 sm:py-4"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="w-full max-w-[920px] mx-auto flex flex-col gap-2.5 sm:gap-3 my-auto">
          {/* Compact Top Action Bar */}
          <header className="flex items-center justify-between gap-3">
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
              qxInfo.net
            </span>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleDownloadCertificate()}
                disabled={downloading || !showDownloadBtn}
                className={`h-9 px-3.5 sm:px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all duration-300 cursor-pointer whitespace-nowrap shrink-0 disabled:cursor-default ${
                  showDownloadBtn
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 -translate-y-1 pointer-events-none'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="sm:hidden">
                  {downloading ? 'Saving...' : downloadedOnce ? 'Save Again' : 'Download'}
                </span>
                <span className="hidden sm:inline">
                  {downloading
                    ? 'Preparing...'
                    : downloadedOnce
                      ? 'Downloaded · Save Again'
                      : 'Download Certificate'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void toggleMute()}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="h-9 px-2.5 rounded-lg bg-white/90 hover:bg-white border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-500" /> : <Volume2 className="w-3.5 h-3.5 text-blue-600" />}
                <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="h-9 px-2.5 rounded-lg bg-white/90 hover:bg-white border border-slate-200 text-slate-600 hover:text-slate-950 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </header>

          {/* Single-Page Official Administrator Certificate Card */}
          <article className="relative bg-white border-[3px] border-slate-900 rounded-sm shadow-xl shadow-slate-900/10 p-1.5 overflow-hidden">
            {/* Inner double-line certificate frame */}
            <div className="relative border border-blue-600/80 px-5 sm:px-9 py-5 sm:py-6 space-y-4 sm:space-y-5 overflow-hidden bg-white">
              {/* Subtle corner diagonal accents matching downloaded PNG */}
              <div
                aria-hidden="true"
                className="absolute -top-12 -left-12 w-44 h-44 bg-slate-100/90 rotate-45 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-14 -right-14 w-48 h-48 bg-slate-100/90 rotate-45 pointer-events-none"
              />

              {/* Dead-center bouncing uploaded red seal locked onto certificate paper at 50% opacity */}
              {sealReadyUrl && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 z-20 flex items-center justify-center p-6"
                >
                  <img
                    src={sealReadyUrl}
                    alt="Verified Certified Administrators Seal"
                    referrerPolicy="no-referrer"
                    className="animate-seal-bounce-50 w-[260px] sm:w-[360px] md:w-[410px] h-auto object-contain"
                  />
                </div>
              )}

              {/* Certificate Header */}
              <header className="relative z-10 text-center pb-3.5 border-b border-slate-200 space-y-1">
                <p className="text-[11px] sm:text-xs font-semibold text-blue-600 tracking-wide">
                  qxInfo.net · Official Verification Portal
                </p>
                <h1 className="text-xl sm:text-[28px] font-bold tracking-tight text-slate-950 leading-tight text-balance">
                  ADMINISTRATOR VERIFICATION
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-600 max-w-xl mx-auto leading-snug">
                  Complete your agreement verification by confirming your details and digital signature below.
                </p>
              </header>

              {/* Section 1: Locked / Read-Only ADMIN DETAILS */}
              <section className="relative z-10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-[13px] font-bold tracking-wide text-slate-950">
                    ADMIN DETAILS
                  </h2>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Lock className="w-3 h-3 text-slate-400" />
                    Saved &amp; locked
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-200 bg-slate-50/75 divide-y sm:divide-y-0 divide-slate-200">
                  <div className="px-4 py-2.5 sm:border-b sm:border-r border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500">First Name</p>
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-950 truncate mt-0.5">
                      {initialData.firstName || '—'}
                    </p>
                  </div>
                  <div className="px-4 py-2.5 sm:border-b border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500">Last Name</p>
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-950 truncate mt-0.5">
                      {initialData.lastName || '—'}
                    </p>
                  </div>
                  <div className="px-4 py-2.5 sm:border-r border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500">Email</p>
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-950 truncate mt-0.5">
                      {initialData.email || '—'}
                    </p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[11px] font-semibold text-slate-500">Telegram Username</p>
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-950 truncate mt-0.5">
                      {initialData.telegramUsername || '—'}
                    </p>
                  </div>
                </div>
              </section>

              {/* Section 2: AGREEMENT CONFIRMATION (pre-checked by default, no manual tick needed) */}
              <section className="relative z-10 space-y-2">
                <h2 className="text-xs sm:text-[13px] font-bold tracking-wide text-slate-950">
                  AGREEMENT CONFIRMATION
                </h2>

                <div
                  role="checkbox"
                  aria-checked="true"
                  aria-disabled="true"
                  className="w-full flex items-start gap-3 text-left p-3 sm:p-3.5 border bg-blue-50/75 border-blue-500/80 select-none"
                >
                  <span className="w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-[4px] border bg-blue-600 border-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span className="text-[11.5px] sm:text-xs text-slate-700 leading-relaxed">
                    {CONFIRMATION_TEXT}
                  </span>
                </div>
              </section>

              {/* Section 3: Bottom Certificate Signature Column (pure signature ink above Admin Signature line) */}
              <section className="relative z-10 pt-3 sm:pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-5 sm:gap-8">
                {/* Left Column: Issued Date */}
                <div className="w-full sm:w-[240px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Issued Date
                  </p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 pb-1.5 border-b border-slate-400">
                    {issuedDateLabel}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 mt-1">
                    Verification Record · Verified
                  </p>
                </div>

                {/* Right Column: ONLY pure handwritten signature above the Admin Signature line */}
                <div className="w-full sm:w-[250px] flex flex-col items-center">
                  <div className="w-full h-[64px] sm:h-[72px] flex items-end justify-center pb-1">
                    {sigDisplaySrc ? (
                      <img
                        src={sigDisplaySrc}
                        alt="Admin Signature"
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain mix-blend-multiply select-none pointer-events-none"
                      />
                    ) : (
                      <span className="text-xs italic text-slate-400 pb-1">
                        Signature pending
                      </span>
                    )}
                  </div>
                  <div className="w-full border-t border-slate-900 pt-1 text-center">
                    <p className="text-xs font-bold text-slate-950">Admin Signature</p>
                  </div>
                </div>
              </section>

              {/* Certificate Footer */}
              <footer className="relative z-10 pt-3 border-t border-slate-200 text-center space-y-0.5">
                <p className="text-[10.5px] sm:text-[11px] italic text-slate-500">
                  Your information, signature, and agreement acceptance will be recorded for administrative verification.
                </p>
                <p className="text-[11px] font-bold text-slate-950">
                  © 2026 qxInfo.net. All Rights Reserved.
                </p>
                <p className="text-[10.5px] italic text-slate-500">
                  Official Administrator Agreement &amp; Verification Portal
                </p>
              </footer>
            </div>
          </article>

          {/* Bottom Continue Action & Error Message */}
          <div className="flex flex-col items-center gap-2 pt-0.5">
            {errorMessage && (
              <p role="alert" className="text-xs font-medium text-rose-600 text-center">
                {errorMessage}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleContinue()}
              disabled={submitting}
              className="w-full sm:w-auto min-w-[220px] h-11 px-8 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white shadow-lg shadow-blue-600/20"
            >
              <span>{submitting ? 'Continuing...' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
