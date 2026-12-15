"use client";

import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { downloadLoansCsv, formatDateTime } from "@/lib/formatters";
import type { ActivityLogRecord } from "@/types/auth";
import type { InventoryMovement, LoanRecord } from "@/types/inventory";

interface HistoryViewProps {
  loans: LoanRecord[];
  movements: InventoryMovement[];
  activityLogs: ActivityLogRecord[];
  onRefreshActivityLogs?: () => void;
  onRequestReturn: (loans: LoanRecord[]) => void;
  onExportExcel: () => void;
}

const MOVEMENT_LABELS: Record<
  InventoryMovement["movement_type"],
  { label: string; badge: string }
> = {
  create: { label: "Alta", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  update: { label: "Edición", badge: "bg-slate-100 text-slate-700 border-slate-200" },
  adjust: { label: "Ajuste", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  loan_out: { label: "Préstamo", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  loan_return: { label: "Devolución", badge: "bg-teal-50 text-teal-700 border-teal-200" },
  delete: { label: "Baja", badge: "bg-rose-50 text-rose-700 border-rose-200" },
};

const ACTIVITY_CATEGORY_BADGES: Record<
  string,
  { label: string; badge: string }
> = {
  auth: {
    label: "Acceso / 2FA",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  user: {
    label: "Usuarios",
    badge: "bg-slate-900 text-emerald-300 border-slate-800",
  },
  component: {
    label: "Inventario",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  excel: {
    label: "Excel",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
  },
  loan: {
    label: "Préstamo",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  location: {
    label: "Gabinete",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
  },
  tag: {
    label: "Etiqueta",
    badge: "bg-violet-50 text-violet-700 border-violet-200",
  },
};

export function HistoryView({
  loans,
  movements,
  activityLogs,
  onRefreshActivityLogs,
  onRequestReturn,
  onExportExcel,
}: HistoryViewProps) {
  const [subTab, setSubTab] = useState<"loans" | "movements" | "activity">("loans");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "returned">("all");
  const [activityFilter, setActivityFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const groupSizeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of loans) {
      if (loan.loan_group_id) {
        map.set(loan.loan_group_id, (map.get(loan.loan_group_id) ?? 0) + 1);
      }
    }
    return map;
  }, [loans]);

  const filteredLoans = useMemo(() => {
    const query = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (statusFilter !== "all" && loan.status !== statusFilter) return false;
      if (dateFilter) {
        const loanDate = new Date(loan.departure_time).toISOString().slice(0, 10);
        if (loanDate !== dateFilter) return false;
      }
      if (!query) return true;
      return (
        loan.student_name.toLowerCase().includes(query) ||
        loan.student_group.toLowerCase().includes(query) ||
        loan.classroom.toLowerCase().includes(query) ||
        loan.component_name.toLowerCase().includes(query) ||
        loan.notes.toLowerCase().includes(query)
      );
    });
  }, [loans, statusFilter, search, dateFilter]);

  const filteredMovements = useMemo(() => {
    const query = search.trim().toLowerCase();
    return movements.filter((mov) => {
      if (dateFilter) {
        const movDate = new Date(mov.created_at).toISOString().slice(0, 10);
        if (movDate !== dateFilter) return false;
      }
      if (!query) return true;
      return (
        mov.component_name.toLowerCase().includes(query) ||
        mov.description.toLowerCase().includes(query) ||
        mov.actor_name.toLowerCase().includes(query)
      );
    });
  }, [movements, search, dateFilter]);

  const filteredActivityLogs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activityLogs.filter((log) => {
      if (activityFilter !== "all" && log.entity_type !== activityFilter) {
        return false;
      }
      if (dateFilter) {
        const logDate = new Date(log.created_at).toISOString().slice(0, 10);
        if (logDate !== dateFilter) return false;
      }
      if (!query) return true;
      return (
        log.username.toLowerCase().includes(query) ||
        log.display_name.toLowerCase().includes(query) ||
        log.details.toLowerCase().includes(query) ||
        log.action.toLowerCase().includes(query)
      );
    });
  }, [activityLogs, activityFilter, search, dateFilter]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Cabecera y selector de vista */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("loans")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === "loans"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Historial de préstamos ({loans.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("movements")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === "movements"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Bitácora de movimientos ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("activity");
              onRefreshActivityLogs?.();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === "activity"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Actividad de usuarios ({activityLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                subTab === "loans"
                  ? "Buscar alumno, grupo, aula o componente..."
                  : subTab === "activity"
                    ? "Buscar usuario, acción o detalle..."
                    : "Buscar componente, detalle o responsable..."
              }
              className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filtrar por fecha"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          />

          {subTab === "loans" ? (
            <>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | "active" | "returned")
                }
                aria-label="Filtrar por estado"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">Estado: Todos</option>
                <option value="active">Solo activos</option>
                <option value="returned">Solo devueltos</option>
              </select>

              <button
                type="button"
                disabled={filteredLoans.length === 0}
                onClick={() => downloadLoansCsv(filteredLoans)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </>
          ) : subTab === "activity" ? (
            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              aria-label="Filtrar por categoría de actividad"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Categoría: Todas</option>
              <option value="auth">Accesos y 2FA</option>
              <option value="user">Gestión de usuarios</option>
              <option value="component">Inventario</option>
              <option value="excel">Excel (Import / Export)</option>
              <option value="loan">Préstamos</option>
              <option value="location">Gabinetes</option>
              <option value="tag">Etiquetas</option>
            </select>
          ) : null}

          <button
            type="button"
            onClick={onExportExcel}
            title="Exportar hojas Inventario y Prestamos a Excel (.xlsx)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {subTab === "loans" ? (
        filteredLoans.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-500">
            No hay registros de préstamos que coincidan con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Componente</th>
                  <th className="px-4 py-3 text-center">Cant.</th>
                  <th className="px-4 py-3">Alumno / Grupo</th>
                  <th className="px-4 py-3">Salón / Aula</th>
                  <th className="px-4 py-3">Salida</th>
                  <th className="px-4 py-3">Regreso</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLoans.map((loan) => {
                  const groupCount = loan.loan_group_id
                    ? groupSizeMap.get(loan.loan_group_id) ?? 1
                    : 1;
                  return (
                    <tr key={loan.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        {loan.status === "active" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                            <Clock className="h-3 w-3" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Devuelto
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {loan.component_name}
                          </span>
                          {groupCount > 1 && loan.loan_group_id ? (
                            <span
                              title={`Parte de un pedido múltiple de ${groupCount} componentes`}
                              className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700"
                            >
                              <Layers className="h-2.5 w-2.5" />
                              #{loan.loan_group_id.slice(0, 6)}
                            </span>
                          ) : null}
                        </div>
                        {loan.notes ? (
                          <div className="mt-0.5 text-[11px] text-slate-500 italic">
                            {loan.notes}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 align-top text-center font-mono font-bold text-slate-800">
                        {loan.quantity}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">
                          {loan.student_name}
                        </div>
                        <div className="text-slate-500">{loan.student_group}</div>
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-slate-700">
                        {loan.classroom}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-slate-600">
                        {formatDateTime(loan.departure_time)}
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-slate-600">
                        {loan.status === "returned" ? (
                          <span className="font-medium text-emerald-700">
                            {formatDateTime(loan.returned_at)}
                          </span>
                        ) : loan.expected_return_time ? (
                          <span className="text-slate-400">
                            Est: {formatDateTime(loan.expected_return_time)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        {loan.status === "active" ? (
                          <button
                            type="button"
                            onClick={() => onRequestReturn([loan])}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Devolver
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Cerrado</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : subTab === "movements" ? (
        filteredMovements.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-500">
            No hay movimientos registrados para los filtros aplicados.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredMovements.map((mov) => {
              const meta = MOVEMENT_LABELS[mov.movement_type];
              return (
                <div
                  key={mov.id}
                  className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                    >
                      {meta.label}
                    </span>
                    <div>
                      <div className="font-semibold text-slate-900">
                        {mov.component_name}
                      </div>
                      <p className="mt-0.5 text-slate-600">{mov.description}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Registrado por: {mov.actor_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 sm:text-right">
                    {mov.quantity_delta !== 0 ? (
                      <span
                        className={`font-mono text-sm font-bold ${
                          mov.quantity_delta > 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {mov.quantity_delta > 0
                          ? `+${mov.quantity_delta}`
                          : mov.quantity_delta}
                      </span>
                    ) : null}
                    {mov.quantity_after !== null ? (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                        Stock: {mov.quantity_after}
                      </span>
                    ) : null}
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatDateTime(mov.created_at)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredActivityLogs.length === 0 ? (
        <div className="px-4 py-12 text-center text-xs text-slate-500">
          No hay registros de actividad de usuarios para los filtros aplicados.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredActivityLogs.map((log) => {
            const isFailed = log.action === "auth_login_failed";
            const cat = ACTIVITY_CATEGORY_BADGES[log.entity_type] ?? {
              label: log.action,
              badge: "bg-slate-100 text-slate-700 border-slate-200",
            };
            const badgeStyle = isFailed
              ? "bg-rose-50 text-rose-700 border-rose-200"
              : cat.badge;
            const badgeLabel = isFailed ? "Acceso fallido" : cat.label;

            return (
              <div
                key={log.id}
                className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                  >
                    {badgeLabel}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                      <span>{log.display_name}</span>
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        @{log.username}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {log.user_role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{log.details}</p>
                    {log.ip_address ? (
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                        IP: {log.ip_address}
                      </p>
                    ) : null}
                  </div>
                </div>

                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
