import { get } from 'svelte/store';
import type { DashboardMeta } from './dashboard';
import type { DashboardUnit } from './data';
import { datasetStore, statusLabels, statusOrder } from './data';
import { dateISO, decimal, num, pct, titleCase } from './format';

const SOURCE = 'Rekap Tim Staf Sekda';
const TITLE = 'Rekap Kinerja Kepala Perangkat Daerah 2026';

function fileStamp(meta: DashboardMeta): string {
  const slug = meta.periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `sulbar-perangkat-daerah-${slug}`;
}

function meetingTitle(index: number): string {
  return get(datasetStore).meetings[index]?.title ?? 'Rapat';
}

function pdfText(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u00b7\u2022]/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, '');
}

export async function downloadUnitsPdf(
  units: DashboardUnit[],
  meta: DashboardMeta
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(0, 77, 153);
  doc.text(TITLE, 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(43, 63, 87);
  doc.text(pdfText(`Daftar Perangkat Daerah - ${meta.periodLabel}`), 14, 23);
  doc.setFontSize(8.5);
  doc.setTextColor(95, 109, 128);
  doc.text(
    pdfText(
      `Sumber: ${SOURCE} | ${units.length} unit | Diunduh ${new Date().toLocaleDateString('id-ID')}`
    ),
    14,
    28
  );
  doc.setFontSize(7.5);
  doc.text(
    pdfText(
      'Nilai R&P = ((persentase kehadiran + persentase disposisi) / 2) x 30%. Komponen tanpa catatan dianggap 100%.'
    ),
    14,
    32
  );

  const headChangeCount = units.filter((unit) => unit.headChanged).length;
  if (headChangeCount > 0) {
    doc.text(
      pdfText(`* ${headChangeCount} unit memiliki lebih dari satu kepala; lihat detail unit.`),
      14,
      36
    );
  }

  const pageFooter = () => {
    const page = doc.getNumberOfPages();
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 145);
    doc.text(`Halaman ${page}`, 283, 203, { align: 'right' });
    doc.text(SOURCE, 14, 203);
  };

  autoTable(doc, {
    startY: headChangeCount > 0 ? 41 : 37,
    head: [['No', 'Perangkat Daerah', 'Kepala', 'Kehadiran', 'Disposisi', 'Nilai R&P', 'Perjalanan']],
    body: units.map((unit, index) => [
      String(index + 1),
      pdfText(unit.name) + (unit.headChanged ? ' *' : ''),
      pdfText(unit.head),
      `${pct(unit.attendance.pct)} (${num(unit.attendance.present)}/${num(unit.attendance.total)})`,
      unit.disposition.total
        ? `${pct(unit.disposition.pct)} (${num(unit.disposition.done)}/${num(unit.disposition.total)})`
        : 'Tidak ada data',
      decimal(unit.reward),
      `${num(unit.travel.total)} trip | ${num(unit.travel.days)} hari`
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2, textColor: [11, 32, 56] },
    headStyles: { fillColor: [0, 77, 153], textColor: 255, fontStyle: 'bold', fontSize: 8.5 },
    alternateRowStyles: { fillColor: [248, 246, 240] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 75 },
      2: { cellWidth: 45 },
      3: { cellWidth: 32 },
      4: { cellWidth: 30 },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 38 }
    },
    didParseCell: (data) => {
      if (data.section !== 'head') return;
      const colors: Array<[number, number, number]> = [
        [0, 77, 153],
        [0, 77, 153],
        [0, 77, 153],
        [31, 122, 82],
        [192, 138, 46],
        [122, 78, 171],
        [91, 143, 201]
      ];
      const color = colors[data.column.index];
      if (color) {
        data.cell.styles.fillColor = color;
        data.cell.styles.textColor = 255;
      }
    },
    didDrawPage: pageFooter
  });

  let nextY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
  if (nextY > 140) {
    doc.addPage();
    nextY = 18;
  } else {
    nextY += 8;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 77, 153);
  doc.text(pdfText(`Rincian status kehadiran per unit - ${meta.periodLabel}`), 14, nextY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(95, 109, 128);
  doc.text('DL = Dinas Luar, TK = Tanpa Keterangan', 14, nextY + 4);

  autoTable(doc, {
    startY: nextY + 7,
    head: [['No', 'Perangkat Daerah', 'Hadir Langsung', 'Diwakili', 'DL', 'Sakit', 'Izin', 'TK', 'Total Kegiatan']],
    body: units.map((unit, index) => [
      String(index + 1),
      pdfText(unit.name),
      String(unit.attendance.statuses.Hadir),
      String(unit.attendance.statuses.Diwakili),
      String(unit.attendance.statuses['Dinas Luar']),
      String(unit.attendance.statuses.Sakit),
      String(unit.attendance.statuses.Izin),
      String(unit.attendance.statuses['Tanpa Keterangan']),
      String(unit.attendance.total)
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [11, 32, 56] },
    headStyles: { fillColor: [0, 77, 153], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 246, 240] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 69 },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 25, halign: 'right' },
      4: { cellWidth: 25, halign: 'right' },
      5: { cellWidth: 25, halign: 'right' },
      6: { cellWidth: 25, halign: 'right' },
      7: { cellWidth: 25, halign: 'right' },
      8: { cellWidth: 28, halign: 'right' }
    },
    didParseCell: (data) => {
      if (data.section !== 'head') return;
      data.cell.styles.fillColor =
        data.column.index <= 1
          ? ([0, 77, 153] as [number, number, number])
          : ([31, 122, 82] as [number, number, number]);
      data.cell.styles.textColor = 255;
    },
    didDrawPage: pageFooter
  });

  doc.save(`${fileStamp(meta)}.pdf`);
}

