import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, AlertCircle } from 'lucide-react';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import type { StoredImage } from '../../types/anatomy';
import { fileToStoredImage, formatBytes, validateImageFile } from '../../utils/image';

interface ImageUploadZoneProps {
  image: StoredImage | null;
  onChange: (image: StoredImage | null) => void;
  compact?: boolean;
}

export function ImageUploadZone({ image, onChange, compact = false }: ImageUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const previewUrl = useObjectUrl(image?.blob);

  const handleFile = async (file: File) => {
    setError(null);
    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setProcessing(true);
    try {
      const stored = await fileToStoredImage(file);
      onChange(stored);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessing(false);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await handleFile(file);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleFile(file);
    }
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={handleInputChange}
      />

      {image && previewUrl ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div
            className={`relative flex w-full items-center justify-center bg-slate-100 ${
              compact ? 'h-56' : 'h-72 sm:h-80'
            }`}
          >
            <img
              src={previewUrl}
              alt={image.fileName}
              className="h-full w-full object-contain p-2"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs">
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-800">{image.fileName}</p>
              <p className="text-slate-500">
                {image.width} × {image.height} px • {formatBytes(image.blob.size)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Ganti Gambar
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-700 transition-colors hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
            dragging
              ? 'border-teal-600 bg-teal-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-teal-500 hover:bg-teal-50/30'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <ImagePlus className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-800">
            {processing ? 'Memproses gambar...' : 'Klik atau seret gambar anatomi ke sini'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mendukung PNG, JPG, JPEG, WEBP (maksimal 25 MB, kualitas asli dipertahankan)
          </p>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
