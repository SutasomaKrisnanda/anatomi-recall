import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  Trash2,
  AlertTriangle,
  AlertCircle,
  X,
  Check,
} from 'lucide-react';
import {
  downloadTextFile,
  generateCsvTemplate,
  parseStructuresCsv,
  type ParsedCsvRow,
} from '../../utils/csv';
import type { AnatomicalStructure } from '../../types/anatomy';

interface CsvImportModalProps {
  open: boolean;
  existingNames: string[];
  onClose: () => void;
  onImport: (structures: AnatomicalStructure[]) => void;
}

export function CsvImportModal({
  open,
  existingNames,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedCsvRow[]>([]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileName(file.name);
    const text = await file.text();
    const result = parseStructuresCsv(text, existingNames);
    setHeaderError(result.headerError ?? null);
    setRows(result.rows);
  };

  const handleRemoveRow = (rowNumber: number) => {
    setRows((prev) => prev.filter((r) => r.rowNumber !== rowNumber));
  };

  const validRows = rows.filter((r) => !r.error);
  const errorCount = rows.filter((r) => Boolean(r.error)).length;
  const duplicateCount = rows.filter((r) => !r.error && r.isDuplicate).length;

  const handleConfirmImport = () => {
    const imported: AnatomicalStructure[] = validRows.map((r) => ({
      id: crypto.randomUUID(),
      name: r.name,
      category: r.category || undefined,
      description: r.description || undefined,
      status: 'pending',
    }));
    onImport(imported);
    setRows([]);
    setFileName(null);
    setHeaderError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-teal-700" />
            <h2 id="csv-modal-title" className="text-base font-semibold text-slate-900">
              Impor Daftar Struktur dari CSV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal impor CSV"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs leading-relaxed text-slate-600">
              <p className="font-medium text-slate-800">Format CSV yang diharapkan:</p>
              <p>
                Header wajib <code className="rounded bg-slate-200 px-1 py-0.5">name</code>,
                opsional <code className="rounded bg-slate-200 px-1 py-0.5">category</code> dan{' '}
                <code className="rounded bg-slate-200 px-1 py-0.5">description</code>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile(generateCsvTemplate(), 'template-anatomi.csv')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Template CSV
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Pilih File CSV
              </button>
            </div>
          </div>

          {fileName && (
            <div className="text-xs text-slate-600">
              File dipilih: <span className="font-medium text-slate-900">{fileName}</span>
            </div>
          )}

          {headerError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{headerError}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="rounded-md bg-teal-50 px-2.5 py-1 font-medium text-teal-800">
                  {validRows.length} baris valid
                </span>
                {duplicateCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 font-medium text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {duplicateCount} nama duplikat (tetap dapat diimpor atau dihapus)
                  </span>
                )}
                {errorCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 font-medium text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {errorCount} baris bermasalah (akan dilewati)
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Nama Struktur</th>
                      <th className="px-3 py-2 font-medium">Kategori</th>
                      <th className="px-3 py-2 font-medium">Deskripsi</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={
                          row.error
                            ? 'bg-rose-50/50'
                            : row.isDuplicate
                              ? 'bg-amber-50/40'
                              : 'bg-white'
                        }
                      >
                        <td className="px-3 py-2 text-slate-400">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {row.name || <span className="italic text-rose-600">(Kosong)</span>}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.category || '—'}</td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-slate-600">
                          {row.description || '—'}
                        </td>
                        <td className="px-3 py-2">
                          {row.error ? (
                            <span className="text-rose-600">{row.error}</span>
                          ) : row.isDuplicate ? (
                            <span className="text-amber-700">Duplikat</span>
                          ) : (
                            <span className="text-teal-700">Siap impor</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.rowNumber)}
                            aria-label={`Hapus baris ${row.rowNumber}`}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={validRows.length === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Check className="h-4 w-4" />
            Impor {validRows.length} Struktur
          </button>
        </div>
      </div>
    </div>
  );
}
