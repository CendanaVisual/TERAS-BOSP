"use client";

import { useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Smartphone,
  X,
} from "lucide-react";
import {
  BUDGET_STAGE_LABELS,
  FUND_SOURCE_LABELS,
  formatPercentage,
  formatRupiah,
} from "@/lib/bosp-constants";
import type {
  SerializedBudgetPeriod,
  SerializedSchoolProfile,
} from "@/lib/bosp-queries";
import { formatDateId } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PdfPreviewClientProps {
  school: SerializedSchoolProfile;
  period: SerializedBudgetPeriod;
  originalIsPdf: boolean;
}

export function PdfPreviewClient({
  school,
  period,
  originalIsPdf,
}: PdfPreviewClientProps) {
  // Desktop shows embedded PDF viewer by default; mobile uses crisp A4 sheet view
  // (since mobile browsers often block/download embedded PDFs in iframes)
  const [viewMode, setViewMode] = useState<"auto" | "pdf" | "sheet">("auto");
  const [pdfSource, setPdfSource] = useState<"default" | "generated">("default");

  const pdfUrl =
    pdfSource === "generated"
      ? `/api/documents/${period.id}?pdf=1&generated=1#toolbar=0&navpanes=0&view=FitH`
      : `/api/documents/${period.id}?pdf=1#toolbar=0&navpanes=0&view=FitH`;

  const totalAvailable = period.openingBalance + period.totalReceived;
  const absorptionPct = formatPercentage(period.totalSpent, totalAvailable);

  return (
    <div className="min-h-screen flex flex-col bg-[#EDE6D8]">
      {/* Top Preview Control Bar */}
      <header className="sticky top-0 z-30 border-b border-[#C9A24D]/35 bali-obsidian-hero text-white shadow-md no-print">
        <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="h-4 w-4 text-[#DFBC6F] shrink-0" />
              <h1 className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F4E6C3] truncate">
                Pratinjau Dokumen PDF — {school.name}
              </h1>
              <Badge
                variant={period.status === "PUBLISHED" ? "emerald" : "amber"}
                className="text-[10px]"
              >
                {period.status === "PUBLISHED" ? "Published" : "Draft"}
              </Badge>
            </div>
            <p className="text-[11px] sm:text-xs text-[#C7BFA9] truncate">
              Tahun {period.fiscalYear} • {BUDGET_STAGE_LABELS[period.stage]}
              {period.documentName ? ` • Sumber: ${period.documentName}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch View Mode */}
            <div className="inline-flex rounded-xl border border-[#C9A24D]/35 bg-[#161B26] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("pdf")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "pdf"
                    ? "bg-[#DFBC6F] text-[#11141B]"
                    : "text-[#D7CEBE] hover:text-white"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF Viewer
              </button>
              <button
                type="button"
                onClick={() => setViewMode("sheet")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "sheet"
                    ? "bg-[#DFBC6F] text-[#11141B]"
                    : "text-[#D7CEBE] hover:text-white"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Kertas A4 (HP/Tablet)
              </button>
            </div>

            {originalIsPdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPdfSource((prev) =>
                    prev === "default" ? "generated" : "default"
                  )
                }
                className="border-[#C9A24D]/40 bg-white/10 text-[#F4E6C3] hover:bg-white/20 hover:text-white"
              >
                {pdfSource === "default"
                  ? "Lihat Rekap Data Terbaru"
                  : "Lihat Lampiran PDF Asli"}
              </Button>
            )}

            <Button
              type="button"
              variant="gold"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.close()}
              className="border-[#C9A24D]/40 bg-white/10 text-[#F4E6C3] hover:bg-white/20 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Tutup
            </Button>
          </div>
        </div>
      </header>

      {/* Info ribbon for Excel sources */}
      {!originalIsPdf && period.documentName && (
        <div className="border-b border-[#DFD1B4] bg-[#FAF4E8] px-4 py-2 text-center text-xs text-[#5A5347] no-print">
          <span className="inline-flex items-center gap-1.5">
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#0D6E52] shrink-0" />
            Dokumen lampiran sumber berupa Excel (
            <strong>{period.documentName}</strong>) — ditampilkan secara otomatis
            dalam pratinjau PDF resmi sesuai data terbaru tanpa mengunduh file.
          </span>
        </div>
      )}

      {/* 1. Native Inline PDF Viewer (default on Desktop/Tablet md+, or when explicitly selected) */}
      <div
        className={`flex-1 w-full no-print ${
          viewMode === "sheet"
            ? "hidden"
            : viewMode === "pdf"
            ? "block"
            : "hidden md:block"
        }`}
      >
        <iframe
          title={`Pratinjau PDF ${school.name} ${period.fiscalYear}`}
          src={pdfUrl}
          className="h-[calc(100vh-76px)] w-full border-0 bg-[#525659]"
        />
      </div>

      {/* 2. Responsive Official A4 Document Preview (default on Mobile < md, or when "Kertas A4" selected, and always used for Print) */}
      <main
        className={`flex-1 px-3 py-5 sm:px-6 sm:py-8 ${
          viewMode === "pdf"
            ? "hidden print:block"
            : viewMode === "sheet"
            ? "block"
            : "block md:hidden print:block"
        }`}
      >
        <article className="mx-auto max-w-4xl rounded-2xl border border-[#DDD0B6] bg-white shadow-xl overflow-hidden print:shadow-none print:border-0 print:rounded-none">
          {/* Official Paper Header */}
          <div className="bg-[#141923] px-5 py-6 sm:px-8 text-white border-b-4 border-[#C9A24D]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#DFBC6F]">
              Laporan Resmi Realisasi Penggunaan Dana BOSP
            </p>
            <h2 className="mt-1 font-display text-lg sm:text-2xl font-bold tracking-wide text-[#FAF5EA]">
              {school.name.toUpperCase()}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#D7CEBE]">
              NPSN: {school.npsn} • {school.address}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-white/10 px-2.5 py-1 text-[#F4E6C3] font-semibold">
                Tahun Anggaran {period.fiscalYear}
              </span>
              <span className="rounded-lg bg-white/10 px-2.5 py-1 text-[#F4E6C3]">
                {BUDGET_STAGE_LABELS[period.stage]}
              </span>
              {period.publishedAt && (
                <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-200">
                  Dipublikasikan: {formatDateId(period.publishedAt)}
                </span>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-8 space-y-6">
            {/* 4 Summary KPI Boxes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6B6253]">
                  Saldo Awal
                </p>
                <p className="mt-1 text-sm sm:text-base font-extrabold text-[#141923] tabular-nums break-words">
                  {formatRupiah(period.openingBalance)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6B6253]">
                  Dana Diterima
                </p>
                <p className="mt-1 text-sm sm:text-base font-extrabold text-[#141923] tabular-nums break-words">
                  {formatRupiah(period.totalReceived)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[10px] font-bold uppercase text-[#0D6E52]">
                  Realisasi ({absorptionPct}%)
                </p>
                <p className="mt-1 text-sm sm:text-base font-extrabold text-[#0A5740] tabular-nums break-words">
                  {formatRupiah(period.totalSpent)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6B6253]">
                  Sisa Saldo Akhir
                </p>
                <p className="mt-1 text-sm sm:text-base font-extrabold text-[#141923] tabular-nums break-words">
                  {formatRupiah(period.endingBalance)}
                </p>
              </div>
            </div>

            {period.notes && (
              <p className="rounded-xl border border-[#EFE6D5] bg-[#FFFDF9] p-3.5 text-xs sm:text-sm text-[#4A4337]">
                <strong>Catatan:</strong> {period.notes}
              </p>
            )}

            {/* Monthly Summary Table if BKU multi-month */}
            {period.monthlyBreakdown.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#141923]">
                  Rekapitulasi Realisasi per Bulan ({period.monthlyBreakdown.length} Bulan)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {period.monthlyBreakdown.map((m) => (
                    <div
                      key={m.month}
                      className="rounded-lg border border-[#EAE0CE] bg-[#FAF6EE]/60 p-2.5 text-xs"
                    >
                      <p className="font-bold text-[#141923]">{m.monthName}</p>
                      <p className="font-mono font-bold text-[#0D6E52] tabular-nums mt-0.5">
                        {formatRupiah(m.realizedAmount)}
                      </p>
                      <p className="text-[10px] text-[#6B6253]">
                        {m.itemCount} transaksi
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Itemized Transactions */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#141923]">
                Rincian Transaksi Belanja ({period.expenses.length} Pos)
              </h3>

              {/* Mobile card layout for paper preview */}
              <div className="sm:hidden divide-y divide-[#EFE6D5] rounded-xl border border-[#E5DAC5] overflow-hidden">
                {period.expenses.map((item, idx) => (
                  <div key={item.id} className="p-3 bg-white space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#6B6253] font-mono">
                      <span>
                        #{idx + 1} • {item.transactionDate || "-"} •{" "}
                        {item.accountCode}
                      </span>
                      <span className="font-sans font-semibold text-[#0D6E52]">
                        {FUND_SOURCE_LABELS[item.fundSource]}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#141923]">
                      {item.description}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-[#8A6820] truncate">
                        {item.componentCategory}
                      </span>
                      <span className="text-xs font-mono font-bold text-[#141923] shrink-0 tabular-nums">
                        {formatRupiah(item.realizedAmount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet/Desktop Table inside A4 Preview */}
              <div className="hidden sm:block overflow-x-auto rounded-xl border border-[#E5DAC5]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#141923] text-[#F4E6C3] uppercase text-[11px]">
                    <tr>
                      <th className="px-3 py-2.5">Tgl / Bukti</th>
                      <th className="px-3 py-2.5">Uraian Belanja</th>
                      <th className="px-3 py-2.5">Komponen BOSP</th>
                      <th className="px-3 py-2.5 text-right">Realisasi (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D5]">
                    {period.expenses.map((item) => (
                      <tr key={item.id} className="even:bg-[#FAF6EE]/50">
                        <td className="px-3 py-2 font-mono text-[11px] text-[#5C5446] whitespace-nowrap align-top">
                          <div>{item.accountCode}</div>
                          {item.transactionDate && (
                            <div className="text-[10px] text-[#8E8677]">
                              {item.transactionDate}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[#141923] align-top">
                          {item.description}
                        </td>
                        <td className="px-3 py-2 text-[#5C5446] align-top">
                          {item.componentCategory}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-[#141923] whitespace-nowrap align-top tabular-nums">
                          {formatRupiah(item.realizedAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#FAF2E3] border-t-2 border-[#D9C7A3] font-bold">
                    <tr>
                      <td colSpan={3} className="px-3 py-2.5 text-[#141923]">
                        Total Realisasi Belanja ({period.expenses.length} transaksi)
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[#0D6E52] tabular-nums whitespace-nowrap">
                        {formatRupiah(period.totalSpent)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Official Signature Block */}
            <div className="grid grid-cols-2 gap-6 border-t border-[#EFE6D5] pt-6 text-center text-xs sm:text-sm">
              <div className="space-y-12">
                <div>
                  <p className="text-[#6B6253]">Mengetahui,</p>
                  <p className="font-bold text-[#141923]">Kepala Sekolah</p>
                </div>
                <p className="font-bold text-[#141923] underline decoration-[#C9A24D]">
                  {school.headmaster}
                </p>
              </div>
              <div className="space-y-12">
                <div>
                  <p className="text-[#6B6253]">Disusun Oleh,</p>
                  <p className="font-bold text-[#141923]">Bendahara BOSP</p>
                </div>
                <p className="font-bold text-[#141923] underline decoration-[#C9A24D]">
                  {school.treasurer}
                </p>
              </div>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
