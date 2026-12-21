import { parse } from 'csv-parse/sync';
import fallbackData from '../data/rekap.json';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Audit,
  AuditDateFix,
  AuditDuplicate,
  AuditExcludedRow,
  AuditMissingName,
  Dataset,
  DispositionRecord,
  HeadChangeCandidate,
  Meeting,
  TravelRecord,
  Unit
} from '../data';

const SOURCE_URL =
  'https://docs.google.com/spreadsheets/d/1Ryi-NH8Bb1PB3E0ejlTvf3_YDNzsOb7WL0mY8cSpCvo/edit?gid=874698858#gid=874698858';
const DEFAULT_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1Ryi-NH8Bb1PB3E0ejlTvf3_YDNzsOb7WL0mY8cSpCvo/export?format=csv&gid=874698858';

// Default 0: setiap request/refresh membaca ulang Google Sheet.
const SHEET_CACHE_TTL_MS = Number(process.env.SHEET_CACHE_TTL_MS) || 0;

type Group = Unit['group'];
type Tuple = [string, string, string, string, Group];

const UNITS: Tuple[] = [
  ['bpkad', 'BPKAD', 'Badan Pengelola Keuangan dan Aset Daerah', 'MOHAMMAD ALI CHANDRA, SE, M.Si', 'Badan'],
  ['biro-hukum', 'Biro Hukum', 'Biro Hukum Sekretariat Daerah', 'SUHENDRA, S.H., CFrA.', 'Sekretariat Daerah'],
  ['kominfo', 'Kominfo', 'Dinas Komunikasi, Informatika, Statistik dan Persandian', 'MUHAMMAD RIDWAN DJAFAR, S.IP., M.Si', 'Dinas'],
  ['biro-organisasi', 'Biro Organisasi', 'Biro Organisasi Sekretariat Daerah', 'NUR RAHMA PARAMPASI, S.Sos, M.Si', 'Sekretariat Daerah'],
  ['inspektorat', 'Inspektorat', 'Inspektorat Daerah', 'NATSIR', 'Lembaga'],
  ['biro-tapem', 'Biro Tapem', 'Biro Pemerintahan dan Kesejahteraan Rakyat Sekretariat Daerah', 'MURDANIL', 'Sekretariat Daerah'],
  ['bapperida', 'Bapperida', 'Badan Perencanaan Pembangunan, Riset dan Inovasi Daerah', 'Drs. AMUJIB, M.M', 'Badan'],
  ['bkpsdm', 'BKPSDM', 'Badan Kepegawaian dan Pengembangan Sumber Daya Manusia', 'Drs. H. HERDIN ISMAIL, MM', 'Badan'],
  ['disnakertrans', 'Disnakertrans', 'Dinas Transmigrasi dan Tenaga Kerja', 'H. ANDI FARID AMRI, S.Sos., MM.', 'Dinas'],
  ['asisten-3', 'Asisten III', 'Asisten III Administrasi Umum Sekretariat Daerah', 'H. HABIBI AZIS, S.STP., M.M', 'Sekretariat Daerah'],
  ['dinsos', 'Dinsos PPPA & PMD', 'Dinas Sosial, Pemberdayaan Perempuan dan Perlindungan Anak, serta Pemberdayaan Masyarakat dan Desa', 'Hj.DARMAWATI, S.Pi.,M.M.', 'Dinas'],
  ['kesbangpol', 'Kesbangpol', 'Badan Kesatuan Bangsa dan Politik', 'MUH. DARWIS DAMIR, SE, MM', 'Badan'],
  ['dinkes', 'Dinkes', 'Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana', 'dr. Hj. NURSYAMSI RAHIM', 'Dinas'],
  ['setwan', 'Sekretariat DPRD', 'Sekretariat Dewan Perwakilan Rakyat Daerah', 'ARIANTO AP, MM', 'Lembaga'],
  ['perkim', 'Perkim & Perhubungan', 'Dinas Perumahan dan Kawasan Permukiman, Pertanahan dan Perhubungan', 'MADDARESKI SALATIN', 'Dinas'],
  ['disdik', 'Disdikbud', 'Dinas Pendidikan dan Kebudayaan', 'MUHAMMAD NEHRU SAGENA, S.IP.,M.Si', 'Dinas'],
  ['biro-umum', 'Biro Umum', 'Biro Umum Sekretariat Daerah', 'ANSHAR MALLE, S.Sos,. M.Si', 'Sekretariat Daerah'],
  ['asisten-2', 'Asisten II', 'Asisten II Perekonomian dan Pembangunan Sekretariat Daerah', 'RACHMAD, SE.,M.Si', 'Sekretariat Daerah'],
  ['asisten-1', 'Asisten I', 'Asisten I Pemerintahan dan Kesejahteraan Rakyat Sekretariat Daerah', 'MUH. JAUN, S.I.P., MM.', 'Sekretariat Daerah'],
  ['pu', 'PU & Penataan Ruang', 'Dinas Pekerjaan Umum dan Penataan Ruang', 'SURYA YULIAWAN SARIFUDDIN, ST, MM', 'Dinas'],
  ['satpol', 'Satpol PP & Damkar', 'Satuan Polisi Pamong Praja dan Pemadam Kebakaran', 'Drs. AKSAN, M.M.', 'Lembaga'],
  ['dpmptsp', 'DPMPTSP', 'Dinas Penanaman Modal dan Pelayanan Terpadu Satu Pintu', 'Drs. KAIN LOTONG SEMBE, M.M', 'Dinas'],
  ['dlhk', 'DLHK', 'Dinas Lingkungan Hidup dan Kehutanan', 'H.ZULKIFLI MANGGAZALI, SE, M.Si', 'Dinas'],
  ['bpbd', 'BPBD', 'Badan Penanggulangan Bencana Daerah', 'MUHAMMAD YASIR FATTAH, SE, M.Si', 'Badan'],
  ['esdm', 'ESDM', 'Dinas Energi dan Sumber Daya Mineral', 'BUJAERAMY HASAN, SH., M.Si', 'Dinas'],
  ['perkebunan', 'Perkebunan', 'Dinas Perkebunan', 'FAIZAL THAMRIN', 'Dinas'],
  ['staf-pem', 'Staf Ahli Pemerintahan', 'Staf Ahli Gubernur Bidang Pemerintahan, Hukum dan Politik', 'drg. ASRAN MASDY, SKG, MAP', 'Sekretariat Daerah'],
  ['kkp', 'KKP', 'Dinas Kelautan dan Perikanan', 'SAFARUDDIN SANUSI DM, S.Sos., M.A.P', 'Dinas'],
  ['staf-ekbang', 'Staf Ahli Ekbang', 'Staf Ahli Gubernur Bidang Ekonomi, Keuangan dan Pembangunan', 'Drs. FARID WAJDI, M.Pd', 'Sekretariat Daerah'],
  ['diskop', 'Diskop & Perindag', 'Dinas Koperasi dan UKM, Perindustrian dan Perdagangan', 'MASRIADI NADI ATJO', 'Dinas'],
  ['biro-pbj', 'Biro PBJ', 'Biro Pengadaan Barang dan Jasa Sekretariat Daerah', 'M.YAMIN SALEH, S.H., M.Adm.Pemb', 'Sekretariat Daerah'],
  ['staf-kesra', 'Staf Ahli Kesra', 'Staf Ahli Gubernur Bidang Kemasyarakatan dan Sumber Daya Manusia', 'dr. H. MUHAMMAD IHWAN', 'Sekretariat Daerah'],
  ['tp', 'Tanaman Pangan & Peternakan', 'Dinas Tanaman Pangan, Hortikultura dan Peternakan', 'HAMDANI HAMDI, S.Ip., M.Si.', 'Dinas'],
  ['dispora', 'Disporapar', 'Dinas Kepemudaan, Olahraga, Pariwisata dan Ekonomi Kreatif', 'BAU AKRAM DAI, SE., M.Si.', 'Dinas'],
  ['rsud', 'RSUD', 'Rumah Sakit Umum Daerah', 'dr. MUSADRI AMIR ABDULLAH, Sp.PD', 'Lembaga'],
  ['biro-ekbang', 'Biro Ekbang', 'Biro Perekonomian dan Administrasi Pembangunan Sekretariat Daerah', 'Dr. Firman S.Pi, MP', 'Sekretariat Daerah'],
  ['perpus', 'Perpustakaan & Kearsipan', 'Dinas Perpustakaan dan Kearsipan', 'MUSTARI MULA, S.Sos, M.AP', 'Dinas'],
  ['dukcapil', 'Dukcapil', 'Dinas Kependudukan dan Pencatatan Sipil', 'MUH. JAUN, S.IP.,MM', 'Dinas'],
  ['bapenda', 'Bapenda', 'Badan Pendapatan Daerah', 'Drs. H. ABDUL WAHAB HASAN SULUR, M.Si', 'Badan'],
  ['dinas-pangan', 'Dinas Pangan', 'Dinas Pangan', 'Dr. SUYUTI MARZUKI, SPi,MT,M.Sc', 'Dinas'],
  ['penghubung', 'Badan Penghubung', 'Badan Penghubung / Perwakilan Pemerintah Provinsi Sulawesi Barat di Jakarta', 'Hj. GEMILANG SUKMA M. M, SP., M.AP', 'Badan']
];

