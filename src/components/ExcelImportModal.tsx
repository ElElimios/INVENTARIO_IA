"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  downloadInventoryTemplate,
  INVENTORY_IMPORT_HEADERS,
  INVENTORY_IMPORT_REQUIRED_HEADERS,
  INVENTORY_SHEET_NAME,
  type InventoryExcelParseResult,
  parseInventoryWorkbookBuffer,
} from "@/lib/excel-export";
import type { ComponentItem, ComponentPayload } from "@/types/inventory";

interface ExcelImportModalProps {
  isOpen: boolean;
  existingComponents: ComponentItem[];
  onClose: () => void;
  onImport: (
    rows: ComponentPayload[],
    mode: "upsert" | "create_only"
  ) => Promise<{ created: number; updated: number; skipped: number }>;
}

export function ExcelImportModal({
  isOpen,
  existingComponents,
  onClose,
  onImport,
}: ExcelImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseResult, setParseResult] =
    useState<InventoryExcelParseResult | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"upsert" | "create_only">(
    "upsert"
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFileName(null);
    setParseResult(null);
    setReadError(null);
    setImportMode("upsert");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [isOpen]);

  const existingByName = useMemo(
    () =>
      new Map(
        existingComponents.map((c) => [c.name.trim().toLowerCase(), c])
      ),
    [existingComponents]
  );

  const previewStats = useMemo(() => {
    if (!parseResult) return { toCreate: 0, toUpdate: 0, toSkip: 0 };
    let toCreate = 0;
    let toUpdate = 0;
    let toSkip = 0;

    for (const row of parseResult.validRows) {
      const existing = existingByName.get(
        row.payload.name.trim().toLowerCase()
      );
      if (!existing) {
        toCreate++;
      } else if (importMode === "create_only") {
        toSkip++;
      } else {
        const unchanged =
          existing.name === row.payload.name &&
          existing.tag === row.payload.tag &&
          existing.quantity === row.payload.quantity &&
          existing.low_stock_threshold === row.payload.low_stock_threshold &&
          existing.location === row.payload.location &&
          existing.details === row.payload.details;
        if (unchanged) {
          toSkip++;
        } else {
          toUpdate++;
        }
      }
    }

    return { toCreate, toUpdate, toSkip };
  }, [parseResult, existingByName, importMode]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setReadError(null);

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseInventoryWorkbookBuffer(buffer);
      setParseResult(parsed);
    } catch (err) {
      setParseResult(null);
      setReadError(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo Excel seleccionado."
      );
    }
  };

  const hasValidationErrors =
    parseResult !== null &&
    (parseResult.headerErrors.length > 0 || parseResult.errors.length > 0);

  const canImport =
    parseResult !== null &&
    !hasValidationErrors &&
    parseResult.validRows.length > 0 &&
    !submitting;

  const handleConfirmImport = async () => {
    if (!canImport || !parseResult) return;
    setSubmitting(true);
    setReadError(null);
    try {
      await onImport(
        parseResult.validRows.map((r) => r.payload),
        importMode
      );
      onClose();
    } catch (err) {
      setReadError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al guardar los componentes importados."
      );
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
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Importar inventario desde Excel
              </h2>
              <p className="text-xs text-slate-500">
                Lee la hoja <code className="font-mono font-semibold text-slate-700">{INVENTORY_SHEET_NAME}</code> con encabezados fijos en español.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Formato esperado + descarga de plantilla */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-slate-800">
                Columnas esperadas en la hoja &ldquo;{INVENTORY_SHEET_NAME}&rdquo;:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {INVENTORY_IMPORT_HEADERS.map((col) => {
                  const isRequired = (
                    INVENTORY_IMPORT_REQUIRED_HEADERS as readonly string[]
                  ).includes(col);
                  return (
                    <span
                      key={col}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        isRequired
                          ? "border-indigo-200 bg-indigo-50 text-indigo-800"
                          : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {col}
                      {isRequired ? " *" : " (opcional)"}
                    </span>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Si importas un archivo exportado, <code className="font-mono">Estado</code> y{" "}
                <code className="font-mono">Ultima_Actualizacion</code> se ignoran automáticamente.
              </p>
            </div>

            <button
              type="button"
              onClick={() => downloadInventoryTemplate()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-indigo-600" />
              Descargar plantilla
            </button>
          </div>

          {/* Selector de archivo y modo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
              <Upload className="h-6 w-6 text-indigo-600" />
              <span className="mt-2 text-xs font-semibold text-slate-800">
                {fileName ? fileName : "Seleccionar archivo .xlsx"}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                Haz clic para buscar en tu equipo
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-3.5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Si el componente ya existe (mismo Nombre):
              </label>
              <select
                value={importMode}
                onChange={(e) =>
                  setImportMode(e.target.value as "upsert" | "create_only")
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="upsert">
                  Actualizar cantidad, ubicación, stock mínimo y detalles
                </option>
                <option value="create_only">
                  Omitir existentes (solo agregar componentes nuevos)
                </option>
              </select>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Las ubicaciones nuevas se registrarán automáticamente en Gabinetes.
              </p>
            </div>
          </div>

          {readError ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{readError}</span>
            </div>
          ) : null}

          {parseResult ? (
            <div className="space-y-3">
              {/* Errores de encabezado */}
              {parseResult.headerErrors.length > 0 ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-800">
                    <AlertCircle className="h-4 w-4" />
                    Encabezados o estructura incorrecta
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5">
                    {parseResult.headerErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Errores por fila */}
              {parseResult.errors.length > 0 ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-800">
                    <AlertCircle className="h-4 w-4" />
                    Se encontraron {parseResult.errors.length} fila(s) con errores — corrige el Excel antes de importar:
                  </div>
                  <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">
                    {parseResult.errors.map((err) => (
                      <li key={`${err.rowNumber}-${err.message}`}>
                        <strong>Fila {err.rowNumber}:</strong> {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Sin filas */}
              {parseResult.headerErrors.length === 0 &&
              parseResult.totalNonEmptyRows === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900">
                  La hoja &ldquo;{INVENTORY_SHEET_NAME}&rdquo; tiene encabezados válidos, pero no contiene filas con datos para importar.
                </div>
              ) : null}

              {/* Resumen y vista previa */}
              {parseResult.validRows.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {parseResult.validRows.length} fila(s) válida(s) leída(s)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-800">
                        {previewStats.toCreate} nuevo(s)
                      </span>
                      <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-indigo-800">
                        {previewStats.toUpdate} a actualizar
                      </span>
                      {previewStats.toSkip > 0 ? (
                        <span className="rounded-md bg-slate-200 px-2 py-0.5 text-slate-700">
                          {previewStats.toSkip} sin cambios / omitido(s)
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Fila</th>
                          <th className="px-3 py-2">Acción</th>
                          <th className="px-3 py-2">Nombre</th>
                          <th className="px-3 py-2">Etiqueta</th>
                          <th className="px-3 py-2 text-center">Cantidad</th>
                          <th className="px-3 py-2 text-center">Stock_Minimo</th>
                          <th className="px-3 py-2">Ubicacion</th>
                          <th className="px-3 py-2">Detalles</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parseResult.validRows.map(({ rowNumber, payload }) => {
                          const existing = existingByName.get(
                            payload.name.trim().toLowerCase()
                          );
                          const isUnchanged =
                            existing &&
                            existing.name === payload.name &&
                            existing.tag === payload.tag &&
                            existing.quantity === payload.quantity &&
                            existing.low_stock_threshold ===
                              payload.low_stock_threshold &&
                            existing.location === payload.location &&
                            existing.details === payload.details;

                          const actionBadge = !existing
                            ? {
                                label: "Nuevo",
                                cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
                              }
                            : importMode === "create_only" || isUnchanged
                              ? {
                                  label: isUnchanged ? "Igual" : "Omitir",
                                  cls: "bg-slate-100 text-slate-600 border-slate-200",
                                }
                              : {
                                  label: "Actualizar",
                                  cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
                                };

                          return (
                            <tr key={rowNumber} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2 font-mono text-slate-400">
                                {rowNumber}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${actionBadge.cls}`}
                                >
                                  {actionBadge.label}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-900">
                                {payload.name}
                              </td>
                              <td className="px-3 py-2 text-slate-600">
                                {payload.tag || "—"}
                              </td>
                              <td className="px-3 py-2 text-center font-mono">
                                {payload.quantity}
                              </td>
                              <td className="px-3 py-2 text-center font-mono">
                                {payload.low_stock_threshold}
                              </td>
                              <td className="px-3 py-2 text-slate-700">
                                {payload.location}
                              </td>
                              <td className="max-w-[180px] truncate px-3 py-2 text-slate-500">
                                {payload.details || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canImport}
            onClick={() => void handleConfirmImport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" />
            {submitting
              ? "Importando..."
              : `Importar ${parseResult?.validRows.length ?? 0} fila(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
