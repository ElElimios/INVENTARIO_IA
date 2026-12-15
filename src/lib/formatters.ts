import type { ComponentItem, LoanRecord, StockStatus } from "@/types/inventory";

export function getStockStatus(component: Pick<ComponentItem, "quantity" | "low_stock_threshold">): StockStatus {
  if (component.quantity <= 0) return "out";
  if (component.quantity <= component.low_stock_threshold) return "low";
  return "available";
}

const TAG_BADGE_PALETTE = [
  "border-indigo-200 bg-indigo-50 text-indigo-700",
  "border-emerald-200 bg-emerald-50 text-emerald-700",
  "border-amber-200 bg-amber-50 text-amber-700",
  "border-sky-200 bg-sky-50 text-sky-700",
  "border-violet-200 bg-violet-50 text-violet-700",
  "border-rose-200 bg-rose-50 text-rose-700",
  "border-teal-200 bg-teal-50 text-teal-700",
  "border-orange-200 bg-orange-50 text-orange-700",
] as const;

export function getTagBadgeClasses(tag: string): string {
  const normalized = tag.trim().toLowerCase();
  if (!normalized) return "border-slate-200 bg-slate-100 text-slate-600";
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return TAG_BADGE_PALETTE[hash % TAG_BADGE_PALETTE.length];
}

export function getUniqueTags(
  components: Pick<ComponentItem, "tag">[]
): string[] {
  const set = new Set<string>();
  for (const comp of components) {
    const clean = (comp.tag ?? "").trim();
    if (clean) set.add(clean);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
}

export function toLocalDateTimeInputValue(dateInput?: string | Date | null): string {
  const date = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(date.getTime())) {
    return toLocalDateTimeInputValue(new Date());
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function fromLocalDateTimeInputValue(value: string): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadLoansCsv(loans: LoanRecord[], filename = "historial-prestamos.csv"): void {
  const headers = [
    "Estado",
    "Componente",
    "Ubicación",
    "Cantidad",
    "Alumno",
    "Grupo",
    "Salón / Aula",
    "Hora de salida",
    "Regreso estimado",
    "Hora de devolución",
    "Notas",
  ];
  const rows = loans.map((loan) => [
    loan.status === "active" ? "Activo" : "Devuelto",
    loan.component_name,
    loan.component_location,
    loan.quantity,
    loan.student_name,
    loan.student_group,
    loan.classroom,
    formatDateTime(loan.departure_time),
    formatDateTime(loan.expected_return_time),
    formatDateTime(loan.returned_at),
    loan.notes,
  ]);
  const csvContent =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
