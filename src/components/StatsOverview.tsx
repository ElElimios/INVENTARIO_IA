"use client";

import { AlertTriangle, Boxes, ClipboardList, Cpu } from "lucide-react";
import { getStockStatus } from "@/lib/formatters";
import type { ComponentItem, LoanRecord } from "@/types/inventory";

interface StatsOverviewProps {
  components: ComponentItem[];
  loans: LoanRecord[];
  onFilterLowStock: () => void;
  onGoActiveLoans: () => void;
}

export function StatsOverview({
  components,
  loans,
  onFilterLowStock,
  onGoActiveLoans,
}: StatsOverviewProps) {
  const totalComponents = components.length;
  const totalUnits = components.reduce((sum, c) => sum + c.quantity, 0);
  const activeLoans = loans.filter((l) => l.status === "active");
  const unitsOnLoan = activeLoans.reduce((sum, l) => sum + l.quantity, 0);
  const alertCount = components.filter((c) => getStockStatus(c) !== "available").length;
  const outOfStockCount = components.filter((c) => getStockStatus(c) === "out").length;

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Componentes
          </span>
          <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
            <Cpu className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
          {totalComponents}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">Referencias registradas en catálogo</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Stock disponible
          </span>
          <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
            <Boxes className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
          {totalUnits}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">Unidades listas para entrega</p>
      </div>

      <button
        type="button"
        onClick={onGoActiveLoans}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50/30"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Préstamos activos
          </span>
          <div className="rounded-lg bg-indigo-50 p-2 text-indigo-700">
            <ClipboardList className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <p className="font-mono text-2xl font-bold tabular-nums text-indigo-700">
            {activeLoans.length}
          </p>
          <span className="text-xs font-medium text-slate-500">
            ({unitsOnLoan} uds. en aula)
          </span>
        </div>
        <p className="mt-0.5 text-xs text-indigo-600">Ver pendientes de devolución →</p>
      </button>

      <button
        type="button"
        onClick={onFilterLowStock}
        className={`rounded-xl border p-4 text-left shadow-xs transition ${
          alertCount > 0
            ? "border-amber-200 bg-amber-50/40 hover:border-amber-300"
            : "border-slate-200 bg-white hover:border-slate-300"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Alertas de stock
          </span>
          <div
            className={`rounded-lg p-2 ${
              alertCount > 0
                ? "bg-amber-100 text-amber-700"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <p
            className={`font-mono text-2xl font-bold tabular-nums ${
              alertCount > 0 ? "text-amber-700" : "text-slate-900"
            }`}
          >
            {alertCount}
          </p>
          {outOfStockCount > 0 ? (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
              {outOfStockCount} agotado{outOfStockCount > 1 ? "s" : ""}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-slate-600">
          {alertCount > 0 ? "Clic para filtrar stock bajo/agotado →" : "Todo el inventario saludable"}
        </p>
      </button>
    </section>
  );
}