const UNIT_BY_ID = new Map(UNITS.map((unit) => [unit[0], unit]));

const UNIT_RULES: Array<[string, string[]]> = [
  ['biro-hukum', ['biro hukum']],
  ['biro-organisasi', ['biro organisasi']],
  ['biro-tapem', ['biro pemerintahan']],
  ['biro-umum', ['biro umum']],
  ['biro-ekbang', ['biro perekonomian']],
  ['biro-pbj', ['biro pengadaan']],
  ['asisten-3', ['asisten iii administrasi', 'asisten 3', 'asisten administrasi umum']],
  ['asisten-2', ['asisten ii perekonomian', 'asisten 2', 'asisten bid perekonomian', 'asisten perekonomian']],
  ['asisten-1', ['asisten i pemerintahan', 'asisten 1', 'asisten pemerintahan', 'asistren pemerintahan']],
  ['staf-ekbang', ['staf ahli gubernur bidang ekonomi', 'staf ahli bidang ekonomi', 'staf ahli ekonomi']],
  ['staf-kesra', ['staf ahli gubernur bidang kemasyarakatan', 'staf ahli bidang kemasyarakatan', 'staf ahli kemasyarakatan', 'staf ahli bid kemasyarakatan']],
  ['staf-pem', ['staf ahli gubernur bidang pemerintahan', 'staf ahli bidang pemerintahan', 'staf ahli pemerintahan']],
  ['bapperida', ['badan perencanaan pembangunan', 'bapperida']],
  ['bpkad', ['badan pengelola keuangan', 'badan pengelolaan keuangan', 'bpkad']],
  ['bkpsdm', ['badan kepegawaian']],
  ['bapenda', ['badan pendapatan daerah', 'bapenda']],
  ['kesbangpol', ['badan kesatuan bangsa', 'kesbangpol']],
  ['bpbd', ['badan penanggulangan bencana', 'bpbd']],
  ['penghubung', ['badan penghubung', 'perwakilan pemerintah provinsi']],
  ['inspektorat', ['inspektorat']],
  ['setwan', ['sekretaris dewan', 'sekretariat dprd', 'dprd']],
  ['satpol', ['satuan polisi pamong praja', 'satpol']],
  ['rsud', ['rumah sakit umum', 'rsud']],
  ['kominfo', ['komunikasi informatika', 'kominfo']],
  ['disdik', ['pendidikan dan kebudayaan']],
  ['dinsos', ['dinas sosial', 'dinsospppmd']],
  ['tp', ['tanaman pangan']],
  ['dinas-pangan', ['dinas pangan', 'dinas pagan']],
  ['pu', ['pekerjaan umum', 'penataan ruang']],
  ['dinkes', ['kesehatan pengendalian penduduk', 'dinas kesehatan']],
  ['disnakertrans', ['transmigrasi dan tenaga kerja', 'transmigrasi']],
  ['diskop', ['koperasi dan usaha kecil', 'koperasi dan ukm', 'perindustrian dan perdagangan']],
  ['kkp', ['kelautan dan perikanan']],
  ['dlhk', ['lingkungan hidup dan kehutanan', 'lingkungan hidup']],
  ['perkebunan', ['perkebunan']],
  ['perkim', ['perumahan kawasan pemukiman', 'perumahan dan kawasan', 'perumahan rakyat']],
  ['dispora', ['kepemudaan olahraga', 'pariwisata dan ekonomi kreatif', 'dinas pariwisata']],
  ['perpus', ['perpustakaan dan kearsipan']],
  ['dukcapil', ['kependudukan dan pencatatan sipil']],
  ['dpmptsp', ['penanaman modal', 'pelayanan terpadu satu pintu', 'ptsp']],
  ['esdm', ['energi dan sumber daya mineral', 'energi dan sumberdaya mineral', 'esdm']]
];

