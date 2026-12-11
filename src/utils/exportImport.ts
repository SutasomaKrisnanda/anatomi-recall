import type { MemorizationSet, StoredImage } from '../types/anatomy';
import { downloadTextFile } from './csv';

interface ExportedSetBundle {
  format: 'anatomatch-set-v1';
  exportedAt: string;
  set: MemorizationSet;
  image: {
    fileName: string;
    mimeType: string;
    width: number;
    height: number;
    dataUrl: string;
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal mengonversi gambar ke format ekspor.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca data gambar.'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportSetAsJson(
  set: MemorizationSet,
  image: StoredImage,
): Promise<void> {
  const dataUrl = await blobToDataUrl(image.blob);
  const bundle: ExportedSetBundle = {
    format: 'anatomatch-set-v1',
    exportedAt: new Date().toISOString(),
    set,
    image: {
      fileName: image.fileName,
      mimeType: image.mimeType,
      width: image.width,
      height: image.height,
      dataUrl,
    },
  };

  const slug = set.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  downloadTextFile(
    JSON.stringify(bundle, null, 2),
    `${slug || 'anatomatch-set'}.json`,
    'application/json;charset=utf-8;',
  );
}

export async function parseImportedSetJson(
  file: File,
): Promise<{ set: MemorizationSet; image: StoredImage }> {
  const raw = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('File JSON tidak valid.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as ExportedSetBundle).format !== 'anatomatch-set-v1'
  ) {
    throw new Error('Format file bukan ekspor set AnatoMatch yang valid.');
  }

  const bundle = parsed as ExportedSetBundle;
  if (!bundle.set?.title || !Array.isArray(bundle.set.structures) || !bundle.image?.dataUrl) {
    throw new Error('Data set atau gambar di dalam file JSON tidak lengkap.');
  }

  const blob = await dataUrlToBlob(bundle.image.dataUrl);
  const newImageId = crypto.randomUUID();
  const now = new Date().toISOString();

  const image: StoredImage = {
    id: newImageId,
    blob,
    fileName: bundle.image.fileName || 'imported-image.png',
    mimeType: bundle.image.mimeType || blob.type || 'image/png',
    width: bundle.image.width || 1,
    height: bundle.image.height || 1,
  };

  const set: MemorizationSet = {
    ...bundle.set,
    id: crypto.randomUUID(),
    imageId: newImageId,
    createdAt: bundle.set.createdAt || now,
    updatedAt: now,
  };

  return { set, image };
}
