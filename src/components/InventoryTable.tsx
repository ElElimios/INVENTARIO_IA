"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  MapPin,
  Minus,
  PackageX,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getStockStatus, getTagBadgeClasses, getUniqueTags } from "@/lib/formatters";
import type {
  ComponentItem,
  ComponentTag,
  LoanRecord,
  StorageLocation,
} from "@/types/inventory";

export type AvailabilityFilter = "all" | "available" | "alerts" | "low" | "out";

interface InventoryTableProps {
  components: ComponentItem[];
  locations: StorageLocation[];
  tags: ComponentTag[];
  loans: LoanRecord[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  availabilityFilter: AvailabilityFilter;
  onAvailabilityChange: (value: AvailabilityFilter) => void;
  locationFilter: string;
  onLocationChange: (value: string) => void;
  tagFilter: string;
  onTagChange: (value: string) => void;
  onQuickAdjust: (component: ComponentItem, delta: number) => Promise<void>;
  onOpenLoanForComponent: (component: ComponentItem) => void;
  onEditComponent: (component: ComponentItem) => void;
  onDeleteComponent: (component: ComponentItem) => Promise<void>;
}

export function InventoryTable({
  components,
  locations: savedLocations,
  tags: savedTags,
  loans,
  searchQuery,
  onSearchChange,
  availabilityFilter,
  onAvailabilityChange,
  locationFilter,
  onLocationChange,
  tagFilter,
  onTagChange,
  onQuickAdjust,
  onOpenLoanForComponent,
  onEditComponent,
  onDeleteComponent,
}: InventoryTableProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const loc of savedLocations) {
      if (loc.name) set.add(loc.name);
    }
    for (const comp of components) {
      if (comp.location) set.add(comp.location);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [savedLocations, components]);

