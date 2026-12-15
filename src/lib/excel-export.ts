import * as XLSX from "xlsx";
import { formatDateTime, getStockStatus } from "@/lib/formatters";
import type {
  ComponentItem,
  ComponentPayload,
  LoanRecord,
} from "@/types/inventory";

export const INVENTORY_SHEET_NAME = "Inventario";
export const LOANS_SHEET_NAME = "Prestamos";

export const INVENTORY_IMPORT_REQUIRED_HEADERS = [
  "Nombre",
  "Cantidad",
  "Stock_Minimo",
  "Ubicacion",
] as const;

export const INVENTORY_IMPORT_HEADERS = [
  "Nombre",
  "Etiqueta",
  "Cantidad",
  "Stock_Minimo",
  "Ubicacion",
  "Detalles",
] as const;

export const INVENTORY_EXPORT_HEADERS = [
  "Nombre",
  "Etiqueta",
  "Cantidad",
  "Stock_Minimo",
  "Ubicacion",
  "Detalles",
  "Estado",
  "Ultima_Actualizacion",
] as const;

export const LOANS_EXPORT_HEADERS = [
  "Componente",
  "Ubicacion",
  "Cantidad",
  "Alumno",
  "Grupo",
  "Aula",
  "Fecha_Salida",
  "Devolucion_Esperada",
  "Fecha_Devolucion",
  "Estado",
  "Notas",
] as const;

const VALID_INVENTORY_HEADERS = new Set<string>(INVENTORY_EXPORT_HEADERS);

type CellValue = string | number;

function formatExcelDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const formatted = formatDateTime(iso);
  return formatted === "—" ? "" : formatted;
}

function formatTimestampForFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
}

function buildCleanSheet(
  headers: readonly string[],
  rows: CellValue[][]
): XLSX.WorkSheet {
  const aoa: CellValue[][] = [Array.from(headers), ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  worksheet["!cols"] = headers.map((header, colIdx) => {
    const maxLen = rows.reduce((max, row) => {
      const val = String(row[colIdx] ?? "");
      return Math.max(max, val.length);
    }, header.length);
    return { wch: Math.min(Math.max(maxLen + 4, 14), 52) };
  });

  worksheet["!rows"] = [{ hpt: 24 }];
  worksheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(rows.length, 1), c: headers.length - 1 },
    }),
  };

  return worksheet;
}

export interface ExportDatabaseInput {
  components: ComponentItem[];
  loans: LoanRecord[];
  includeOptionalInventoryColumns?: boolean;
}

export function buildExportWorkbook({
  components,
  loans,
  includeOptionalInventoryColumns = true,
}: ExportDatabaseInput): XLSX.WorkBook {
  const inventoryHeaders = includeOptionalInventoryColumns
    ? INVENTORY_EXPORT_HEADERS
    : INVENTORY_IMPORT_HEADERS;

  const inventoryRows: CellValue[][] = components.map((comp) => {
    const baseRow: CellValue[] = [
      comp.name,
      comp.tag || "",
      comp.quantity,
      comp.low_stock_threshold,
      comp.location,
      comp.details || "",
    ];

    if (!includeOptionalInventoryColumns) {
      return baseRow;
    }

    const status = getStockStatus(comp);
    const statusLabel =
      status === "out"
        ? "Agotado"
        : status === "low"
          ? "Stock bajo"
          : "Disponible";

    return [...baseRow, statusLabel, formatExcelDate(comp.updated_at)];
  });

  const loanRows: CellValue[][] = loans.map((loan) => [
    loan.component_name,
    loan.component_location || "",
    loan.quantity,
    loan.student_name,
    loan.student_group,
    loan.classroom,
    formatExcelDate(loan.departure_time),
    formatExcelDate(loan.expected_return_time),
    formatExcelDate(loan.returned_at),
    loan.status === "active" ? "Activo" : "Devuelto",
    loan.notes || "",
  ]);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    buildCleanSheet(inventoryHeaders, inventoryRows),
    INVENTORY_SHEET_NAME
  );
  XLSX.utils.book_append_sheet(
    workbook,
    buildCleanSheet(LOANS_EXPORT_HEADERS, loanRows),
    LOANS_SHEET_NAME
  );

  return workbook;
}

export function exportDatabaseToExcel(input: ExportDatabaseInput): string {
  const workbook = buildExportWorkbook(input);
  const filename = `LabStock-Inventario-${formatTimestampForFilename()}.xlsx`;
  XLSX.writeFile(workbook, filename);
  return filename;
}

export function downloadInventoryTemplate(): string {
  const workbook = XLSX.utils.book_new();
  const sampleRows: CellValue[][] = [];
  XLSX.utils.book_append_sheet(
    workbook,
    buildCleanSheet(INVENTORY_IMPORT_HEADERS, sampleRows),
    INVENTORY_SHEET_NAME
  );
  const filename = "LabStock-Plantilla-Inventario.xlsx";
  XLSX.writeFile(workbook, filename);
  return filename;
}

export interface ParsedInventoryRow {
  rowNumber: number;
  payload: ComponentPayload;
}

export interface InventoryImportError {
  rowNumber: number;
  message: string;
}

export interface InventoryExcelParseResult {
  validRows: ParsedInventoryRow[];
  errors: InventoryImportError[];
  headerErrors: string[];
  totalNonEmptyRows: number;
}

function parseStrictNonNegativeInt(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0) return null;
    return raw;
  }
  const text = String(raw ?? "").trim();
  if (!text || !/^\d+$/.test(text)) return null;
  const parsed = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  return parsed;
}

