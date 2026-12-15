"use client";

import { AlertTriangle, MapPin, Plus, Tag, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fromLocalDateTimeInputValue,
  getTagBadgeClasses,
  toLocalDateTimeInputValue,
} from "@/lib/formatters";
import type { ComponentItem, MultiLoanPayload } from "@/types/inventory";

interface LoanModalProps {
  isOpen: boolean;
  components: ComponentItem[];
  preselectedComponentId: string | null;
  onClose: () => void;
  onSubmitLoan: (payload: MultiLoanPayload) => Promise<void>;
}

interface LoanDraftRow {
  key: string;
  componentId: string;
  quantity: string;
}

function makeRowKey(): string {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function LoanModal({
  isOpen,
  components,
  preselectedComponentId,
  onClose,
  onSubmitLoan,
}: LoanModalProps) {
  const [rows, setRows] = useState<LoanDraftRow[]>([]);
  const [studentName, setStudentName] = useState("");
  const [studentGroup, setStudentGroup] = useState("");
  const [classroom, setClassroom] = useState("");
  const [departureLocal, setDepartureLocal] = useState("");
  const [expectedReturnLocal, setExpectedReturnLocal] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stock observado al seleccionar cada componente para detectar cambios en tiempo real
  const baselineStockMapRef = useRef<Map<string, number>>(new Map());

  const componentMap = useMemo(() => {
    const map = new Map<string, ComponentItem>();
    for (const c of components) map.set(c.id, c);
    return map;
  }, [components]);

  const inStockComponents = useMemo(
    () => components.filter((c) => c.quantity > 0),
    [components]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const now = new Date();
    const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60_000);
    setDepartureLocal(toLocalDateTimeInputValue(now));
    setExpectedReturnLocal(toLocalDateTimeInputValue(twoHoursLater));
    setStudentName("");
    setStudentGroup("");
    setClassroom("");
    setNotes("");

    const initialTarget =
      (preselectedComponentId &&
        components.find((c) => c.id === preselectedComponentId)) ||
      components.find((c) => c.quantity > 0) ||
      null;

    const map = new Map<string, number>();
    if (initialTarget) {
      map.set(initialTarget.id, initialTarget.quantity);
      setRows([
        { key: makeRowKey(), componentId: initialTarget.id, quantity: "1" },
      ]);
    } else {
      setRows([{ key: makeRowKey(), componentId: "", quantity: "1" }]);
    }
    baselineStockMapRef.current = map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedComponentId]);

  if (!isOpen) return null;

  const selectedIds = new Set(rows.map((r) => r.componentId).filter(Boolean));

  const stockChangesInLive = rows
    .map((row) => {
      if (!row.componentId) return null;
      const comp = componentMap.get(row.componentId);
      const baseline = baselineStockMapRef.current.get(row.componentId);
      if (!comp || baseline === undefined || baseline === comp.quantity) {
        return null;
      }
      return {
        name: comp.name,
        before: baseline,
        after: comp.quantity,
      };
    })
    .filter((entry): entry is { name: string; before: number; after: number } => entry !== null);

  const handleRowComponentChange = (rowKey: string, nextComponentId: string) => {
    setError(null);
    const comp = componentMap.get(nextComponentId);
    if (comp) {
      baselineStockMapRef.current.set(comp.id, comp.quantity);
    }
    setRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, componentId: nextComponentId } : r))
    );
  };

  const handleRowQuantityChange = (rowKey: string, nextQty: string) => {
    setError(null);
    setRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, quantity: nextQty } : r))
    );
  };

  const handleAddRow = () => {
    const nextAvailable = inStockComponents.find((c) => !selectedIds.has(c.id));
    if (nextAvailable) {
      baselineStockMapRef.current.set(nextAvailable.id, nextAvailable.quantity);
    }
    setRows((prev) => [
      ...prev,
      {
        key: makeRowKey(),
        componentId: nextAvailable?.id ?? "",
        quantity: "1",
      },
    ]);
  };

  const handleRemoveRow = (rowKey: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.key !== rowKey));
  };

  const hasRowStockError = rows.some((row) => {
    if (!row.componentId) return true;
    const comp = componentMap.get(row.componentId);
    const qty = Number.parseInt(row.quantity, 10);
    if (!comp || comp.quantity <= 0) return true;
    if (Number.isNaN(qty) || qty <= 0 || qty > comp.quantity) return true;
    return false;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedItems: { component_id: string; quantity: number }[] = [];
    for (const row of rows) {
      if (!row.componentId) {
        setError("Selecciona un componente en todas las filas del préstamo.");
        return;
      }
      const comp = componentMap.get(row.componentId);
      const qty = Number.parseInt(row.quantity, 10);
      if (!comp) {
        setError("Uno de los componentes seleccionados ya no existe.");
        return;
      }
      if (Number.isNaN(qty) || qty <= 0) {
        setError(`Indica una cantidad válida mayor a 0 para "${comp.name}".`);
        return;
      }
      if (qty > comp.quantity) {
        setError(
          `No puedes prestar ${qty} uds. de "${comp.name}" porque solo hay ${comp.quantity} disponibles.`
        );
        return;
      }
      parsedItems.push({ component_id: comp.id, quantity: qty });
    }

    if (!studentName.trim() || !studentGroup.trim() || !classroom.trim()) {
      setError("Completa el nombre del alumno, grupo y salón/aula.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitLoan({
        items: parsedItems,
        student_name: studentName.trim(),
        student_group: studentGroup.trim(),
        classroom: classroom.trim(),
        departure_time: fromLocalDateTimeInputValue(departureLocal),
        expected_return_time: expectedReturnLocal
          ? fromLocalDateTimeInputValue(expectedReturnLocal)
          : null,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al registrar el préstamo.");
      // Actualiza referencias base tras error
      for (const row of rows) {
        const comp = componentMap.get(row.componentId);
        if (comp) baselineStockMapRef.current.set(comp.id, comp.quantity);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const totalUnitsRequested = rows.reduce((sum, r) => {
    const n = Number.parseInt(r.quantity, 10);
    return sum + (Number.isNaN(n) || n < 0 ? 0 : n);
  }, 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Registrar salida / préstamo de material
            </h2>
            <p className="text-xs text-slate-500">
              Puedes incluir uno o varios componentes para el mismo alumno en un solo pedido.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          {stockChangesInLive.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  ¡El inventario cambió mientras llenabas el formulario!
                </p>
                {stockChangesInLive.map((chg) => (
                  <p key={chg.name} className="mt-0.5">
                    <strong>{chg.name}</strong> pasó de <strong>{chg.before}</strong> a{" "}
                    <strong>{chg.after}</strong> unidades disponibles.
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {/* Lista de componentes a prestar */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Componentes del préstamo ({rows.length})
              </span>
              <button
                type="button"
                disabled={rows.length >= inStockComponents.length && inStockComponents.length > 0}
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar otro componente
              </button>
            </div>

            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const selectedComp = componentMap.get(row.componentId) ?? null;
                const parsedQty = Number.parseInt(row.quantity, 10);
                const exceedsStock =
                  selectedComp !== null &&
                  !Number.isNaN(parsedQty) &&
                  parsedQty > selectedComp.quantity;

                return (
                  <div
                    key={row.key}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-start">
                      <div className="sm:col-span-8">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Componente #{idx + 1} *
                        </label>
                        <select
                          required
                          value={row.componentId}
                          onChange={(e) =>
                            handleRowComponentChange(row.key, e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="">Selecciona un componente...</option>
                          {components.map((comp) => {
                            const takenElsewhere =
                              selectedIds.has(comp.id) && row.componentId !== comp.id;
                            return (
                              <option
                                key={comp.id}
                                value={comp.id}
                                disabled={comp.quantity <= 0 || takenElsewhere}
                              >
                                {comp.name} ({comp.quantity} disp.)
                                {takenElsewhere ? " — ya agregado" : ""}
                              </option>
                            );
                          })}
                        </select>
                        {selectedComp ? (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {selectedComp.location} — Disponible:{" "}
                              <strong
                                className={`font-mono ${
                                  selectedComp.quantity === 0
                                    ? "text-rose-600"
                                    : "text-emerald-700"
                                }`}
                              >
                                {selectedComp.quantity} uds.
                              </strong>
                            </span>
                            {selectedComp.tag ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getTagBadgeClasses(selectedComp.tag)}`}
                              >
                                <Tag className="h-2.5 w-2.5" />
                                {selectedComp.tag}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Cantidad *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={
                            selectedComp
                              ? Math.max(1, selectedComp.quantity)
                              : undefined
                          }
                          step={1}
                          required
                          value={row.quantity}
                          onChange={(e) =>
                            handleRowQuantityChange(row.key, e.target.value)
                          }
                          className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs focus:outline-none ${
                            exceedsStock
                              ? "border-rose-400 bg-rose-50 text-rose-800"
                              : "border-slate-300 text-slate-900 focus:border-indigo-500"
                          }`}
                        />
                        {exceedsStock && selectedComp ? (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600">
                            Máx: {selectedComp.quantity}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-end justify-end sm:col-span-1 sm:pt-5">
                        <button
                          type="button"
                          disabled={rows.length <= 1}
                          onClick={() => handleRemoveRow(row.key)}
                          title="Quitar componente"
                          className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre del alumno *
              </label>
              <input
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Ej. Sofía Martínez Hernández"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Grupo *
              </label>
              <input
                type="text"
                required
                value={studentGroup}
                onChange={(e) => setStudentGroup(e.target.value)}
                placeholder="Ej. 4°B Mecatrónica"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Salón / Aula *
              </label>
              <input
                type="text"
                required
                value={classroom}
                onChange={(e) => setClassroom(e.target.value)}
                placeholder="Ej. Laboratorio 204 / Aula C-12"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hora de salida *
              </label>
              <input
                type="datetime-local"
                required
                value={departureLocal}
                onChange={(e) => setDepartureLocal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hora estimada de regreso
              </label>
              <input
                type="datetime-local"
                value={expectedReturnLocal}
                onChange={(e) => setExpectedReturnLocal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Notas de la práctica o estado del equipo (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Práctica 3, incluye cables USB"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              Total a entregar:{" "}
              <strong className="font-mono text-slate-900">
                {totalUnitsRequested} uds.
              </strong>{" "}
              ({rows.length} {rows.length === 1 ? "componente" : "componentes"})
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || hasRowStockError}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Registrando salida..."
                  : rows.length > 1
                    ? `Confirmar préstamo (${rows.length} componentes)`
                    : "Confirmar préstamo"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
