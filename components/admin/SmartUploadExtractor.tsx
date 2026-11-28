"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { BOSP_COMPONENTS } from "@/lib/bosp-constants";
import type { ExtractedBospData } from "@/lib/ai-extractor";
import type { BkuSchoolMetadata } from "@/lib/bku-bos-k3-parser";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  BudgetPeriodEditor,
  type BudgetPeriodEditorInitialValues,
  type BudgetPeriodEditorSavePayload,
  type EditorBadge,
} from "./BudgetPeriodEditor";

interface SmartUploadExtractorProps {
  onSaved: () => void;
}

interface ExtractionSession {
  draftKey: number;
  mode: ExtractedBospData["extractionMode"];
  formatDetected?: "BKU_BOS_K3" | "ARKAS_GENERIC";
  warning?: string;
  fileName: string;
  docUrl: string;
  docName: string;
  docMimeType: string;
  storageProvider?: string;
  storageWarning?: string;
  schoolMetadata?: BkuSchoolMetadata;
  initialValues: BudgetPeriodEditorInitialValues;
}

export function SmartUploadExtractor({ onSaved }: SmartUploadExtractorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [session, setSession] = useState<ExtractionSession | null>(null);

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

      setSession({
        draftKey: Date.now(),
        mode: ext.extractionMode,
        formatDetected: ext.formatDetected,
        warning: ext.warning,
        fileName: file.name,
        docUrl: data.document?.url || "",
        docName: data.document?.name || file.name,
        docMimeType: data.document?.mimeType || file.type,
        storageProvider: data.document?.storageProvider,
        storageWarning: data.document?.storageWarning,
        schoolMetadata: ext.schoolMetadata,
        initialValues: {
          fiscalYear: ext.fiscalYear,
          stage: ext.stage,
          openingBalance: ext.openingBalance,
          regularReceived: ext.regularReceived,
          performanceReceived: ext.performanceReceived,
          notes: ext.notes || "",
          expenses:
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
                ],
        },
      });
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

  const handleSaveExtracted = async (
    payload: BudgetPeriodEditorSavePayload,
    targetStatus?: "DRAFT" | "PUBLISHED"
  ) => {
    if (!session) return;
    const status = targetStatus || "PUBLISHED";
    setError(null);
    setStatusMsg(null);
    setSaving(true);

    try {
      const res = await fetch("/api/admin/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fiscalYear: payload.fiscalYear,
          stage: payload.stage,
          openingBalance: payload.openingBalance,
          regularReceived: payload.regularReceived,
          performanceReceived: payload.performanceReceived,
          totalReceived: payload.totalReceived,
          totalSpent: payload.totalSpent,
          endingBalance: payload.endingBalance,
          documentUrl: session.docUrl || null,
          documentName: session.docName || null,
          documentMimeType: session.docMimeType || null,
          status,
          notes: payload.notes,
          syncSchoolProfile: payload.syncSchoolProfile || null,
          expenses: payload.expenses,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Gagal menyimpan laporan anggaran.");
      } else {
        setStatusMsg(
          status === "PUBLISHED"
            ? `Berhasil dipublikasikan! Laporan Tahun ${payload.fiscalYear} (${payload.stage}) dengan ${payload.expenses.length} transaksi kini tampil di Portal Umum.`
            : `Tersimpan sebagai Draft! Anda dapat meninjau, mengedit, atau mempublikasikannya nanti di tab Manajemen Publikasi.`
        );
        setSession(null);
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

  const editorBadges: EditorBadge[] = session
    ? [
        {
          label: modeBadgeLabel(session.mode),
          variant:
            session.mode === "heuristic-fallback" ? "amber" : "emerald",
        },
        ...(session.storageProvider && session.storageProvider !== "none"
          ? [
              {
                label:
                  session.storageProvider === "vercel-blob-private"
                    ? "Lampiran: Vercel Blob (Private Proxy)"
                    : session.storageProvider === "vercel-blob-public"
                    ? "Lampiran: Vercel Blob"
                    : "Lampiran: Neon Database",
                variant: "navy" as const,
              },
            ]
          : []),
      ]
    : [];

  const editorWarnings = [
    ...(session?.warning ? [session.warning] : []),
    ...(session?.storageWarning ? [session.storageWarning] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Upload Dropzone Card */}
      <Card className="border-[#E5DAC5]">
        <CardHeader className="border-b border-[#EFE6D5] p-4 sm:p-6 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Sparkles className="h-5 w-5 text-[#B8862D] shrink-0" />
                AI Smart Upload &amp; Extractor (BKU ARKAS BOS-K3 / BOSP)
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm mt-1">
                Unggah file Excel BKU ARKAS multi-sheet bulanan (Format BOS-K3),
                Rekap RKAS (.xlsx/.xls), atau PDF (.pdf). Sistem otomatis membaca
                tiap sheet bulan, menghitung saldo tepat, dan memetakan ke 12
                Komponen Standar BOSP.
              </CardDescription>
            </div>
            <a
              href="/api/admin/sample-excel"
              download
              className="w-full sm:w-auto shrink-0"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto h-9 sm:h-8"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Template BKU ARKAS (BOS-K3)
              </Button>
            </a>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 pt-5 space-y-4">
          {statusMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs sm:text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <p>{statusMsg}</p>
            </div>
          )}

          {error && !session && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-700">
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
            className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 sm:p-10 text-center transition-all cursor-pointer ${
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
                  <p className="font-bold text-[#141923] text-sm sm:text-base">
                    Sedang Membaca Tiap Sheet BKU &amp; Memetakan dengan AI...
                  </p>
                  <p className="text-xs text-[#6B6253] mt-1">
                    Mengidentifikasi saldo awal, pencairan SP2D, transaksi per
                    bulan, serta 12 Komponen Standar BOSP.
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
                    Mendukung{" "}
                    <strong>
                      BKU ARKAS Format BOS-K3 (multi-sheet tiap bulan)
                    </strong>
                    , Rekap RKAS{" "}
                    <span className="font-semibold text-[#141923]">
                      .xlsx / .xls / .csv
                    </span>
                    , maupun{" "}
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

      {/* Human-in-the-Loop Verification & Preview using shared BudgetPeriodEditor */}
      {session && (
        <BudgetPeriodEditor
          key={session.draftKey}
          mode="create"
          title="Mode Review & Verifikasi (Human-in-the-Loop)"
          description="Periksa atau koreksi angka dan pemetaan komponen sebelum menyimpan sebagai Draft atau mempublikasikan laporan ke Portal Umum."
          badges={editorBadges}
          warnings={editorWarnings}
          initialValues={session.initialValues}
          schoolMetadata={session.schoolMetadata}
          saving={saving}
          error={error}
          onSave={handleSaveExtracted}
        />
      )}
    </div>
  );
}
