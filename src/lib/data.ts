import { writable } from 'svelte/store';
import raw from './data/rekap.json';

export type AttendanceStatus =
  | 'Hadir'
  | 'Dinas Luar'
  | 'Diwakili'
  | 'Sakit'
  | 'Izin'
  | 'Tanpa Keterangan';

export interface RankInfo {
  rank: number;
  of: number;
}

export interface AttendanceRecord {
  d: string;
  status: AttendanceStatus;
  m: number;
}

export interface DispositionRecord {
  d: string;
  sender: string;
  subject: string;
  due: string;
  status: string;
  progress: string;
}

export interface TravelRecord {
  d: string;
  end: string;
  days: number;
  kind: string;
  name: string;
  dest: string;
  subject: string;
}

export interface LeadershipPeriod {
  name: string;
  role: string;
  from: string;
  to: string;
  verified: boolean;
  note?: string;
}

export interface HeadCandidateName {
  name: string;
  count: number;
  first: string;
  last: string;
  rows: number[];
}

export interface HeadChangeCandidate {
  unitId: string;
  unitShort: string;
  unitName: string;
  names: HeadCandidateName[];
  rows: number[];
  kind: 'change' | 'variant';
  note: string;
}

export interface Meeting {
  d: string;
  title: string;
}

export interface UnitRecords {
  attendance: AttendanceRecord[];
  dispositions: DispositionRecord[];
  travel: TravelRecord[];
}

export interface DestinationCount {
  name: string;
  count: number;
}

export interface AuditDuplicate {
  row: number;
  keptRow: number;
  date?: string;
  target?: string;
  name?: string;
  unit?: string;
  subject?: string;
  status?: string;
}

export interface AuditDateFix {
  row: number;
  column: string;
  raw: string;
  fixed: string;
}

export interface AuditMissingName {
  row: number;
  name: string;
  unit: string;
  date: string;
  subject: string;
}

export interface AuditExcludedRow {
  row: number;
  date: string;
  target: string;
  subject: string;
}

export interface Audit {
  duplicates: {
    dispositions: AuditDuplicate[];
    travel: AuditDuplicate[];
  };
  dateFixes: AuditDateFix[];
  missingNames: AuditMissingName[];
  headChanges: HeadChangeCandidate[];
  excludedDispositions: {
    count: number;
    byTarget: Array<{ target: string; count: number }>;
    rows: AuditExcludedRow[];
  };
  rawLabelCount: number;
  unitCount: number;
  attendanceRows: number;
  dispositionRows: number;
  travelRows: number;
}

export interface MonthPoint {
  month: string;
  total: number;
  present?: number;
  done?: number;
  pending?: number;
  days?: number;
  inside?: number;
  outside?: number;
  meetings?: number;
  records?: number;
  [key: string]: number | string | undefined;
}

export interface DispositionItem {
  date: string;
  sender: string;
  subject: string;
  due: string;
  status: string;
  progress: string;
  target: string;
}

export interface TravelItem {
  name: string;
  unit: string;
  kind: string;
  subject: string;
  destination: string;
  days: number;
  start: string;
  end: string;
}

export interface Unit {
  id: string;
  short: string;
  name: string;
  head: string;
  group: 'Sekretariat Daerah' | 'Badan' | 'Dinas' | 'Lembaga';
  reward?: number;
  leadership?: LeadershipPeriod[];
  headChanged?: boolean;
  headCandidates?: HeadCandidateName[];
  headChangeNote?: string;
  attendance: {
    total: number;
    present: number;
    pct: number;
    statuses: Record<AttendanceStatus, number>;
  };
  disposition: {
    total: number;
    done: number;
    pending: number;
    pct: number | null;
  };
  travel: {
    total: number;
    days: number;
    inside: number;
    outside: number;
    outsidePct: number;
    avgDays: number;
  };
  rank: {
    attendance: RankInfo;
    disposition: RankInfo;
    travel: RankInfo;
    reward: RankInfo;
  };
  monthly: {
    attendance: MonthPoint[];
    disposition: MonthPoint[];
    travel: MonthPoint[];
  };
  records: UnitRecords;
  destinations?: DestinationCount[];
}

export interface DashboardUnit extends Unit {
  destinations: DestinationCount[];
  reward: number;
  rewardAttendancePct: number;
  rewardDispositionPct: number;
}

