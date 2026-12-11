import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Play,
  SlidersHorizontal,
  Trash2,
  Clock,
  Layers,
  MapPin,
  Upload,
  BookOpen,
  AlertCircle,
  Download,
  Share2,
  CheckCircle2,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ConfirmDialog } from '../components/layout/ConfirmDialog';
import { useObjectUrl } from '../hooks/useObjectUrl';
import type { MemorizationSet, StoredImage } from '../types/anatomy';
import { exportAllSetsAsJson, exportSetAsJson } from '../utils/exportImport';

interface DashboardPageProps {
  sets: MemorizationSet[];
  imagesMap: Map<string, StoredImage>;
  loading: boolean;
  error: string | null;
  onCreateNew: () => void;
  onStartPractice: (setId: string) => void;
  onManageSet: (setId: string) => void;
  onStartMatching: (setId: string) => void;
  onDeleteSet: (setId: string) => Promise<void>;
  onImportJsonFile: (file: File) => Promise<number>;
}

function formatIndonesianDate(isoDate?: string): string {
  if (!isoDate) return 'Belum pernah';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoDate));
  } catch {
    return 'Belum pernah';
  }
}

interface SetCardProps {
  set: MemorizationSet;
  image?: StoredImage;
  onPractice: () => void;
  onManage: () => void;
  onMatch: () => void;
  onShare: () => void;
  onDelete: () => void;
}

