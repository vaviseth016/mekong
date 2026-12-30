"use client";

export interface CompressImageOptions {
  maxDimension: number;
  quality: number;
  skipBelowBytes?: number;
  targetMaxBytes?: number;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement for WebViews or edge MIME cases
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unsupported image format in browser."));
    };
    img.src = objectUrl;
  });
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

function replaceExtension(filename: string, ext: string): string {
  const base = (filename || "upload").replace(/\.[^.]+$/, "");
  return `${base}.${ext}`;
}

/**
 * Resize and compress a user-selected image in the browser before uploading.
 * Falls back cleanly to the original file for HEIC on non-Safari browsers or
 * older In-App WebViews so the backend Pillow/pillow-heif pipeline still handles it.
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  const skipBelow = options.skipBelowBytes ?? 250 * 1024;
  const targetMax = options.targetMaxBytes ?? 1_500_000;
  const isStandardMime =
    file.type === "image/webp" ||
    file.type === "image/jpeg" ||
    file.type === "image/png";

  let decoded: DecodedImage | null = null;
  try {
    decoded = await decodeImageFile(file);
    const { width, height } = decoded;
    if (width <= 0 || height <= 0) {
      return file;
    }

    const withinBounds =
      width <= options.maxDimension && height <= options.maxDimension;
    if (isStandardMime && file.size <= skipBelow && withinBounds) {
      return file;
    }

    const scale = Math.min(1, options.maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }
    ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

    // Prefer WebP; fall back to JPEG for WebViews lacking WebP canvas encoder
    let mime = "image/webp";
    let ext = "webp";
    let blob = await encodeCanvasBlob(canvas, mime, options.quality);
    if (!blob || blob.type !== "image/webp") {
      mime = "image/jpeg";
      ext = "jpg";
      blob = await encodeCanvasBlob(canvas, mime, options.quality);
    }

    if (blob && blob.size > targetMax && options.quality > 0.55) {
      const retryQuality = Math.max(0.55, Number((options.quality - 0.12).toFixed(2)));
      const retryBlob = await encodeCanvasBlob(canvas, mime, retryQuality);
      if (retryBlob && retryBlob.size > 0 && retryBlob.size < blob.size) {
        blob = retryBlob;
      }
    }

    if (!blob || blob.size === 0) {
      return file;
    }
    if (blob.size >= file.size && withinBounds) {
      return file;
    }

    return new File([blob], replaceExtension(file.name, ext), {
      type: mime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    decoded?.cleanup();
  }
}

export function compressListingImage(file: File): Promise<File> {
  return compressImageFile(file, {
    maxDimension: 1600,
    quality: 0.82,
    skipBelowBytes: 250 * 1024,
    targetMaxBytes: 1_500_000,
  });
}

export function compressAvatarImage(file: File): Promise<File> {
  return compressImageFile(file, {
    maxDimension: 640,
    quality: 0.85,
    skipBelowBytes: 150 * 1024,
    targetMaxBytes: 500 * 1024,
  });
}

export function compressSlipImage(file: File): Promise<File> {
  return compressImageFile(file, {
    maxDimension: 1400,
    quality: 0.85,
    skipBelowBytes: 250 * 1024,
    targetMaxBytes: 1_200_000,
  });
}
