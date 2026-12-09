"use client";

import { CheckCircle2, MapPin, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  formatDateTime,
  fromLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from "@/lib/formatters";
import type { LoanRecord } from "@/types/inventory";

interface ReturnConfirmModalProps {
  loan: LoanRecord | null;
  onClose: () => void;
  onConfirmReturn: (loanId: string, returnedAtIso: string) => Promise<void>;
}

export function ReturnConfirmModal({
  loan,
  onClose,
  onConfirmReturn,
}: ReturnConfirmModalProps) {
  const [returnedAtLocal, setReturnedAtLocal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loan) return;
    setError(null);
    setSubmitting(false);
    setReturnedAtLocal(toLocalDateTimeInputValue(new Date()));
  }, [loan]);

  if (!loan) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await onConfirmReturn(loan.id, fromLocalDateTimeInputValue(returnedAtLocal));
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo confirmar la devolución."
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-emerald-100 p-1.5 text-emerald-700">
              <RotateCcw className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Confirmar devolución
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 p-5">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">
                {loan.component_name}
              </span>
              <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono font-bold text-emerald-800">
                +{loan.quantity} uds.
              </span>
            </div>
            <p className="text-slate-600">
              Alumno: <strong>{loan.student_name}</strong> ({loan.student_group})
            </p>
            <p className="text-slate-600">
              Salón / Aula: <strong>{loan.classroom}</strong>
            </p>
            <p className="text-slate-500">
              Salida registrada: {formatDateTime(loan.departure_time)}
            </p>
            {loan.component_location ? (
              <p className="flex items-center gap-1 pt-1 font-medium text-indigo-700">
                <MapPin className="h-3.5 w-3.5" />
                Ubicar de regreso en: {loan.component_location}
              </p>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Hora de regreso *
            </label>
            <input
              type="datetime-local"
              required
              value={returnedAtLocal}
              onChange={(e) => setReturnedAtLocal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Al confirmar, el préstamo pasará a estado <strong>Devuelto</strong> y se
            sumarán <strong>{loan.quantity}</strong> unidades al inventario disponible
            de forma atómica.
          </p>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Confirmando..." : "Confirmar devolución"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
