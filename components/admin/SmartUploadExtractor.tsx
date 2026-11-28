"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  BOSP_COMPONENTS,
  formatRupiah,
  formatRupiahCompact,
  getMonthNameId,
  MONTH_NAMES_ID,
} from "@/lib/bosp-constants";
import type { ExtractedBospData } from "@/lib/ai-extractor";
import type { BkuMonthlySummary, BkuSchoolMetadata } from "@/lib/bku-bos-k3-parser";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface SmartUploadExtractorProps {
  onSaved: () => void;
}

interface EditableExpense {
  componentCategory: string;
  accountCode: string;
  description: string;
  transactionDate: string;
  month: number | null;
  fundSource: "BOSP_REGULER" | "BOSP_KINERJA";
  plannedAmount: number;
  realizedAmount: number;
}

export function SmartUploadExtractor({ onSaved }: SmartUploadExtractorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [extractionInfo, setExtractionInfo] = useState<{
    mode: ExtractedBospData["extractionMode"];
    formatDetected?: "BKU_BOS_K3" | "ARKAS_GENERIC";
    warning?: string;
    fileName: string;
    docUrl: string;
    docName: string;
    docMimeType: string;
    storageProvider?: string;
    storageWarning?: string;
    monthlySummaries?: BkuMonthlySummary[];
    schoolMetadata?: BkuSchoolMetadata;
  } | null>(null);

  // Editable review state (Human-in-the-Loop)
  const [hasDraft, setHasDraft] = useState(false);
  const [fiscalYear, setFiscalYear] = useState<number>(new Date().getFullYear());
  const [stage, setStage] = useState<"TAHAP_1" | "TAHAP_2" | "TAHUNAN">("TAHAP_1");
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [regularReceived, setRegularReceived] = useState<number>(0);
  const [performanceReceived, setPerformanceReceived] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");
  const [expenses, setExpenses] = useState<EditableExpense[]>([]);
  const [monthFilter, setMonthFilter] = useState<number | "ALL">("ALL");
  const [syncSchoolFromBku, setSyncSchoolFromBku] = useState<boolean>(false);

  const totalReceived = regularReceived + performanceReceived;
  const totalSpent = expenses.reduce(
    (sum, item) => sum + (Number(item.realizedAmount) || 0),
    0
  );
  const endingBalance = openingBalance + totalReceived - totalSpent;

  const visibleExpenses = useMemo(() => {
    return expenses
      .map((row, originalIndex) => ({ row, originalIndex }))
      .filter(({ row }) =>
        monthFilter === "ALL" ? true : row.month === monthFilter
      );
  }, [expenses, monthFilter]);

  const processFile = async (file: File) => {
    setError(null);
    setStatusMsg(null);
    setExtracting(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/extract", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Gagal mengekstrak dokumen.");
        setExtracting(false);
        return;
      }

      const ext = data.extracted as ExtractedBospData;
      setFiscalYear(ext.fiscalYear);
      setStage(ext.stage);
      setOpeningBalance(ext.openingBalance);
      setRegularReceived(ext.regularReceived);
      setPerformanceReceived(ext.performanceReceived);
      setNotes(ext.notes || "");
      setMonthFilter("ALL");
      setSyncSchoolFromBku(Boolean(ext.schoolMetadata?.headmaster));
      setExpenses(
        ext.expenses.length > 0
          ? ext.expenses.map((item) => ({
              componentCategory: item.componentCategory,
              accountCode: item.accountCode,
              description: item.description,
              transactionDate: item.transactionDate || "",
              month: item.month ?? null,
              fundSource: item.fundSource,
              plannedAmount: item.plannedAmount,
              realizedAmount: item.realizedAmount,
            }))
          : [
              {
                componentCategory: BOSP_COMPONENTS[0],
                accountCode: "0001/BOS-R/I/2026",
                description: "",
                transactionDate: "",
                month: 1,
                fundSource: "BOSP_REGULER",
                plannedAmount: 0,
                realizedAmount: 0,
              },
            ]
      );

      setExtractionInfo({
        mode: ext.extractionMode,
        formatDetected: ext.formatDetected,
        warning: ext.warning,
        fileName: file.name,
        docUrl: data.document?.url || "",
        docName: data.document?.name || file.name,
        docMimeType: data.document?.mimeType || file.type,
        storageProvider: data.document?.storageProvider,
        storageWarning: data.document?.storageWarning,
        monthlySummaries: ext.monthlySummaries,
        schoolMetadata: ext.schoolMetadata,
      });
      setHasDraft(true);
    } catch {
      setError("Terjadi kesalahan jaringan saat memproses dokumen.");
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const updateExpense = (
    originalIndex: number,
    patch: Partial<EditableExpense>
  ) => {
    setExpenses((prev) =>
      prev.map((row, i) => (i === originalIndex ? { ...row, ...patch } : row))
    );
  };

  const addExpenseRow = () => {
    setExpenses((prev) => [
      ...prev,
      {
        componentCategory: BOSP_COMPONENTS[4],
        accountCode: "0001/BOS-R/SDN7PDN/I/2026",
        description: "Belanja Operasional Baru",
        transactionDate: "",
        month: monthFilter === "ALL" ? 1 : monthFilter,
        fundSource: "BOSP_REGULER",
        plannedAmount: 0,
        realizedAmount: 0,
      },
    ]);
  };

  const removeExpenseRow = (originalIndex: number) => {
    setExpenses((prev) => prev.filter((_, i) => i !== originalIndex));
  };

  const savePeriod = async (status: "DRAFT" | "PUBLISHED") => {
    setError(null);
    setStatusMsg(null);
    const validExpenses = expenses.filter(
      (e) => e.description.trim().length > 0
    );
    if (validExpenses.length === 0) {
      setError("Minimal 1 baris rincian belanja harus diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fiscalYear,
          stage,
          openingBalance,
          regularReceived,
          performanceReceived,
          totalReceived,
          totalSpent,
          endingBalance,
          documentUrl: extractionInfo?.docUrl || null,
          documentName: extractionInfo?.docName || null,
          documentMimeType: extractionInfo?.docMimeType || null,
          status,
          notes,
          syncSchoolProfile:
            syncSchoolFromBku && extractionInfo?.schoolMetadata
              ? extractionInfo.schoolMetadata
              : null,
          expenses: validExpenses.map((e) => ({
            ...e,
            transactionDate: e.transactionDate || null,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Gagal menyimpan laporan anggaran.");
      } else {
        setStatusMsg(
          status === "PUBLISHED"
            ? `Berhasil dipublikasikan! Laporan Tahun ${fiscalYear} (${stage}) dengan ${validExpenses.length} transaksi kini tampil di Portal Umum.`
            : `Tersimpan sebagai Draft! Anda dapat meninjau atau mempublikasikannya nanti di tab Manajemen Publikasi.`
        );
        setHasDraft(false);
        setExtractionInfo(null);
        onSaved();
      }
    } catch {
      setError("Gagal menghubungi server saat menyimpan laporan.");
    } finally {
      setSaving(false);
    }
  };

  const modeBadgeLabel = (mode: ExtractedBospData["extractionMode"]) => {
    switch (mode) {
      case "ai-gemini-bku":
        return "BKU BOS-K3 + Gemini AI";
      case "ai-openai-bku":
        return "BKU BOS-K3 + OpenAI";
      case "bku-bos-k3":
        return "Parser BKU BOS-K3";
      case "ai-gemini":
        return "Diekstrak via Gemini AI";
      case "ai-openai":
        return "Diekstrak via OpenAI";
      default:
        return "Parser Heuristik Lokal";
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone Card */}
      <Card>
        <CardHeader className="border-b border-[#EFE6D5] pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#B8862D]" />
                AI Smart Upload &amp; Extractor (BKU ARKAS BOS-K3 / BOSP)
              </CardTitle>
              <CardDescription>
                Unggah file Excel BKU ARKAS multi-sheet bulanan (Format BOS-K3), Rekap RKAS (.xlsx/.xls), atau PDF (.pdf). Sistem otomatis membaca tiap sheet bulan, menghitung saldo tepat, dan memetakan ke 12 Komponen Standar BOSP.
              </CardDescription>
            </div>
            <a href="/api/admin/sample-excel" download className="shrink-0">
              <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto">
                <Download className="h-3.5 w-3.5" />
                Unduh Template BKU ARKAS (BOS-K3)
              </Button>
            </a>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {statusMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <p>{statusMsg}</p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !extracting && fileInputRef.current?.click()}
            className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 sm:p-10 text-center transition-all cursor-pointer ${
              dragging
                ? "border-[#B8862D] bg-[#FAF1DE]"
                : "border-[#D9CBB2] bg-[#FAF6EE]/70 hover:border-[#B8862D] hover:bg-[#FAF5EB]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            {extracting ? (
              <div className="space-y-3">
                <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#B8862D]" />
                <div>
                  <p className="font-bold text-[#141923]">
                    Sedang Membaca Tiap Sheet BKU &amp; Memetakan dengan AI...
                  </p>
                  <p className="text-xs text-[#6B6253] mt-1">
                    Mengidentifikasi saldo awal, pencairan SP2D, transaksi per bulan, serta 12 Komponen Standar BOSP.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-xs border border-[#E5DAC5] text-[#141923]">
                  <UploadCloud className="h-7 w-7 text-[#B8862D]" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-bold text-[#141923]">
                    Klik untuk memilih file atau seret dokumen BKU ke area ini
                  </p>
                  <p className="text-xs text-[#6B6253] mt-1">
                    Mendukung <strong>BKU ARKAS Format BOS-K3 (multi-sheet tiap bulan)</strong>, Rekap RKAS{" "}
                    <span className="font-semibold text-[#141923]">.xlsx / .xls / .csv</span>, maupun{" "}
                    <span className="font-semibold text-[#141923]">.pdf</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs text-[#6B6253]">
                  <span className="inline-flex items-center gap-1">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0D6E52]" />
                    BKU BOS-K3 Multi-Sheet
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3.5 w-3.5 text-[#B8862D]" />
                    PDF BOSP Salur
                  </span>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Human-in-the-Loop Verification & Preview */}
      {hasDraft && (
        <Card className="border-[#D9C7A3] ring-1 ring-[#C9A24D]/25">
          <CardHeader className="border-b border-[#EFE6D5] bg-[#FAF4E8]/80 pb-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Mode Review &amp; Verifikasi (Human-in-the-Loop)</CardTitle>
                  {extractionInfo && (
                    <>
                      <Badge
                        variant={
                          extractionInfo.mode === "heuristic-fallback"
                            ? "amber"
                            : "emerald"
                        }
                      >
                        {modeBadgeLabel(extractionInfo.mode)}
                      </Badge>
                      {extractionInfo.formatDetected === "BKU_BOS_K3" && (
                        <Badge variant="default">
                          Format BOS-K3 ({extractionInfo.monthlySummaries?.length ?? 1} Bulan)
                        </Badge>
                      )}
                      {extractionInfo.storageProvider &&
                        extractionInfo.storageProvider !== "none" && (
                          <Badge variant="navy">
                            {extractionInfo.storageProvider ===
                            "vercel-blob-private"
                              ? "Lampiran: Vercel Blob (Private Proxy)"
                              : extractionInfo.storageProvider ===
                                "vercel-blob-public"
                              ? "Lampiran: Vercel Blob"
                              : "Lampiran: Neon Database"}
                          </Badge>
                        )}
                    </>
                  )}
                </div>
                <CardDescription>
                  Periksa atau koreksi angka dan pemetaan komponen sebelum mempublikasikan laporan ke Portal Umum.
                </CardDescription>
              </div>
            </div>

            {(extractionInfo?.warning || extractionInfo?.storageWarning) && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                {extractionInfo.warning && <p>• {extractionInfo.warning}</p>}
                {extractionInfo.storageWarning && (
                  <p>• {extractionInfo.storageWarning}</p>
                )}
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-5 space-y-6">
            {/* Monthly Sheet Breakdown Pills (for BKU BOS-K3 multi-sheet) */}
            {extractionInfo?.monthlySummaries &&
              extractionInfo.monthlySummaries.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5A5347] flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#B8862D]" />
                    Ringkasan Sheet Bulanan Terdeteksi ({extractionInfo.monthlySummaries.length} Bulan)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setMonthFilter("ALL")}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                        monthFilter === "ALL"
                          ? "border-[#141923] bg-[#141923] text-[#F4E6C3]"
                          : "border-[#E5DAC5] bg-white text-[#4A4337] hover:bg-[#FAF5EB]"
                      }`}
                    >
                      Semua Bulan ({expenses.length} trx)
                    </button>
                    {extractionInfo.monthlySummaries.map((ms) => {
                      const active = monthFilter === ms.month;
                      return (
                        <button
                          key={`${ms.sheetName}-${ms.month}`}
                          type="button"
                          onClick={() => setMonthFilter(ms.month)}
                          className={`rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                            active
                              ? "border-[#B8862D] bg-[#FAF1DE] text-[#141923] ring-1 ring-[#C9A24D]"
                              : "border-[#E5DAC5] bg-white text-[#4A4337] hover:bg-[#FAF5EB]"
                          }`}
                        >
                          <div className="font-bold">{ms.monthName}</div>
                          <div className="text-[11px] text-[#6B6253] tabular-nums">
                            {ms.transactionCount} trx • {formatRupiahCompact(ms.totalSpent)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Optional School Profile Sync from BKU Header */}
            {extractionInfo?.schoolMetadata &&
              (extractionInfo.schoolMetadata.headmaster ||
                extractionInfo.schoolMetadata.address) && (
                <label className="flex items-start gap-3 rounded-xl border border-[#E5D7BC] bg-[#FAF6EE] p-3.5 text-xs text-[#3C3528] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncSchoolFromBku}
                    onChange={(e) => setSyncSchoolFromBku(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#B8862D]"
                  />
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#141923]">
                      Sekalian perbarui Profil Sekolah dari header &amp; tanda tangan BKU
                    </p>
                    <p className="text-[#5C5446]">
                      {[
                        extractionInfo.schoolMetadata.name,
                        extractionInfo.schoolMetadata.address,
                        extractionInfo.schoolMetadata.headmaster
                          ? `Kepsek: ${extractionInfo.schoolMetadata.headmaster}`
                          : null,
                        extractionInfo.schoolMetadata.treasurer
                          ? `Bendahara: ${extractionInfo.schoolMetadata.treasurer}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  </div>
                </label>
              )}

            {/* Metadata & Summary Form */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Tahun Anggaran</Label>
                <Input
                  type="number"
                  value={fiscalYear}
                  onChange={(e) => setFiscalYear(Number(e.target.value) || 2026)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Periode Tahap</Label>
                <Select
                  value={stage}
                  onChange={(e) =>
                    setStage(
                      e.target.value as "TAHAP_1" | "TAHAP_2" | "TAHUNAN"
                    )
                  }
                >
                  <option value="TAHAP_1">Tahap 1 (Jan–Jun)</option>
                  <option value="TAHAP_2">Tahap 2 (Jul–Des)</option>
                  <option value="TAHUNAN">Tahunan (Rekap 1 Tahun)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Saldo Awal / Sisa Lalu (Rp)</Label>
                <Input
                  type="number"
                  value={openingBalance}
                  onChange={(e) =>
                    setOpeningBalance(Number(e.target.value) || 0)
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Penerimaan BOSP Reguler (Rp)</Label>
                <Input
                  type="number"
                  value={regularReceived}
                  onChange={(e) =>
                    setRegularReceived(Number(e.target.value) || 0)
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Penerimaan BOSP Kinerja (Rp)</Label>
                <Input
                  type="number"
                  value={performanceReceived}
                  onChange={(e) =>
                    setPerformanceReceived(Number(e.target.value) || 0)
                  }
                />
              </div>

              <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
                <p className="text-[11px] font-semibold uppercase text-[#6B6253]">
                  Total Dana Diterima
                </p>
                <p className="text-base font-extrabold text-[#141923] tabular-nums mt-0.5">
                  {formatRupiah(totalReceived)}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold uppercase text-[#0D6E52]">
                  Total Realisasi Belanja
                </p>
                <p className="text-base font-extrabold text-[#0A5740] tabular-nums mt-0.5">
                  {formatRupiah(totalSpent)}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
                <p className="text-[11px] font-semibold uppercase text-[#6B6253]">
                  Sisa Saldo Akhir (Saldo BKU)
                </p>
                <p className="text-base font-extrabold text-[#141923] tabular-nums mt-0.5">
                  {formatRupiah(endingBalance)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Catatan Pengantar Laporan (Opsional)</Label>
              <Textarea
                className="min-h-[66px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan tambahan untuk masyarakat terkait realisasi periode ini..."
              />
            </div>

            {/* Editable Expenses Table */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#141923]">
                  Rincian Pos Belanja (Menampilkan {visibleExpenses.length} dari{" "}
                  {expenses.length} transaksi
                  {monthFilter !== "ALL"
                    ? ` — Bulan ${getMonthNameId(monthFilter)}`
                    : ""}
                  )
                </h4>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addExpenseRow}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Baris
                </Button>
              </div>

              <div className="overflow-x-auto max-h-[520px] overflow-y-auto rounded-xl border border-[#E5DAC5]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#F6EFE2] border-b border-[#E5DAC5] text-[#4E4639] uppercase">
                    <tr>
                      <th className="px-2.5 py-2.5 min-w-[100px]">Tanggal</th>
                      <th className="px-2.5 py-2.5 min-w-[95px]">Bulan</th>
                      <th className="px-2.5 py-2.5 min-w-[165px]">No. Bukti / Kode</th>
                      <th className="px-2.5 py-2.5 min-w-[200px]">Komponen BOSP</th>
                      <th className="px-2.5 py-2.5 min-w-[240px]">Uraian Kegiatan</th>
                      <th className="px-2.5 py-2.5 min-w-[125px]">Sumber</th>
                      <th className="px-2.5 py-2.5 min-w-[125px]">Realisasi (Rp)</th>
                      <th className="px-2.5 py-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D5] bg-white">
                    {visibleExpenses.map(({ row, originalIndex }) => (
                      <tr key={originalIndex}>
                        <td className="p-2">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={row.transactionDate}
                            placeholder="DD/MM/YYYY"
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                transactionDate: e.target.value,
                              })
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Select
                            className="h-8 text-xs"
                            value={row.month ?? ""}
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                month: e.target.value
                                  ? Number(e.target.value)
                                  : null,
                              })
                            }
                          >
                            <option value="">-</option>
                            {MONTH_NAMES_ID.slice(1).map((name, i) => (
                              <option key={name} value={i + 1}>
                                {name}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="p-2">
                          <Input
                            className="h-8 text-xs font-mono"
                            value={row.accountCode}
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                accountCode: e.target.value,
                              })
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Select
                            className="h-8 text-xs"
                            value={row.componentCategory}
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                componentCategory: e.target.value,
                              })
                            }
                          >
                            {BOSP_COMPONENTS.map((comp) => (
                              <option key={comp} value={comp}>
                                {comp}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="p-2">
                          <Input
                            className="h-8 text-xs"
                            value={row.description}
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                description: e.target.value,
                              })
                            }
                          />
                        </td>
                        <td className="p-2">
                          <Select
                            className="h-8 text-xs"
                            value={row.fundSource}
                            onChange={(e) =>
                              updateExpense(originalIndex, {
                                fundSource: e.target.value as
                                  | "BOSP_REGULER"
                                  | "BOSP_KINERJA",
                              })
                            }
                          >
                            <option value="BOSP_REGULER">BOSP Reguler</option>
                            <option value="BOSP_KINERJA">BOSP Kinerja</option>
                          </Select>
                        </td>
                        <td className="p-2">
                          <Input
                            type="number"
                            className="h-8 text-xs font-mono text-right"
                            value={row.realizedAmount}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              updateExpense(originalIndex, {
                                realizedAmount: val,
                                plannedAmount:
                                  row.plannedAmount === row.realizedAmount ||
                                  row.plannedAmount === 0
                                    ? val
                                    : row.plannedAmount,
                              });
                            }}
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeExpenseRow(originalIndex)}
                            className="rounded-md p-1 text-[#8E8677] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Hapus baris"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 border-t border-[#EFE6D5] pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => void savePeriod("DRAFT")}
              >
                Simpan sebagai Draft
              </Button>
              <Button
                type="button"
                variant="emerald"
                size="lg"
                disabled={saving}
                onClick={() => void savePeriod("PUBLISHED")}
              >
                <Send className="h-4 w-4" />
                {saving
                  ? "Menyimpan..."
                  : "Approve & Publish ke Portal Umum"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
