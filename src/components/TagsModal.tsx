"use client";

import { Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { getTagBadgeClasses } from "@/lib/formatters";
import type { ComponentItem, ComponentTag } from "@/types/inventory";

interface TagsModalProps {
  isOpen: boolean;
  tags: ComponentTag[];
  components: ComponentItem[];
  onClose: () => void;
  onAddTag: (name: string) => Promise<void>;
  onRenameTag: (id: string, newName: string) => Promise<void>;
  onDeleteTag: (tag: ComponentTag) => Promise<void>;
}

export function TagsModal({
  isOpen,
  tags,
  components,
  onClose,
  onAddTag,
  onRenameTag,
  onDeleteTag,
}: TagsModalProps) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const countByTag = useMemo(() => {
    const map = new Map<string, number>();
    for (const comp of components) {
      const clean = (comp.tag ?? "").trim();
      if (clean) {
        map.set(clean, (map.get(clean) ?? 0) + 1);
      }
    }
    return map;
  }, [components]);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = newName.trim();
    if (!clean) {
      setError("Escribe el nombre de la etiqueta.");
      return;
    }
    setBusy(true);
    try {
      await onAddTag(clean);
      setNewName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la etiqueta.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (tag: ComponentTag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setConfirmDeleteId(null);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    setError(null);
    const clean = editName.trim();
    if (!clean) {
      setError("El nombre de la etiqueta no puede quedar vacío.");
      return;
    }
    setBusy(true);
    try {
      await onRenameTag(id, clean);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la etiqueta.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (tag: ComponentTag) => {
    setError(null);
    setBusy(true);
    try {
      await onDeleteTag(tag);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la etiqueta.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Etiquetas compartidas de componentes
            </h2>
            <p className="text-xs text-slate-500">
              Administra la lista de etiquetas para clasificar cada elemento del laboratorio.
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
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
          >
            <p className="text-xs font-semibold text-slate-700">
              Añadir nueva etiqueta
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                maxLength={40}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Sensor, Microcontrolador, Herramienta..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir etiqueta
              </button>
            </div>
            {newName.trim() ? (
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span>Vista previa:</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getTagBadgeClasses(newName.trim())}`}
                >
                  <Tag className="h-2.5 w-2.5" />
                  {newName.trim()}
                </span>
              </div>
            ) : null}
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {tags.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No hay etiquetas registradas todavía. Añade una arriba para comenzar.
              </p>
            ) : (
              tags.map((tag) => {
                const isVirtual = tag.id.startsWith("virtual-tag-");
                const usedCount = countByTag.get(tag.name) ?? 0;
                const isEditing = editingId === tag.id;
                const isConfirmingDelete = confirmDeleteId === tag.id;

                return (
                  <div
                    key={tag.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="flex-1 rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveEdit(tag.id)}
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
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getTagBadgeClasses(tag.name)}`}
                          >
                            <Tag className="h-3 w-3" />
                            {tag.name}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                            {usedCount} comp.
                          </span>
                        </div>

                        {!isVirtual ? (
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1">
                                <span className="text-[11px] font-medium text-rose-800">
                                  ¿Quitar de {usedCount} comp.?
                                </span>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDelete(tag)}
                                  className="text-xs font-semibold text-rose-700 hover:underline"
                                >
                                  Sí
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
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => startEdit(tag)}
                                  title="Renombrar etiqueta (actualiza componentes asociados)"
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    if (usedCount > 0) {
                                      setConfirmDeleteId(tag.id);
                                    } else {
                                      void handleDelete(tag);
                                    }
                                  }}
                                  title={
                                    usedCount > 0
                                      ? `Eliminar etiqueta (se quitará de ${usedCount} componente(s))`
                                      : "Eliminar etiqueta"
                                  }
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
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
