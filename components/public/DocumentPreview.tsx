"use client";

import { Download, ExternalLink, FileSpreadsheet, FileText } from "lucide-react";
import { BUDGET_STAGE_LABELS } from "@/lib/bosp-constants";
import type { SerializedBudgetPeriod } from "@/lib/bosp-queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function DocumentPreview({ period }: { period: SerializedBudgetPeriod }) {
  const isExcel =
    period.documentName?.toLowerCase().endsWith(".xlsx") ||
    period.documentName?.toLowerCase().endsWith(".xls") ||
    period.documentMimeType?.includes("spreadsheet");

  const embedPdfUrl = `/api/documents/${period.id}?pdf=1#toolbar=0&navpanes=0&view=FitH`;
  const previewTabUrl = `/preview/${period.id}`;
  const downloadOriginalUrl = `/api/documents/${period.id}?download=1`;
  const downloadPdfUrl = `/api/documents/${period.id}?pdf=1&download=1`;

  return (
    <Card className="no-print">
      <CardHeader className="border-b border-[#EFE6D5] p-4 sm:p-6 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base sm:text-lg">
                Pratinjau &amp; Unduh Dokumen Resmi (ARKAS / BOSP Salur)
              </CardTitle>
              <Badge variant="navy">
                {isExcel ? (
                  <>
                    <FileSpreadsheet className="h-3 w-3" /> Lampiran Excel + Rekap PDF
                  </>
                ) : (
                  <>
                    <FileText className="h-3 w-3" /> Dokumen PDF Resmi
                  </>
                )}
              </Badge>
            </div>
            <CardDescription className="text-xs sm:text-sm break-words">
              Dokumen laporan resmi {BUDGET_STAGE_LABELS[period.stage]} Tahun Anggaran {period.fiscalYear}
              {period.documentName ? ` (${period.documentName})` : ""}.
            </CardDescription>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            <a
              href={previewTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full lg:w-auto"
            >
              <Button type="button" variant="outline" size="sm" className="w-full lg:w-auto h-10 lg:h-8">
                <ExternalLink className="h-3.5 w-3.5" />
                Pratinjau Tab Baru
              </Button>
            </a>
            <a href={downloadOriginalUrl} download className="w-full lg:w-auto">
              <Button type="button" variant="emerald" size="sm" className="w-full lg:w-auto h-10 lg:h-8">
                <Download className="h-3.5 w-3.5" />
                Unduh {isExcel ? "Excel Asli" : "Dokumen PDF"}
              </Button>
            </a>
            {isExcel && (
              <a href={downloadPdfUrl} download className="w-full lg:w-auto">
                <Button type="button" variant="default" size="sm" className="w-full lg:w-auto h-10 lg:h-8">
                  <Download className="h-3.5 w-3.5" />
                  Unduh Rekap PDF
                </Button>
              </a>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 pt-5">
        {/* Mobile-friendly Preview Prompt (< md) because mobile browsers often block PDF iframes */}
        <div className="md:hidden rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-5 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C9A24D]/40 bg-[#141923] text-[#E6C67A]">
            <FileText className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#141923]">
              Pratinjau Dokumen Resmi Siap Dibuka
            </p>
            <p className="text-xs text-[#5A5347] leading-relaxed">
              Ketuk tombol di bawah untuk melihat pratinjau laporan format A4 yang nyaman dibaca di layar HP tanpa mengunduh file.
            </p>
          </div>
          <a
            href={previewTabUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <Button type="button" variant="gold" className="w-full h-11 font-bold">
              <ExternalLink className="h-4 w-4" />
              Buka Pratinjau PDF (Tab Baru)
            </Button>
          </a>
        </div>

        {/* Desktop & Tablet Embedded PDF Preview (md+) */}
        <div className="hidden md:block overflow-hidden rounded-xl border border-[#E5DAC5] bg-[#F5EFE3]">
          <iframe
            title={`Pratinjau Dokumen BOSP ${period.fiscalYear} ${period.stage}`}
            src={embedPdfUrl}
            className="h-[440px] lg:h-[520px] w-full bg-white"
          />
        </div>
      </CardContent>
    </Card>
  );
}
