import type { MemorizationSet, StoredImage } from '../types/anatomy';
import { downloadTextFile } from './csv';

export interface SerializedSetItem {
  set: MemorizationSet;
  image: {
    fileName: string;
    mimeType: string;
    width: number;
    height: number;
    dataUrl: string;
  };
}

export interface ExportedSetBundle extends SerializedSetItem {
  format: 'anatomatch-set-v1';
  exportedAt: string;
}

export interface ExportedMultiSetBundle {
  format: 'anatomatch-bundle-v1';
  exportedAt: string;
  items: SerializedSetItem[];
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

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function serializeSetItem(
  set: MemorizationSet,
  image: StoredImage,
): Promise<SerializedSetItem> {
  const dataUrl = await blobToDataUrl(image.blob);
  return {
    set,
    image: {
      fileName: image.fileName,
      mimeType: image.mimeType,
      width: image.width,
      height: image.height,
      dataUrl,
    },
  };
}

async function shareOrDownloadJson(
  jsonText: string,
  fileName: string,
  shareTitle: string,
  shareText: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([jsonText], fileName, { type: 'application/json' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to file download if Web Share fails
    }
  }

  downloadTextFile(jsonText, fileName, 'application/json;charset=utf-8;');
  return 'downloaded';
}

export async function exportSetAsJson(
  set: MemorizationSet,
  image: StoredImage,
  preferShare = false,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const serialized = await serializeSetItem(set, image);
  const bundle: ExportedSetBundle = {
    format: 'anatomatch-set-v1',
    exportedAt: new Date().toISOString(),
    ...serialized,
  };

  const fileName = `${toSlug(set.title) || 'anatomatch-set'}.json`;
  const jsonText = JSON.stringify(bundle, null, 2);

  if (preferShare) {
    return shareOrDownloadJson(
      jsonText,
      fileName,
      `AnatoMatch: ${set.title}`,
      `Set hafalan anatomi "${set.title}" (${set.structures.length} struktur). Impor file ini di aplikasi AnatoMatch.`,
    );
  }

  downloadTextFile(jsonText, fileName, 'application/json;charset=utf-8;');
  return 'downloaded';
}

export async function exportAllSetsAsJson(
  sets: MemorizationSet[],
  imagesMap: Map<string, StoredImage>,
  preferShare = false,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const items: SerializedSetItem[] = [];
  for (const set of sets) {
    const image = imagesMap.get(set.imageId);
    if (!image) continue;
    items.push(await serializeSetItem(set, image));
  }

  if (items.length === 0) {
    throw new Error('Tidak ada set dengan gambar valid yang dapat diekspor.');
  }

  const bundle: ExportedMultiSetBundle = {
    format: 'anatomatch-bundle-v1',
    exportedAt: new Date().toISOString(),
    items,
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = `anatomatch-semua-set-${dateTag}.json`;
  const jsonText = JSON.stringify(bundle, null, 2);

  if (preferShare) {
    return shareOrDownloadJson(
      jsonText,
      fileName,
      'AnatoMatch — Koleksi Set Anatomi',
      `Kumpulan ${items.length} set hafalan anatomi AnatoMatch. Impor file ini di aplikasi AnatoMatch.`,
    );
  }

  downloadTextFile(jsonText, fileName, 'application/json;charset=utf-8;');
  return 'downloaded';
}

export function extractSerializedItems(rawJson: string): SerializedSetItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File JSON tidak valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file bukan ekspor set AnatoMatch yang valid.');
  }

  const record = parsed as {
    format?: string;
    set?: MemorizationSet;
    image?: SerializedSetItem['image'];
    items?: SerializedSetItem[];
  };

  if (record.format === 'anatomatch-set-v1') {
    if (!record.set?.title || !Array.isArray(record.set.structures) || !record.image?.dataUrl) {
      throw new Error('Data set atau gambar di dalam file JSON tidak lengkap.');
    }
    return [{ set: record.set, image: record.image }];
  }

  if (record.format === 'anatomatch-bundle-v1') {
    if (!Array.isArray(record.items) || record.items.length === 0) {
      throw new Error('Bundle JSON tidak berisi set hafalan.');
    }
    const validItems = record.items.filter(
      (item) =>
        Boolean(item?.set?.title) &&
        Array.isArray(item?.set?.structures) &&
        Boolean(item?.image?.dataUrl),
    );
    if (validItems.length === 0) {
      throw new Error('Tidak ada set valid di dalam bundle JSON.');
    }
    return validItems;
  }

  throw new Error('Format file bukan ekspor set AnatoMatch yang valid.');
}

export async function parseImportedSetJson(
  file: File,
): Promise<Array<{ set: MemorizationSet; image: StoredImage }>> {
  const raw = await file.text();
  const serializedItems = extractSerializedItems(raw);

  const result: Array<{ set: MemorizationSet; image: StoredImage }> = [];
  const now = new Date().toISOString();

  for (const item of serializedItems) {
    const blob = await dataUrlToBlob(item.image.dataUrl);
    const newImageId = crypto.randomUUID();

    const image: StoredImage = {
      id: newImageId,
      blob,
      fileName: item.image.fileName || 'imported-image.png',
      mimeType: item.image.mimeType || blob.type || 'image/png',
      width: item.image.width || 1,
      height: item.image.height || 1,
    };

    const set: MemorizationSet = {
      ...item.set,
      id: crypto.randomUUID(),
      imageId: newImageId,
      createdAt: item.set.createdAt || now,
      updatedAt: now,
    };

    result.push({ set, image });
  }

  return result;
}