export async function downloadUnitsXlsx(
  units: DashboardUnit[],
  meta: DashboardMeta
): Promise<void> {
  const XLSX = await import('xlsx-js-style');

  const groups = [
    { label: 'Identitas', span: 5, color: '004D99', soft: 'F2F6FC' },
    { label: 'Kehadiran', span: 9, color: '1F7A52', soft: 'EAF7F0' },
    { label: 'Disposisi', span: 4, color: 'C08A2E', soft: 'FDF6E7' },
    { label: 'Nilai R&P', span: 1, color: '7A4EAB', soft: 'F3EDFA' },
    { label: 'Perjalanan', span: 3, color: '5B8FC9', soft: 'EDF4FC' }
  ];

  const headers = [
    'No',
    'Perangkat Daerah',
    'Kepala',
    'Catatan kepala',
    'Kelompok',
    'Kehadiran (%)',
    'Kehadiran',
    'Hadir Langsung',
    'Diwakili',
    'Dinas Luar',
    'Sakit',
    'Izin',
    'Tanpa Keterangan',
    'Total Kegiatan',
    'Disposisi (%)',
    'Selesai',
    'Total disposisi',
    'Belum selesai',
    'Nilai R&P (/30)',
    'Perjalanan (trip)',
    'Hari perjalanan',
    'Luar daerah'
  ];

  const groupRow = groups.flatMap((group) => [
    group.label,
    ...Array(group.span - 1).fill('')
  ]);
  const headerColors = groups.flatMap((group) => Array(group.span).fill(group.color));
  const softColors = groups.flatMap((group) => Array(group.span).fill(group.soft));

  const dataRows = units.map((unit, index) => [
    index + 1,
    unit.name,
    unit.head,
    unit.headChanged ? 'Pergantian, perlu verifikasi' : '',
    unit.group,
    unit.attendance.pct,
    unit.attendance.present,
    unit.attendance.statuses.Hadir,
    unit.attendance.statuses.Diwakili,
    unit.attendance.statuses['Dinas Luar'],
    unit.attendance.statuses.Sakit,
    unit.attendance.statuses.Izin,
    unit.attendance.statuses['Tanpa Keterangan'],
    unit.attendance.total,
    unit.disposition.pct ?? '',
    unit.disposition.done,
    unit.disposition.total,
    unit.disposition.pending,
    unit.reward,
    unit.travel.total,
    unit.travel.days,
    unit.travel.outside
  ]);

  const info = [
    { Keterangan: 'Judul', Nilai: TITLE },
    { Keterangan: 'Periode', Nilai: meta.periodLabel },
    { Keterangan: 'Sumber', Nilai: SOURCE },
    {
      Keterangan: 'Rumus Nilai R&P',
      Nilai:
        '((persentase kehadiran + persentase disposisi) / 2) x 30%; komponen tanpa catatan dianggap 100%'
    },
    { Keterangan: 'Jumlah unit', Nilai: units.length },
    { Keterangan: 'Diunduh', Nilai: new Date().toLocaleString('id-ID') }
  ];

  const workbook = XLSX.utils.book_new();
  const dataSheet = XLSX.utils.aoa_to_sheet([groupRow, headers, ...dataRows]);
  const infoSheet = XLSX.utils.json_to_sheet(info);

  dataSheet['!cols'] = [
    { wch: 5 },
    { wch: 60 },
    { wch: 38 },
    { wch: 26 },
    { wch: 18 },
    { wch: 13 },
    { wch: 14 },
    { wch: 16 },
    { wch: 9 },
    { wch: 11 },
    { wch: 8 },
    { wch: 8 },
    { wch: 16 },
    { wch: 18 },
    { wch: 13 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 16 },
    { wch: 15 },
    { wch: 12 }
  ];
  dataSheet['!rows'] = [
    { hpt: 24 },
    { hpt: 36 },
    ...dataRows.map(() => ({ hpt: 30 }))
  ];
  dataSheet['!autofilter'] = {
    ref: `A2:V${dataRows.length + 2}`
  };
  infoSheet['!cols'] = [{ wch: 22 }, { wch: 80 }];

  let start = 0;
  dataSheet['!merges'] = groups.map((group) => {
    const range = {
      s: { r: 0, c: start },
      e: { r: 0, c: start + group.span - 1 }
    };
    start += group.span;
    return range;
  });

  const thin = { style: 'thin', color: { rgb: 'D9E2EC' } };
  const border = { top: thin, bottom: thin, left: thin, right: thin };

  function setStyle(row: number, col: number, style: Record<string, unknown>) {
    const address = XLSX.utils.encode_cell({ r: row, c: col });
    if (!dataSheet[address]) dataSheet[address] = { t: 's', v: '' };
    dataSheet[address].s = style;
  }

  let groupStart = 0;
  groups.forEach((group) => {
    for (let col = groupStart; col < groupStart + group.span; col++) {
      setStyle(0, col, {
        fill: { patternType: 'solid', fgColor: { rgb: group.color } },
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        alignment: { horizontal: 'center', vertical: 'center' },
        border
      });
    }
    groupStart += group.span;
  });

  headers.forEach((_, col) => {
    setStyle(1, col, {
      fill: { patternType: 'solid', fgColor: { rgb: headerColors[col] } },
      font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 9 },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border
    });
  });

  for (let row = 2; row < dataRows.length + 2; row++) {
    for (let col = 0; col < headers.length; col++) {
      setStyle(row, col, {
        fill: { patternType: 'solid', fgColor: { rgb: softColors[col] } },
        font: { color: { rgb: '0B2038' }, sz: 9 },
        alignment: {
          horizontal: col === 0 ? 'center' : col >= 5 ? 'right' : 'left',
          vertical: 'center',
          wrapText: col >= 1 && col <= 3
        },
        border
      });
    }
  }

  for (let col = 0; col < 2; col++) {
    const address = XLSX.utils.encode_cell({ r: 0, c: col });
    if (infoSheet[address]) {
      infoSheet[address].s = {
        fill: { patternType: 'solid', fgColor: { rgb: '004D99' } },
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
        alignment: { vertical: 'center' },
        border
      };
    }
  }

  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Perangkat Daerah');
  XLSX.utils.book_append_sheet(workbook, infoSheet, 'Info');
  XLSX.writeFile(workbook, `${fileStamp(meta)}.xlsx`);
}