  const tags = useMemo(() => {
    const set = new Set<string>(getUniqueTags(components));
    for (const saved of savedTags) {
      const clean = saved.name.trim();
      if (clean) set.add(clean);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [components, savedTags]);

  const activeLoanCountByComponent = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of loans) {
      if (loan.status === "active" && loan.component_id) {
        map.set(loan.component_id, (map.get(loan.component_id) ?? 0) + loan.quantity);
      }
    }
    return map;
  }, [loans]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return components.filter((item) => {
      const itemTag = (item.tag ?? "").trim();
      if (query) {
        const matchesText =
          item.name.toLowerCase().includes(query) ||
          itemTag.toLowerCase().includes(query) ||
          item.details.toLowerCase().includes(query) ||
          item.location.toLowerCase().includes(query);
        if (!matchesText) return false;
      }

      if (locationFilter !== "all" && item.location !== locationFilter) {
        return false;
      }

      if (tagFilter === "__none__" && itemTag !== "") {
        return false;
      }
      if (
        tagFilter !== "all" &&
        tagFilter !== "__none__" &&
        itemTag.toLowerCase() !== tagFilter.toLowerCase()
      ) {
        return false;
      }

      const status = getStockStatus(item);
      if (availabilityFilter === "available" && status !== "available") return false;
      if (availabilityFilter === "alerts" && status === "available") return false;
      if (availabilityFilter === "low" && status !== "low") return false;
      if (availabilityFilter === "out" && status !== "out") return false;

      return true;
    });
  }, [components, searchQuery, locationFilter, tagFilter, availabilityFilter]);

  const runAdjust = async (component: ComponentItem, delta: number) => {
    setBusyId(component.id);
    try {
      await onQuickAdjust(component, delta);
    } finally {
      setBusyId(null);
    }
  };

  const runDelete = async (component: ComponentItem) => {
    setBusyId(component.id);
    try {
      await onDeleteComponent(component);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Barra de búsqueda y filtros */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nombre, etiqueta, valor, especificaciones o ubicación..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={availabilityFilter}
            onChange={(e) => onAvailabilityChange(e.target.value as AvailabilityFilter)}
            aria-label="Filtrar por disponibilidad"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Disponibilidad: Todas</option>
            <option value="available">Solo disponibles</option>
            <option value="alerts">Alertas (Bajo + Agotado)</option>
            <option value="low">Solo stock bajo</option>
            <option value="out">Solo agotados</option>
          </select>

          <select
            value={locationFilter}
            onChange={(e) => onLocationChange(e.target.value)}
            aria-label="Filtrar por ubicación"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Ubicación: Todas</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            value={tagFilter}
            onChange={(e) => onTagChange(e.target.value)}
            aria-label="Filtrar por etiqueta"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Etiqueta: Todas</option>
            <option value="__none__">Sin etiqueta</option>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabla desktop */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <PackageX className="h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No se encontraron componentes con esos filtros
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Prueba limpiando la búsqueda o registra un componente nuevo.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Componente y detalles</th>
                <th className="px-4 py-3">Ubicación física</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-center">Stock disponible</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((item) => {
                const status = getStockStatus(item);
                const onLoan = activeLoanCountByComponent.get(item.id) ?? 0;
                const isBusy = busyId === item.id;
                const isConfirmingDelete = confirmDeleteId === item.id;

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/80 ${
                      status === "out"
                        ? "bg-rose-50/30"
                        : status === "low"
                          ? "bg-amber-50/20"
                          : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {item.name}
                        </span>
                        {item.tag ? (
                          <button
                            type="button"
                            onClick={() =>
                              onTagChange(
                                tagFilter.toLowerCase() === item.tag.toLowerCase()
                                  ? "all"
                                  : item.tag
                              )
                            }
                            title="Filtrar por esta etiqueta"
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition hover:opacity-80 ${getTagBadgeClasses(item.tag)}`}
                          >
                            <Tag className="h-2.5 w-2.5" />
                            {item.tag}
                          </button>
                        ) : null}
                      </div>
                      {item.details ? (
                        <p className="mt-0.5 max-w-md text-xs text-slate-500 leading-relaxed">
                          {item.details}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs italic text-slate-400">
                          Sin detalles técnicos
                        </p>
                      )}
                      {onLoan > 0 ? (
                        <span className="mt-1.5 inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                          {onLoan} uds. actualmente en préstamo
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {item.location}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      {status === "out" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                          <PackageX className="h-3.5 w-3.5" />
                          Agotado
                        </span>
                      ) : status === "low" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Stock bajo (mín. {item.low_stock_threshold})
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          Disponible
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => void runAdjust(item, -1)}
                          title="Descontar 1 unidad"
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span
                          className={`min-w-[3rem] text-center font-mono text-base font-bold tabular-nums ${
                            status === "out"
                              ? "text-rose-600"
                              : status === "low"
                                ? "text-amber-600"
                                : "text-slate-900"
                          }`}
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runAdjust(item, 1)}
                          title="Agregar 1 unidad"
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={item.quantity <= 0}
                          onClick={() => onOpenLoanForComponent(item)}
                          title={
                            item.quantity <= 0
                              ? "Sin unidades disponibles para prestar"
                              : "Registrar préstamo de este componente"
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          Prestar
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditComponent(item)}
                          title="Editar componente"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runDelete(item)}
                              className="text-xs font-semibold text-rose-700 hover:underline"
                            >
                              Confirmar
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs text-slate-600 hover:underline"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Eliminar componente"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
        <span>
          Mostrando <strong>{filtered.length}</strong> de{" "}
          <strong>{components.length}</strong> componentes
        </span>
        {(searchQuery ||
          availabilityFilter !== "all" ||
          locationFilter !== "all" ||
          tagFilter !== "all") && (
          <button
            type="button"
            onClick={() => {
              onSearchChange("");
              onAvailabilityChange("all");
              onLocationChange("all");
              onTagChange("all");
            }}
            className="font-medium text-indigo-600 hover:underline"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}