export interface Dataset {
  meta: {
    title: string;
    subtitle: string;
    periodLabel: string;
    periodStart: string;
    periodEnd: string;
    generatedAt: string;
    source: string;
    sourceUrl: string;
    months: string[];
    monthLabels: string[];
    unitCount: number;
    meetingCount: number;
    /** true = berhasil dibaca langsung dari Google Sheet; false = memakai cadangan rekap.json. */
    live?: boolean;
    /** Waktu pengambilan data dari Google Sheet (ISO 8601). */
    fetchedAt?: string;
  };
  summary: {
    attendance: {
      total: number;
      present: number;
      pct: number;
      meetings: number;
      statuses: Record<AttendanceStatus, number>;
    };
    disposition: {
      total: number;
      done: number;
      pending: number;
      pct: number;
      units: number;
      pendingUnits: number;
    };
    travel: {
      total: number;
      days: number;
      inside: number;
      outside: number;
      outsidePct: number;
      avgDays: number;
    };
  };
  monthly: {
    attendance: MonthPoint[];
    disposition: MonthPoint[];
    travel: MonthPoint[];
  };
  meetings: Meeting[];
  audit: Audit;
  units: Unit[];
  insights: {
    pendingTop: Array<{
      id: string;
      name: string;
      short: string;
      pending: number;
      total: number;
      pct: number | null;
    }>;
    lowAttendance: Array<{
      id: string;
      name: string;
      short: string;
      pct: number;
      present: number;
      total: number;
    }>;
    topAttendance: Array<{
      id: string;
      name: string;
      short: string;
      present: number;
      total: number;
      pct: number;
    }>;
    topSenders: Array<{ name: string; count: number }>;
    topDestinations: Array<{ name: string; count: number }>;
  };
}

export const fallbackDataset = raw as unknown as Dataset;
export const datasetStore = writable<Dataset>(fallbackDataset);

let activeDataset = fallbackDataset;
export function setDataset(next: Dataset): void {
  if (next && next !== activeDataset) {
    activeDataset = next;
    datasetStore.set(next);
  }
}

// Kompatibilitas untuk konsumen lama; komponen utama memakai datasetStore.
export const dataset = fallbackDataset;
export const units = fallbackDataset.units;
export const meetings = fallbackDataset.meetings;
export const unitById = new Map(units.map((unit) => [unit.id, unit]));

export const groupOrder: Unit['group'][] = [
  'Sekretariat Daerah',
  'Badan',
  'Dinas',
  'Lembaga'
];

export const statusColors: Record<AttendanceStatus, string> = {
  Hadir: 'var(--primary)',
  'Dinas Luar': 'var(--travel)',
  Diwakili: 'var(--gold)',
  Sakit: 'var(--danger)',
  Izin: 'var(--muted-2)',
  'Tanpa Keterangan': 'var(--line-strong)'
};

export const statusOrder: AttendanceStatus[] = [
  'Hadir',
  'Dinas Luar',
  'Diwakili',
  'Sakit',
  'Izin',
  'Tanpa Keterangan'
];

/** Label tampilan; kunci data tetap memakai "Hadir". */
export const statusLabels: Record<AttendanceStatus, string> = {
  Hadir: 'Hadir Langsung',
  'Dinas Luar': 'Dinas Luar',
  Diwakili: 'Diwakili',
  Sakit: 'Sakit',
  Izin: 'Izin',
  'Tanpa Keterangan': 'Tanpa Keterangan'
};

export function statusLabel(status: AttendanceStatus): string {
  return statusLabels[status];
}

/** Status yang dihitung sebagai kehadiran pada indikator utama. */
export const presentStatuses: AttendanceStatus[] = [
  'Hadir',
  'Diwakili',
  'Dinas Luar',
  'Sakit'
];

export const presentLabel = 'Hadir Langsung, Diwakili, Dinas Luar, dan Sakit';

export function getUnit(slug: string): Unit | undefined {
  return unitById.get(slug);
}

export function unitInitials(name: string): string {
  const cleaned = name
    .replace(/\b(Dr|Drs|Dra|Hj|H|Ir|Prof|drg|dr)\.?\s*/gi, '')
    .replace(/[^A-Za-z\s]/g, ' ')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function unitMonogram(short: string): string {
  const words = short
    .replace(/&/g, ' ')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }
  return (words[0] ?? '?').slice(0, 3).toUpperCase();
}