const HEAD_ALIASES: Array<[string, string[]]> = [
  ['bpkad', ['mohammadalichandra', 'ali chandra']],
  ['biro-hukum', ['suhendra']],
  ['kominfo', ['ridwandjafar']],
  ['biro-organisasi', ['nurrahmaparampasi']],
  ['inspektorat', ['natsir']],
  ['biro-tapem', ['murdanil']],
  ['bapperida', ['amujib']],
  ['bkpsdm', ['herdinismail']],
  ['disnakertrans', ['andifaridamri']],
  ['asisten-3', ['habibiazis']],
  ['dinsos', ['darmawati']],
  ['kesbangpol', ['darwisdamir']],
  ['dinkes', ['nursyamsirahim']],
  ['setwan', ['ariantoap']],
  ['perkim', ['maddareski']],
  ['disdik', ['nehrusagena']],
  ['biro-umum', ['ansharmalle']],
  ['asisten-2', ['rachmad']],
  ['asisten-1', ['muhjaun', 'jaun']],
  ['pu', ['suryayulianwan', 'suryayuliawan']],
  ['satpol', ['aksan']],
  ['dpmptsp', ['amir', 'kainlotongsembe', 'kainlotongsambe']],
  ['dlhk', ['zulkiflimanggazali']],
  ['bpbd', ['yasirfattah']],
  ['esdm', ['bujaeramy', 'kainlotongsambe']],
  ['perkebunan', ['faizalthamrin']],
  ['staf-pem', ['asranmasdy']],
  ['kkp', ['safaruddinsanusi']],
  ['staf-ekbang', ['faridwajdi']],
  ['diskop', ['masriadinadiatjo']],
  ['biro-pbj', ['yaminsaleh']],
  ['staf-kesra', ['muhammadihwan']],
  ['tp', ['hamdanihamdi']],
  ['dispora', ['bauakramdai', 'akramdai']],
  ['rsud', ['musadri']],
  ['biro-ekbang', ['firman']],
  ['perpus', ['mustarimula']],
  ['dukcapil', ['muhjaun', 'jaun']],
  ['bapenda', ['abdulwahabhasansulur']],
  ['dinas-pangan', ['suyutimarzuki']],
  ['penghubung', ['gemilangsukma']]
];

const LEADERSHIP: Record<string, Unit['leadership']> = {
  dpmptsp: [
    {
      name: 'AMIR, S.Sos, MM',
      role: 'Plt. Kepala',
      from: '2026-01-02',
      to: '2026-03-10',
      verified: false,
      note: 'Label absensi Plt. sampai 9 Mar 2026; perjalanan 23 Feb 2026.'
    },
    {
      name: 'Drs. KAIN LOTONG SEMBE, M.M',
      role: 'Kepala',
      from: '2026-03-11',
      to: '2026-11-03',
      verified: false,
      note: 'Label absensi Kepala mulai 11 Mar 2026; perjalanan 12 Mar 2026.'
    }
  ]
};

const NAME_TITLES = new Set([
  'dr', 'drs', 'dra', 'hj', 'h', 'ir', 'prof', 'drg', 's', 'si', 'ip',
  'se', 'mm', 'msi', 'm', 'pd', 'spi', 'skg', 'map', 'sh', 'st', 'mt',
  'msc', 'cfra', 'sos', 'sip', 'sp', 'ma', 'a', 'ssos'
]);

const DEST_ALIASES: Record<string, string> = {
  polman: 'Polewali Mandar',
  'polewali mandar': 'Polewali Mandar',
  majene: 'Majene',
  jakarta: 'Jakarta',
  'jakarta selatan': 'Jakarta',
  makassar: 'Makassar',
  makassatr: 'Makassar',
  mamasa: 'Mamasa',
  mamuju: 'Mamuju',
  'mamuju tengah': 'Mamuju Tengah',
  mateng: 'Mamuju Tengah',
  pasangkayu: 'Pasangkayu',
  palu: 'Palu',
  kendari: 'Kendari',
  gorontalo: 'Gorontalo',
  bali: 'Bali',
  'jawa barat': 'Jawa Barat',
  'jawa tengah': 'Jawa Tengah',
  'jawa timur': 'Jawa Timur',
  yogyakarta: 'Yogyakarta',
  bogor: 'Bogor',
  semarang: 'Semarang',
  parepare: 'Parepare',
  banten: 'Banten'
};

const SENDER_ALIASES: Array<[string, string[]]> = [
  ['Kemendagri', ['kemendagri', 'mendagri', 'dirjen bina keuda', 'dirjen bina pemda', 'dirjen bina pembangunan daerah', 'dirjen perimbangan keuangan']],
  ['Gubernur Sulbar', ['gubernur', 'gubemur']],
  ['BPJS Kesehatan', ['bpjs kesehatan']],
  ['BPJS Ketenagakerjaan', ['bpjs ketenagakerjaan']],
  ['Bank Indonesia', ['bank indonesia']],
  ['BPKP', ['bpkp']],
  ['BPS', ['bps provinsi', 'badan pusat statistik']],
  ['ANRI', ['anri']],
  ['Polda Sulbar', ['polda sulbar']],
  ['Kemenpan RB', ['kemenpan rb', 'kemenpanrb']],
  ['Ombudsman', ['ombudsman']],
  ['KORPRI', ['korpri']],
  ['Bappenas', ['bappenas']],
  ['Kementerian Keuangan', ['kemenkeu', 'kementerian keuangan']],
  ['Kejaksaan', ['kejaksaan', 'kejati']],
  ['Bupati Mamasa', ['bupati mamasa']]
];

const STATUSES: AttendanceStatus[] = [
  'Hadir',
  'Dinas Luar',
  'Diwakili',
  'Sakit',
  'Izin',
  'Tanpa Keterangan'
];
const PRESENT_STATUSES = new Set<AttendanceStatus>(['Hadir', 'Diwakili', 'Dinas Luar', 'Sakit']);

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

type Row = string[];
type Counts = Record<string, number>;

