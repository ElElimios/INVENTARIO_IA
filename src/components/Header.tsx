"use client";

import {
  ArrowUpRight,
  Cpu,
  FileSpreadsheet,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  Tag,
  Upload,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { SessionUser } from "@/types/auth";
import type { ConnectionState } from "@/types/inventory";

interface HeaderProps {
  connectionState: ConnectionState;
  currentUser: SessionUser;
  onOpenUsersAdmin?: () => void;
  onLogout: () => void;
  onOpenLocations: () => void;
  onOpenTags: () => void;
  onExportExcel: () => void;
  onImportExcel: () => void;
  onOpenNewComponent: () => void;
  onOpenNewLoan: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function Header({
  connectionState,
  currentUser,
  onOpenUsersAdmin,
  onLogout,
  onOpenLocations,
  onOpenTags,
  onExportExcel,
  onImportExcel,
  onOpenNewComponent,
  onOpenNewLoan,
  onRefresh,
  isRefreshing,
}: HeaderProps) {
  const statusBadge = {
    realtime: {
      label: "Tiempo real activo",
      classes: "border-emerald-200 bg-emerald-50 text-emerald-700",
      dot: "bg-emerald-500 animate-pulse",
      icon: Wifi,
    },
    connecting: {
      label: "Conectando en vivo...",
      classes: "border-amber-200 bg-amber-50 text-amber-700",
      dot: "bg-amber-500 animate-pulse",
      icon: Wifi,
    },
    demo: {
      label: "Modo Demo Local",
      classes: "border-indigo-200 bg-indigo-50 text-indigo-700",
      dot: "bg-indigo-500",
      icon: Wifi,
    },
    error: {
      label: "Sin conexión Realtime",
      classes: "border-rose-200 bg-rose-50 text-rose-700",
      dot: "bg-rose-500",
      icon: WifiOff,
    },
  }[connectionState];

  const StatusIcon = statusBadge.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <Cpu className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                LabStock Electrónica
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadge.classes}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
                <StatusIcon className="h-3.5 w-3.5" />
                {statusBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Inventario compartido y control de préstamos en tiempo real del departamento
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span className="font-semibold text-slate-900">
              {currentUser.displayName}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                currentUser.role === "admin"
                  ? "bg-slate-900 text-emerald-400"
                  : "bg-indigo-100 text-indigo-700"
              }`}
            >
              {currentUser.role === "admin" ? "Admin" : "Operador"}
            </span>
          </div>

          {currentUser.role === "admin" && onOpenUsersAdmin ? (
            <button
              type="button"
              onClick={onOpenUsersAdmin}
              title="Administrar usuarios, contraseñas y Google Authenticator 2FA"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              Usuarios
            </button>
          ) : null}

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Sincronizar manualmente"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={onOpenLocations}
            title="Gestionar gabinetes y lugares de almacenamiento"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <MapPin className="h-3.5 w-3.5 text-indigo-600" />
            Gabinetes
          </button>

          <button
            type="button"
            onClick={onOpenTags}
            title="Añadir, renombrar o eliminar etiquetas de componentes"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Tag className="h-3.5 w-3.5 text-indigo-600" />
            Etiquetas
          </button>

          <button
            type="button"
            onClick={onImportExcel}
            title="Importar inventario desde Excel (.xlsx, hoja Inventario)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-700" />
            Importar Excel
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            title="Exportar inventario y préstamos a Excel (.xlsx con hojas Inventario y Prestamos)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 shadow-xs transition hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            Exportar Excel
          </button>

          <button
            type="button"
            onClick={onOpenNewComponent}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 sm:text-sm"
          >
            <Plus className="h-4 w-4 text-slate-600" />
            Nuevo componente
          </button>

          <button
            type="button"
            onClick={onOpenNewLoan}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:text-sm"
          >
            <ArrowUpRight className="h-4 w-4" />
            Registrar préstamo
          </button>
        </div>
      </div>
    </header>
  );
}