export async function downloadUnitPdf(unit: DashboardUnit, meta: DashboardMeta): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(0, 77, 153);
  doc.text(TITLE, 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(11, 32, 56);
  doc.text(pdfText(unit.name), 14, 23);

  doc.setFontSize(9);
  doc.setTextColor(43, 63, 87);
  doc.text(pdfText(`Kepala: ${unit.head}`), 14, 29);
  doc.text(pdfText(`Kelompok: ${unit.group} | Periode: ${meta.periodLabel}`), 14, 34);

  doc.setFontSize(8.5);
  doc.setTextColor(95, 109, 128);
  doc.text(
    pdfText(
      `Kehadiran ${pct(unit.attendance.pct)} (4 status, ${num(unit.attendance.present)}/${num(unit.attendance.total)}) | ` +
        `Disposisi ${unit.disposition.total ? pct(unit.disposition.pct) : 'tidak ada data'} | ` +
        `Perjalanan ${num(unit.travel.total)} trip / ${num(unit.travel.days)} hari`
    ),
    14,
    40
  );
  doc.text(
    pdfText(
      `Nilai R&P: ${decimal(unit.reward)} / 30 | ` +
        'Rumus: ((kehadiran + disposisi) / 2) x 30%; komponen tanpa catatan = 100%'
    ),
    14,
    45
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(43, 63, 87);
  const statusText =
    'Rincian kehadiran: ' +
    statusOrder
      .map((status) => `${statusLabels[status]} ${num(unit.attendance.statuses[status])}`)
      .join(' | ');
  const statusLines = doc.splitTextToSize(pdfText(statusText), 260) as string[];
  doc.text(statusLines, 14, 50);
  let cursor = 50 + statusLines.length * 3.6 + 4;

  if (unit.leadership?.length) {
    const history = unit.leadership
      .map(
        (period) =>
          `${period.name} (${period.role}, ${dateISO(period.from)}-${dateISO(period.to)})${
            period.verified ? '' : ' [perlu verifikasi]'
          }`
      )
      .join('; ');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(43, 63, 87);
    const lines = doc.splitTextToSize(pdfText(`Riwayat kepala: ${history}`), 260) as string[];
    doc.text(lines, 14, cursor);
    cursor += lines.length * 3.6 + 4;
  }

  const pageFooter = () => {
    const page = doc.getNumberOfPages();
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 145);
    doc.text(`Halaman ${page}`, 283, 203, { align: 'right' });
    doc.text(`Sumber: ${SOURCE}`, 14, 203);
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 77, 153);
  doc.text(`Disposisi (${unit.records.dispositions.length})`, 14, cursor);
  autoTable(doc, {
    startY: cursor + 3,
    head: [['No', 'Tanggal', 'Pengirim', 'Perihal', 'Tenggat', 'Status']],
    body: unit.records.dispositions.map((item, index) => [
      String(index + 1),
      pdfText(dateISO(item.d)),
      pdfText(item.sender),
      pdfText(item.subject),
      pdfText(dateISO(item.due)),
      pdfText(item.status)
    ]),
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2, textColor: [11, 32, 56] },
    headStyles: { fillColor: [0, 77, 153], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 246, 240] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 26 },
      2: { cellWidth: 46 },
      3: { cellWidth: 120 },
      4: { cellWidth: 26 },
      5: { cellWidth: 22 }
    },
    didDrawPage: pageFooter
  });
  cursor = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor;

  if (cursor > 160) {
    doc.addPage();
    cursor = 18;
  } else {
    cursor += 10;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 77, 153);
  doc.text(`Perjalanan Dinas (${unit.records.travel.length})`, 14, cursor);
  autoTable(doc, {
    startY: cursor + 3,
    head: [['No', 'Nama', 'Mulai', 'Selesai', 'Hari', 'Jenis', 'Tujuan', 'Kegiatan']],
    body: unit.records.travel.map((item, index) => [
      String(index + 1),
      pdfText(item.name),
      pdfText(dateISO(item.d)),
      pdfText(dateISO(item.end)),
      String(item.days),
      pdfText(item.kind),
      pdfText(titleCase(item.dest)),
      pdfText(item.subject)
    ]),
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2, textColor: [11, 32, 56] },
    headStyles: { fillColor: [0, 77, 153], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 246, 240] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 34 },
      2: { cellWidth: 22 },
      3: { cellWidth: 22 },
      4: { cellWidth: 9, halign: 'center' },
      5: { cellWidth: 18 },
      6: { cellWidth: 34 },
      7: { cellWidth: 80 }
    },
    didDrawPage: pageFooter
  });
  cursor = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursor;

  if (cursor > 160) {
    doc.addPage();
    cursor = 18;
  } else {
    cursor += 10;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 77, 153);
  doc.text(`Kehadiran (${unit.records.attendance.length})`, 14, cursor);
  autoTable(doc, {
    startY: cursor + 3,
    head: [['No', 'Tanggal', 'Rapat', 'Status']],
    body: unit.records.attendance.map((item, index) => [
      String(index + 1),
      pdfText(dateISO(item.d)),
      pdfText(meetingTitle(item.m)),
      pdfText(item.status)
    ]),
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2, textColor: [11, 32, 56] },
    headStyles: { fillColor: [0, 77, 153], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 246, 240] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28 },
      2: { cellWidth: 190 },
      3: { cellWidth: 22 }
    },
    didDrawPage: pageFooter
  });

  doc.save(`sulbar-${unit.id}-${fileStamp(meta).replace('sulbar-perangkat-daerah-', '')}.pdf`);
}