function col(row: Row, index: number): string {
  return (row[index] ?? '').trim();
}

function increment(target: Counts, key: string, amount = 1): void {
  target[key] = (target[key] ?? 0) + amount;
}

function getCounter(map: Map<string, Counts>, key: string): Counts {
  let value = map.get(key);
  if (!value) {
    value = {};
    map.set(key, value);
  }
  return value;
}

function getMonthCounter(map: Map<string, Map<string, Counts>>, uid: string, month: string): Counts {
  let months = map.get(uid);
  if (!months) {
    months = new Map();
    map.set(uid, months);
  }
  let value = months.get(month);
  if (!value) {
    value = {};
    months.set(month, value);
  }
  return value;
}

function pushTo<T>(map: Map<string, T[]>, key: string, value: T): void {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(value);
}

function norm(value: string): string {
  let s = (value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x00-\x7F]/g, '')
    .toLowerCase();
  s = s.replace(/\bplt\.?\b/g, ' ');
  s = s.replace(/^\s*kepala\b/, ' ');
  s = s.replace(/[^a-z0-9]+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function mapUnit(text: string): string | null {
  const t = norm(text);
  if (!t) return null;
  for (const [uid, keys] of UNIT_RULES) {
    if (keys.some((key) => t.includes(key))) return uid;
  }
  return null;
}

function mapUnits(text: string): string[] {
  const uids: string[] = [];
  for (const part of String(text || '').split(/[,/]/)) {
    const uid = mapUnit(part);
    if (uid && !uids.includes(uid)) uids.push(uid);
  }
  if (!uids.length) {
    const uid = mapUnit(text);
    if (uid) uids.push(uid);
  }
  return uids;
}

function mapHead(text: string): string | null {
  const t = norm(text).replace(/ /g, '');
  for (const [uid, keys] of HEAD_ALIASES) {
    if (keys.some((key) => t.includes(key.replace(/ /g, '')))) return uid;
  }
  return null;
}

function personKey(name: string): string {
  return norm(name)
    .split(' ')
    .filter((word) => word && !NAME_TITLES.has(word) && word.length > 1)
    .join(' ');
}

function pyTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[^a-z0-9])([a-z])/g, (_match, prefix: string, char: string) => `${prefix}${char.toUpperCase()}`);
}

function canonDestination(raw: string): string {
  let x = (raw || '').trim().toLowerCase();
  x = x.split(/[\n,;/]|\s+dan\s+|\s+&\s+/)[0].trim();
  x = x.replace(/\s+/g, ' ');
  if (!x) return 'Tidak dicatat';
  return DEST_ALIASES[x] ?? pyTitle(x);
}

function canonSender(raw: string): string {
  const text = (raw || '').trim();
  const uid = mapUnit(text);
  if (uid) return UNIT_BY_ID.get(uid)?.[1] ?? text;
  const n = norm(text);
  for (const [label, keys] of SENDER_ALIASES) {
    if (keys.some((key) => n.includes(key))) return label;
  }
  if (text.length <= 6 && text === text.toUpperCase()) return text;
  return pyTitle(text);
}

function dparse(value: string): Date | null {
  const x = (value || '').trim();
  if (!x) return null;

  const strict = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(x);
  if (strict) {
    const day = Number(strict[1]);
    const month = Number(strict[2]);
    const year = Number(strict[3]);
    if (year >= 2020 && year <= 2030) {
      const d = new Date(Date.UTC(year, month - 1, day));
      if (
        d.getUTCFullYear() === year &&
        d.getUTCMonth() === month - 1 &&
        d.getUTCDate() === day
      ) {
        return d;
      }
    }
  }

  const parts = x.split(/[/-]/).filter((part) => part.trim());
  if (parts.length >= 3) {
    let day = Number.parseInt(parts[0], 10);
    let month = Number.parseInt(parts[1], 10);
    if (month > 12) month = Number.parseInt(parts[1].slice(0, 2), 10);
    let year = Number.parseInt(parts[2], 10);
    if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return null;
    if (year < 2020 || year > 2030) year = 2026;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    ) {
      return d;
    }
  }
  return null;
}

