"use client";

import { useState } from "react";
import type { SerializedBudgetPeriod } from "@/lib/bosp-queries";
import { ComponentChart } from "./ComponentChart";
import { ExpenseTable } from "./ExpenseTable";

export function PublicPortalAnalytics({
  period,
}: {
  period: SerializedBudgetPeriod;
}) {
  const [selectedComponent, setSelectedComponent] = useState<string>("ALL");
  const [selectedMonth, setSelectedMonth] = useState<number | "ALL">("ALL");

  return (
    <div className="space-y-6">
      <ComponentChart
        breakdown={period.componentBreakdown}
        monthlyBreakdown={period.monthlyBreakdown}
        selectedComponent={selectedComponent}
        selectedMonth={selectedMonth}
        onSelectComponent={(comp) => setSelectedComponent(comp)}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />

      <ExpenseTable
        expenses={period.expenses}
        monthlyBreakdown={period.monthlyBreakdown}
        selectedComponent={selectedComponent}
        selectedMonth={selectedMonth}
        onSelectComponent={(comp) => setSelectedComponent(comp)}
        onSelectMonth={(month) => setSelectedMonth(month)}
      />
    </div>
  );
}
