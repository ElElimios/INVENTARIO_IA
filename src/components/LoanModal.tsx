"use client";

import { AlertTriangle, MapPin, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fromLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from "@/lib/formatters";
import type { ComponentItem, LoanPayload } from "@/types/inventory";

interface LoanModalProps {
  isOpen: boolean;
  components: ComponentItem[];
  preselectedComponentId: string | null;
  onClose: () => void;
  onSubmitLoan: (payload: LoanPayload) => Promise<void>;
}

export function LoanModal({
  isOpen,
  components,
  preselectedComponentId,
  onClose,
  onSubmitLoan,
}: LoanModalProps) {
  const [componentId, setComponentId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [studentName, setStudentName] = useState("");
  const [studentGroup, setStudentGroup] = useState("");
  const [classroom, setClassroom] = useState("");
  const [departureLocal, setDepartureLocal] = useState("");
  const [expectedReturnLocal, setExpectedReturnLocal] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Almacena el stock observado al seleccionar el componente para avisar si cambia en vivo
  const baselineStockRef = useRef<{ id: string; quantity: number } | null>(null);

  const availableComponents = useMemo(
    () => components.filter((c) => c.quantity > 0 || c.id === componentId),
    [components, componentId]
  );

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === componentId) ?? null,
    [components, componentId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const now = new Date();
    const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60_000);
    setDepartureLocal(toLocalDateTimeInputValue(now));
    setExpectedReturnLocal(toLocalDateTimeInputValue(twoHoursLater));
    setQuantity("1");
    setStudentName("");
    setStudentGroup("");
    setClassroom("");
    setNotes("");

    const initialTarget =
      (preselectedComponentId &&
        components.find((c) => c.id === preselectedComponentId)) ||
      components.find((c) => c.quantity > 0) ||
      null;

    if (initialTarget) {
      setComponentId(initialTarget.id);
      baselineStockRef.current = {
        id: initialTarget.id,
        quantity: initialTarget.quantity,
      };
    } else {
      setComponentId("");
      baselineStockRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedComponentId]);

  if (!isOpen) return null;

  const handleSelectComponent = (nextId: string) => {
    setComponentId(nextId);
    setError(null);
    const comp = components.find((c) => c.id === nextId);
    baselineStockRef.current = comp ? { id: comp.id, quantity: comp.quantity } : null;
  };

  const stockChangedInLive =
    selectedComponent !== null &&
    baselineStockRef.current !== null &&
    baselineStockRef.current.id === selectedComponent.id &&
    baselineStockRef.current.quantity !== selectedComponent.quantity;

  const parsedQty = Number.parseInt(quantity, 10);
  const exceedsStock =
    selectedComponent !== null &&
    !Number.isNaN(parsedQty) &&
    parsedQty > selectedComponent.quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedComponent) {
      setError("Selecciona un componente disponible para prestar.");
      return;
    }
    if (Number.isNaN(parsedQty) || parsedQty <= 0) {
      setError("La cantidad a prestar debe ser al menos 1 unidad.");
      return;
    }
    if (parsedQty > selectedComponent.quantity) {
      setError(
        `No puedes prestar ${parsedQty} uds. porque solo hay ${selectedComponent.quantity} disponibles.`
      );
      return;
    }
    if (!studentName.trim() || !studentGroup.trim() || !classroom.trim()) {
      setError("Completa el nombre del alumno, grupo y salón/aula.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitLoan({
        component_id: selectedComponent.id,
        quantity: parsedQty,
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
      if (selectedComponent) {
        baselineStockRef.current = {
          id: selectedComponent.id,
          quantity: selectedComponent.quantity,
        };
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Registrar salida / préstamo de material
            </h2>
            <p className="text-xs text-slate-500">
              El stock disponible se descontará automáticamente al confirmar.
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

          {stockChangedInLive && selectedComponent && baselineStockRef.current ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  ¡El inventario cambió mientras llenabas el formulario!
                </p>
                <p className="mt-0.5">
                  El stock de <strong>{selectedComponent.name}</strong> pasó de{" "}
                  <strong>{baselineStockRef.current.quantity}</strong> a{" "}
                  <strong>{selectedComponent.quantity}</strong> unidades disponibles.
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Componente electrónico *
              </label>
              <select
                required
                value={componentId}
                onChange={(e) => handleSelectComponent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un componente...</option>
                {availableComponents.map((comp) => (
                  <option key={comp.id} value={comp.id} disabled={comp.quantity <= 0}>
                    {comp.name} ({comp.quantity} disp.)
                  </option>
                ))}
              </select>
              {selectedComponent ? (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <MapPin className="h-3 w-3" />
                  Ubicación: {selectedComponent.location} — Disponible:{" "}
                  <strong
                    className={`font-mono ${
                      selectedComponent.quantity === 0
                        ? "text-rose-600"
                        : "text-emerald-700"
                    }`}
                  >
                    {selectedComponent.quantity} uds.
                  </strong>
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cantidad a prestar *
              </label>
              <input
                type="number"
                min={1}
                max={selectedComponent ? Math.max(1, selectedComponent.quantity) : undefined}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 ${
                  exceedsStock
                    ? "border-rose-400 bg-rose-50 text-rose-800 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-slate-300 text-slate-900 focus:border-indigo-500 focus:ring-indigo-500/20"
                }`}
              />
              {exceedsStock && selectedComponent ? (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">
                  Máximo disponible: {selectedComponent.quantity}
                </p>
              ) : null}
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
              placeholder="Ej. Práctica 3, incluye cable USB"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                exceedsStock ||
                !selectedComponent ||
                selectedComponent.quantity <= 0
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Registrando salida..." : "Confirmar préstamo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
