"use client";

import {
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  RotateCcw,
  School,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatDateTime, formatTimeOnly } from "@/lib/formatters";
import type { LoanRecord } from "@/types/inventory";

interface ActiveLoansPanelProps {
  loans: LoanRecord[];
  onRequestReturn: (loan: LoanRecord) => void;
  onNewLoan: () => void;
}

export function ActiveLoansPanel({
  loans,
  onRequestReturn,
  onNewLoan,
}: ActiveLoansPanelProps) {
  const [search, setSearch] = useState("");

  const activeLoans = useMemo(() => {
    const query = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (loan.status !== "active") return false;
      if (!query) return true;
      return (
        loan.student_name.toLowerCase().includes(query) ||
        loan.student_group.toLowerCase().includes(query) ||
        loan.classroom.toLowerCase().includes(query) ||
        loan.component_name.toLowerCase().includes(query)
      );
    });
  }, [loans, search]);

  const nowMs = Date.now();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Préstamos activos en curso ({activeLoans.length})
          </h2>
          <p className="text-xs text-slate-500">
            Material que salió del departamento y está pendiente de devolución.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar alumno, grupo, aula o componente..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none sm:w-64"
          />
          <button
            type="button"
            onClick={onNewLoan}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            + Registrar salida
          </button>
        </div>
      </div>

      {activeLoans.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            No hay préstamos pendientes de devolución
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Todo el material electrónico se encuentra resguardado en el departamento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeLoans.map((loan) => {
            const isOverdue =
              loan.expected_return_time !== null &&
              new Date(loan.expected_return_time).getTime() < nowMs;

            return (
              <article
                key={loan.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-xs transition ${
                  isOverdue ? "border-amber-300 bg-amber-50/20" : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                          {loan.quantity} uds.
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">
                          {loan.component_name}
                        </h3>
                      </div>
                      {loan.component_location ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3" />
                          Guardar en: {loan.component_location}
                        </p>
                      ) : null}
                    </div>

                    {isOverdue ? (
                      <span className="shrink-0 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        Hora estimada vencida
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        En préstamo
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-100 bg-slate-50/80 p-3 text-xs text-slate-700 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          Alumno y grupo
                        </span>
                        <span className="font-semibold text-slate-900">
                          {loan.student_name}
                        </span>{" "}
                        <span className="text-slate-600">({loan.student_group})</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <School className="h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          Salón / Aula
                        </span>
                        <span className="font-semibold text-slate-900">
                          {loan.classroom}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:col-span-2">
                      <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Salida:{" "}
                          <strong className="font-mono text-slate-900">
                            {formatDateTime(loan.departure_time)}
                          </strong>
                        </span>
                        {loan.expected_return_time ? (
                          <span>
                            Regreso estimado:{" "}
                            <strong
                              className={`font-mono ${
                                isOverdue ? "text-amber-700" : "text-slate-900"
                              }`}
                            >
                              {formatTimeOnly(loan.expected_return_time)}
                            </strong>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {loan.notes ? (
                    <p className="mt-2.5 text-xs text-slate-600 italic">
                      Nota: {loan.notes}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => onRequestReturn(loan)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Marcar como devuelto
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