export async function downloadUnitXlsx(unit: DashboardUnit, meta: DashboardMeta): Promise<void> {
  const XLSX = await import('xlsx-js-style');

  const leadershipInfo = (unit.leadership ?? []).map((period, index) => ({
    Keterangan: `Kepala ${index + 1}`,
    Nilai:
      `${period.name} (${period.role}, ${dateISO(period.from)}-${dateISO(period.to)})` +
      (period.verified ? '' : ' - perlu verifikasi')
  }));

  const info = [
    { Keterangan: 'Judul', Nilai: TITLE },
    { Keterangan: 'Perangkat Daerah', Nilai: unit.name },
    { Keterangan: 'Kepala', Nilai: unit.head },
    ...leadershipInfo,
    { Keterangan: 'Kelompok', Nilai: unit.group },
    { Keterangan: 'Periode', Nilai: meta.periodLabel },
    { Keterangan: 'Sumber', Nilai: SOURCE },
    { Keterangan: 'Kehadiran (%)', Nilai: unit.attendance.pct },
    { Keterangan: 'Kehadiran', Nilai: `${unit.attendance.present}/${unit.attendance.total}` },
    { Keterangan: 'Total Kegiatan', Nilai: unit.attendance.total },
    ...statusOrder.map((status) => ({
      Keterangan: statusLabels[status],
      Nilai: `${unit.attendance.statuses[status]} (${
        unit.attendance.total
          ? pct((unit.attendance.statuses[status] / unit.attendance.total) * 100)
          : '0%'
      })`
    })),
    {
      Keterangan: 'Disposisi (%)',
      Nilai: unit.disposition.total ? (unit.disposition.pct ?? '') : 'Tidak ada data'
    },
    { Keterangan: 'Disposisi selesai', Nilai: `${unit.disposition.done}/${unit.disposition.total}` },
    { Keterangan: 'Perjalanan', Nilai: `${unit.travel.total} trip / ${unit.travel.days} hari` },
    { Keterangan: 'Luar daerah', Nilai: `${unit.travel.outside} trip` },
    { Keterangan: 'Nilai R&P (/30)', Nilai: unit.reward },
    {
      Keterangan: 'Rumus Nilai R&P',
      Nilai:
        '((persentase kehadiran + persentase disposisi) / 2) x 30%; komponen tanpa catatan dianggap 100%'
    },
    { Keterangan: 'Diunduh', Nilai: new Date().toLocaleString('id-ID') }
  ];

  const dispositions = unit.records.dispositions.map((item, index) => ({
    No: index + 1,
    Tanggal: dateISO(item.d),
    Pengirim: item.sender,
    Perihal: item.subject,
    Tenggat: dateISO(item.due),
    Status: item.status,
    Progres: item.progress
  }));

  const travel = unit.records.travel.map((item, index) => ({
    No: index + 1,
    Nama: item.name,
    Mulai: dateISO(item.d),
    Selesai: dateISO(item.end),
    Hari: item.days,
    Jenis: item.kind,
    Tujuan: titleCase(item.dest),
    Kegiatan: item.subject
  }));

  const attendance = unit.records.attendance.map((item, index) => ({
    No: index + 1,
    Tanggal: dateISO(item.d),
    Rapat: meetingTitle(item.m),
    Status: item.status
  }));

  const workbook = XLSX.utils.book_new();

  const infoSheet = XLSX.utils.json_to_sheet(info);
  infoSheet['!cols'] = [{ wch: 24 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(workbook, infoSheet, 'Ringkasan');

  const dispSheet = XLSX.utils.json_to_sheet(dispositions);
  dispSheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 34 },
    { wch: 72 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 }
  ];
  XLSX.utils.book_append_sheet(workbook, dispSheet, 'Disposisi');

  const travelSheet = XLSX.utils.json_to_sheet(travel);
  travelSheet['!cols'] = [
    { wch: 5 },
    { wch: 34 },
    { wch: 14 },
    { wch: 14 },
    { wch: 7 },
    { wch: 16 },
    { wch: 30 },
    { wch: 72 }
  ];
  XLSX.utils.book_append_sheet(workbook, travelSheet, 'Perjalanan');

  const attSheet = XLSX.utils.json_to_sheet(attendance);
  attSheet['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 90 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(workbook, attSheet, 'Kehadiran');

  XLSX.writeFile(
    workbook,
    `sulbar-${unit.id}-${fileStamp(meta).replace('sulbar-perangkat-daerah-', '')}.xlsx`
  );
}
