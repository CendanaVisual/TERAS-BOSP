import {
  getMonthNameId,
  normalizeBospComponent,
  type BospComponent,
} from "./bosp-constants";
import type { ParsedSpreadsheetRow } from "./file-parser";

export interface BkuSchoolMetadata {
  name?: string;
  address?: string;
  district?: string;
  province?: string;
  headmaster?: string;
  treasurer?: string;
}

export interface BkuMonthlySummary {
  sheetName: string;
  month: number;
  monthName: string;
  fiscalYear: number;
  openingBalance: number;
  totalReceived: number;
  totalSpent: number;
  endingBalance: number;
  transactionCount: number;
}

export interface BkuParsedExpense {
  componentCategory: BospComponent;
  accountCode: string; // NO. BUKTI from BKU BOS-K3
  description: string; // URAIAN (+ sub-detail summary)
  transactionDate: string; // TANGGAL
  month: number; // 1..12
  fundSource: "BOSP_REGULER" | "BOSP_KINERJA";
  plannedAmount: number;
  realizedAmount: number;
}

export interface BkuBosK3ParseResult {
  isBkuBosK3: true;
  fiscalYear: number;
  stage: "TAHAP_1" | "TAHAP_2" | "TAHUNAN";
  fundSource: "BOSP_REGULER" | "BOSP_KINERJA";
  openingBalance: number;
  regularReceived: number;
  performanceReceived: number;
  totalReceived: number;
  totalSpent: number;
  endingBalance: number;
  notes: string;
  schoolMetadata: BkuSchoolMetadata;
  monthlySummaries: BkuMonthlySummary[];
  expenses: BkuParsedExpense[];
}

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  pebruari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nopember: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

