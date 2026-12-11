import type { AnatomicalStructure } from '../types/anatomy';

export interface ParsedCsvRow {
  rowNumber: number;
  name: string;
  category: string;
  description: string;
  isDuplicate: boolean;
  error?: string;
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  headerError?: string;
}

/**
 * Lightweight RFC-4180 compliant CSV line/document parser.
 * Handles UTF-8 BOM, CRLF/LF, quoted fields, commas inside quotes, and escaped quotes ("").
 */
export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        const nextChar = text[i + 1];
        if (nextChar === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (char === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function parseStructuresCsv(
  rawText: string,
  existingNames: string[] = [],
): CsvParseResult {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length === 0) {
    return {
      rows: [],
      headerError: 'File CSV kosong atau tidak memiliki data.',
    };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const nameIdx = headers.findIndex((h) => h === 'name' || h === 'nama');
  const categoryIdx = headers.findIndex((h) => h === 'category' || h === 'kategori');
  const descriptionIdx = headers.findIndex((h) => h === 'description' || h === 'deskripsi');

  if (nameIdx === -1) {
    return {
      rows: [],
      headerError: 'Kolom wajib "name" tidak ditemukan pada header CSV.',
    };
  }

  const seenNames = new Set(existingNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    const rowNumber = i + 1;
    const name = (cells[nameIdx] ?? '').trim();
    const category = categoryIdx !== -1 ? (cells[categoryIdx] ?? '').trim() : '';
    const description = descriptionIdx !== -1 ? (cells[descriptionIdx] ?? '').trim() : '';

    let error: string | undefined;
    if (!name) {
      error = 'Nama struktur kosong.';
    } else if (cells.length > headers.length) {
      error = `Jumlah kolom (${cells.length}) melebihi header (${headers.length}).`;
    }

    const normalized = name.toLowerCase();
    const isDuplicate = Boolean(name) && seenNames.has(normalized);
    if (name) {
      seenNames.add(normalized);
    }

    rows.push({
      rowNumber,
      name,
      category,
      description,
      isDuplicate,
      error,
    });
  }

  return { rows };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function generateCsvTemplate(): string {
  return [
    'name,category,description',
    'Deltoid,Muscle,Abducts the arm',
    'Supraspinatus,Muscle,Initiates abduction',
    'Infraspinatus,Muscle,External rotation',
    'Teres minor,Muscle,External rotation',
    'Subscapularis,Muscle,Internal rotation',
  ].join('\n');
}

export function exportStructuresToCsv(structures: AnatomicalStructure[]): string {
  const header = 'name,category,description';
  const lines = structures.map((s) =>
    [
      escapeCsvCell(s.name),
      escapeCsvCell(s.category ?? ''),
      escapeCsvCell(s.description ?? ''),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function downloadTextFile(content: string, fileName: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob(['\uFEFF', content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
