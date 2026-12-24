const ACCEPTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
]);

const ACCEPTED_IMAGE_EXTENSION_RE = /\.(jpe?g|png)$/i;

export interface ProcessedImageResult {
  ok: true;
  dataUrl: string;
}

export interface ProcessedImageError {
  ok: false;
  error: string;
}

export type ImageProcessOutcome = ProcessedImageResult | ProcessedImageError;

function isLikelySupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase().trim();
  if (mime) {
    if (ACCEPTED_IMAGE_MIME_TYPES.has(mime)) return true;
    if (mime.startsWith('image/') && !mime.includes('svg') && !mime.includes('gif') && !mime.includes('webp')) {
      return true;
    }
    // Some Android content URIs omit extension and report octet-stream; fallback to magic bytes/decode below if name matches
    if (mime !== 'application/octet-stream') {
      return false;
    }
  }
  const name = (file.name || '').trim();
  if (name) {
    return ACCEPTED_IMAGE_EXTENSION_RE.test(name);
  }
  return true;
}

async function detectImageHeaderFormat(file: File): Promise<'jpeg' | 'png' | 'other' | null> {
  try {
    const slice = file.slice(0, 12);
    const buf = await slice.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length < 4) return null;
    // PNG: 89 50 4E 47
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'png';
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'jpeg';
    }
    return 'other';
  } catch {
    return null;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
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
        reject(new Error('Unreadable file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function processUploadedImageFile(
  file: File,
  options: { maxWidth: number; maxHeight: number; quality?: number }
): Promise<ImageProcessOutcome> {
  if (!isLikelySupportedImageFile(file)) {
    return {
      ok: false,
      error: 'Unsupported format. Please select a JPG, JPEG, or PNG image.',
    };
  }

  const headerFormat = await detectImageHeaderFormat(file);
  if (headerFormat === 'other') {
    return {
      ok: false,
      error: 'Unsupported image format. Please choose a valid JPG, JPEG, or PNG file.',
    };
  }

  let objectUrl: string | null = null;
  try {
    let img: HTMLImageElement;
    try {
      objectUrl = URL.createObjectURL(file);
      img = await loadImageElement(objectUrl);
    } catch {
      const fallbackUrl = await readFileAsDataUrl(file);
      img = await loadImageElement(fallbackUrl);
    }

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (srcWidth <= 0 || srcHeight <= 0) {
      return {
        ok: false,
        error: 'The selected image appears empty or corrupted.',
      };
    }

    const scale = Math.min(
      1,
      options.maxWidth / srcWidth,
      options.maxHeight / srcHeight
    );
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        ok: false,
        error: 'Unable to prepare image preview on this device.',
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const quality = options.quality ?? 0.85;
    const isPng = headerFormat === 'png' || (file.type || '').toLowerCase().includes('png');

    if (isPng) {
      const pngDataUrl = canvas.toDataURL('image/png');
      // Keep saved data well within WebView localStorage budget (~320 KB max)
      if (pngDataUrl.length <= 340_000) {
        return { ok: true, dataUrl: pngDataUrl };
      }
    }

    const jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
    if (jpegDataUrl.length <= 420_000) {
      return { ok: true, dataUrl: jpegDataUrl };
    }

    return {
      ok: true,
      dataUrl: canvas.toDataURL('image/jpeg', 0.72),
    };
  } catch {
    return {
      ok: false,
      error: 'Could not load that image. Please try another JPG, JPEG, or PNG file.',
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