function parseBkuAmount(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || /^nan$/i.test(trimmed)) return 0;

  const cleaned = trimmed.replace(/rp\.?/gi, "").replace(/\s+/g, "");
  // Indonesian thousands separator: 1.234.567 or 1.234.567,89
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(val) ? val : 0;
  }
  // Standard comma thousands: 1,234,567 or 1,234,567.89
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned.replace(/,/g, ""));
    return Number.isFinite(val) ? val : 0;
  }
  // Decimal with dot (e.g. 188919.83 or 257580000)
  const numeric = Number(cleaned.replace(/[^\d.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : 0;
}

function detectMonthFromText(text: string): number | null {
  const lower = text.toLowerCase();
  for (const [name, num] of Object.entries(INDONESIAN_MONTHS)) {
    const regex = new RegExp(`\\b${name}\\b`, "i");
    if (regex.test(lower)) {
      return num;
    }
  }
  return null;
}

function detectYearFromText(text: string): number | null {
  const m = text.match(/\b(20[2-3][0-9])\b/);
  return m ? Number(m[1]) : null;
}

function normalizeDateStr(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Convert YYYY-MM-DD to DD/MM/YYYY for consistent Indonesian display
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`;
  }
  return trimmed;
}

function extractColonValue(cells: string[]): string {
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i].trim();
    if (c.startsWith(":")) {
      const val = c.slice(1).trim();
      if (val) return val;
      if (cells[i + 1]?.trim()) return cells[i + 1].trim();
    }
    const colonIdx = c.indexOf(":");
    if (colonIdx > 0 && colonIdx < c.length - 1) {
      const after = c.slice(colonIdx + 1).trim();
      if (after) return after;
    }
  }
  return "";
}

function isJagirContraRow(voucher: string, uraian: string): boolean {
  const v = voucher.toUpperCase();
  const u = uraian.toLowerCase();
  return (
    v.startsWith("JAGIR") ||
    u.includes("rekening giro bos") ||
    (u.includes("auto debet biaya administrasi ibb") ||
      u.includes("biaya admin ibb rekening giro"))
  );
}

function isCarryoverBalanceRow(uraian: string): boolean {
  const u = uraian.toLowerCase().trim();
  return (
    u.startsWith("saldo bank") ||
    u.startsWith("saldo kas tunai") ||
    u.startsWith("saldo tunai") ||
    u.startsWith("saldo awal") ||
    u.startsWith("sisa saldo bulan")
  );
}

function isInternalTransferRow(uraian: string): boolean {
  const u = uraian.toLowerCase().trim();
  return (
    u.includes("tarik tunai") ||
    u.includes("pengambilan tunai") ||
    u.includes("pergeseran kas") ||
    u.includes("setor tunai ke bank")
  );
}

interface MonthBlock {
  sheetName: string;
  rows: ParsedSpreadsheetRow[];
}

/**
 * Splits rows into monthly BKU blocks.
 * Supports BOTH:
 * - Multi-sheet workbooks (1 sheet = 1 month: Januari, Februari, ..., Oktober)
 * - Single-sheet/CSV files containing multiple stacked "BUKU KAS UMUM" monthly blocks
 */
function splitIntoMonthlyBlocks(rows: ParsedSpreadsheetRow[]): MonthBlock[] {
  const bySheet = new Map<string, ParsedSpreadsheetRow[]>();
  for (const r of rows) {
    const list = bySheet.get(r.sheetName) ?? [];
    list.push(r);
    bySheet.set(r.sheetName, list);
  }

  const blocks: MonthBlock[] = [];
  for (const [sheetName, sheetRows] of bySheet.entries()) {
    const headerStarts: number[] = [];
    for (let i = 0; i < sheetRows.length; i++) {
      const firstNonEmpty = sheetRows[i].cells.find((c) => c.trim().length > 0) || "";
      if (/^buku\s+kas\s+umum$/i.test(firstNonEmpty.trim())) {
        headerStarts.push(i);
      }
    }

    if (headerStarts.length <= 1) {
      blocks.push({ sheetName, rows: sheetRows });
    } else {
      for (let b = 0; b < headerStarts.length; b++) {
        const start = headerStarts[b];
        const end = b + 1 < headerStarts.length ? headerStarts[b + 1] : sheetRows.length;
        blocks.push({
          sheetName: `${sheetName}#${b + 1}`,
          rows: sheetRows.slice(start, end),
        });
      }
    }
  }

  return blocks;
}

/**
 * Detects and deterministically parses official Indonesian BKU ARKAS Format BOS-K3 spreadsheets.
 * Returns null if the spreadsheet is NOT a BKU BOS-K3 file (so generic ARKAS/RKAS extraction takes over).
 */
