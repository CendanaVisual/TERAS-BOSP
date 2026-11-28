"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Loader2,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  BOSP_COMPONENTS,
  formatRupiah,
  formatRupiahCompact,
  getMonthNameId,
  MONTH_NAMES_ID,
} from "@/lib/bosp-constants";
import type { BkuSchoolMetadata } from "@/lib/bku-bos-k3-parser";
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

export interface EditableExpenseRow {
  componentCategory: string;
  accountCode: string;
  description: string;
  transactionDate: string;
  month: number | null;
  fundSource: "BOSP_REGULER" | "BOSP_KINERJA";
  plannedAmount: number;
  realizedAmount: number;
}

export interface BudgetPeriodEditorInitialValues {
  fiscalYear: number;
  stage: "TAHAP_1" | "TAHAP_2" | "TAHUNAN";
  openingBalance: number;
  regularReceived: number;
  performanceReceived: number;
  notes: string;
  status?: "DRAFT" | "PUBLISHED";
  expenses: EditableExpenseRow[];
}

export interface BudgetPeriodEditorSavePayload {
  fiscalYear: number;
  stage: "TAHAP_1" | "TAHAP_2" | "TAHUNAN";
  openingBalance: number;
  regularReceived: number;
  performanceReceived: number;
  totalReceived: number;
  totalSpent: number;
  endingBalance: number;
  notes: string;
  syncSchoolProfile?: BkuSchoolMetadata | null;
  expenses: Array<{
    componentCategory: string;
    accountCode: string;
    description: string;
    transactionDate: string | null;
    month: number | null;
    fundSource: "BOSP_REGULER" | "BOSP_KINERJA";
    plannedAmount: number;
    realizedAmount: number;
  }>;
}

export interface EditorBadge {
  label: string;
  variant?: "default" | "emerald" | "amber" | "navy" | "slate";
}

interface BudgetPeriodEditorProps {
  mode: "create" | "edit";
  title: string;
  description: string;
  badges?: EditorBadge[];
  warnings?: string[];
  initialValues: BudgetPeriodEditorInitialValues;
  schoolMetadata?: BkuSchoolMetadata | null;
  saving?: boolean;
  error?: string | null;
  onSave: (
    payload: BudgetPeriodEditorSavePayload,
    targetStatus?: "DRAFT" | "PUBLISHED"
  ) => Promise<void> | void;
  onCancel?: () => void;
}

const DEFAULT_VISIBLE_ROWS = 60;