function SetCard({ set, image, onPractice, onManage, onMatch, onShare, onDelete }: SetCardProps) {
  const thumbUrl = useObjectUrl(image?.blob);
  const totalCount = set.structures.length;
  const mappedCount = set.structures.filter((s) => s.status === 'mapped').length;
  const unavailableCount = set.structures.filter((s) => s.status === 'unavailable').length;
  const pendingCount = totalCount - mappedCount - unavailableCount;
  const canPractice = mappedCount > 0;

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300">
      <div className="relative aspect-16/10 w-full overflow-hidden border-b border-slate-100 bg-slate-100">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={set.title}
            className="h-full w-full object-contain p-1.5"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
            Gambar tidak tersedia
          </div>
        )}

        {set.category && (
          <span className="absolute top-2.5 left-2.5 rounded-md bg-white/90 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200/80 backdrop-blur-xs">
            {set.category}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-1 text-base font-semibold text-slate-900">{set.title}</h3>
        {set.description ? (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {set.description}
          </p>
        ) : (
          <p className="mt-1 text-xs text-slate-400">Tidak ada deskripsi</p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
          <div>
            <span className="text-slate-500">Terpetakan</span>
            <p className="font-semibold text-slate-800">
              {mappedCount} / {totalCount} struktur
            </p>
          </div>
          <div>
            <span className="text-slate-500">Terakhir latihan</span>
            <p className="font-medium text-slate-700">{formatIndonesianDate(set.lastPracticedAt)}</p>
          </div>
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            onClick={onMatch}
            className="mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100"
          >
            <MapPin className="h-3.5 w-3.5" />
            Lanjutkan Pemetaan ({pendingCount} tersisa)
          </button>
        )}

        <div className="mt-auto flex items-center gap-2 pt-4">
          <button
            type="button"
            disabled={!canPractice}
            onClick={onPractice}
            title={
              canPractice
                ? 'Mulai latihan identifikasi lokasi'
                : 'Petakan minimal 1 struktur terlebih dahulu'
            }
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Play className="h-4 w-4" />
            Latihan
          </button>

          <button
            type="button"
            onClick={onManage}
            aria-label={`Edit set ${set.title}`}
            title="Kelola & Edit Set"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Edit</span>
          </button>

          <button
            type="button"
            disabled={!image}
            onClick={onShare}
            aria-label={`Bagikan atau ekspor set ${set.title}`}
            title="Bagikan / Ekspor JSON"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-40"
          >
            <Share2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            aria-label={`Hapus set ${set.title}`}
            title="Hapus Set"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function DashboardPage({
  sets,
  imagesMap,
  loading,
  error,
  onCreateNew,
  onStartPractice,
  onManageSet,
  onStartMatching,
  onDeleteSet,
  onImportJsonFile,
}: DashboardPageProps) {
  const [deleteTarget, setDeleteTarget] = useState<MemorizationSet | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    let totalStructures = 0;
    let totalMapped = 0;
    for (const s of sets) {
      totalStructures += s.structures.length;
      totalMapped += s.structures.filter((st) => st.status === 'mapped').length;
    }
    return {
      totalSets: sets.length,
      totalStructures,
      totalMapped,
    };
  }, [sets]);

  const recentlyPracticed = useMemo(
    () =>
      sets
        .filter((s) => Boolean(s.lastPracticedAt))
        .sort((a, b) => (b.lastPracticedAt ?? '').localeCompare(a.lastPracticedAt ?? ''))
        .slice(0, 3),
    [sets],
  );

  const handleJsonChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setNotice(null);
    setImporting(true);
    try {
      const count = await onImportJsonFile(file);
      setNotice(`Berhasil mengimpor ${count} set hafalan.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor file JSON.');
    } finally {
      setImporting(false);
    }
  };

  const handleShareSingleSet = async (set: MemorizationSet) => {
    const image = imagesMap.get(set.imageId);
    if (!image) return;
    setImportError(null);
    setNotice(null);
    try {
      const outcome = await exportSetAsJson(set, image, true);
      if (outcome === 'downloaded') {
        setNotice(`File JSON "${set.title}" berhasil diunduh dan siap dibagikan.`);
      } else if (outcome === 'shared') {
        setNotice(`Set "${set.title}" berhasil dibagikan.`);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengekspor set.');
    }
  };

  const handleExportAll = async () => {
    if (sets.length === 0) return;
    setImportError(null);
    setNotice(null);
    setExportingAll(true);
    try {
      const outcome = await exportAllSetsAsJson(sets, imagesMap, false);
      if (outcome === 'downloaded') {
        setNotice(`Berhasil mengekspor semua (${sets.length}) set ke satu file JSON.`);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengekspor semua set.');
    } finally {
      setExportingAll(false);
    }
  };

  return (
    <AppShell
      title="AnatoMatch"
      subtitle="Persiapan Responsi Anatomi • Penyimpanan Lokal"
      headerActions={
        <>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleJsonChange}
          />
          {sets.length > 0 && (
            <button
              type="button"
              disabled={exportingAll}
              onClick={handleExportAll}
              title="Ekspor semua set menjadi 1 file JSON"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span className="hidden md:inline">
                {exportingAll ? 'Mengekspor...' : 'Ekspor Semua'}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={importing}
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">{importing ? 'Mengimpor...' : 'Impor JSON'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Set Baru</span>
          </button>
        </>
      }
    >
      {(error || importError) && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error ?? importError}</span>
        </div>
      )}

      {notice && (
        <div className="mb-6 flex items-center justify-between gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium text-teal-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Summary Stats */}
      <section aria-label="Ringkasan Belajar" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Set Hafalan
            </span>
            <Layers className="h-4 w-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.totalSets}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Struktur Anatomi
            </span>
            <BookOpen className="h-4 w-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.totalStructures}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Titik Terpetakan
            </span>
            <MapPin className="h-4 w-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.totalMapped}</p>
        </div>
      </section>

      {loading ? (
        <div className="mt-10 flex flex-1 items-center justify-center py-16 text-sm text-slate-500">
          Memuat set hafalan dari penyimpanan lokal...
        </div>
      ) : sets.length === 0 ? (
        <section className="mt-8 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <MapPin className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Belum ada set hafalan anatomi
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            Unggah gambar preparat atau diagram anatomi, impor daftar struktur melalui CSV, dan
            tandai lokasinya secara manual untuk mulai berlatih responsi.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Buat Set Pertama
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Impor Set (.json)
            </button>
          </div>
        </section>
      ) : (
        <>
          {recentlyPracticed.length > 0 && (
            <section className="mt-8">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
                  Baru Saja Dilatih
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {recentlyPracticed.map((set) => (
                  <SetCard
                    key={`recent-${set.id}`}
                    set={set}
                    image={imagesMap.get(set.imageId)}
                    onPractice={() => onStartPractice(set.id)}
                    onManage={() => onManageSet(set.id)}
                    onMatch={() => onStartMatching(set.id)}
                    onShare={() => void handleShareSingleSet(set)}
                    onDelete={() => setDeleteTarget(set)}
                  />
                ))}
              </div>
            </section>
          )}

          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
                Semua Set Hafalan ({sets.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sets.map((set) => (
                <SetCard
                  key={set.id}
                  set={set}
                  image={imagesMap.get(set.imageId)}
                  onPractice={() => onStartPractice(set.id)}
                  onManage={() => onManageSet(set.id)}
                  onMatch={() => onStartMatching(set.id)}
                  onShare={() => void handleShareSingleSet(set)}
                  onDelete={() => setDeleteTarget(set)}
                />
              ))}
            </div>
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Set Hafalan?"
        message={`Set "${deleteTarget?.title ?? ''}" beserta gambar dan riwayat latihannya akan dihapus permanen dari perangkat ini.`}
        confirmLabel="Hapus Set"
        cancelLabel="Batal"
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          setDeleteTarget(null);
          await onDeleteSet(targetId);
        }}
      />
    </AppShell>
  );
}
