import React, { useMemo, useRef, useState } from 'react';
import {
  Save,
  Download,
  MapPin,
  Play,
  RefreshCw,
  EyeOff,
  AlertCircle,
  Check,
  X,
  Share2,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ConfirmDialog } from '../components/layout/ConfirmDialog';
import {
  AnatomicalImageCanvas,
  type CanvasMarker,
} from '../components/image/AnatomicalImageCanvas';
import { StructureListEditor } from '../components/csv/StructureListEditor';
import { deleteImageById, saveImage } from '../db/indexedDb';
import type {
  AnatomicalPoint,
  AnatomicalStructure,
  MemorizationSet,
  StoredImage,
} from '../types/anatomy';
import { fileToStoredImage, validateImageFile } from '../utils/image';
import { exportSetAsJson } from '../utils/exportImport';
import { getStructurePoints, withStructurePoints } from '../utils/structurePoints';

interface SetManagementPageProps {
  set: MemorizationSet;
  image: StoredImage | undefined;
  onSaveSet: (updated: MemorizationSet) => Promise<void>;
  onRefreshData: () => Promise<void>;
  onStartMatching: () => void;
  onStartPractice: () => void;
  onBack: () => void;
}

export function SetManagementPage({
  set,
  image,
  onSaveSet,
  onRefreshData,
  onStartMatching,
  onStartPractice,
  onBack,
}: SetManagementPageProps) {
  const [title, setTitle] = useState(set.title);
  const [category, setCategory] = useState(set.category ?? '');
  const [description, setDescription] = useState(set.description ?? '');
  const [structures, setStructures] = useState<AnatomicalStructure[]>(set.structures);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Image replacement warning flow
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [pendingNewImage, setPendingNewImage] = useState<StoredImage | null>(null);

  const selectedStructure = useMemo(
    () => structures.find((s) => s.id === selectedStructureId) ?? null,
    [structures, selectedStructureId],
  );

  const markers: CanvasMarker[] = useMemo(
    () =>
      structures.flatMap((s, idx) => {
        if (s.status !== 'mapped') return [];
        const pts = getStructurePoints(s);
        const num = idx + 1;
        return pts.map((pt, ptIdx) => ({
          id: `${s.id}::${ptIdx}`,
          label: pts.length > 1 ? `${num}. ${s.name} (#${ptIdx + 1})` : `${num}. ${s.name}`,
          shortLabel: pts.length > 1 ? `${num}.${ptIdx + 1} ${s.name}` : `${num}. ${s.name}`,
          point: pt,
          variant: s.id === selectedStructureId ? ('active' as const) : ('default' as const),
        }));
      }),
    [structures, selectedStructureId],
  );

  const handleSaveChanges = async () => {
    setError(null);
    if (!title.trim()) {
      setError('Nama set tidak boleh kosong.');
      return;
    }
    setSaving(true);
    try {
      const updated: MemorizationSet = {
        ...set,
        title: title.trim(),
        category: category.trim() || undefined,
        description: description.trim() || undefined,
        structures,
        updatedAt: new Date().toISOString(),
      };
      await onSaveSet(updated);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleCanvasClickForAddPoint = async (point: AnatomicalPoint) => {
    if (!selectedStructureId) return;
    const next = structures.map((s) => {
      if (s.id !== selectedStructureId) return s;
      const existingPts = getStructurePoints(s);
      return withStructurePoints(s, [...existingPts, point]);
    });
    setStructures(next);
    await onSaveSet({
      ...set,
      title: title.trim() || set.title,
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      structures: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRemovePointFromSelected = async (pointIdx: number) => {
    if (!selectedStructureId) return;
    const next = structures.map((s) => {
      if (s.id !== selectedStructureId) return s;
      const remaining = getStructurePoints(s).filter((_, i) => i !== pointIdx);
      if (remaining.length === 0) {
        return { ...s, status: 'pending' as const, point: undefined, points: undefined };
      }
      return withStructurePoints(s, remaining);
    });
    setStructures(next);
    await onSaveSet({
      ...set,
      structures: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleMarkSelectedUnavailable = async () => {
    if (!selectedStructureId) return;
    const next = structures.map((s) =>
      s.id === selectedStructureId
        ? { ...s, status: 'unavailable' as const, point: undefined, points: undefined }
        : s,
    );
    setStructures(next);
    await onSaveSet({
      ...set,
      structures: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectReplacementImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    try {
      const stored = await fileToStoredImage(file);
      const hasMapped = structures.some((s) => s.status === 'mapped');
      if (hasMapped) {
        setPendingNewImage(stored);
      } else {
        await commitImageReplacement(stored, false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca gambar baru.');
    }
  };

  const commitImageReplacement = async (newImage: StoredImage, resetMappings: boolean) => {
    const oldImageId = set.imageId;
    await saveImage(newImage);

    const nextStructures = resetMappings
      ? structures.map((s) => ({
          ...s,
          status: 'pending' as const,
          point: undefined,
          points: undefined,
        }))
      : structures;

    setStructures(nextStructures);
    await onSaveSet({
      ...set,
      title: title.trim() || set.title,
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      imageId: newImage.id,
      structures: nextStructures,
      updatedAt: new Date().toISOString(),
    });

    if (oldImageId && oldImageId !== newImage.id) {
      await deleteImageById(oldImageId).catch(() => {});
    }
    setPendingNewImage(null);
    await onRefreshData();
  };

  const mappedCount = structures.filter((s) => s.status === 'mapped').length;

  return (
    <AppShell
      title={`Kelola: ${set.title}`}
      subtitle="Edit informasi, gambar, struktur, dan titik lokasi"
      onBack={onBack}
      backLabel="Beranda"
      headerActions={
        <div className="flex items-center gap-2">
          {image && (
            <>
              <button
                type="button"
                onClick={() => void exportSetAsJson(set, image, true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4" />
                <span className="hidden sm:inline">Bagikan</span>
              </button>
              <button
                type="button"
                onClick={() => void exportSetAsJson(set, image, false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Ekspor JSON</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onStartMatching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
          >
            <MapPin className="h-4 w-4" />
            <span>Mode Pemetaan</span>
          </button>
          <button
            type="button"
            disabled={mappedCount === 0}
            onClick={onStartPractice}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Play className="h-4 w-4" />
            <span>Latihan</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Metadata + Save */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Informasi Set</h2>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveChanges}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              <span>{savedNotice ? 'Tersimpan' : saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nama Set</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Kategori</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Deskripsi</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Interactive Image & Marker Editor */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Peta Lokasi Struktur ({mappedCount} terpetakan)
              </h2>
              <div>
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  className="hidden"
                  onChange={handleSelectReplacementImage}
                />
                <button
                  type="button"
                  onClick={() => replaceInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Ganti Gambar
                </button>
              </div>
            </div>

            <AnatomicalImageCanvas
              image={image}
              markers={markers}
              selectedMarkerId={selectedStructureId}
              interactive={Boolean(selectedStructureId)}
              onMarkerClick={(id) => setSelectedStructureId(id.split('::')[0])}
              onImageClick={handleCanvasClickForAddPoint}
            />

            <p className="text-xs text-slate-500">
              {selectedStructure
                ? `Struktur dipilih: "${selectedStructure.name}". Klik/sentuh gambar untuk menambah titik baru.`
                : 'Klik salah satu penanda di gambar atau pilih struktur di panel kanan untuk menambah atau menghapus titiknya.'}
            </p>
          </div>

          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white lg:col-span-4">
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Pilih Struktur untuk Edit Titik</h3>
            </div>

            {selectedStructure && (
              <div className="border-b border-teal-100 bg-teal-50/70 px-4 py-3 text-xs">
                <p className="font-semibold text-teal-900">{selectedStructure.name}</p>
                <p className="mt-0.5 text-teal-700">
                  Klik langsung pada gambar untuk menambah titik lokasi struktur ini.
                </p>
                {getStructurePoints(selectedStructure).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {getStructurePoints(selectedStructure).map((_, ptIdx) => (
                      <button
                        key={`sel-pt-${ptIdx}`}
                        type="button"
                        onClick={() => handleRemovePointFromSelected(ptIdx)}
                        className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-white px-2 py-0.5 font-medium text-teal-800 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        title="Hapus titik ini"
                      >
                        <span>Titik #{ptIdx + 1}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleMarkSelectedUnavailable}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <EyeOff className="h-3 w-3" />
                  Tandai "Tidak ada"
                </button>
              </div>
            )}

            <ul className="max-h-[420px] flex-1 divide-y divide-slate-100 overflow-y-auto">
              {structures.map((s, idx) => {
                const isSelected = s.id === selectedStructureId;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedStructureId(isSelected ? null : s.id)}
                      className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors ${
                        isSelected ? 'bg-teal-50 font-semibold text-teal-900' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        {idx + 1}. {s.name}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          s.status === 'mapped'
                            ? 'bg-teal-100 text-teal-800'
                            : s.status === 'unavailable'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {s.status === 'mapped'
                          ? `${getStructurePoints(s).length} titik`
                          : s.status === 'unavailable'
                            ? 'Tidak ada'
                            : 'Pending'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Full Structure List Editor */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <StructureListEditor
            structures={structures}
            onChange={(next) => {
              setStructures(next);
            }}
            setTitle={title || set.title}
          />
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingNewImage)}
        title="Peringatan Penggantian Gambar"
        message="Gambar baru dapat memiliki orientasi atau skala berbeda sehingga koordinat titik yang sudah ada tidak lagi sesuai. Semua titik yang sudah dipetakan akan direset agar Anda dapat memetakannya ulang dengan akurat."
        confirmLabel="Ganti Gambar & Reset Titik"
        cancelLabel="Batal"
        variant="warning"
        onCancel={() => setPendingNewImage(null)}
        onConfirm={() => {
          if (pendingNewImage) {
            void commitImageReplacement(pendingNewImage, true);
          }
        }}
      />
    </AppShell>
  );
}
