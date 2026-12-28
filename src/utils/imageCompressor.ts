export interface CompressedImageResult {
  dataUrl: string;
  approxBytes: number;
  width: number;
  height: number;
  mimeType: string;
}

const MAX_DATA_URL_LENGTH = 410_000; // ~300 KB binary, safely under 1 MiB Firestore doc cap
const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB raw gallery image max

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to load image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function renderToCanvas(
  img: HTMLImageElement,
  maxDimension: number,
  mimeType: string,
  quality: number,
): { dataUrl: string; width: number; height: number } {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  // Fill dark neutral background only if JPEG (in case of transparent PNG)
  if (mimeType === 'image/jpeg') {
    ctx.fillStyle = '#0E1621';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const dataUrl = canvas.toDataURL(mimeType, quality);
  return { dataUrl, width: canvas.width, height: canvas.height };
}

function estimateBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.round((base64Len * 3) / 4);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

export async function compressGalleryImage(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file from your gallery.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large (max 15 MB before compression).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  // Progressive compression attempts prioritizing crispness for trading charts
  const attempts: Array<{ maxDim: number; quality: number; mime: string }> = [
    { maxDim: 960, quality: 0.78, mime: 'image/webp' },
    { maxDim: 840, quality: 0.70, mime: 'image/webp' },
    { maxDim: 720, quality: 0.62, mime: 'image/webp' },
    { maxDim: 840, quality: 0.72, mime: 'image/jpeg' },
    { maxDim: 680, quality: 0.58, mime: 'image/jpeg' },
    { maxDim: 560, quality: 0.50, mime: 'image/jpeg' },
  ];

  for (const attempt of attempts) {
    const rendered = renderToCanvas(img, attempt.maxDim, attempt.mime, attempt.quality);
    if (
      rendered.dataUrl.startsWith(`data:${attempt.mime};base64,`) &&
      rendered.dataUrl.length <= MAX_DATA_URL_LENGTH
    ) {
      return {
        dataUrl: rendered.dataUrl,
        approxBytes: estimateBytes(rendered.dataUrl),
        width: rendered.width,
        height: rendered.height,
        mimeType: attempt.mime,
      };
    }
  }

  throw new Error('Could not compress this image small enough to post. Please try another photo.');
}
