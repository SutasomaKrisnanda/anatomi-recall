import { useState } from 'react';
import { ArrowRight, AlertCircle, Save } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ImageUploadZone } from '../components/image/ImageUploadZone';
import { StructureListEditor } from '../components/csv/StructureListEditor';
import type { AnatomicalStructure, MemorizationSet, StoredImage } from '../types/anatomy';

interface CreateSetPageProps {
  onBack: () => void;
  onSaveAndStartMatching: (set: MemorizationSet, image: StoredImage) => Promise<void>;
  onSaveOnly: (set: MemorizationSet, image: StoredImage) => Promise<void>;
}

export function CreateSetPage({
  onBack,
  onSaveAndStartMatching,
  onSaveOnly,
}: CreateSetPageProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<StoredImage | null>(null);
  const [structures, setStructures] = useState<AnatomicalStructure[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const buildSetAndValidate = (): { set: MemorizationSet; image: StoredImage } | null => {
    if (!title.trim()) {
      setError('Nama set wajib diisi.');
      return null;
    }
    if (!image) {
      setError('Gambar anatomi wajib diunggah.');
      return null;
    }
    const now = new Date().toISOString();
    const set: MemorizationSet = {
      id: crypto.randomUUID(),
      title: title.trim(),
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      imageId: image.id,
      structures,
      createdAt: now,
      updatedAt: now,
    };
    return { set, image };
  };

  const handleSave = async (startMatching: boolean) => {
    setError(null);
    const built = buildSetAndValidate();
    if (!built) return;

    if (startMatching && built.set.structures.length === 0) {
      setError('Tambahkan atau impor minimal 1 struktur anatomi untuk memulai pemetaan.');
      return;
    }

    setSaving(true);
    try {
      if (startMatching) {
        await onSaveAndStartMatching(built.set, built.image);
      } else {
        await onSaveOnly(built.set, built.image);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan set hafalan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Buat Set Hafalan Baru"
      subtitle="Unggah gambar anatomi dan daftar struktur"
      onBack={onBack}
      backLabel="Beranda"
    >
      <div className="mx-auto w-full max-w-4xl space-y-6">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Section 1: Metadata */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">1. Informasi Set</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-title" className="block text-xs font-medium text-slate-700">
                Nama Set <span className="text-rose-600">*</span>
              </label>
              <input
                id="set-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Otot Regio Bahu (Posterior)"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-category" className="block text-xs font-medium text-slate-700">
                Kategori Anatomi (opsional)
              </label>
              <input
                id="set-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Contoh: Muskuloskeletal / Ekstremitas Superior"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="set-desc" className="block text-xs font-medium text-slate-700">
                Deskripsi / Catatan (opsional)
              </label>
              <textarea
                id="set-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Catatan singkat untuk persiapan responsi..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Image Upload */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">
            2. Gambar Anatomi <span className="text-rose-600">*</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Gambar disimpan secara lokal di perangkat Anda dengan rasio aspek asli.
          </p>
          <div className="mt-4">
            <ImageUploadZone image={image} onChange={setImage} />
          </div>
        </section>

        {/* Section 3: Structures */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            3. Daftar Struktur Anatomi
          </h2>
          <StructureListEditor
            structures={structures}
            onChange={setStructures}
            setTitle={title || 'set-anatomi'}
          />
        </section>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pb-6">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Simpan Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
          >
            <span>{saving ? 'Menyimpan...' : 'Simpan & Mulai Pemetaan'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </AppShell>
  );
}
