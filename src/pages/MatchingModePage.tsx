import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Undo2,
  EyeOff,
  Eye,
  CheckCircle2,
  MapPin,
  Pencil,
  ListChecks,
  X,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import {
  AnatomicalImageCanvas,
  type CanvasMarker,
} from '../components/image/AnatomicalImageCanvas';
import type {
  AnatomicalPoint,
  AnatomicalStructure,
  MemorizationSet,
  StoredImage,
} from '../types/anatomy';
import { getStructurePoints, withStructurePoints } from '../utils/structurePoints';

interface MatchingModePageProps {
  set: MemorizationSet;
  image: StoredImage | undefined;
  onSaveSet: (updated: MemorizationSet) => Promise<void>;
  onFinish: () => void;
  onBack: () => void;
}

export function MatchingModePage({
  set,
  image,
  onSaveSet,
  onFinish,
  onBack,
}: MatchingModePageProps) {
  const [structures, setStructures] = useState<AnatomicalStructure[]>(set.structures);
  const [historyStack, setHistoryStack] = useState<number[]>([]);
  const [showPreviousMarkers, setShowPreviousMarkers] = useState(true);
  const [summaryMode, setSummaryMode] = useState(() =>
    set.structures.every((s) => s.status !== 'pending'),
  );
  const [saving, setSaving] = useState(false);

  const initialIndex = useMemo(() => {
    const idx = set.structures.findIndex((s) => s.status === 'pending');
    return idx >= 0 ? idx : 0;
  }, [set.structures]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const currentStructure = structures[currentIndex];
  const [draftPoints, setDraftPoints] = useState<AnatomicalPoint[]>(() =>
    currentStructure ? getStructurePoints(currentStructure) : [],
  );

  // Keep draftPoints synced when switching currentIndex
  useEffect(() => {
    const target = structures[currentIndex];
    setDraftPoints(target ? getStructurePoints(target) : []);
  }, [currentIndex, structures]);

  const counts = useMemo(() => {
    let mapped = 0;
    let unavailable = 0;
    let pending = 0;
    for (const s of structures) {
      if (s.status === 'mapped') mapped += 1;
      else if (s.status === 'unavailable') unavailable += 1;
      else pending += 1;
    }
    return { total: structures.length, mapped, unavailable, pending };
  }, [structures]);

  const persistStructures = async (next: AnatomicalStructure[]) => {
    const updated: MemorizationSet = {
      ...set,
      structures: next,
      updatedAt: new Date().toISOString(),
    };
    await onSaveSet(updated);
  };

  const advanceToNextPending = (nextList: AnatomicalStructure[], fromIndex: number) => {
    const after = nextList.findIndex((s, idx) => idx > fromIndex && s.status === 'pending');
    if (after !== -1) {
      setCurrentIndex(after);
      return;
    }
    const anyPending = nextList.findIndex((s) => s.status === 'pending');
    if (anyPending !== -1) {
      setCurrentIndex(anyPending);
      return;
    }
    setSummaryMode(true);
  };

  const handleConfirmPoint = async () => {
    if (!currentStructure || draftPoints.length === 0) return;
    const nextList = structures.map((s, idx) =>
      idx === currentIndex ? withStructurePoints(s, draftPoints) : s,
    );
    setHistoryStack((prev) => [...prev, currentIndex]);
    setStructures(nextList);
    await persistStructures(nextList);
    advanceToNextPending(nextList, currentIndex);
  };

  const handleMarkUnavailable = async () => {
    if (!currentStructure) return;
    const nextList = structures.map((s, idx) =>
      idx === currentIndex
        ? { ...s, status: 'unavailable' as const, point: undefined, points: undefined }
        : s,
    );
    setHistoryStack((prev) => [...prev, currentIndex]);
    setStructures(nextList);
    setDraftPoints([]);
    await persistStructures(nextList);
    advanceToNextPending(nextList, currentIndex);
  };

  const handleUndo = () => {
    if (historyStack.length > 0) {
      const prevIdx = historyStack[historyStack.length - 1];
      setHistoryStack((prev) => prev.slice(0, -1));
      setSummaryMode(false);
      setCurrentIndex(prevIdx);
    } else if (currentIndex > 0) {
      setSummaryMode(false);
      setCurrentIndex(currentIndex - 1);
    }
  };

  const canvasMarkers: CanvasMarker[] = useMemo(() => {
    if (summaryMode) {
      return structures.flatMap((s) => {
        if (s.status !== 'mapped') return [];
        const pts = getStructurePoints(s);
        const num = structures.findIndex((item) => item.id === s.id) + 1;
        return pts.map((pt, ptIdx) => ({
          id: `${s.id}::${ptIdx}`,
          label: pts.length > 1 ? `${num}. ${s.name} (#${ptIdx + 1})` : `${num}. ${s.name}`,
          shortLabel: pts.length > 1 ? `${num}.${ptIdx + 1} ${s.name}` : `${num}. ${s.name}`,
          point: pt,
          variant: 'default' as const,
        }));
      });
    }

    if (!showPreviousMarkers) return [];

    return structures.flatMap((s, idx) => {
      if (idx === currentIndex || s.status !== 'mapped') return [];
      const pts = getStructurePoints(s);
      const num = idx + 1;
      return pts.map((pt, ptIdx) => ({
        id: `${s.id}::${ptIdx}`,
        label: pts.length > 1 ? `${num}. ${s.name} (#${ptIdx + 1})` : `${num}. ${s.name}`,
        shortLabel: pts.length > 1 ? `${num}.${ptIdx + 1}` : `${num}`,
        point: pt,
        variant: 'muted' as const,
      }));
    });
  }, [summaryMode, showPreviousMarkers, structures, currentIndex]);

  const handleFinishAll = async () => {
    setSaving(true);
    try {
      await persistStructures(structures);
      onFinish();
    } finally {
      setSaving(false);
    }
  };

  if (structures.length === 0) {
    return (
      <AppShell title={set.title} subtitle="Mode Pemetaan" onBack={onBack}>
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            Set ini belum memiliki daftar struktur anatomi. Tambahkan struktur di halaman Kelola
            Set terlebih dahulu.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white"
          >
            Kembali
          </button>
        </div>
      </AppShell>
    );
  }

  const completedCount = counts.mapped + counts.unavailable;
  const progressPct = Math.round((completedCount / counts.total) * 100);

  return (
    <AppShell
      title={set.title}
      subtitle="Mode Pemetaan Lokasi Anatomi"
      onBack={onBack}
      backLabel="Beranda"
      compactHeader
      headerActions={
        <button
          type="button"
          onClick={() => setSummaryMode((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ListChecks className="h-4 w-4" />
          <span>{summaryMode ? 'Kembali Memetakan' : 'Ringkasan'}</span>
        </button>
      }
    >
      {summaryMode ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <AnatomicalImageCanvas
              image={image}
              markers={canvasMarkers}
              interactive={false}
              onMarkerClick={(markerId) => {
                const structId = markerId.split('::')[0];
                const idx = structures.findIndex((s) => s.id === structId);
                if (idx !== -1) {
                  setSummaryMode(false);
                  setCurrentIndex(idx);
                }
              }}
            />
            <p className="mt-2 text-xs text-slate-500">
              Klik tombol nomor/label pada gambar untuk mengubah posisi titik struktur tersebut.
            </p>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-teal-700">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="text-base font-semibold text-slate-900">Ringkasan Pemetaan</h2>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4 lg:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3">
                  <span className="text-slate-500">Total</span>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900">{counts.total}</p>
                </div>
                <div className="rounded-lg bg-teal-50 p-3">
                  <span className="text-teal-700">Terpetakan</span>
                  <p className="mt-0.5 text-lg font-semibold text-teal-900">{counts.mapped}</p>
                </div>
                <div className="rounded-lg bg-slate-100 p-3">
                  <span className="text-slate-600">Tidak ada</span>
                  <p className="mt-0.5 text-lg font-semibold text-slate-800">
                    {counts.unavailable}
                  </p>
                </div>
                <div className="rounded-lg bg-amber-50 p-3">
                  <span className="text-amber-700">Belum selesai</span>
                  <p className="mt-0.5 text-lg font-semibold text-amber-900">{counts.pending}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleFinishAll}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan & Selesai'}
              </button>
            </div>

            <div className="flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Daftar Struktur ({structures.length})
              </div>
              <ul className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
                {structures.map((s, idx) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">
                        {idx + 1}. {s.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.status === 'mapped'
                          ? `Terpetakan (${getStructurePoints(s).length} titik)`
                          : s.status === 'unavailable'
                            ? 'Tidak ada di gambar'
                            : 'Belum dipetakan'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryMode(false);
                        setCurrentIndex(idx);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Ubah
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Image Canvas (Visual Priority) */}
          <div className="lg:col-span-8">
            <AnatomicalImageCanvas
              image={image}
              markers={canvasMarkers}
              draftPoints={draftPoints}
              draftLabel={currentStructure?.name}
              onDraftPointClick={(idx) =>
                setDraftPoints((prev) => prev.filter((_, i) => i !== idx))
              }
              interactive
              onImageClick={(pt) => setDraftPoints((prev) => [...prev, pt])}
              onMarkerClick={(markerId) => {
                const structId = markerId.split('::')[0];
                const idx = structures.findIndex((s) => s.id === structId);
                if (idx !== -1) setCurrentIndex(idx);
              }}
            />
          </div>

          {/* Matching Controls Panel */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              {/* Progress */}
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Struktur {currentIndex + 1} dari {structures.length}
                </span>
                <span className="font-medium text-teal-700">{progressPct}% selesai</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Current Target */}
              <div className="mt-5">
                <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
                  <MapPin className="h-3 w-3" />
                  Tandai lokasi struktur:
                </span>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                  {currentStructure?.name}
                </h2>
                {currentStructure?.category && (
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Kategori: {currentStructure.category}
                  </p>
                )}
                {currentStructure?.description && (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {currentStructure.description}
                  </p>
                )}
              </div>

              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {draftPoints.length > 0
                  ? `${draftPoints.length} titik dipilih. Klik gambar untuk menambah titik lain (untuk area/struktur multipel), atau klik label titik di gambar untuk menghapusnya.`
                  : 'Sentuh atau klik pada gambar untuk menandai posisi struktur ini (bisa lebih dari satu titik).'}
              </p>

              {draftPoints.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {draftPoints.map((_, idx) => (
                    <button
                      key={`chip-${idx}`}
                      type="button"
                      onClick={() => setDraftPoints((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      title="Hapus titik ini"
                    >
                      <span>Titik #{idx + 1}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))}
                  {draftPoints.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDraftPoints([])}
                      className="px-2 py-1 text-xs font-medium text-rose-600 hover:underline"
                    >
                      Hapus semua
                    </button>
                  )}
                </div>
              )}

              {/* Primary Actions */}
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  disabled={draftPoints.length === 0}
                  onClick={handleConfirmPoint}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Check className="h-4 w-4" />
                  Konfirmasi Lokasi ({draftPoints.length} titik)
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleMarkUnavailable}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <EyeOff className="h-4 w-4 text-slate-500" />
                    Tidak ada
                  </button>

                  <button
                    type="button"
                    disabled={historyStack.length === 0 && currentIndex === 0}
                    onClick={handleUndo}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Undo2 className="h-4 w-4 text-slate-500" />
                    Undo
                  </button>
                </div>
              </div>
            </div>

            {/* Toggle previous markers */}
            <button
              type="button"
              onClick={() => setShowPreviousMarkers((v) => !v)}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>Tampilkan penanda sebelumnya ({counts.mapped})</span>
              {showPreviousMarkers ? (
                <Eye className="h-4 w-4 text-teal-700" />
              ) : (
                <EyeOff className="h-4 w-4 text-slate-400" />
              )}
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
