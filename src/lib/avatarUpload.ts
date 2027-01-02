import { AVATAR_MAX_LENGTH, isValidAvatarDataUrl } from '../shared/communityTypes';

export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const MAX_AVATAR_FILE_BYTES = 10 * 1024 * 1024; // 10 MB source file limit

const COMPRESSION_ATTEMPTS: Array<{ size: number; mime: string; quality: number }> = [
  { size: 128, mime: 'image/webp', quality: 0.78 },
  { size: 128, mime: 'image/webp', quality: 0.62 },
  { size: 96, mime: 'image/webp', quality: 0.68 },
  { size: 96, mime: 'image/jpeg', quality: 0.72 },
  { size: 96, mime: 'image/jpeg', quality: 0.55 },
  { size: 80, mime: 'image/jpeg', quality: 0.55 },
];

function loadImageFromObjectUrl(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image file. Please try another photo.'));
    img.src = objectUrl;
  });
}

function drawCenterCroppedSquare(img: HTMLImageElement, targetSize: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not available in this browser.');
  }

  // Neutral background so transparent PNG/WebP photos remain crisp if encoded as JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);

  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('The selected image appears to be empty or corrupted.');
  }

  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.floor((srcWidth - side) / 2);
  const sy = Math.floor((srcHeight - side) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
  return canvas;
}

/**
 * Validates, center-crops into a crisp square, and compresses a user-selected image file
 * into a small safe raster data URL suitable for Firestore profile storage.
 */
export async function processAvatarFile(file: File): Promise<string> {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    throw new Error('SVG files are not allowed. Please choose a JPG, PNG, WebP, or GIF photo.');
  }
  if (!ALLOWED_AVATAR_MIME_TYPES.includes(mime as (typeof ALLOWED_AVATAR_MIME_TYPES)[number])) {
    throw new Error('Please choose a valid photo from your gallery (JPG, PNG, WebP, or GIF).');
  }
  if (file.size === 0) {
    throw new Error('The selected file is empty. Please choose another photo.');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('That photo is larger than 10 MB. Please choose a smaller image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromObjectUrl(objectUrl);

    for (const attempt of COMPRESSION_ATTEMPTS) {
      const canvas = drawCenterCroppedSquare(img, attempt.size);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (dataUrl.length <= AVATAR_MAX_LENGTH && isValidAvatarDataUrl(dataUrl)) {
        return dataUrl;
      }
    }

    throw new Error('Could not optimize this photo small enough. Please choose a simpler JPG or PNG photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function estimateDataUrlKb(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.max(1, Math.round((b64Len * 3) / 4 / 1024));
}
