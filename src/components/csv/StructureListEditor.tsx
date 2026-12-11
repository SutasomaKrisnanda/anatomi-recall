import React, { useState } from 'react';
import {
  Plus,
  FileSpreadsheet,
  Download,
  Pencil,
  Trash2,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AnatomicalStructure } from '../../types/anatomy';
import { downloadTextFile, exportStructuresToCsv } from '../../utils/csv';
import { CsvImportModal } from './CsvImportModal';

interface StructureListEditorProps {
  structures: AnatomicalStructure[];
  onChange: (structures: AnatomicalStructure[]) => void;
  setTitle?: string;
}

export function StructureListEditor({
  structures,
  onChange,
  setTitle = 'struktur-anatomi',
}: StructureListEditorProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [csvOpen, setCsvOpen] = useState(false);

  const duplicateNames = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of structures) {
      const key = s.name.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([k]) => k),
    );
  }, [structures]);

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const item: AnatomicalStructure = {
      id: crypto.randomUUID(),
      name: trimmed,
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      status: 'pending',
    };
    onChange([...structures, item]);
    setName('');
    setCategory('');
    setDescription('');
  };

  const startEdit = (s: AnatomicalStructure) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditCategory(s.category ?? '');
    setEditDescription(s.description ?? '');
  };

  const saveEdit = () => {
    if (!editingId) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    onChange(
      structures.map((s) =>
        s.id === editingId
          ? {
              ...s,
              name: trimmed,
              category: editCategory.trim() || undefined,
              description: editDescription.trim() || undefined,
            }
          : s,
      ),
    );
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    onChange(structures.filter((s) => s.id !== id));
  };

  const handleExportCsv = () => {
    const slug = setTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(exportStructuresToCsv(structures), `${slug || 'anatomi'}-struktur.csv`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Daftar Struktur Anatomi ({structures.length})
          </h3>
          <p className="text-xs text-slate-500">
            Impor melalui CSV atau tambahkan struktur secara manual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {structures.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Impor CSV
          </button>
        </div>
      </div>

      {/* Add Manual Form */}
      <form
        onSubmit={handleAddManual}
        className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama struktur (wajib), mis. Deltoid"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none sm:col-span-4"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Kategori (opsional)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none sm:col-span-3"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi / fungsi (opsional)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none sm:col-span-3"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 sm:col-span-2"
        >
          <Plus className="h-4 w-4" />
          Tambah
        </button>
      </form>

      {duplicateNames.size > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Terdapat nama struktur duplikat dalam daftar. Anda dapat mengedit atau menghapus salah
            satunya jika tidak disengaja.
          </span>
        </div>
      )}

      {structures.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
          Belum ada struktur ditambahkan. Gunakan tombol <strong>Impor CSV</strong> atau form di
          atas untuk menambahkan minimal 1 struktur.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {structures.map((s, idx) => {
              const isEditing = editingId === s.id;
              const isDup = duplicateNames.has(s.name.trim().toLowerCase());

              return (
                <li key={s.id} className="px-4 py-2.5">
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm sm:col-span-4"
                        autoFocus
                      />
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="Kategori"
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm sm:col-span-3"
                      />
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Deskripsi"
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm sm:col-span-3"
                      />
                      <div className="flex items-center justify-end gap-1 sm:col-span-2">
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="rounded-lg bg-teal-700 p-1.5 text-white hover:bg-teal-800"
                          aria-label="Simpan perubahan"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                          aria-label="Batal edit"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-slate-400">{idx + 1}.</span>
                          <span className="truncate text-sm font-medium text-slate-900">
                            {s.name}
                          </span>
                          {s.category && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                              {s.category}
                            </span>
                          )}
                          {isDup && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                              Duplikat
                            </span>
                          )}
                          {s.status === 'mapped' && (
                            <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-700">
                              Terpetakan
                            </span>
                          )}
                          {s.status === 'unavailable' && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                              Tidak ada
                            </span>
                          )}
                        </div>
                        {s.description && (
                          <p className="mt-0.5 truncate pl-5 text-xs text-slate-500">
                            {s.description}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(s)}
                          aria-label={`Edit ${s.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          aria-label={`Hapus ${s.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <CsvImportModal
        open={csvOpen}
        existingNames={structures.map((s) => s.name)}
        onClose={() => setCsvOpen(false)}
        onImport={(imported) => onChange([...structures, ...imported])}
      />
    </div>
  );
}
