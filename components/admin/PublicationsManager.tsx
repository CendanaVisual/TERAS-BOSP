"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  Eye,
  FileCheck2,
  FileUp,
  Globe,
  Lock,
  Pencil,
  Trash2,
} from "lucide-react";
import { BUDGET_STAGE_LABELS, formatRupiah } from "@/lib/bosp-constants";
import type { SerializedBudgetPeriod } from "@/lib/bosp-queries";
import { formatDateId } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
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
  type BudgetPeriodEditorSavePayload,
} from "./BudgetPeriodEditor";

interface PublicationsManagerProps {
  periods: SerializedBudgetPeriod[];
  onRefresh: () => void;
}

export function PublicationsManager({
  periods,
  onRefresh,
}: PublicationsManagerProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const targetPeriodIdRef = useRef<string | null>(null);
  const editorSectionRef = useRef<HTMLDivElement>(null);

  const editingPeriod =
    periods.find((p) => p.id === editingPeriodId) ?? null;

  const openEditor = (period: SerializedBudgetPeriod) => {
    setEditError(null);
    setError(null);
    setMessage(null);
    if (editingPeriodId === period.id) {
      setEditingPeriodId(null);
      return;
    }
    setEditingPeriodId(period.id);
    requestAnimationFrame(() => {
      setTimeout(() => {
        editorSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 40);
    });
  };

  const handleSaveEdit = async (
    payload: BudgetPeriodEditorSavePayload,
    targetStatus?: "DRAFT" | "PUBLISHED"
  ) => {
    if (!editingPeriod) return;
    setSavingEdit(true);
    setEditError(null);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/periods/${editingPeriod.id}`, {
        method: "PATCH",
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
          notes: payload.notes,
          expenses: payload.expenses,
          ...(targetStatus ? { status: targetStatus } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setEditError(data.error || "Gagal menyimpan perubahan data laporan.");
      } else {
        setMessage(
          targetStatus === "PUBLISHED"
            ? `Perubahan laporan Tahun ${payload.fiscalYear} (${BUDGET_STAGE_LABELS[payload.stage]}) dengan ${payload.expenses.length} pos belanja berhasil disimpan dan dipublikasikan ke Portal Umum.`
            : `Perubahan laporan Tahun ${payload.fiscalYear} (${BUDGET_STAGE_LABELS[payload.stage]}) dengan ${payload.expenses.length} pos belanja berhasil disimpan ke database.`
        );
        setEditingPeriodId(null);
        onRefresh();
      }
    } catch {
      setEditError("Gagal menghubungi server saat menyimpan perubahan.");
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleStatus = async (period: SerializedBudgetPeriod) => {
    setBusyId(period.id);
    setError(null);
    setMessage(null);
    const nextStatus = period.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";

    try {
      const res = await fetch(`/api/admin/periods/${period.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Gagal mengubah status publikasi.");
      } else {
        setMessage(
          `Status laporan ${period.fiscalYear} (${BUDGET_STAGE_LABELS[period.stage]}) diubah menjadi ${
            nextStatus === "PUBLISHED" ? "Published" : "Draft"
          }.`
        );
        onRefresh();
      }
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setBusyId(null);
    }
  };

  const triggerReplaceFile = (periodId: string) => {
    targetPeriodIdRef.current = periodId;
    fileInputRef.current?.click();
  };

  const handleReplaceFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    const id = targetPeriodIdRef.current;
    e.target.value = "";
    if (!file || !id) return;

    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/admin/periods/${id}`, {
        method: "PATCH",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Gagal mengganti file lampiran.");
      } else {
        setMessage(
          `Lampiran resmi berhasil diganti menjadi "${file.name}".${
            data.warning ? ` (${data.warning})` : ""
          }`
        );
        onRefresh();
      }
    } catch {
      setError("Gagal mengunggah file lampiran baru.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (period: SerializedBudgetPeriod) => {
    if (
      !window.confirm(
        `Hapus laporan Tahun ${period.fiscalYear} (${BUDGET_STAGE_LABELS[period.stage]}) beserta seluruh ${period.expenses.length} rincian belanjanya?`
      )
    ) {
      return;
    }

    setBusyId(period.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/periods/${period.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Gagal menghapus laporan.");
      } else {
        if (editingPeriodId === period.id) {
          setEditingPeriodId(null);
        }
        setMessage("Laporan berhasil dihapus.");
        onRefresh();
      }
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-[#E5DAC5]">
        <CardHeader className="border-b border-[#EFE6D5] p-4 sm:p-6 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileCheck2 className="h-5 w-5 text-[#B8862D] shrink-0" />
            Manajemen Publikasi &amp; Lampiran Resmi
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Kelola status tayang laporan (Draft / Published), pratinjau PDF resmi di tab baru, edit/audit rincian data tersimpan, ganti lampiran, atau hapus periode laporan.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 pt-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xlsx,.xls"
            onChange={handleReplaceFileChange}
            className="hidden"
          />

          {message && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-700">
              {error}
            </div>
          )}

          {periods.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#6B6253]">
              Belum ada laporan anggaran tersimpan. Gunakan menu AI Smart Upload untuk menambah laporan baru.
            </p>
          ) : (
            <div className="space-y-3">
              {periods.map((period) => {
                const isBusy = busyId === period.id;
                const isEditing = editingPeriodId === period.id;
                return (
                  <div
                    key={period.id}
                    className={`flex flex-col gap-4 rounded-xl border p-4 lg:flex-row lg:items-center lg:justify-between transition-all ${
                      isEditing
                        ? "border-[#B8862D] bg-[#FAF4E8]/80 ring-1 ring-[#C9A24D]/50"
                        : "border-[#E5DAC5] bg-[#FFFDF9] hover:bg-[#FAF6EE]/60"
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#141923] text-sm sm:text-base">
                          Tahun {period.fiscalYear} —{" "}
                          {BUDGET_STAGE_LABELS[period.stage]}
                        </span>
                        <Badge
                          variant={
                            period.status === "PUBLISHED" ? "emerald" : "amber"
                          }
                        >
                          {period.status === "PUBLISHED" ? "Published" : "Draft"}
                        </Badge>
                        {isEditing && (
                          <Badge variant="navy">Sedang Diaudit / Diedit</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5A5347] tabular-nums">
                        <span>
                          Diterima:{" "}
                          <strong className="text-[#141923]">
                            {formatRupiah(period.totalReceived)}
                          </strong>
                        </span>
                        <span>
                          Realisasi:{" "}
                          <strong className="text-[#0D6E52]">
                            {formatRupiah(period.totalSpent)}
                          </strong>
                        </span>
                        <span>
                          Saldo Akhir:{" "}
                          <strong className="text-[#141923]">
                            {formatRupiah(period.endingBalance)}
                          </strong>
                        </span>
                        <span>{period.expenses.length} pos belanja</span>
                        {period.monthlyBreakdown.length > 0 && (
                          <span>{period.monthlyBreakdown.length} bulan</span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7A7162] break-words">
                        Lampiran: {period.documentName || "Rekap PDF Otomatis"} •
                        Diperbarui {formatDateId(period.updatedAt)}
                      </p>
                    </div>

                    {/* Action Buttons — Edit placed directly to the right of Publikasikan */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={`/preview/${period.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full sm:w-auto h-9 sm:h-8"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Lihat PDF
                        </Button>
                      </a>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => triggerReplaceFile(period.id)}
                        className="w-full sm:w-auto h-9 sm:h-8"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        Ganti File
                      </Button>

                      <Button
                        type="button"
                        variant={
                          period.status === "PUBLISHED" ? "secondary" : "emerald"
                        }
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void toggleStatus(period)}
                        className="w-full sm:w-auto h-9 sm:h-8"
                      >
                        {period.status === "PUBLISHED" ? (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Tarik ke Draft
                          </>
                        ) : (
                          <>
                            <Globe className="h-3.5 w-3.5" />
                            Publikasikan
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant={isEditing ? "default" : "gold"}
                        size="sm"
                        disabled={isBusy}
                        onClick={() => openEditor(period)}
                        className="w-full sm:w-auto h-9 sm:h-8 font-bold"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {isEditing ? "Tutup Edit" : "Edit"}
                      </Button>

                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleDelete(period)}
                        className="col-span-2 sm:col-span-1 w-full sm:w-auto h-9 sm:h-8"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Full Audit & Edit Panel rendered right BELOW the entire Publications Manager card */}
      {editingPeriod && (
        <div ref={editorSectionRef} className="scroll-mt-4">
          <BudgetPeriodEditor
            key={`${editingPeriod.id}-${editingPeriod.updatedAt}`}
            mode="edit"
            title={`Mode Edit & Audit Data — Tahun ${editingPeriod.fiscalYear} (${BUDGET_STAGE_LABELS[editingPeriod.stage]})`}
            description="Periksa, koreksi, tambah, atau hapus rincian transaksi dan saldo laporan tersimpan. Klik Simpan Perubahan ke Database untuk menyimpan hasil audit sebelum atau sesudah publikasi."
            badges={[
              {
                label:
                  editingPeriod.status === "PUBLISHED"
                    ? "Status: Published"
                    : "Status: Draft",
                variant:
                  editingPeriod.status === "PUBLISHED" ? "emerald" : "amber",
              },
              ...(editingPeriod.documentName
                ? [
                    {
                      label: `Lampiran: ${editingPeriod.documentName}`,
                      variant: "navy" as const,
                    },
                  ]
                : []),
            ]}
            initialValues={{
              fiscalYear: editingPeriod.fiscalYear,
              stage: editingPeriod.stage,
              openingBalance: editingPeriod.openingBalance,
              regularReceived: editingPeriod.regularReceived,
              performanceReceived: editingPeriod.performanceReceived,
              notes: editingPeriod.notes || "",
              status: editingPeriod.status,
              expenses: editingPeriod.expenses.map((item) => ({
                componentCategory: item.componentCategory,
                accountCode: item.accountCode,
                description: item.description,
                transactionDate: item.transactionDate || "",
                month: item.month ?? null,
                fundSource: item.fundSource,
                plannedAmount: item.plannedAmount,
                realizedAmount: item.realizedAmount,
              })),
            }}
            saving={savingEdit}
            error={editError}
            onSave={handleSaveEdit}
            onCancel={() => {
              setEditingPeriodId(null);
              setEditError(null);
            }}
          />
        </div>
      )}
    </div>
  );
}
