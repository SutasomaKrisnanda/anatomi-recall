import type { StoredImage } from '../types/anatomy';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return 'Format gambar tidak didukung. Gunakan PNG, JPG, JPEG, atau WEBP.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Ukuran gambar terlalu besar (maksimal 25 MB).';
  }
  return null;
}

export function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(url);
      if (width === 0 || height === 0) {
        reject(new Error('Dimensi gambar tidak valid.'));
        return;
      }
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = url;
  });
}

export async function fileToStoredImage(file: File): Promise<StoredImage> {
  const { width, height } = await readImageDimensions(file);
  return {
    id: crypto.randomUUID(),
    blob: file,
    fileName: file.name,
    mimeType: file.type || 'image/png',
    width,
    height,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
