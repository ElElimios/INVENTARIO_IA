"use client";

import {
  AlertTriangle,
  ClipboardList,
  Cpu,
  Database,
  History,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ActiveLoansPanel } from "@/components/ActiveLoansPanel";
import { ComponentModal } from "@/components/ComponentModal";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { Header } from "@/components/Header";
import { HistoryView } from "@/components/HistoryView";
import {
  type AvailabilityFilter,
  InventoryTable,
} from "@/components/InventoryTable";
import { LoanModal } from "@/components/LoanModal";
import { LocationsModal } from "@/components/LocationsModal";
import { ReturnConfirmModal } from "@/components/ReturnConfirmModal";
import { StatsOverview } from "@/components/StatsOverview";
import { TagsModal } from "@/components/TagsModal";
import { ToastContainer } from "@/components/ToastContainer";
import { UsersAdminModal } from "@/components/UsersAdminModal";
import { useRealtimeInventory } from "@/hooks/useRealtimeInventory";
import { logClientActivity } from "@/lib/activity-logger";
import { exportDatabaseToExcel } from "@/lib/excel-export";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import type { SessionUser } from "@/types/auth";
import type {
  ComponentItem,
  ComponentPayload,
  LoanRecord,
} from "@/types/inventory";

type MainTab = "inventory" | "active_loans" | "history";

interface DashboardAppProps {
  currentUser: SessionUser;
}