function cellText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  return String(raw).trim();
}

export function parseInventoryWorkbookBuffer(
  buffer: ArrayBuffer
): InventoryExcelParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });

  const sheetName = workbook.SheetNames.find(
    (name) => name.trim() === INVENTORY_SHEET_NAME
  );

  if (!sheetName) {
    return {
      validRows: [],
      errors: [],
      headerErrors: [
        `No se encontró la hoja "${INVENTORY_SHEET_NAME}" en el archivo Excel.`,
      ],
      totalNonEmptyRows: 0,
    };
  }

  const sheet = workbook.Sheets[sheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: true,
  });

  if (rawMatrix.length === 0) {
    return {
      validRows: [],
      errors: [],
      headerErrors: [
        `La hoja "${INVENTORY_SHEET_NAME}" está vacía. Debe incluir los encabezados: ${INVENTORY_IMPORT_HEADERS.join(", ")}.`,
      ],
      totalNonEmptyRows: 0,
    };
  }

  const rawHeaders = (rawMatrix[0] ?? []).map((cell) => cellText(cell));
  const headerIndex = new Map<string, number>();
  const headerErrors: string[] = [];
  const seenHeaders = new Set<string>();

  rawHeaders.forEach((header, idx) => {
    if (!header) return;
    if (!VALID_INVENTORY_HEADERS.has(header)) {
      headerErrors.push(
        `Columna no reconocida "${header}" (columna ${idx + 1}). Encabezados válidos: ${INVENTORY_EXPORT_HEADERS.join(", ")}.`
      );
      return;
    }
    if (seenHeaders.has(header)) {
      headerErrors.push(`El encabezado "${header}" está repetido.`);
      return;
    }
    seenHeaders.add(header);
    headerIndex.set(header, idx);
  });

  const missingHeaders = INVENTORY_IMPORT_REQUIRED_HEADERS.filter(
    (req) => !headerIndex.has(req)
  );
  if (missingHeaders.length > 0) {
    headerErrors.push(
      `Faltan encabezados obligatorios en la hoja "${INVENTORY_SHEET_NAME}": ${missingHeaders.join(", ")}.`
    );
  }

  if (headerErrors.length > 0) {
    return {
      validRows: [],
      errors: [],
      headerErrors,
      totalNonEmptyRows: 0,
    };
  }

  const nameCol = headerIndex.get("Nombre")!;
  const tagCol = headerIndex.get("Etiqueta");
  const qtyCol = headerIndex.get("Cantidad")!;
  const minStockCol = headerIndex.get("Stock_Minimo")!;
  const locationCol = headerIndex.get("Ubicacion")!;
  const detailsCol = headerIndex.get("Detalles");

  const validRows: ParsedInventoryRow[] = [];
  const errors: InventoryImportError[] = [];
  const seenNames = new Map<string, number>();
  let totalNonEmptyRows = 0;

  for (let i = 1; i < rawMatrix.length; i++) {
    const row = rawMatrix[i] ?? [];
    const rowNumber = i + 1;

    const relevantCells = [
      row[nameCol],
      tagCol !== undefined ? row[tagCol] : "",
      row[qtyCol],
      row[minStockCol],
      row[locationCol],
      detailsCol !== undefined ? row[detailsCol] : "",
    ];

    const isRowEmpty = relevantCells.every((cell) => cellText(cell) === "");
    if (isRowEmpty) continue;

    totalNonEmptyRows++;

    const name = cellText(row[nameCol]);
    const tag = tagCol !== undefined ? cellText(row[tagCol]) : "";
    const location = cellText(row[locationCol]);
    const details = detailsCol !== undefined ? cellText(row[detailsCol]) : "";
    const qtyRaw = row[qtyCol];
    const minStockRaw = row[minStockCol];

    const rowIssues: string[] = [];

    if (!name) {
      rowIssues.push("Nombre es obligatorio");
    }

    const quantity = parseStrictNonNegativeInt(qtyRaw);
    if (cellText(qtyRaw) === "") {
      rowIssues.push("Cantidad es obligatoria");
    } else if (quantity === null) {
      rowIssues.push("Cantidad debe ser un número entero mayor o igual a 0");
    }

    const lowStockThreshold = parseStrictNonNegativeInt(minStockRaw);
    if (cellText(minStockRaw) === "") {
      rowIssues.push("Stock_Minimo es obligatorio");
    } else if (lowStockThreshold === null) {
      rowIssues.push("Stock_Minimo debe ser un número entero mayor o igual a 0");
    }

    if (!location) {
      rowIssues.push("Ubicacion es obligatoria");
    }

    if (name) {
      const key = name.toLowerCase();
      const firstRow = seenNames.get(key);
      if (firstRow !== undefined) {
        rowIssues.push(
          `Nombre repetido en el archivo ("${name}" ya aparece en la fila ${firstRow})`
        );
      } else {
        seenNames.set(key, rowNumber);
      }
    }

    if (rowIssues.length > 0) {
      errors.push({
        rowNumber,
        message: rowIssues.join("; "),
      });
      continue;
    }

    validRows.push({
      rowNumber,
      payload: {
        name,
        tag,
        quantity: quantity!,
        low_stock_threshold: lowStockThreshold!,
        location,
        details,
      },
    });
  }

  return {
    validRows,
    errors,
    headerErrors: [],
    totalNonEmptyRows,
  };
}
