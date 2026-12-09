import * as XLSX from "xlsx";
import { formatDateTime, getStockStatus } from "@/lib/formatters";
import type {
  ComponentItem,
  InventoryMovement,
  LoanRecord,
} from "@/types/inventory";

const MOVEMENT_TYPE_LABELS: Record<InventoryMovement["movement_type"], string> = {
  create: "Alta de componente",
  update: "Edición de ficha",
  adjust: "Ajuste de stock",
  loan_out: "Salida por préstamo",
  loan_return: "Ingreso por devolución",
  delete: "Baja de componente",
};

function buildSheetWithAutoWidths(rows: Record<string, string | number>[]): XLSX.WorkSheet {
  const safeRows = rows.length > 0 ? rows : [{ Mensaje: "Sin registros disponibles" }];
  const worksheet = XLSX.utils.json_to_sheet(safeRows);

  const keys = Object.keys(safeRows[0]);
  worksheet["!cols"] = keys.map((key) => {
    const maxLen = safeRows.reduce((max, row) => {
      const val = String(row[key] ?? "");
      return Math.max(max, val.length);
    }, key.length);
    return { wch: Math.min(Math.max(maxLen + 3, 12), 52) };
  });

  return worksheet;
}

export interface ExportDatabaseInput {
  components: ComponentItem[];
  loans: LoanRecord[];
  movements: InventoryMovement[];
}

export function exportDatabaseToExcel({
  components,
  loans,
  movements,
}: ExportDatabaseInput): string {
  // Calcula unidades prestadas activamente por componente
  const activeLoanQtyByComponent = new Map<string, number>();
  for (const loan of loans) {
    if (loan.status === "active" && loan.component_id) {
      activeLoanQtyByComponent.set(
        loan.component_id,
        (activeLoanQtyByComponent.get(loan.component_id) ?? 0) + loan.quantity
      );
    }
  }

  // Hoja 1: Inventario (bitácora de movimientos de inventario de la BD)
  const inventoryRows = movements.map((mov) => ({
    "Fecha y hora": formatDateTime(mov.created_at),
    "Tipo de movimiento": MOVEMENT_TYPE_LABELS[mov.movement_type] ?? mov.movement_type,
    Componente: mov.component_name,
    "Cambio (+/-)": mov.quantity_delta,
    "Stock resultante": mov.quantity_after ?? "—",
    Descripción: mov.description,
    Responsable: mov.actor_name,
  }));

  // Hoja 2: Prestamos (registro completo de salidas y devoluciones)
  const loanRows = loans.map((loan) => ({
    "ID Pedido": loan.loan_group_id ? loan.loan_group_id.slice(0, 8) : loan.id.slice(0, 8),
    Estado: loan.status === "active" ? "Activo" : "Devuelto",
    Componente: loan.component_name,
    "Ubicación / Gabinete": loan.component_location || "—",
    Cantidad: loan.quantity,
    Alumno: loan.student_name,
    Grupo: loan.student_group,
    "Salón / Aula": loan.classroom,
    "Hora de salida": formatDateTime(loan.departure_time),
    "Regreso estimado": formatDateTime(loan.expected_return_time),
    "Hora de devolución": formatDateTime(loan.returned_at),
    Notas: loan.notes || "",
  }));

  // Hoja 3: Componentes (catálogo completo y existencias actuales)
  const componentRows = components.map((comp) => {
    const status = getStockStatus(comp);
    const inLoan = activeLoanQtyByComponent.get(comp.id) ?? 0;
    return {
      Nombre: comp.name,
      "Ubicación / Gabinete": comp.location,
      "Cantidad disponible": comp.quantity,
      "En préstamo activo": inLoan,
      "Total físico": comp.quantity + inLoan,
      "Stock mínimo": comp.low_stock_threshold,
      Estado:
        status === "out"
          ? "Agotado"
          : status === "low"
            ? "Stock bajo"
            : "Disponible",
      "Detalles técnicos": comp.details || "",
      "Fecha de registro": formatDateTime(comp.created_at),
      "Última actualización": formatDateTime(comp.updated_at),
    };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    buildSheetWithAutoWidths(inventoryRows),
    "Inventario"
  );
  XLSX.utils.book_append_sheet(
    workbook,
    buildSheetWithAutoWidths(loanRows),
    "Prestamos"
  );
  XLSX.utils.book_append_sheet(
    workbook,
    buildSheetWithAutoWidths(componentRows),
    "Componentes"
  );

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const filename = `LabStock-BaseDeDatos-${stamp}.xlsx`;

  XLSX.writeFile(workbook, filename);
  return filename;
}
