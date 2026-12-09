"use client";

import { Check, MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { ComponentItem, StorageLocation } from "@/types/inventory";

interface LocationsModalProps {
  isOpen: boolean;
  locations: StorageLocation[];
  components: ComponentItem[];
  onClose: () => void;
  onAddLocation: (name: string, description: string) => Promise<void>;
  onRenameLocation: (
    id: string,
    newName: string,
    newDescription: string
  ) => Promise<void>;
  onDeleteLocation: (location: StorageLocation) => Promise<void>;
}

export function LocationsModal({
  isOpen,
  locations,
  components,
  onClose,
  onAddLocation,
  onRenameLocation,
  onDeleteLocation,
}: LocationsModalProps) {
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const countByLocation = useMemo(() => {
    const map = new Map<string, number>();
    for (const comp of components) {
      map.set(comp.location, (map.get(comp.location) ?? 0) + 1);
    }
    return map;
  }, [components]);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) {
      setError("Escribe el nombre del gabinete, estante o lugar.");
      return;
    }
    setBusy(true);
    try {
      await onAddLocation(newName.trim(), newDescription.trim());
      setNewName("");
      setNewDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la ubicación.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (loc: StorageLocation) => {
    setEditingId(loc.id);
    setEditName(loc.name);
    setEditDescription(loc.description);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    setError(null);
    if (!editName.trim()) {
      setError("El nombre no puede quedar vacío.");
      return;
    }
    setBusy(true);
    try {
      await onRenameLocation(id, editName.trim(), editDescription.trim());
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (loc: StorageLocation) => {
    setError(null);
    setBusy(true);
    try {
      await onDeleteLocation(loc);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Gabinetes y lugares de almacenamiento compartidos
            </h2>
            <p className="text-xs text-slate-500">
              Todo lo que agregues o edites aquí queda guardado en tiempo real para todo el equipo.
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

        <div className="space-y-4 overflow-y-auto p-5">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <form
            onSubmit={handleAdd}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
          >
            <p className="text-xs font-semibold text-slate-700">
              Agregar nuevo gabinete / estante / lugar
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Gabinete D - Cajón 3"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Nota opcional (ej. Sensores y módulos I2C)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Guardar para todos
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {locations.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No hay ubicaciones guardadas todavía.
              </p>
            ) : (
              locations.map((loc) => {
                const isVirtual = loc.id.startsWith("virtual-");
                const usedCount = countByLocation.get(loc.name) ?? 0;
                const isEditing = editingId === loc.id;

                return (
                  <div
                    key={loc.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="flex-1 rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Descripción"
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveEdit(loc.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                            <span className="text-xs font-semibold text-slate-900">
                              {loc.name}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                              {usedCount} comp.
                            </span>
                          </div>
                          {loc.description ? (
                            <p className="mt-0.5 pl-5 text-[11px] text-slate-500">
                              {loc.description}
                            </p>
                          ) : null}
                        </div>

                        {!isVirtual ? (
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => startEdit(loc)}
                              title="Renombrar ubicación (actualiza componentes asociados)"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy || usedCount > 0}
                              onClick={() => void handleDelete(loc)}
                              title={
                                usedCount > 0
                                  ? "En uso por componentes"
                                  : "Eliminar ubicación"
                              }
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