export function DashboardApp({ currentUser }: DashboardAppProps) {
  const router = useRouter();
  const actorName = `${currentUser.displayName} (@${currentUser.username})`;
  const [activeTab, setActiveTab] = useState<MainTab>("inventory");
  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] =
    useState<AvailabilityFilter>("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [showDemoBanner, setShowDemoBanner] = useState(true);

  // Modales
  const [locationsModalOpen, setLocationsModalOpen] = useState(false);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [componentModalOpen, setComponentModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] =
    useState<ComponentItem | null>(null);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [preselectedComponentId, setPreselectedComponentId] = useState<
    string | null
  >(null);
  const [loansToReturn, setLoansToReturn] = useState<LoanRecord[] | null>(null);

  const {
    locations,
    tags,
    components,
    loans,
    movements,
    activityLogs,
    loading,
    connectionState,
    connectionError,
    restHealthy,
    toasts,
    dismissToast,
    refresh,
    refreshActivityLogs,
    reconnectRealtime,
    handleUpsertLocation,
    handleRenameLocation,
    handleDeleteLocation,
    handleUpsertTag,
    handleRenameTag,
    handleDeleteTag,
    handleCreateComponent,
    handleUpdateComponent,
    handleImportComponents,
    handleAdjustStock,
    handleDeleteComponent,
    handleCreateMultiLoan,
    handleReturnLoans,
  } = useRealtimeInventory(actorName);

  const activeLoansCount = useMemo(
    () => loans.filter((l) => l.status === "active").length,
    [loans]
  );

  const handleSaveComponent = async (
    payload: ComponentPayload,
    editingId?: string
  ) => {
    if (editingId) {
      await handleUpdateComponent(editingId, payload);
    } else {
      await handleCreateComponent(payload);
    }
  };

  const handleOpenNewComponent = () => {
    setEditingComponent(null);
    setComponentModalOpen(true);
  };

  const handleEditComponent = (component: ComponentItem) => {
    setEditingComponent(component);
    setComponentModalOpen(true);
  };

  const handleOpenLoan = (component?: ComponentItem) => {
    setPreselectedComponentId(component?.id ?? null);
    setLoanModalOpen(true);
  };

  const handleExportExcel = () => {
    const filename = exportDatabaseToExcel({ components, loans });
    void logClientActivity(
      "excel_export",
      "excel",
      `Exportó archivo Excel (${filename}) con ${components.length} componentes y ${loans.length} préstamos`
    ).then(() => refreshActivityLogs());
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        connectionState={connectionState}
        currentUser={currentUser}
        onOpenUsersAdmin={
          currentUser.role === "admin"
            ? () => setUsersModalOpen(true)
            : undefined
        }
        onLogout={() => void handleLogout()}
        onOpenLocations={() => setLocationsModalOpen(true)}
        onOpenTags={() => setTagsModalOpen(true)}
        onExportExcel={handleExportExcel}
        onImportExcel={() => setImportModalOpen(true)}
        onOpenNewComponent={handleOpenNewComponent}
        onOpenNewLoan={() => handleOpenLoan()}
        onRefresh={() => void refresh()}
        isRefreshing={loading}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {!SUPABASE_CONFIGURED && showDemoBanner ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs text-indigo-950">
            <div className="flex items-start gap-2.5">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <div>
                <p className="font-semibold">
                  Ejecutándose en Modo Demo Local (sincronización entre pestañas del navegador)
                </p>
                <p className="mt-0.5 text-indigo-800">
                  Para sincronizar en tiempo real entre todos los equipos del departamento,
                  ejecuta <code className="rounded bg-indigo-100 px-1 py-0.5 font-mono">supabase/schema.sql</code> en
                  Supabase y configura <code className="rounded bg-indigo-100 px-1 py-0.5 font-mono">.env.local</code> siguiendo
                  el <code className="rounded bg-indigo-100 px-1 py-0.5 font-mono">README.md</code>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDemoBanner(false)}
              aria-label="Ocultar aviso"
              className="rounded-md p-1 text-indigo-600 hover:bg-indigo-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {SUPABASE_CONFIGURED && connectionState === "error" ? (
          <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">
                  No se pudo establecer la conexión WebSocket de Supabase Realtime
                  {restHealthy ? " (modo respaldo automático cada 6s activo)" : ""}
                </p>
                {connectionError ? (
                  <p className="mt-0.5 font-mono text-[11px] text-rose-800">
                    {connectionError}
                  </p>
                ) : null}
                <p className="mt-1 text-rose-800">
                  Verifica en Supabase: 1) Haber ejecutado completo{" "}
                  <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">supabase/schema.sql</code>,
                  2) Que <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">storage_locations</code>,{" "}
                  <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">components</code>,{" "}
                  <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">loans</code> e{" "}
                  <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">inventory_movements</code> estén en{" "}
                  <strong>Database → Publications → supabase_realtime</strong>, y 3) Que tu proyecto Supabase no esté pausado.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={reconnectRealtime}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reintentar Realtime
            </button>
          </div>
        ) : null}

        <StatsOverview
          components={components}
          loans={loans}
          onFilterLowStock={() => {
            setActiveTab("inventory");
            setAvailabilityFilter("alerts");
          }}
          onGoActiveLoans={() => setActiveTab("active_loans")}
        />

        {/* Navegación principal */}
        <nav
          aria-label="Secciones principales"
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3"
        >
          <button
            type="button"
            onClick={() => setActiveTab("inventory")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "inventory"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Cpu className="h-4 w-4" />
            Inventario ({components.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("active_loans")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "active_loans"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Préstamos activos
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-xs ${
                activeTab === "active_loans"
                  ? "bg-indigo-500 text-white"
                  : activeLoansCount > 0
                    ? "bg-indigo-100 text-indigo-700"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              {activeLoansCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "history"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <History className="h-4 w-4" />
            Historial y bitácora
          </button>
        </nav>

        {loading && components.length === 0 ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              Cargando inventario en tiempo real...
            </div>
          </div>
        ) : activeTab === "inventory" ? (
          <InventoryTable
            components={components}
            locations={locations}
            tags={tags}
            loans={loans}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            availabilityFilter={availabilityFilter}
            onAvailabilityChange={setAvailabilityFilter}
            locationFilter={locationFilter}
            onLocationChange={setLocationFilter}
            tagFilter={tagFilter}
            onTagChange={setTagFilter}
            onQuickAdjust={async (comp, delta) => {
              await handleAdjustStock(
                comp.id,
                delta,
                delta > 0 ? "Ingreso rápido (+1)" : "Salida rápida (-1)"
              );
            }}
            onOpenLoanForComponent={(comp) => handleOpenLoan(comp)}
            onEditComponent={handleEditComponent}
            onDeleteComponent={handleDeleteComponent}
          />
        ) : activeTab === "active_loans" ? (
          <ActiveLoansPanel
            loans={loans}
            onRequestReturn={(items) => setLoansToReturn(items)}
            onNewLoan={() => handleOpenLoan()}
          />
        ) : (
          <HistoryView
            loans={loans}
            movements={movements}
            activityLogs={activityLogs}
            onRefreshActivityLogs={() => void refreshActivityLogs()}
            onRequestReturn={(items) => setLoansToReturn(items)}
            onExportExcel={handleExportExcel}
          />
        )}
      </main>

      <LocationsModal
        isOpen={locationsModalOpen}
        locations={locations}
        components={components}
        onClose={() => setLocationsModalOpen(false)}
        onAddLocation={async (name, desc) => {
          await handleUpsertLocation(name, desc);
        }}
        onRenameLocation={async (id, newName, newDesc) => {
          await handleRenameLocation(id, newName, newDesc);
        }}
        onDeleteLocation={handleDeleteLocation}
      />

      <TagsModal
        isOpen={tagsModalOpen}
        tags={tags}
        components={components}
        onClose={() => setTagsModalOpen(false)}
        onAddTag={async (name) => {
          await handleUpsertTag(name);
        }}
        onRenameTag={async (id, newName) => {
          await handleRenameTag(id, newName);
        }}
        onDeleteTag={handleDeleteTag}
      />

      <ExcelImportModal
        isOpen={importModalOpen}
        existingComponents={components}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportComponents}
      />

      {currentUser.role === "admin" ? (
        <UsersAdminModal
          isOpen={usersModalOpen}
          currentUser={currentUser}
          onClose={() => setUsersModalOpen(false)}
          onUsersChanged={() => void refreshActivityLogs()}
        />
      ) : null}

      <ComponentModal
        isOpen={componentModalOpen}
        editingComponent={editingComponent}
        locations={locations}
        tags={tags}
        onClose={() => setComponentModalOpen(false)}
        onSave={handleSaveComponent}
        onManageTags={() => setTagsModalOpen(true)}
      />

      <LoanModal
        isOpen={loanModalOpen}
        components={components}
        preselectedComponentId={preselectedComponentId}
        onClose={() => setLoanModalOpen(false)}
        onSubmitLoan={async (payload) => {
          await handleCreateMultiLoan(payload);
        }}
      />

      <ReturnConfirmModal
        loans={loansToReturn}
        onClose={() => setLoansToReturn(null)}
        onConfirmReturn={async (loanIds, returnedAtIso) => {
          await handleReturnLoans(loanIds, returnedAtIso);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