export function BudgetPeriodEditor({
  mode,
  title,
  description,
  badges = [],
  warnings = [],
  initialValues,
  schoolMetadata,
  saving = false,
  error,
  onSave,
  onCancel,
}: BudgetPeriodEditorProps) {
  const [fiscalYear, setFiscalYear] = useState<number>(initialValues.fiscalYear);
  const [stage, setStage] = useState<"TAHAP_1" | "TAHAP_2" | "TAHUNAN">(
    initialValues.stage
  );
  const [openingBalance, setOpeningBalance] = useState<number>(
    initialValues.openingBalance
  );
  const [regularReceived, setRegularReceived] = useState<number>(
    initialValues.regularReceived
  );
  const [performanceReceived, setPerformanceReceived] = useState<number>(
    initialValues.performanceReceived
  );
  const [notes, setNotes] = useState<string>(initialValues.notes);
  const [expenses, setExpenses] = useState<EditableExpenseRow[]>(
    initialValues.expenses.length > 0
      ? initialValues.expenses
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
  const [monthFilter, setMonthFilter] = useState<number | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showAllRows, setShowAllRows] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [syncSchoolFromBku, setSyncSchoolFromBku] = useState<boolean>(
    Boolean(schoolMetadata?.headmaster)
  );

  const totalReceived = regularReceived + performanceReceived;
  const totalSpent = useMemo(
    () =>
      expenses.reduce(
        (sum, item) => sum + (Number(item.realizedAmount) || 0),
        0
      ),
    [expenses]
  );
  const endingBalance = openingBalance + totalReceived - totalSpent;

  // Dynamic monthly summaries computed live from editable expenses
  const liveMonthlySummaries = useMemo(() => {
    const map = new Map<number, { count: number; totalSpent: number }>();
    for (const item of expenses) {
      if (item.month && item.month >= 1 && item.month <= 12) {
        const cur = map.get(item.month) ?? { count: 0, totalSpent: 0 };
        cur.count += 1;
        cur.totalSpent += Number(item.realizedAmount) || 0;
        map.set(item.month, cur);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([month, data]) => ({
        month,
        monthName: getMonthNameId(month),
        transactionCount: data.count,
        totalSpent: data.totalSpent,
      }));
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return expenses
      .map((row, originalIndex) => ({ row, originalIndex }))
      .filter(({ row }) => {
        if (monthFilter !== "ALL" && row.month !== monthFilter) return false;
        if (q) {
          const hit =
            row.description.toLowerCase().includes(q) ||
            row.accountCode.toLowerCase().includes(q) ||
            row.componentCategory.toLowerCase().includes(q) ||
            row.transactionDate.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      });
  }, [expenses, monthFilter, searchQuery]);

  const displayedExpenses = showAllRows
    ? filteredExpenses
    : filteredExpenses.slice(0, DEFAULT_VISIBLE_ROWS);

  const updateExpense = (
    originalIndex: number,
    patch: Partial<EditableExpenseRow>
  ) => {
    setExpenses((prev) =>
      prev.map((row, i) => (i === originalIndex ? { ...row, ...patch } : row))
    );
  };

  const addExpenseRow = () => {
    setExpenses((prev) => [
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
      ...prev,
    ]);
  };

  const removeExpenseRow = (originalIndex: number) => {
    setExpenses((prev) => prev.filter((_, i) => i !== originalIndex));
  };

  const handleTriggerSave = (targetStatus?: "DRAFT" | "PUBLISHED") => {
    setLocalError(null);
    const validExpenses = expenses.filter(
      (e) => e.description.trim().length > 0
    );
    if (validExpenses.length === 0) {
      setLocalError("Minimal 1 baris rincian belanja harus diisi.");
      return;
    }

    const computedSpent = validExpenses.reduce(
      (sum, item) => sum + (Number(item.realizedAmount) || 0),
      0
    );

    void onSave(
      {
        fiscalYear,
        stage,
        openingBalance,
        regularReceived,
        performanceReceived,
        totalReceived,
        totalSpent: computedSpent,
        endingBalance: openingBalance + totalReceived - computedSpent,
        notes,
        syncSchoolProfile:
          syncSchoolFromBku && schoolMetadata ? schoolMetadata : null,
        expenses: validExpenses.map((e) => ({
          componentCategory: e.componentCategory,
          accountCode: e.accountCode.trim() || "0001/BOS-R",
          description: e.description.trim(),
          transactionDate: e.transactionDate.trim() || null,
          month: e.month,
          fundSource: e.fundSource,
          plannedAmount:
            e.plannedAmount > 0 ? e.plannedAmount : e.realizedAmount,
          realizedAmount: e.realizedAmount,
        })),
      },
      targetStatus
    );
  };

  const combinedError = localError || error;

  return (
    <Card className="border-[#D9C7A3] ring-1 ring-[#C9A24D]/30 shadow-md overflow-hidden">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#9E7828] via-[#DFBC6F] to-[#9E7828]" />
      <CardHeader className="border-b border-[#EFE6D5] bg-[#FAF4E8]/80 p-4 sm:p-6 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base sm:text-lg text-[#141923]">
                {title}
              </CardTitle>
              {badges.map((b, i) => (
                <Badge key={i} variant={b.variant || "default"}>
                  {b.label}
                </Badge>
              ))}
              {liveMonthlySummaries.length > 0 && (
                <Badge variant="default">
                  Format BOS-K3 ({liveMonthlySummaries.length} Bulan)
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs sm:text-sm">
              {description}
            </CardDescription>
          </div>

          {onCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={onCancel}
              className="self-start shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Tutup Editor
            </Button>
          )}
        </div>

        {warnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
            {warnings.map((w, i) => (
              <p key={i}>• {w}</p>
            ))}
          </div>
        )}

        {combinedError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <p>{combinedError}</p>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-4 sm:p-6 pt-5 space-y-6">
        {/* Monthly Breakdown Filter Pills */}
        {liveMonthlySummaries.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5A5347] flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#B8862D]" />
              Ringkasan Bulanan ({liveMonthlySummaries.length} Bulan)
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                onClick={() => {
                  setMonthFilter("ALL");
                  setShowAllRows(false);
                }}
                className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  monthFilter === "ALL"
                    ? "border-[#141923] bg-[#141923] text-[#F4E6C3]"
                    : "border-[#E5DAC5] bg-white text-[#4A4337] hover:bg-[#FAF5EB]"
                }`}
              >
                Semua Bulan ({expenses.length} trx)
              </button>
              {liveMonthlySummaries.map((ms) => {
                const active = monthFilter === ms.month;
                return (
                  <button
                    key={ms.month}
                    type="button"
                    onClick={() => {
                      setMonthFilter(ms.month);
                      setShowAllRows(false);
                    }}
                    className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                      active
                        ? "border-[#B8862D] bg-[#FAF1DE] text-[#141923] ring-1 ring-[#C9A24D]"
                        : "border-[#E5DAC5] bg-white text-[#4A4337] hover:bg-[#FAF5EB]"
                    }`}
                  >
                    <div className="font-bold">{ms.monthName}</div>
                    <div className="text-[11px] text-[#6B6253] tabular-nums">
                      {ms.transactionCount} trx •{" "}
                      {formatRupiahCompact(ms.totalSpent)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Optional School Profile Sync from BKU Header (Create mode only) */}
        {mode === "create" &&
          schoolMetadata &&
          (schoolMetadata.headmaster || schoolMetadata.address) && (
            <label className="flex items-start gap-3 rounded-xl border border-[#E5D7BC] bg-[#FAF6EE] p-3.5 text-xs text-[#3C3528] cursor-pointer">
              <input
                type="checkbox"
                checked={syncSchoolFromBku}
                onChange={(e) => setSyncSchoolFromBku(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#B8862D]"
              />
              <div className="space-y-0.5">
                <p className="font-bold text-[#141923]">
                  Sekalian perbarui Profil Sekolah dari header &amp; tanda
                  tangan BKU
                </p>
                <p className="text-[#5C5446]">
                  {[
                    schoolMetadata.name,
                    schoolMetadata.address,
                    schoolMetadata.headmaster
                      ? `Kepsek: ${schoolMetadata.headmaster}`
                      : null,
                    schoolMetadata.treasurer
                      ? `Bendahara: ${schoolMetadata.treasurer}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </p>
              </div>
            </label>
          )}

        {/* Metadata & Summary Form */}
        <div className="grid gap-3.5 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Tahun Anggaran</Label>
            <Input
              type="number"
              className="h-10 text-base sm:text-sm"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(Number(e.target.value) || 2026)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Periode Tahap</Label>
            <Select
              className="h-10 text-base sm:text-sm"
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
              className="h-10 text-base sm:text-sm font-mono"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(Number(e.target.value) || 0)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Penerimaan BOSP Reguler (Rp)</Label>
            <Input
              type="number"
              className="h-10 text-base sm:text-sm font-mono"
              value={regularReceived}
              onChange={(e) => setRegularReceived(Number(e.target.value) || 0)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Penerimaan BOSP Kinerja (Rp)</Label>
            <Input
              type="number"
              className="h-10 text-base sm:text-sm font-mono"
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
            <p className="text-base font-extrabold text-[#141923] tabular-nums mt-0.5 break-words">
              {formatRupiah(totalReceived)}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-[11px] font-semibold uppercase text-[#0D6E52]">
              Total Realisasi Belanja
            </p>
            <p className="text-base font-extrabold text-[#0A5740] tabular-nums mt-0.5 break-words">
              {formatRupiah(totalSpent)}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5DAC5] bg-[#FAF6EE] p-3">
            <p className="text-[11px] font-semibold uppercase text-[#6B6253]">
              Sisa Saldo Akhir (Saldo BKU)
            </p>
            <p className="text-base font-extrabold text-[#141923] tabular-nums mt-0.5 break-words">
              {formatRupiah(endingBalance)}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Catatan Pengantar Laporan (Opsional)</Label>
          <Textarea
            className="min-h-[68px] text-base sm:text-sm"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan tambahan untuk masyarakat terkait realisasi periode ini..."
          />
        </div>

        {/* Editable Expenses Section */}
        <div className="space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <h4 className="text-sm font-bold text-[#141923]">
              Rincian Pos Belanja (Menampilkan {filteredExpenses.length} dari{" "}
              {expenses.length} transaksi
              {monthFilter !== "ALL"
                ? ` — Bulan ${getMonthNameId(monthFilter)}`
                : ""}
              )
            </h4>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#8E8677]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowAllRows(false);
                  }}
                  placeholder="Cari bukti / uraian / tanggal..."
                  className="h-9 pl-9 text-sm"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addExpenseRow}
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris
              </Button>
            </div>
          </div>

          {/* Mobile & Tablet Editable Card List (< lg) */}
          <div className="lg:hidden grid gap-3 grid-cols-1 md:grid-cols-2">
            {displayedExpenses.map(({ row, originalIndex }) => (
              <div
                key={originalIndex}
                className="rounded-xl border border-[#E5DAC5] bg-[#FFFDF9] p-3.5 space-y-3 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#EFE6D5] pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B6253]">
                    Transaksi #{originalIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeExpenseRow(originalIndex)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Tanggal</Label>
                    <Input
                      className="h-9 text-xs font-mono"
                      value={row.transactionDate}
                      placeholder="DD/MM/YYYY"
                      onChange={(e) =>
                        updateExpense(originalIndex, {
                          transactionDate: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Bulan</Label>
                    <Select
                      className="h-9 text-xs"
                      value={row.month ?? ""}
                      onChange={(e) =>
                        updateExpense(originalIndex, {
                          month: e.target.value ? Number(e.target.value) : null,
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
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px]">No. Bukti / Kode</Label>
                  <Input
                    className="h-9 text-xs font-mono"
                    value={row.accountCode}
                    onChange={(e) =>
                      updateExpense(originalIndex, {
                        accountCode: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px]">Komponen BOSP</Label>
                  <Select
                    className="h-9 text-xs"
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
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px]">Uraian Kegiatan</Label>
                  <Input
                    className="h-9 text-xs"
                    value={row.description}
                    onChange={(e) =>
                      updateExpense(originalIndex, {
                        description: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Sumber Dana</Label>
                    <Select
                      className="h-9 text-xs"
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
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Realisasi (Rp)</Label>
                    <Input
                      type="number"
                      className="h-9 text-xs font-mono text-right"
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
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Editable Table (lg+) */}
          <div className="hidden lg:block overflow-x-auto max-h-[520px] overflow-y-auto rounded-xl border border-[#E5DAC5]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#F6EFE2] border-b border-[#E5DAC5] text-[#4E4639] uppercase">
                <tr>
                  <th className="px-2.5 py-2.5 min-w-[100px]">Tanggal</th>
                  <th className="px-2.5 py-2.5 min-w-[95px]">Bulan</th>
                  <th className="px-2.5 py-2.5 min-w-[165px]">
                    No. Bukti / Kode
                  </th>
                  <th className="px-2.5 py-2.5 min-w-[200px]">Komponen BOSP</th>
                  <th className="px-2.5 py-2.5 min-w-[240px]">
                    Uraian Kegiatan
                  </th>
                  <th className="px-2.5 py-2.5 min-w-[125px]">Sumber</th>
                  <th className="px-2.5 py-2.5 min-w-[125px]">
                    Realisasi (Rp)
                  </th>
                  <th className="px-2.5 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6D5] bg-white">
                {displayedExpenses.map(({ row, originalIndex }) => (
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

          {filteredExpenses.length > DEFAULT_VISIBLE_ROWS && (
            <div className="text-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAllRows((prev) => !prev)}
              >
                {showAllRows
                  ? `Ringkas menjadi ${DEFAULT_VISIBLE_ROWS} baris`
                  : `Tampilkan Seluruh ${filteredExpenses.length} Baris`}
              </Button>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 border-t border-[#EFE6D5] pt-4">
          {mode === "create" ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => handleTriggerSave("DRAFT")}
                className="w-full sm:w-auto h-10"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Simpan sebagai Draft
              </Button>
              <Button
                type="button"
                variant="emerald"
                disabled={saving}
                onClick={() => handleTriggerSave("PUBLISHED")}
                className="w-full sm:w-auto h-10"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Verifikasi &amp; Publikasikan ke Portal Umum
              </Button>
            </>
          ) : (
            <>
              {onCancel && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={onCancel}
                  className="w-full sm:w-auto h-10"
                >
                  Batal
                </Button>
              )}
              <Button
                type="button"
                variant="gold"
                disabled={saving}
                onClick={() => handleTriggerSave(undefined)}
                className="w-full sm:w-auto h-10 font-bold"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Simpan Perubahan ke Database
              </Button>
              {initialValues.status === "DRAFT" && (
                <Button
                  type="button"
                  variant="emerald"
                  disabled={saving}
                  onClick={() => handleTriggerSave("PUBLISHED")}
                  className="w-full sm:w-auto h-10"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Simpan &amp; Publikasikan
                </Button>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
