"use client";

import { Plus, Tag, X } from "lucide-react";
import { useEffect, useState } from "react";
import { getTagBadgeClasses } from "@/lib/formatters";
import type {
  ComponentItem,
  ComponentPayload,
  ComponentTag,
  StorageLocation,
} from "@/types/inventory";

interface ComponentModalProps {
  isOpen: boolean;
  editingComponent: ComponentItem | null;
  locations: StorageLocation[];
  tags: ComponentTag[];
  onClose: () => void;
  onSave: (payload: ComponentPayload, editingId?: string) => Promise<void>;
  onManageTags?: () => void;
}

export function ComponentModal({
  isOpen,
  editingComponent,
  locations,
  tags,
  onClose,
  onSave,
  onManageTags,
}: ComponentModalProps) {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [creatingNewTag, setCreatingNewTag] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [location, setLocation] = useState("");
  const [creatingNewLocation, setCreatingNewLocation] = useState(false);
  const [details, setDetails] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setReason("");
    if (editingComponent) {
      setName(editingComponent.name);
      const existingTag = editingComponent.tag ?? "";
      setTag(existingTag);
      const tagExists =
        existingTag === "" || tags.some((t) => t.name === existingTag);
      setCreatingNewTag(!tagExists || tags.length === 0);
      setQuantity(String(editingComponent.quantity));
      setLowStockThreshold(String(editingComponent.low_stock_threshold));
      setLocation(editingComponent.location);
      const exists = locations.some((l) => l.name === editingComponent.location);
      setCreatingNewLocation(!exists && locations.length === 0);
      setDetails(editingComponent.details);
    } else {
      setName("");
      setTag("");
      setCreatingNewTag(tags.length === 0);
      setQuantity("1");
      setLowStockThreshold("5");
      setLocation(locations[0]?.name ?? "");
      setCreatingNewLocation(locations.length === 0);
      setDetails("");
    }
  }, [isOpen, editingComponent, locations, tags]);

  if (!isOpen) return null;

  const parsedQty = Number.parseInt(quantity, 10);
  const parsedThreshold = Number.parseInt(lowStockThreshold, 10);
  const quantityChanged =
    editingComponent !== null &&
    !Number.isNaN(parsedQty) &&
    parsedQty !== editingComponent.quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("El nombre del componente es obligatorio.");
      return;
    }
    if (!location.trim()) {
      setError("La ubicación física es obligatoria.");
      return;
    }
    if (Number.isNaN(parsedQty) || parsedQty < 0) {
      setError("La cantidad debe ser un número entero mayor o igual a 0.");
      return;
    }
    if (Number.isNaN(parsedThreshold) || parsedThreshold < 0) {
      setError("El umbral de stock bajo debe ser 0 o mayor.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          name: name.trim(),
          tag: tag.trim(),
          quantity: parsedQty,
          low_stock_threshold: parsedThreshold,
          location: location.trim(),
          details: details.trim(),
          reason: reason.trim(),
        },
        editingComponent?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el componente.");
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
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingComponent ? "Editar componente" : "Nuevo componente electrónico"}
            </h2>
            <p className="text-xs text-slate-500">
              {editingComponent
                ? "Actualiza ficha técnica, ubicación o cantidad disponible."
                : "Registra un nuevo artículo en el inventario compartido."}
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
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nombre del componente *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Arduino Uno R3, ESP32, Sensor DHT11, Resistencia 220Ω"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Tag className="h-3.5 w-3.5 text-indigo-600" />
                Etiqueta (opcional)
              </label>
              <div className="flex items-center gap-3">
                {tags.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingNewTag((prev) => {
                        const next = !prev;
                        if (next) {
                          setTag("");
                        } else if (
                          tag &&
                          !tags.some((t) => t.name === tag)
                        ) {
                          setTag("");
                        }
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    {creatingNewTag
                      ? "Elegir de la lista"
                      : "Nueva etiqueta"}
                  </button>
                ) : null}
                {onManageTags ? (
                  <button
                    type="button"
                    onClick={onManageTags}
                    className="text-[11px] font-medium text-slate-500 hover:text-indigo-600 hover:underline"
                  >
                    Gestionar lista
                  </button>
                ) : null}
              </div>
            </div>

            {creatingNewTag || tags.length === 0 ? (
              <input
                type="text"
                maxLength={40}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Ej. Sensor, Microcontrolador, Herramienta (se guardará en la lista)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            ) : (
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Sin etiqueta</option>
                {tags.map((item) => (
                  <option key={item.id} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}

            {tag.trim() ? (
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                <span>Etiqueta seleccionada:</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getTagBadgeClasses(tag.trim())}`}
                >
                  <Tag className="h-2.5 w-2.5" />
                  {tag.trim()}
                </span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cantidad disponible *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Alerta de stock bajo (mínimo)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {quantityChanged ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-amber-800">
                Motivo del ajuste de cantidad (opcional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej. Reposición de compra, conteo físico, pieza dañada"
                className="w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700">
                Gabinete / ubicación física *
              </label>
              {locations.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNewLocation((prev) => {
                      const next = !prev;
                      if (next) {
                        setLocation("");
                      } else {
                        setLocation(locations[0]?.name ?? "");
                      }
                      return next;
                    });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  {creatingNewLocation
                    ? "Elegir ubicación guardada"
                    : "Nuevo gabinete / lugar"}
                </button>
              ) : null}
            </div>

            {creatingNewLocation || locations.length === 0 ? (
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Gabinete A - Cajón 2 (se guardará para todos)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            ) : (
              <select
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un gabinete / ubicación...</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                    {loc.description ? ` — ${loc.description}` : ""}
                  </option>
                ))}
              </select>
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              Todas las ubicaciones nuevas se guardan automáticamente para todo el departamento.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Detalles técnicos (especificaciones, valor, modelo, notas)
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Ej. 5V, ATmega328P, incluye cable USB-B..."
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
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting
                ? "Guardando..."
                : editingComponent
                  ? "Guardar cambios"
                  : "Agregar componente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
