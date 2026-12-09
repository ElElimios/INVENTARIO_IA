"use client";

import {
  ClipboardList,
  Cpu,
  Database,
  History,
  Loader2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ActiveLoansPanel } from "@/components/ActiveLoansPanel";
import { ComponentModal } from "@/components/ComponentModal";
import { Header } from "@/components/Header";
import { HistoryView } from "@/components/HistoryView";
import {
  type AvailabilityFilter,
  InventoryTable,
} from "@/components/InventoryTable";
import { LoanModal } from "@/components/LoanModal";
import { ReturnConfirmModal } from "@/components/ReturnConfirmModal";
import { StatsOverview } from "@/components/StatsOverview";
import { ToastContainer } from "@/components/ToastContainer";
import { useRealtimeInventory } from "@/hooks/useRealtimeInventory";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import type {
  ComponentItem,
  ComponentPayload,
  LoanRecord,
} from "@/types/inventory";

type MainTab = "inventory" | "active_loans" | "history";

const ACTOR_STORAGE_KEY = "labstock_actor_name";

export function DashboardApp() {
  const [actorName, setActorName] = useState("Encargado de Lab");
  const [activeTab, setActiveTab] = useState<MainTab>("inventory");
  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] =
    useState<AvailabilityFilter>("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [showDemoBanner, setShowDemoBanner] = useState(true);

  // Modales
  const [componentModalOpen, setComponentModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] =
    useState<ComponentItem | null>(null);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [preselectedComponentId, setPreselectedComponentId] = useState<
    string | null
  >(null);
  const [loanToReturn, setLoanToReturn] = useState<LoanRecord | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(ACTOR_STORAGE_KEY);
    if (saved) setActorName(saved);
  }, []);

  const handleActorNameChange = (name: string) => {
    setActorName(name);
    window.localStorage.setItem(ACTOR_STORAGE_KEY, name);
  };

  const {
    components,
    loans,
    movements,
    loading,
    connectionState,
    toasts,
    dismissToast,
    refresh,
    handleCreateComponent,
    handleUpdateComponent,
    handleAdjustStock,
    handleDeleteComponent,
    handleCreateLoan,
    handleReturnLoan,
  } = useRealtimeInventory(actorName);

  const activeLoansCount = useMemo(
    () => loans.filter((l) => l.status === "active").length,
    [loans]
  );

  const existingLocations = useMemo(() => {
    const set = new Set(components.map((c) => c.location).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [components]);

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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        connectionState={connectionState}
        actorName={actorName}
        onActorNameChange={handleActorNameChange}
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
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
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
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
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
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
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
            loans={loans}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            availabilityFilter={availabilityFilter}
            onAvailabilityChange={setAvailabilityFilter}
            locationFilter={locationFilter}
            onLocationChange={setLocationFilter}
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
            onRequestReturn={(loan) => setLoanToReturn(loan)}
            onNewLoan={() => handleOpenLoan()}
          />
        ) : (
          <HistoryView
            loans={loans}
            movements={movements}
            onRequestReturn={(loan) => setLoanToReturn(loan)}
          />
        )}
      </main>

      <ComponentModal
        isOpen={componentModalOpen}
        editingComponent={editingComponent}
        existingLocations={existingLocations}
        onClose={() => setComponentModalOpen(false)}
        onSave={handleSaveComponent}
      />

      <LoanModal
        isOpen={loanModalOpen}
        components={components}
        preselectedComponentId={preselectedComponentId}
        onClose={() => setLoanModalOpen(false)}
        onSubmitLoan={async (payload) => {
          await handleCreateLoan(payload);
        }}
      />

      <ReturnConfirmModal
        loan={loanToReturn}
        onClose={() => setLoanToReturn(null)}
        onConfirmReturn={async (loanId, returnedAtIso) => {
          await handleReturnLoan(loanId, returnedAtIso);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
