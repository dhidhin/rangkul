import type {
  ManagementCategoryStat,
  ManagementClassStat,
  ManagementOverviewStats,
  ManagementSlaStat,
  ManagementTrendStat,
} from "@/types/database";
import type { ManagementGranularity } from "@/lib/management/query";

export interface ManagementAggregateSnapshot {
  generatedAtIso: string;
  fromLabel: string;
  toLabel: string;
  granularity: ManagementGranularity;
  overview: ManagementOverviewStats;
  categories: ManagementCategoryStat[];
  classes: ManagementClassStat[];
  trends: ManagementTrendStat[];
  sla: ManagementSlaStat[];
}

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Prevents spreadsheet CSV formula injection (CWE-1236) by prefixing an apostrophe
 * whenever a cell starts with =, +, -, @, tab, or carriage return, and escaping quotes.
 */
export function escapeCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) {
    return "";
  }
  let text = String(value);
  if (FORMULA_PREFIX_REGEX.test(text) || FORMULA_PREFIX_REGEX.test(text.trimStart())) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text) || text.startsWith("'")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map((cell) => escapeCsvCell(cell)).join(",");
}

function formatNumberOrDash(value: number | null, suffix = ""): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${value}${suffix}`;
}

export function buildAggregateCsv(snapshot: ManagementAggregateSnapshot): string {
  const lines: string[] = [
    csvRow(["RANGKUL - LAPORAN STATISTIK AGREGAT MANAJEMEN"]),
    csvRow(["Periode Dari", snapshot.fromLabel]),
    csvRow(["Periode Sampai", snapshot.toLabel]),
    csvRow(["Granularitas Tren", snapshot.granularity === "week" ? "Mingguan" : "Bulanan"]),
    csvRow(["Dibuat Pada (UTC)", snapshot.generatedAtIso]),
    csvRow([
      "Jaminan Privasi",
      "Statistik agregat anonim (k-anonymity >= 3 untuk rincian kelas). Tidak mengandung identitas siswa atau nomor kasus.",
    ]),
    "",
    csvRow(["RINGKASAN EKSEKUTIF"]),
    csvRow(["Metrik", "Nilai"]),
    csvRow(["Total Pengaduan", snapshot.overview.total_reports]),
    csvRow(["Pengaduan Aktif", snapshot.overview.open_reports]),
    csvRow(["Pengaduan Selesai", snapshot.overview.resolved_reports]),
    csvRow(["Pengaduan Kritis", snapshot.overview.critical_reports]),
    csvRow([
      "Rata-Rata Respons Pertama (Menit)",
      formatNumberOrDash(snapshot.overview.avg_first_response_minutes),
    ]),
    csvRow([
      "Rata-Rata Penyelesaian (Jam)",
      formatNumberOrDash(snapshot.overview.avg_resolution_hours),
    ]),
    "",
    csvRow(["STATISTIK PER KATEGORI"]),
    csvRow(["Kategori", "Total", "Selesai", "Kritis"]),
    ...snapshot.categories.map((cat) =>
      csvRow([
        cat.category_name,
        cat.total_count,
        cat.resolved_count,
        cat.critical_count,
      ]),
    ),
    "",
    csvRow(["STATISTIK PER KELAS (k-ANONYMITY >= 3)"]),
    csvRow(["Label Kelas", "Tingkat", "Total", "Disembunyikan (Suppressed)"]),
    ...snapshot.classes.map((cls) =>
      csvRow([
        cls.class_label,
        cls.grade_level ?? "-",
        cls.total_count,
        cls.is_suppressed ? "Ya" : "Tidak",
      ]),
    ),
    "",
    csvRow(["TREN PENGADUAN"]),
    csvRow(["Awal Periode", "Masuk", "Selesai"]),
    ...snapshot.trends.map((t) =>
      csvRow([t.period_start.slice(0, 10), t.submitted_count, t.resolved_count]),
    ),
    "",
    csvRow(["EVALUASI SLA WAKTU RESPONS"]),
    csvRow([
      "Urgensi",
      "Target SLA (Menit)",
      "Total Laporan",
      "Sudah Direspons",
      "Sesuai SLA",
      "Rata-Rata Respons (Menit)",
    ]),
    ...snapshot.sla.map((s) =>
      csvRow([
        s.urgency,
        s.sla_target_minutes,
        s.total_reports,
        s.responded_reports,
        s.within_sla_count,
        formatNumberOrDash(s.avg_response_minutes),
      ]),
    ),
  ];

  // UTF-8 BOM ensures Indonesian characters render cleanly in Excel.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
}

function toPdfSafeText(input: string): string {
  // Replace unsupported Unicode characters cleanly for WinAnsi/Helvetica built-in PDF font.
  return input
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildSnapshotLines(snapshot: ManagementAggregateSnapshot): PdfLine[] {
  const lines: PdfLine[] = [
    {
      text: "RANGKUL - LAPORAN STATISTIK AGREGAT MANAJEMEN",
      bold: true,
      size: 14,
    },
    {
      text: `Periode: ${snapshot.fromLabel} s/d ${snapshot.toLabel} | Dibuat: ${snapshot.generatedAtIso}`,
      size: 9,
    },
    {
      text: "Privasi: Data agregat anonim (k-anonymity >= 3). Tanpa identitas siswa atau kasus.",
      size: 9,
    },
    { text: " ", size: 8 },
    { text: "1. RINGKASAN EKSEKUTIF", bold: true, size: 11 },
    {
      text: `Total Pengaduan: ${snapshot.overview.total_reports} | Aktif: ${snapshot.overview.open_reports} | Selesai: ${snapshot.overview.resolved_reports} | Kritis: ${snapshot.overview.critical_reports}`,
      size: 10,
    },
    {
      text: `Rata-rata Respons Pertama: ${formatNumberOrDash(snapshot.overview.avg_first_response_minutes, " menit")} | Penyelesaian: ${formatNumberOrDash(snapshot.overview.avg_resolution_hours, " jam")}`,
      size: 10,
    },
    { text: " ", size: 8 },
    { text: "2. STATISTIK PER KATEGORI", bold: true, size: 11 },
  ];

  if (snapshot.categories.length === 0) {
    lines.push({ text: "  (Belum ada data kategori pada periode ini)", size: 10 });
  } else {
    for (const cat of snapshot.categories) {
      lines.push({
        text: `  - ${cat.category_name}: Total ${cat.total_count}, Selesai ${cat.resolved_count}, Kritis ${cat.critical_count}`,
        size: 10,
      });
    }
  }

  lines.push({ text: " ", size: 8 });
  lines.push({
    text: "3. STATISTIK PER KELAS (TERPROTEKSI k-ANONYMITY >= 3)",
    bold: true,
    size: 11,
  });

  if (snapshot.classes.length === 0) {
    lines.push({ text: "  (Belum ada data kelas pada periode ini)", size: 10 });
  } else {
    for (const cls of snapshot.classes) {
      const gradeTag = cls.grade_level ? ` (Kelas ${cls.grade_level})` : "";
      const suppressedTag = cls.is_suppressed ? " [Digabung k<3]" : "";
      lines.push({
        text: `  - ${cls.class_label}${gradeTag}: ${cls.total_count} laporan${suppressedTag}`,
        size: 10,
      });
    }
  }

  lines.push({ text: " ", size: 8 });
  lines.push({
    text: `4. TREN PENGADUAN (${snapshot.granularity === "week" ? "MINGGUAN" : "BULANAN"})`,
    bold: true,
    size: 11,
  });

  if (snapshot.trends.length === 0) {
    lines.push({ text: "  (Belum ada data tren pada periode ini)", size: 10 });
  } else {
    for (const t of snapshot.trends) {
      lines.push({
        text: `  - ${t.period_start.slice(0, 10)}: Masuk ${t.submitted_count}, Selesai ${t.resolved_count}`,
        size: 10,
      });
    }
  }

  lines.push({ text: " ", size: 8 });
  lines.push({ text: "5. EVALUASI SLA WAKTU RESPONS", bold: true, size: 11 });

  for (const s of snapshot.sla) {
    lines.push({
      text: `  - ${s.urgency.toUpperCase()} (Target ${s.sla_target_minutes}m): Total ${s.total_reports}, Direspons ${s.responded_reports}, Sesuai SLA ${s.within_sla_count}, Rata-rata ${formatNumberOrDash(s.avg_response_minutes, "m")}`,
      size: 10,
    });
  }

  return lines;
}

/**
 * Generates a lightweight, self-contained valid PDF-1.4 document with zero external dependencies.
 */
export function buildAggregatePdfBuffer(
  snapshot: ManagementAggregateSnapshot,
): Buffer {
  const allLines = buildSnapshotLines(snapshot);
  const linesPerPage = 44;
  const pageChunks: PdfLine[][] = [];
  for (let i = 0; i < allLines.length; i += linesPerPage) {
    pageChunks.push(allLines.slice(i, i + linesPerPage));
  }
  if (pageChunks.length === 0) {
    pageChunks.push([{ text: "Rangkul Management Export", bold: true, size: 12 }]);
  }

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // 3: Helvetica (/F1)
  // 4: Helvetica-Bold (/F2)
  // 5..4+N*2: (Page object, Content stream) per page
  const objects: string[] = new Array(4 + pageChunks.length * 2).fill("");
  objects[2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";

  const pageRefs: string[] = [];

  pageChunks.forEach((chunk, idx) => {
    const pageObjId = 5 + idx * 2;
    const contentObjId = pageObjId + 1;
    pageRefs.push(`${pageObjId} 0 R`);

    const streamOps: string[] = ["BT"];
    let y = 795;
    for (const line of chunk) {
      const fontKey = line.bold ? "F2" : "F1";
      const size = line.size ?? 10;
      const safe = toPdfSafeText(line.text);
      streamOps.push(`/${fontKey} ${size} Tf 1 0 0 1 42 ${y} Tm (${safe}) Tj`);
      y -= size + 5;
    }
    streamOps.push("ET");
    const streamBody = streamOps.join("\n");

    objects[pageObjId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`;
    objects[contentObjId - 1] =
      `<< /Length ${Buffer.byteLength(streamBody, "latin1")} >>\nstream\n${streamBody}\nendstream`;
  });

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pageRefs.length} >>`;

  const headerChunk = Buffer.from("%PDF-1.4\n", "latin1");
  const chunks: Buffer[] = [headerChunk];
  const offsets: number[] = [];
  let cursor = headerChunk.length;

  objects.forEach((body, index) => {
    offsets.push(cursor);
    const entry = Buffer.from(`${index + 1} 0 obj\n${body}\nendobj\n`, "latin1");
    chunks.push(entry);
    cursor += entry.length;
  });

  const xrefOffset = cursor;
  const xrefLines = [
    `xref`,
    `0 ${objects.length + 1}`,
    `0000000000 65535 f `,
    ...offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
  ];
  const trailer = [
    `trailer`,
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    `startxref`,
    `${xrefOffset}`,
    `%%EOF\n`,
  ];

  chunks.push(Buffer.from(`${xrefLines.join("\n")}\n${trailer.join("\n")}`, "latin1"));
  return Buffer.concat(chunks);
}
