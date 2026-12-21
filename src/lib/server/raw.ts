import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import rawCsv from '../../../data/rekap-tim-staf-sekda.csv?raw';
import { fetchSheetCsv } from './sheet-data';

export interface RawRow {
  row: number;
  cells: string[];
}

interface RawData {
  header: string[];
  rows: RawRow[];
}

function csvText(): string {
  if (process.env.REKAP_CSV) {
    try {
      return readFileSync(process.env.REKAP_CSV, 'utf8');
    } catch {
      // fall back to the CSV bundled at build time
    }
  }
  return rawCsv;
}

export async function getRawCsv(): Promise<string> {
  try {
    return await fetchSheetCsv();
  } catch (error) {
    console.error('[raw] Gagal membaca Google Sheet, memakai CSV cadangan:', error);
    return csvText();
  }
}

export async function getRawData(): Promise<RawData> {
  const text = await getRawCsv();
  const parsed = parse(text, {
    columns: false,
    skip_empty_lines: true,
    relax_column_count: true,
    bom: true
  }) as string[][];

  const [header, ...rows] = parsed;
  return {
    header,
    rows: rows.map((cells, index) => ({ row: index + 2, cells }))
  };
}