export function parseBkuBosK3Spreadsheet(
  sheetRows: ParsedSpreadsheetRow[],
  fileName: string
): BkuBosK3ParseResult | null {
  if (sheetRows.length === 0) return null;

  // Quick check: must contain BKU header markers and standard columns (NO. BUKTI + URAIAN + PENERIMAAN + PENGELUARAN)
  const hasBkuHeader = sheetRows.some((r) => {
    const joined = r.cells.join(" ").toLowerCase();
    return (
      joined.includes("no. bukti") &&
      joined.includes("uraian") &&
      (joined.includes("penerimaan") || joined.includes("debit")) &&
      (joined.includes("pengeluaran") || joined.includes("kredit"))
    );
  });

  if (!hasBkuHeader) return null;

  const blocks = splitIntoMonthlyBlocks(sheetRows);
  const schoolMetadata: BkuSchoolMetadata = {};
  const monthlySummaries: BkuMonthlySummary[] = [];
  const allExpenses: BkuParsedExpense[] = [];

  let detectedYear = new Date().getFullYear();
  let detectedFundSource: "BOSP_REGULER" | "BOSP_KINERJA" = "BOSP_REGULER";
  let regularReceivedTotal = 0;
  let performanceReceivedTotal = 0;

  for (const block of blocks) {
    const rows = block.rows;
    let tableHeaderIdx = -1;
    const cols = {
      no: 0,
      tanggal: 1,
      bukti: 2,
      uraian: 3,
      debit: 4,
      kredit: 5,
      saldo: 6,
    };

    let blockMonth = detectMonthFromText(block.sheetName) ?? 0;
    let blockYear = 0;
    let blockFundSource: "BOSP_REGULER" | "BOSP_KINERJA" = detectedFundSource;

    // 1. Scan block header rows (above table header)
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].cells;
      const joined = cells.join(" ");
      const joinedLower = joined.toLowerCase();

      if (
        joinedLower.includes("no. bukti") &&
        joinedLower.includes("uraian") &&
        (joinedLower.includes("penerimaan") || joinedLower.includes("pengeluaran"))
      ) {
        tableHeaderIdx = i;
        cells.forEach((c, ci) => {
          const h = c.toLowerCase().trim();
          if (h === "no" || h === "no.") cols.no = ci;
          else if (h.includes("tanggal")) cols.tanggal = ci;
          else if (h.includes("bukti")) cols.bukti = ci;
          else if (h.includes("uraian")) cols.uraian = ci;
          else if (h.includes("penerimaan") || h.includes("debit")) cols.debit = ci;
          else if (h.includes("pengeluaran") || h.includes("kredit")) cols.kredit = ci;
          else if (h.includes("saldo")) cols.saldo = ci;
        });
        break;
      }

      if (joinedLower.includes("kinerja")) {
        blockFundSource = "BOSP_KINERJA";
        detectedFundSource = "BOSP_KINERJA";
      } else if (joinedLower.includes("reguler")) {
        blockFundSource = "BOSP_REGULER";
      }

      if (joinedLower.includes("bulan")) {
        const m = detectMonthFromText(joined);
        if (m) blockMonth = m;
        const y = detectYearFromText(joined);
        if (y) {
          blockYear = y;
          detectedYear = y;
        }
      }

      if (!schoolMetadata.name && joinedLower.includes("nama sekolah")) {
        const v = extractColonValue(cells);
        if (v) schoolMetadata.name = v;
      }
      if (!schoolMetadata.address && joinedLower.startsWith("alamat")) {
        const v = extractColonValue(cells);
        if (v) schoolMetadata.address = v;
      }
      if (!schoolMetadata.district && joinedLower.startsWith("kota")) {
        const v = extractColonValue(cells);
        if (v) schoolMetadata.district = v;
      }
      if (!schoolMetadata.province && joinedLower.startsWith("provinsi")) {
        const v = extractColonValue(cells);
        if (v) schoolMetadata.province = v;
      }
    }

    if (tableHeaderIdx === -1) continue;

    // 2. Parse transaction rows until footer ("Buku Kas Umum ditutup" or summary row)
    let monthOpening = 0;
    let monthReceived = 0;
    let monthSpent = 0;
    let lastKnownDate = "";
    let footerStartIdx = rows.length;
    const monthExpenses: BkuParsedExpense[] = [];

    for (let i = tableHeaderIdx + 1; i < rows.length; i++) {
      const cells = rows[i].cells;
      const joined = cells.join(" ");
      const joinedLower = joined.toLowerCase();

      // Detect footer start
      if (
        joinedLower.includes("buku kas umum ditutup") ||
        joinedLower.includes("dengan keadaan sebagai berikut") ||
        joinedLower.includes("mengetahui")
      ) {
        footerStartIdx = i;
        break;
      }

      const noVal = (cells[cols.no] || "").trim();
      const dateVal = normalizeDateStr(cells[cols.tanggal] || "");
      const buktiVal = (cells[cols.bukti] || "").trim();
      const uraianVal = (cells[cols.uraian] || "").trim();
      const debitVal = parseBkuAmount(cells[cols.debit]);
      const kreditVal = parseBkuAmount(cells[cols.kredit]);
      const saldoVal = parseBkuAmount(cells[cols.saldo]);

      // Skip summary total row (empty NO, TANGGAL, BUKTI, URAIAN, but has Debit & Kredit totals)
      if (!noVal && !dateVal && !buktiVal && !uraianVal && (debitVal > 0 || kreditVal > 0)) {
        footerStartIdx = i;
        break;
      }

      if (dateVal) {
        lastKnownDate = dateVal;
        if (!blockYear) {
          const yFromDate = detectYearFromText(dateVal);
          if (yFromDate) {
            blockYear = yFromDate;
            detectedYear = yFromDate;
          }
        }
        if (!blockMonth) {
          const mMatch = dateVal.match(/^\d{1,2}\/(\d{1,2})\/\d{4}$/);
          if (mMatch) blockMonth = Number(mMatch[1]);
        }
      }

      // Opening balance lines (Saldo Bank / Saldo Kas Tunai)
      if (isCarryoverBalanceRow(uraianVal)) {
        monthOpening += debitVal || saldoVal || 0;
        continue;
      }

      // Skip contra giro interest / auto-debet IBB pairs (JAGIR)
      if (isJagirContraRow(buktiVal, uraianVal)) {
        continue;
      }

      // Skip internal bank-to-cash transfers
      if (isInternalTransferRow(uraianVal)) {
        continue;
      }

      // Real BOSP fund receipt (e.g. Pencairan SP2D)
      if (debitVal > 0 && kreditVal === 0) {
        const roundedDebit = Math.round(debitVal);
        monthReceived += roundedDebit;
        if (
          blockFundSource === "BOSP_KINERJA" ||
          uraianVal.toLowerCase().includes("kinerja")
        ) {
          performanceReceivedTotal += roundedDebit;
        } else {
          regularReceivedTotal += roundedDebit;
        }
        continue;
      }

      // Real expenditure row (PENGELUARAN / Kredit > 0)
      if (kreditVal > 0) {
        const roundedKredit = Math.round(kreditVal);
        monthSpent += roundedKredit;

        const isBankFee = uraianVal.toLowerCase().includes("biaya administrasi bank");
        const prevItem = monthExpenses[monthExpenses.length - 1];
        const effectiveDate = dateVal || lastKnownDate || `01/${String(blockMonth || 1).padStart(2, "0")}/${blockYear || detectedYear}`;
        const effectiveBukti = buktiVal || prevItem?.accountCode || `BKU-${blockMonth || 1}-${monthExpenses.length + 1}`;

        const displayDesc =
          isBankFee && prevItem && prevItem.accountCode === effectiveBukti
            ? `Biaya Administrasi Bank (${prevItem.accountCode})`
            : uraianVal || "Belanja Operasional BOSP";

        monthExpenses.push({
          componentCategory: normalizeBospComponent(displayDesc),
          accountCode: effectiveBukti,
          description: displayDesc,
          transactionDate: effectiveDate,
          month: blockMonth || 1,
          fundSource: blockFundSource,
          plannedAmount: roundedKredit,
          realizedAmount: roundedKredit,
        });
        continue;
      }

      // Sub-detail line (has URAIAN text only, empty Debit & Kredit) -> append compactly to parent item's description
      if (uraianVal && debitVal === 0 && kreditVal === 0 && !buktiVal && monthExpenses.length > 0) {
        const parent = monthExpenses[monthExpenses.length - 1];
        // Avoid bloating descriptions excessively; keep concise detail preview
        if (parent.description.length < 280) {
          const itemLabel = uraianVal.split(/\s+x\s+@/i)[0].trim();
          if (itemLabel && !parent.description.includes(itemLabel)) {
            const sep = parent.description.includes("—") ? ", " : " — ";
            const nextDesc = `${parent.description}${sep}${itemLabel}`;
            parent.description =
              nextDesc.length > 300 ? `${nextDesc.slice(0, 297)}...` : nextDesc;
            // Re-evaluate component category with richer detail context
            parent.componentCategory = normalizeBospComponent(parent.description);
          }
        }
      }
    }

    // 3. Scan footer for Kepala Sekolah & Bendahara names and official closing balance
    let closingBkuBalance: number | null = null;
    for (let i = footerStartIdx; i < rows.length; i++) {
      const cells = rows[i].cells;
      const joined = cells.join(" ");
      const joinedLower = joined.toLowerCase();

      if (joinedLower.includes("saldo di bku")) {
        const nums = cells.map(parseBkuAmount).filter((n) => n > 0);
        if (nums.length > 0) {
          closingBkuBalance = Math.round(nums[nums.length - 1]);
        }
      }

      if (
        (!schoolMetadata.headmaster || !schoolMetadata.treasurer) &&
        joinedLower.includes("nip.")
      ) {
        // The row right above NIP usually has Headmaster (left) and Treasurer (right)
        const nameRow = rows[i - 1]?.cells.filter((c) => c.trim().length > 2) || [];
        if (nameRow.length >= 2) {
          if (!schoolMetadata.headmaster) schoolMetadata.headmaster = nameRow[0].trim();
          if (!schoolMetadata.treasurer) schoolMetadata.treasurer = nameRow[nameRow.length - 1].trim();
        }
      }
    }

    const computedEnding = Math.round(monthOpening + monthReceived - monthSpent);
    const finalMonth = blockMonth || monthlySummaries.length + 1;
    const finalYear = blockYear || detectedYear;

    monthlySummaries.push({
      sheetName: block.sheetName,
      month: finalMonth,
      monthName: getMonthNameId(finalMonth),
      fiscalYear: finalYear,
      openingBalance: Math.round(monthOpening),
      totalReceived: Math.round(monthReceived),
      totalSpent: Math.round(monthSpent),
      endingBalance: closingBkuBalance ?? computedEnding,
      transactionCount: monthExpenses.length,
    });

    allExpenses.push(...monthExpenses);
  }

  if (monthlySummaries.length === 0) return null;

  // Sort monthly summaries chronologically
  monthlySummaries.sort((a, b) => a.month - b.month);

  const monthsPresent = monthlySummaries.map((m) => m.month);
  const hasTahap1 = monthsPresent.some((m) => m >= 1 && m <= 6);
  const hasTahap2 = monthsPresent.some((m) => m >= 7 && m <= 12);

  let stage: "TAHAP_1" | "TAHAP_2" | "TAHUNAN" = "TAHUNAN";
  if (hasTahap1 && !hasTahap2) stage = "TAHAP_1";
  else if (!hasTahap1 && hasTahap2) stage = "TAHAP_2";

  const openingBalance = monthlySummaries[0].openingBalance;
  const totalReceived = regularReceivedTotal + performanceReceivedTotal;
  const totalSpent = allExpenses.reduce((sum, item) => sum + item.realizedAmount, 0);
  const endingBalance = openingBalance + totalReceived - totalSpent;

  const firstMonthName = monthlySummaries[0].monthName;
  const lastMonthName = monthlySummaries[monthlySummaries.length - 1].monthName;
  const rangeText =
    monthlySummaries.length === 1
      ? `Bulan ${firstMonthName} ${detectedYear}`
      : `Bulan ${firstMonthName} – ${lastMonthName} ${detectedYear} (${monthlySummaries.length} sheet bulanan)`;

  return {
    isBkuBosK3: true,
    fiscalYear: detectedYear,
    stage,
    fundSource: detectedFundSource,
    openingBalance,
    regularReceived: regularReceivedTotal,
    performanceReceived: performanceReceivedTotal,
    totalReceived,
    totalSpent,
    endingBalance,
    notes: `Rekapitulasi BKU ARKAS Format BOS-K3 ${rangeText} dari file ${fileName} (${allExpenses.length} transaksi belanja terverifikasi).`,
    schoolMetadata,
    monthlySummaries,
    expenses: allExpenses,
  };
}