function isStrictDate(value: string): boolean {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 2020 || year > 2030) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function ikey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function iso(d: Date | null): string {
  if (!d) return '';
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function ddmmyyyy(d: Date): string {
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

function round1(value: number): number {
  // Menyamakan perilaku round() Python (half ke genap).
  const scaled = value * 10;
  const lower = Math.floor(scaled);
  const diff = scaled - lower;
  let rounded: number;
  if (Math.abs(diff - 0.5) < 1e-9) {
    rounded = lower % 2 === 0 ? lower : lower + 1;
  } else {
    rounded = Math.round(scaled);
  }
  return rounded / 10;
}

function sortCounts(counts: Map<string, number>): Array<[string, number]> {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function sequenceSimilarity(a: string, b: string): number {
  if (!a.length && !b.length) return 1;
  if (!a.length || !b.length) return 0;
  const prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = prev[j];
      if (a[i - 1] === b[j - 1]) {
        prev[j] = diagonal + 1;
      } else if (prev[j - 1] > prev[j]) {
        prev[j] = prev[j - 1];
      }
      diagonal = temp;
    }
  }
  return (2 * prev[b.length]) / (a.length + b.length);
}

type NameGroup = { name: string; rows: number[]; dates: string[] };

function buildDatasetFromCsv(csvText: string): Dataset {
  const headerIndex = csvText.indexOf('Tanggal,Peserta Rapat');
  if (headerIndex < 0) throw new Error('Format CSV tidak dikenali (header tidak ditemukan).');
  const parsed = parse(csvText.slice(headerIndex), {
    columns: false,
    skip_empty_lines: true,
    relax_column_count: true,
    bom: true
  }) as string[][];
  if (!parsed.length) throw new Error('CSV kosong.');
  const data = parsed.slice(1);

  // ---------------- attendance ----------------
  const att = data.filter((r) => col(r, 1));
  const attendance = new Map<string, Counts>();
  const attMonths = new Map<string, Map<string, Counts>>();
  const meetings = new Map<string, Date | null>();
  const meetingIndex = new Map<string, number>();
  const meetingList: Meeting[] = [];
  const attRecords = new Map<string, AttendanceRecord[]>();

  for (const row of att) {
    const uid = mapUnit(col(row, 1));
    const d = dparse(col(row, 0));
    let status = col(row, 3) || 'Tanpa Keterangan';
    if (!STATUSES.includes(status as AttendanceStatus)) status = 'Tanpa Keterangan';
    if (!uid) continue;

    const counter = getCounter(attendance, uid);
    increment(counter, status);
    increment(counter, 'total');
    if (PRESENT_STATUSES.has(status as AttendanceStatus)) increment(counter, 'present');
    if (d) {
      const monthCounter = getMonthCounter(attMonths, uid, ikey(d));
      increment(monthCounter, status);
      increment(monthCounter, 'total');
      if (PRESENT_STATUSES.has(status as AttendanceStatus)) increment(monthCounter, 'present');
    }

    const key = `${col(row, 0)}\u0000${col(row, 2)}`;
    if (!meetings.has(key)) meetings.set(key, d);
    if (!meetingIndex.has(key)) {
      meetingIndex.set(key, meetingList.length);
      meetingList.push({ d: iso(d), title: col(row, 2) });
    }
    pushTo(attRecords, uid, {
      d: iso(d),
      status: status as AttendanceStatus,
      m: meetingIndex.get(key) ?? 0
    });
  }

  // ---------------- dispositions ----------------
  const dispRaw = data
    .filter((row) => col(row, 8))
    .map((row, index) => ({ rowNo: index + 2, row }));
  const dispSeen = new Map<string, { rowNo: number; row: Row }>();
  const dispDuplicates: AuditDuplicate[] = [];
  for (const entry of dispRaw) {
    const { rowNo, row } = entry;
    const key = `${col(row, 8)}\u0000${col(row, 7)}\u0000${col(row, 9)}\u0000${col(row, 10)}`;
    const existing = dispSeen.get(key);
    if (!existing) {
      dispSeen.set(key, entry);
    } else if (col(existing.row, 14) !== 'Selesai' && col(row, 14) === 'Selesai') {
      dispDuplicates.push({
        row: existing.rowNo,
        keptRow: rowNo,
        date: col(row, 8),
        target: col(row, 7),
        subject: col(row, 10),
        status: col(row, 14)
      });
      dispSeen.set(key, entry);
    } else {
      dispDuplicates.push({
        row: rowNo,
        keptRow: existing.rowNo,
        date: col(row, 8),
        target: col(row, 7),
        subject: col(row, 10),
        status: col(row, 14)
      });
    }
  }
  const dispEntries = [...dispSeen.values()];
  const disp = dispEntries.map((entry) => entry.row);

  const dispUnit = new Map<string, Counts>();
  const dispMonths = new Map<string, Map<string, Counts>>();
  const dispRecords = new Map<string, DispositionRecord[]>();
  const dispExcluded = new Map<string, number>();
  const dispExcludedRows: AuditExcludedRow[] = [];

  for (const entry of dispEntries) {
    const { rowNo, row } = entry;
    const target = col(row, 7);
    const uids = mapUnits(target);
    if (!uids.length) {
      dispExcluded.set(target, (dispExcluded.get(target) ?? 0) + 1);
      dispExcludedRows.push({
        row: rowNo,
        date: col(row, 8),
        target,
        subject: col(row, 10)
      });
      continue;
    }
    const status = col(row, 14);
    const d = dparse(col(row, 8));
    const due = dparse(col(row, 13));
    for (const uid of uids) {
      const counter = getCounter(dispUnit, uid);
      increment(counter, 'total');
      increment(counter, status === 'Selesai' ? 'done' : 'pending');
      if (due) {
        const monthCounter = getMonthCounter(dispMonths, uid, ikey(due));
        increment(monthCounter, 'total');
        if (monthCounter.done === undefined) monthCounter.done = 0;
        if (monthCounter.pending === undefined) monthCounter.pending = 0;
        increment(monthCounter, status === 'Selesai' ? 'done' : 'pending');
      }
      pushTo(dispRecords, uid, {
        d: iso(d),
        sender: col(row, 9),
        subject: col(row, 10),
        due: iso(due),
        status,
        progress: col(row, 12)
      });
    }
  }

  // ---------------- travel ----------------
  const travMissingNames: AuditMissingName[] = [];
  const trav: Row[] = [];
  const travSeen = new Map<string, number>();
  const travDuplicates: AuditDuplicate[] = [];
  const travRaw = data
    .filter((row) => col(row, 22))
    .map((row, index) => ({ rowNo: index + 2, row }));
  for (const { rowNo, row } of travRaw) {
    if (!col(row, 16) || !col(row, 17)) {
      travMissingNames.push({
        row: rowNo,
        name: col(row, 16),
        unit: col(row, 17),
        date: col(row, 22),
        subject: col(row, 19)
      });
    }
    const key = [col(row, 16), col(row, 17), col(row, 22), col(row, 23), col(row, 19)].join('\u0000');
    const existing = travSeen.get(key);
    if (existing !== undefined) {
      travDuplicates.push({
        row: rowNo,
        keptRow: existing,
        name: col(row, 16),
        unit: col(row, 17),
        date: col(row, 22),
        subject: col(row, 19)
      });
      continue;
    }
    travSeen.set(key, rowNo);
    trav.push(row);
  }

  const travel = new Map<string, Counts>();
  const travMonths = new Map<string, Map<string, Counts>>();
  const travRecords = new Map<string, TravelRecord[]>();
  const destinations = new Map<string, number>();

  for (const row of trav) {
    const uid = mapUnit(col(row, 17)) ?? mapHead(col(row, 16));
    if (!uid) continue;
    const match = /(\d+)/.exec(col(row, 21));
    const days = match ? Number.parseInt(match[1], 10) : 0;
    const kind = col(row, 18).toLowerCase().includes('luar') ? 'Luar Daerah' : 'Dalam Daerah';
    const counter = getCounter(travel, uid);
    increment(counter, 'total');
    increment(counter, 'days', days);
    increment(counter, kind === 'Luar Daerah' ? 'outside' : 'inside');
    const d = dparse(col(row, 22));
    const end = dparse(col(row, 23));
    if (d) {
      const monthCounter = getMonthCounter(travMonths, uid, ikey(d));
      increment(monthCounter, 'total');
      increment(monthCounter, 'days', days);
      increment(monthCounter, kind === 'Luar Daerah' ? 'outside' : 'inside');
    }
    const destination = canonDestination(col(row, 20));
    pushTo(travRecords, uid, {
      d: iso(d),
      end: iso(end),
      days,
      kind,
      name: col(row, 16),
      dest: destination,
      subject: col(row, 19)
    });
    destinations.set(destination, (destinations.get(destination) ?? 0) + 1);
  }

  // ---------------- head changes ----------------
  const nameGroups = new Map<string, Map<string, NameGroup>>();
  data.forEach((row, index) => {
    const rowNo = index + 2;
    const rawName = col(row, 16);
    if (!rawName || !col(row, 22)) return;
    const uid = mapUnit(col(row, 17)) ?? mapHead(rawName);
    const d = dparse(col(row, 22));
    if (!uid || !d) return;
    const key = personKey(rawName);
    if (!key) return;
    let groups = nameGroups.get(uid);
    if (!groups) {
      groups = new Map();
      nameGroups.set(uid, groups);
    }
    let entry = groups.get(key);
    if (!entry) {
      entry = { name: rawName, rows: [], dates: [] };
      groups.set(key, entry);
    }
    entry.name = rawName;
    entry.rows.push(rowNo);
    entry.dates.push(iso(d));
  });

  const headChanges: HeadChangeCandidate[] = [];
  for (const [uid, groups] of nameGroups) {
    if (groups.size <= 1) continue;
    const names = [...groups.values()]
      .map((entry) => {
        const dates = [...entry.dates].sort();
        return {
          name: entry.name,
          count: entry.rows.length,
          first: dates[0],
          last: dates[dates.length - 1],
          rows: [...entry.rows].sort((a, b) => a - b)
        };
      })
      .sort((a, b) => (a.first === b.first ? a.name.localeCompare(b.name) : a.first.localeCompare(b.first)));

    const keys = [...groups.keys()];
    let similarity = 1;
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length; j += 1) {
        similarity = Math.min(similarity, sequenceSimilarity(keys[i], keys[j]));
      }
    }
    const kind: HeadChangeCandidate['kind'] = similarity < 0.5 ? 'change' : 'variant';
    let note = 'Perlu verifikasi tanggal jabatan dan status Plt./definitif.';
    if (kind === 'variant') {
      note = 'Kemungkinan varian ejaan nama yang sama; cek konsistensi penulisan.';
    }
    if (uid === 'dpmptsp') {
      note = 'AMIR tercatat sebagai Plt. sampai 9 Mar 2026; KAIN tercatat sebagai Kepala mulai 11 Mar 2026. Baris AMIR pada Jun–Agu perlu dicek.';
    }
    const unitTuple = UNIT_BY_ID.get(uid);
    if (!unitTuple) continue;
    headChanges.push({
      unitId: uid,
      unitShort: unitTuple[1],
      unitName: unitTuple[2],
      names,
      rows: [...new Set(names.flatMap((name) => name.rows))].sort((a, b) => a - b),
      kind,
      note
    });
  }
  headChanges.sort((a, b) => a.unitShort.localeCompare(b.unitShort));
  const headChangeByUnit = new Map(headChanges.map((item) => [item.unitId, item]));

  // ---------------- audit ----------------
  const dateColumns: Array<[number, string]> = [
    [0, 'Tanggal'],
    [8, 'Tanggal Disposisi'],
    [13, 'Tenggat Waktu'],
    [22, 'Tanggal Pergi'],
    [23, 'Tanggal Kembali']
  ];
  const dateFixes: AuditDateFix[] = [];
  data.forEach((row, index) => {
    const rowNo = index + 2;
    for (const [column, name] of dateColumns) {
      const raw = col(row, column);
      if (!raw) continue;
      if (!isStrictDate(raw)) {
        const fixed = dparse(raw);
        if (fixed) {
          dateFixes.push({ row: rowNo, column: name, raw, fixed: ddmmyyyy(fixed) });
        }
      }
    }
  });

  const rawLabels = new Set<string>();
  for (const row of data) {
    if (col(row, 1)) rawLabels.add(col(row, 1));
    if (col(row, 7)) rawLabels.add(col(row, 7));
    if (col(row, 17)) rawLabels.add(col(row, 17));
  }

  const audit: Audit = {
    duplicates: {
      dispositions: dispDuplicates,
      travel: travDuplicates
    },
    dateFixes,
    missingNames: travMissingNames,
    headChanges,
    excludedDispositions: {
      count: dispExcludedRows.length,
      byTarget: [...dispExcluded.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([target, count]) => ({ target, count })),
      rows: dispExcludedRows
    },
    rawLabelCount: rawLabels.size,
    unitCount: UNITS.length,
    attendanceRows: att.length,
    dispositionRows: disp.length,
    travelRows: trav.length
  };

  // ---------------- period ----------------
  const periodDates: Date[] = [];
  for (const row of att) {
    const d = dparse(col(row, 0));
    if (d) periodDates.push(d);
  }
  for (const row of disp) {
    const d = dparse(col(row, 13));
    if (d) periodDates.push(d);
  }
  for (const row of trav) {
    for (const index of [22, 23]) {
      const d = dparse(col(row, index));
      if (d) periodDates.push(d);
    }
  }
  if (!periodDates.length) throw new Error('Tidak ada tanggal valid pada data.');
  const periodStart = new Date(Math.min(...periodDates.map((d) => d.getTime())));
  const periodEnd = new Date(Math.max(...periodDates.map((d) => d.getTime())));

  const months: string[] = [];
  const cursor = new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth(), 1));
  while (cursor.getTime() <= endMonth.getTime()) {
    months.push(ikey(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const monthLabels = months.map((month) => MONTHS_SHORT[Number(month.slice(5, 7)) - 1]);
  let periodLabel: string;
  if (periodStart.getUTCFullYear() === periodEnd.getUTCFullYear()) {
    if (periodStart.getUTCMonth() === periodEnd.getUTCMonth()) {
      periodLabel = `${MONTHS_ID[periodStart.getUTCMonth()]} ${periodStart.getUTCFullYear()}`;
    } else {
      periodLabel = `${MONTHS_ID[periodStart.getUTCMonth()]}–${MONTHS_ID[periodEnd.getUTCMonth()]} ${periodStart.getUTCFullYear()}`;
    }
  } else {
    periodLabel = `${MONTHS_ID[periodStart.getUTCMonth()]} ${periodStart.getUTCFullYear()}–${MONTHS_ID[periodEnd.getUTCMonth()]} ${periodEnd.getUTCFullYear()}`;
  }

  // ---------------- assemble ----------------
  const gAtt = new Map<string, Record<string, number | string>>();
  for (const month of months) {
    gAtt.set(month, { month, meetings: 0, records: 0, present: 0 });
  }
  for (const date of meetings.values()) {
    if (date) increment(gAtt.get(ikey(date)) as Counts, 'meetings');
  }
  for (const row of att) {
    const d = dparse(col(row, 0));
    if (!d) continue;
    const status = col(row, 3) || 'Tanpa Keterangan';
    const g = gAtt.get(ikey(d));
    if (!g) continue;
    increment(g as Counts, 'records');
    if (PRESENT_STATUSES.has(status as AttendanceStatus)) increment(g as Counts, 'present');
  }

  const gDisp = new Map<string, Record<string, number | string>>();
  for (const month of months) {
    gDisp.set(month, { month, total: 0, done: 0, pending: 0 });
  }
  for (const row of disp) {
    const uids = mapUnits(col(row, 7));
    const d = dparse(col(row, 13));
    if (!uids.length || !d) continue;
    for (const _uid of uids) {
      const g = gDisp.get(ikey(d));
      if (!g) continue;
      increment(g as Counts, 'total');
      increment(g as Counts, col(row, 14) === 'Selesai' ? 'done' : 'pending');
    }
  }

  const gTrav = new Map<string, Record<string, number | string>>();
  for (const month of months) {
    gTrav.set(month, { month, total: 0, days: 0, inside: 0, outside: 0 });
  }
  for (const row of trav) {
    const uid = mapUnit(col(row, 17)) ?? mapHead(col(row, 16));
    if (!uid) continue;
    const d = dparse(col(row, 22));
    if (!d) continue;
    const match = /(\d+)/.exec(col(row, 21));
    const days = match ? Number.parseInt(match[1], 10) : 0;
    const g = gTrav.get(ikey(d));
    if (!g) continue;
    increment(g as Counts, 'total');
    increment(g as Counts, 'days', days);
    increment(g as Counts, col(row, 18).toLowerCase().includes('luar') ? 'outside' : 'inside');
  }

  let attTotal = 0;
  let attPresent = 0;
  for (const counter of attendance.values()) {
    attTotal += counter.total ?? 0;
    attPresent += counter.present ?? 0;
  }
  let dispTotal = 0;
  let dispDone = 0;
  for (const counter of dispUnit.values()) {
    dispTotal += counter.total ?? 0;
    dispDone += counter.done ?? 0;
  }
  let travTotal = 0;
  let travDays = 0;
  let travOut = 0;
  let travIn = 0;
  for (const counter of travel.values()) {
    travTotal += counter.total ?? 0;
    travDays += counter.days ?? 0;
    travOut += counter.outside ?? 0;
    travIn += counter.inside ?? 0;
  }
  const statusGlobal: Counts = {};
  for (const counter of attendance.values()) {
    for (const status of STATUSES) {
      increment(statusGlobal, status, counter[status] ?? 0);
    }
  }

  function rank(entries: Array<[string, number]>): Map<string, { rank: number; of: number }> {
    const ordered = [...entries].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const result = new Map<string, { rank: number; of: number }>();
    let lastValue: number | null = null;
    let lastRank = 0;
    ordered.forEach(([uid, value], index) => {
      if (value !== lastValue) {
        lastRank = index + 1;
        lastValue = value;
      }
      result.set(uid, { rank: lastRank, of: ordered.length });
    });
    return result;
  }

  const attendancePct = (uid: string): number | null => {
    const counter = attendance.get(uid);
    const total = counter?.total ?? 0;
    return total ? round1(((counter?.present ?? 0) / total) * 100) : null;
  };
  const dispositionPct = (uid: string): number | null => {
    const counter = dispUnit.get(uid);
    const total = counter?.total ?? 0;
    return total ? round1(((counter?.done ?? 0) / total) * 100) : null;
  };

  const attRank = rank(UNITS.map(([uid]) => [uid, attendancePct(uid) ?? 0]));
  const dispRank = rank(UNITS.map(([uid]) => [uid, dispositionPct(uid) ?? -1]));
  const travRank = rank(UNITS.map(([uid]) => [uid, travel.get(uid)?.total ?? 0]));
  const rewardScore = (attPct: number | null, dispPct: number | null): number => {
    const attValue = attPct === null ? 100 : attPct;
    const dispValue = dispPct === null ? 100 : dispPct;
    return round1(((attValue + dispValue) / 2) * 30 / 100);
  };
  const rewardRank = rank(
    UNITS.map(([uid]) => [uid, rewardScore(attendancePct(uid), dispositionPct(uid))])
  );

  const units: Unit[] = [];
  for (const [uid, short, full, head, group] of UNITS) {
    const a = attendance.get(uid) ?? {};
    const d = dispUnit.get(uid) ?? {};
    const t = travel.get(uid) ?? {};
    const aTotal = a.total ?? 0;
    const dTotal = d.total ?? 0;
    const tTotal = t.total ?? 0;
    const aPct = aTotal ? round1((100 * (a.present ?? 0)) / aTotal) : 0;
    const dPct = dTotal ? round1((100 * (d.done ?? 0)) / dTotal) : null;
    const attMonthMap = attMonths.get(uid);
    const dispMonthMap = dispMonths.get(uid);
    const travMonthMap = travMonths.get(uid);

    const unit = {
      id: uid,
      short,
      name: full,
      head,
      group,
      attendance: {
        total: aTotal,
        present: a.present ?? 0,
        pct: aPct,
        statuses: Object.fromEntries(STATUSES.map((status) => [status, a[status] ?? 0]))
      },
      disposition: {
        total: dTotal,
        done: d.done ?? 0,
        pending: d.pending ?? 0,
        pct: dPct
      },
      reward: rewardScore(aTotal ? aPct : null, dPct),
      leadership: LEADERSHIP[uid] ?? [],
      headChanged:
        Boolean(LEADERSHIP[uid]) ||
        (headChangeByUnit.get(uid)?.kind === 'change'),
      headCandidates: headChangeByUnit.get(uid)?.names ?? [],
      headChangeNote: headChangeByUnit.get(uid)?.note ?? '',
      travel: {
        total: tTotal,
        days: t.days ?? 0,
        inside: t.inside ?? 0,
        outside: t.outside ?? 0,
        outsidePct: tTotal ? round1((100 * (t.outside ?? 0)) / tTotal) : 0,
        avgDays: tTotal ? round1((t.days ?? 0) / tTotal) : 0
      },
      rank: {
        attendance: attRank.get(uid) ?? { rank: 0, of: UNITS.length },
        disposition: dispRank.get(uid) ?? { rank: 0, of: UNITS.length },
        travel: travRank.get(uid) ?? { rank: 0, of: UNITS.length },
        reward: rewardRank.get(uid) ?? { rank: 0, of: UNITS.length }
      },
      monthly: {
        attendance: months.map((month) => ({
          month,
          ...(attMonthMap?.get(month) ?? { total: 0, present: 0 })
        })),
        disposition: months.map((month) => ({
          month,
          ...(dispMonthMap?.get(month) ?? { total: 0, done: 0, pending: 0 })
        })),
        travel: months.map((month) => ({
          month,
          ...(travMonthMap?.get(month) ?? { total: 0, days: 0, inside: 0, outside: 0 })
        }))
      },
      records: {
        attendance: attRecords.get(uid) ?? [],
        dispositions: dispRecords.get(uid) ?? [],
        travel: travRecords.get(uid) ?? []
      }
    } as unknown as Unit;
    units.push(unit);
  }

  const senders = new Map<string, number>();
  for (const row of disp) {
    const uids = mapUnits(col(row, 7));
    if (uids.length && col(row, 9)) {
      const sender = canonSender(col(row, 9));
      senders.set(sender, (senders.get(sender) ?? 0) + 1);
    }
  }

  const pendingUnits = units
    .filter((unit) => unit.disposition.pending > 0)
    .sort((a, b) => b.disposition.pending - a.disposition.pending);
  const lowAtt = units
    .filter((unit) => unit.attendance.total >= 50)
    .sort((a, b) => a.attendance.pct - b.attendance.pct)
    .slice(0, 5);
  const topAtt = [...units]
    .sort((a, b) => b.attendance.present - a.attendance.present || a.short.localeCompare(b.short))
    .slice(0, 5);
  const fetchedAt = new Date().toISOString();

  return {
    meta: {
      title: 'Rekap Kepala Perangkat Daerah 2026',
      subtitle: 'Kehadiran rapat, penyelesaian disposisi, dan perjalanan dinas',
      periodLabel,
      periodStart: iso(periodStart),
      periodEnd: iso(periodEnd),
      generatedAt: fetchedAt.slice(0, 10),
      fetchedAt,
      source: 'Rekap Tim Staf Sekda',
      sourceUrl: SOURCE_URL,
      months,
      monthLabels,
      unitCount: units.length,
      meetingCount: meetings.size,
      live: true
    },
    summary: {
      attendance: {
        total: attTotal,
        present: attPresent,
        pct: attTotal ? round1((100 * attPresent) / attTotal) : 0,
        meetings: meetings.size,
        statuses: Object.fromEntries(STATUSES.map((status) => [status, statusGlobal[status] ?? 0])) as Record<AttendanceStatus, number>
      },
      disposition: {
        total: dispTotal,
        done: dispDone,
        pending: dispTotal - dispDone,
        pct: dispTotal ? round1((100 * dispDone) / dispTotal) : 0,
        units: units.filter((unit) => unit.disposition.total > 0).length,
        pendingUnits: pendingUnits.length
      },
      travel: {
        total: travTotal,
        days: travDays,
        inside: travIn,
        outside: travOut,
        outsidePct: travTotal ? round1((100 * travOut) / travTotal) : 0,
        avgDays: travTotal ? round1(travDays / travTotal) : 0
      }
    },
    monthly: {
      attendance: months.map((month) => gAtt.get(month) as never),
      disposition: months.map((month) => gDisp.get(month) as never),
      travel: months.map((month) => gTrav.get(month) as never)
    },
    meetings: meetingList,
    audit,
    units,
    insights: {
      pendingTop: pendingUnits.slice(0, 5).map((unit) => ({
        id: unit.id,
        name: unit.name,
        short: unit.short,
        pending: unit.disposition.pending,
        total: unit.disposition.total,
        pct: unit.disposition.pct
      })),
      lowAttendance: lowAtt.map((unit) => ({
        id: unit.id,
        name: unit.name,
        short: unit.short,
        pct: unit.attendance.pct,
        present: unit.attendance.present,
        total: unit.attendance.total
      })),
      topAttendance: topAtt.map((unit) => ({
        id: unit.id,
        name: unit.name,
        short: unit.short,
        present: unit.attendance.present,
        total: unit.attendance.total,
        pct: unit.attendance.pct
      })),
      topSenders: sortCounts(senders)
        .slice(0, 8)
        .map(([name, count]) => ({ name, count })),
      topDestinations: sortCounts(destinations)
        .slice(0, 8)
        .map(([name, count]) => ({ name, count }))
    }
  } as unknown as Dataset;
}

type CacheEntry = { dataset: Dataset; at: number };
let cache: CacheEntry | null = null;
let inFlight: Promise<Dataset> | null = null;

export function getFallbackDataset(): Dataset {
  return fallbackData as unknown as Dataset;
}

export async function fetchSheetCsv(): Promise<string> {
  const url = process.env.SHEET_CSV_URL || DEFAULT_SHEET_CSV_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DashboardSulbar/1.0)',
        Accept: 'text/csv,*/*',
        'Cache-Control': 'no-cache'
      },
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`Google Sheet mengembalikan status ${response.status}`);
    }
    const text = await response.text();
    if (text.trimStart().toLowerCase().startsWith('<!doctype') || text.trimStart().toLowerCase().startsWith('<html')) {
      throw new Error('Google Sheet mengembalikan HTML, bukan CSV.');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadDataset(): Promise<Dataset> {
  if (SHEET_CACHE_TTL_MS > 0 && cache && Date.now() - cache.at < SHEET_CACHE_TTL_MS) {
    return cache.dataset;
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const csv = await fetchSheetCsv();
      const dataset = buildDatasetFromCsv(csv);
      cache = { dataset, at: Date.now() };
      return dataset;
    } catch (error) {
      console.error('[sheet-data] Gagal membaca Google Sheet, memakai rekap.json cadangan:', error);
      const fallback = getFallbackDataset();
      const dataset: Dataset = {
        ...fallback,
        meta: {
          ...fallback.meta,
          live: false,
          fetchedAt: new Date().toISOString()
        }
      };
      return dataset;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export { buildDatasetFromCsv };
