// In-browser image optimisation (spec §10): resize, then encode as WebP (JPEG fallback on old Safari).

export const MAX_SIDE = { normal: 1100, large: 1920 } as const;

export type ProcessedImage = { blob: Blob; width: number; height: number; ext: 'webp' | 'jpg'; type: string };

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Some browsers can't decode certain formats via createImageBitmap; fall back to <img>.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function processImage(file: File, maxSide: number = MAX_SIDE.normal): Promise<ProcessedImage> {
  const source = await decode(file);
  const sw = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!sw || !sh) throw new Error('Could not read this image.');

  const scale = Math.min(1, maxSide / Math.max(sw, sh)); // never upscale
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this image.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  if ('close' in source) source.close();

  let blob = await toBlob(canvas, 'image/webp', 0.8);
  if (blob && blob.type === 'image/webp') return { blob, width, height, ext: 'webp', type: 'image/webp' };

  blob = await toBlob(canvas, 'image/jpeg', 0.82);
  if (!blob) throw new Error('Your browser could not compress this image.');
  return { blob, width, height, ext: 'jpg', type: 'image/jpeg' };
}
