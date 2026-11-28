"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  CalendarDays,
  PieChart as PieChartIcon,
} from "lucide-react";
import { formatRupiah, formatRupiahCompact } from "@/lib/bosp-constants";
import type {
  ComponentBreakdownItem,
  MonthlyBreakdownItem,
} from "@/lib/bosp-queries";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ComponentChartProps {
  breakdown: ComponentBreakdownItem[];
  monthlyBreakdown: MonthlyBreakdownItem[];
  selectedComponent: string;
  selectedMonth: number | "ALL";
  onSelectComponent: (component: string) => void;
  onSelectMonth: (month: number | "ALL") => void;
}

const emptySubscribe = () => () => {};

export function ComponentChart({
  breakdown,
  monthlyBreakdown,
  selectedComponent,
  selectedMonth,
  onSelectComponent,
  onSelectMonth,
}: ComponentChartProps) {
  const [chartMode, setChartMode] = useState<"bar" | "pie" | "monthly">("bar");
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const activeItems = breakdown.filter(
    (item) => item.realizedAmount > 0 || item.plannedAmount > 0
  );
  const hasMonthly = monthlyBreakdown.length > 0;

  return (
    <Card className="print-break-inside-avoid">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#EFE6D5] p-4 sm:p-6 pb-4">
        <div>
          <CardTitle className="text-base sm:text-lg">
            Infografis Realisasi per 12 Komponen Standar BOSP
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm mt-1">
            Perbandingan anggaran &amp; realisasi belanja sesuai Juknis BOSP. Ketuk komponen atau bulan untuk memfilter rincian transaksi.
          </CardDescription>
        </div>
        <div
          className={`grid ${
            hasMonthly ? "grid-cols-3" : "grid-cols-2"
          } sm:inline-flex w-full sm:w-auto rounded-xl border border-[#E1D5BE] bg-[#F5EFE3] p-1 no-print`}
        >
          <button
            type="button"
            onClick={() => setChartMode("bar")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold transition cursor-pointer ${
              chartMode === "bar"
                ? "bg-[#141923] text-[#F4E6C3] shadow-xs"
                : "text-[#5C5446] hover:text-[#141923]"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Batang</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode("pie")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold transition cursor-pointer ${
              chartMode === "pie"
                ? "bg-[#141923] text-[#F4E6C3] shadow-xs"
                : "text-[#5C5446] hover:text-[#141923]"
            }`}
          >
            <PieChartIcon className="h-3.5 w-3.5" />
            <span>Donat</span>
          </button>
          {hasMonthly && (
            <button
              type="button"
              onClick={() => setChartMode("monthly")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold transition cursor-pointer ${
                chartMode === "monthly"
                  ? "bg-[#141923] text-[#F4E6C3] shadow-xs"
                  : "text-[#5C5446] hover:text-[#141923]"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Bulanan</span>
            </button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 pt-5 space-y-5">
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 min-h-[270px] sm:min-h-[340px] flex items-center justify-center rounded-2xl border border-[#EAE0CE] bg-[#FAF6EE]/70 p-2 sm:p-3">
            {!mounted ? (
              <div className="text-sm text-[#8B806D]">Memuat grafik...</div>
            ) : activeItems.length === 0 ? (
              <div className="text-sm text-[#6B6253]">
                Belum ada rincian belanja pada periode ini.
              </div>
            ) : chartMode === "monthly" && hasMonthly ? (
              <ResponsiveContainer width="100%" height={310}>
                <BarChart
                  data={monthlyBreakdown}
                  margin={{ top: 12, right: 10, left: 0, bottom: 32 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DAC5" />
                  <XAxis
                    dataKey="monthName"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={55}
                    tick={{ fontSize: 10, fill: "#4A4337" }}
                  />
                  <YAxis
                    width={46}
                    tickFormatter={(val) =>
                      formatRupiahCompact(Number(val)).replace("Rp ", "")
                    }
                    tick={{ fontSize: 10, fill: "#4A4337" }}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [
                      formatRupiah(Number(value ?? 0)),
                      "Realisasi BKU",
                    ]}
                    labelFormatter={(label) => `Bulan ${label}`}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#D9C9A8",
                      backgroundColor: "#FFFDF9",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    formatter={() => "Realisasi Belanja per Bulan (BKU)"}
                    wrapperStyle={{ fontSize: "11px" }}
                  />
                  <Bar
                    dataKey="realizedAmount"
                    fill="#B8862D"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : chartMode === "bar" ? (
              <ResponsiveContainer width="100%" height={310}>
                <BarChart
                  data={activeItems}
                  margin={{ top: 12, right: 10, left: 0, bottom: 56 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DAC5" />
                  <XAxis
                    dataKey="shortLabel"
                    angle={-30}
                    textAnchor="end"
                    interval={0}
                    height={68}
                    tick={{ fontSize: 10, fill: "#4A4337" }}
                  />
                  <YAxis
                    width={46}
                    tickFormatter={(val) =>
                      formatRupiahCompact(Number(val)).replace("Rp ", "")
                    }
                    tick={{ fontSize: 10, fill: "#4A4337" }}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatRupiah(Number(value ?? 0)),
                      name === "plannedAmount" ? "Anggaran (RKAS)" : "Realisasi",
                    ]}
                    labelFormatter={(label) => `Komponen: ${label}`}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#D9C9A8",
                      backgroundColor: "#FFFDF9",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    formatter={(value) =>
                      value === "plannedAmount"
                        ? "Anggaran (RKAS)"
                        : "Realisasi Belanja"
                    }
                    wrapperStyle={{ fontSize: "11px" }}
                  />
                  <Bar
                    dataKey="plannedAmount"
                    fill="#B8AE9B"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="realizedAmount"
                    fill="#0D6E52"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height={310}>
                <PieChart>
                  <Pie
                    data={activeItems}
                    dataKey="realizedAmount"
                    nameKey="shortLabel"
                    cx="50%"
                    cy="46%"
                    innerRadius="42%"
                    outerRadius="74%"
                    paddingAngle={2}
                  >
                    {activeItems.map((entry) => (
                      <Cell key={entry.component} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => [
                      formatRupiah(Number(value ?? 0)),
                      "Realisasi",
                    ]}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#D9C9A8",
                      backgroundColor: "#FFFDF9",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "10px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Right Panel: Monthly Breakdown when in Monthly mode, else 12 Components */}
          <div className="lg:col-span-5 space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {chartMode === "monthly" && hasMonthly
              ? monthlyBreakdown.map((m) => {
                  const isSelected = selectedMonth === m.month;
                  return (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() =>
                        onSelectMonth(isSelected ? "ALL" : m.month)
                      }
                      className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#B8862D] bg-[#FAF1DE] ring-1 ring-[#C9A24D]"
                          : "border-[#EAE0CE] bg-white hover:border-[#D4C29E] hover:bg-[#FAF5EB]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141923]">
                          Bulan {m.monthName}
                        </span>
                        <span className="text-xs font-bold text-[#0D6E52] tabular-nums">
                          {formatRupiah(m.realizedAmount)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#6B6253]">
                        {m.itemCount} transaksi belanja tercatat di BKU
                      </p>
                    </button>
                  );
                })
              : breakdown.map((item, idx) => {
                  const isSelected = selectedComponent === item.component;
                  return (
                    <button
                      key={item.component}
                      type="button"
                      onClick={() =>
                        onSelectComponent(isSelected ? "ALL" : item.component)
                      }
                      className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#B8862D] bg-[#FAF1DE] ring-1 ring-[#C9A24D]"
                          : "border-[#EAE0CE] bg-white hover:border-[#D4C29E] hover:bg-[#FAF5EB]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-xs font-semibold text-[#1E2430] truncate">
                            {idx + 1}. {item.shortLabel}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[#141923] tabular-nums shrink-0">
                          {formatRupiah(item.realizedAmount)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFE7D8]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, item.shareOfSpentPct * 2.5)}%`,
                              backgroundColor:
                                item.realizedAmount > 0 ? item.color : "#D8CFC0",
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#6B6253] tabular-nums w-12 text-right">
                          {item.shareOfSpentPct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
