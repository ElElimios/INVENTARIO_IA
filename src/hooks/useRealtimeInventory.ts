"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeDemoStore } from "@/lib/demo-store";
import {
  adjustComponentStock,
  createComponent,
  createLoan,
  deleteComponent,
  fetchInventorySnapshot,
  returnLoan,
  updateComponent,
} from "@/lib/inventory-service";
import { getSupabaseClient, SUPABASE_CONFIGURED } from "@/lib/supabase";
import type {
  ComponentItem,
  ComponentPayload,
  ConnectionState,
  InventoryMovement,
  LoanPayload,
  LoanRecord,
  ToastMessage,
} from "@/types/inventory";

function upsertById<T extends { id: string }>(
  list: T[],
  item: T,
  sortFn: (a: T, b: T) => number
): T[] {
  const exists = list.some((entry) => entry.id === item.id);
  const next = exists
    ? list.map((entry) => (entry.id === item.id ? item : entry))
    : [item, ...list];
  return [...next].sort(sortFn);
}

const sortComponents = (a: ComponentItem, b: ComponentItem) =>
  a.name.localeCompare(b.name, "es");

const sortLoans = (a: LoanRecord, b: LoanRecord) =>
  new Date(b.departure_time).getTime() - new Date(a.departure_time).getTime();

const sortMovements = (a: InventoryMovement, b: InventoryMovement) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

export function useRealtimeInventory(actorName: string) {
  const [components, setComponents] = useState<ComponentItem[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    SUPABASE_CONFIGURED ? "connecting" : "demo"
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const recentLocalIds = useRef<Set<string>>(new Set());

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markLocalAction = (id: string) => {
    recentLocalIds.current.add(id);
    setTimeout(() => {
      recentLocalIds.current.delete(id);
    }, 3000);
  };

  const loadSnapshot = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const snapshot = await fetchInventorySnapshot();
      setComponents(snapshot.components);
      setLoans(snapshot.loans);
      setMovements(snapshot.movements);
      setLastSyncAt(new Date().toISOString());
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error cargando datos del servidor.";
      pushToast({
        type: "error",
        title: "Error de sincronización",
        description: message,
      });
      if (SUPABASE_CONFIGURED) setConnectionState("error");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadSnapshot(false);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setConnectionState("demo");
      const unsubscribe = subscribeDemoStore(() => {
        void loadSnapshot(true);
      });
      return unsubscribe;
    }

    setConnectionState("connecting");

    const channel = supabase
      .channel("labstock-realtime-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "components" },
        (payload) => {
          setLastSyncAt(new Date().toISOString());
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setComponents((prev) => prev.filter((c) => c.id !== oldRow.id));
            }
            return;
          }
          const row = payload.new as ComponentItem;
          setComponents((prev) => upsertById(prev, row, sortComponents));
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "loans" },
        (payload) => {
          setLastSyncAt(new Date().toISOString());
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setLoans((prev) => prev.filter((l) => l.id !== oldRow.id));
            }
            return;
          }
          const row = payload.new as LoanRecord;
          setLoans((prev) => upsertById(prev, row, sortLoans));

          if (!recentLocalIds.current.has(row.id)) {
            if (payload.eventType === "INSERT") {
              pushToast({
                type: "info",
                title: "Nuevo préstamo registrado",
                description: `${row.quantity}x ${row.component_name} → ${row.student_name} (${row.classroom})`,
              });
            } else if (payload.eventType === "UPDATE" && row.status === "returned") {
              pushToast({
                type: "success",
                title: "Material devuelto",
                description: `${row.quantity}x ${row.component_name} regresado por ${row.student_name}`,
              });
            }
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "inventory_movements" },
        (payload) => {
          const row = payload.new as InventoryMovement;
          setMovements((prev) =>
            upsertById(prev, row, sortMovements).slice(0, 300)
          );
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectionState("realtime");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionState("error");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadSnapshot, pushToast]);

  const handleCreateComponent = useCallback(
    async (payload: ComponentPayload) => {
      const created = await createComponent(payload, actorName);
      markLocalAction(created.id);
      setComponents((prev) => upsertById(prev, created, sortComponents));
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "success",
        title: "Componente agregado",
        description: `${created.name} (${created.quantity} uds. en ${created.location})`,
      });
      return created;
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleUpdateComponent = useCallback(
    async (id: string, payload: ComponentPayload) => {
      const updated = await updateComponent(id, payload, actorName);
      markLocalAction(updated.id);
      setComponents((prev) => upsertById(prev, updated, sortComponents));
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "success",
        title: "Componente actualizado",
        description: `${updated.name} — Stock actual: ${updated.quantity} uds.`,
      });
      return updated;
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleAdjustStock = useCallback(
    async (componentId: string, delta: number, reason: string) => {
      const updated = await adjustComponentStock(componentId, delta, reason, actorName);
      markLocalAction(updated.id);
      setComponents((prev) => upsertById(prev, updated, sortComponents));
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "info",
        title: "Stock ajustado",
        description: `${updated.name}: ${updated.quantity} uds. disponibles`,
      });
      return updated;
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleDeleteComponent = useCallback(
    async (component: ComponentItem) => {
      await deleteComponent(component, actorName);
      setComponents((prev) => prev.filter((c) => c.id !== component.id));
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "info",
        title: "Componente eliminado",
        description: component.name,
      });
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleCreateLoan = useCallback(
    async (payload: LoanPayload) => {
      const loan = await createLoan(payload, actorName);
      markLocalAction(loan.id);
      setLoans((prev) => upsertById(prev, loan, sortLoans));
      setComponents((prev) =>
        prev.map((c) =>
          c.id === loan.component_id
            ? { ...c, quantity: Math.max(0, c.quantity - loan.quantity) }
            : c
        )
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "success",
        title: "Préstamo registrado",
        description: `${loan.quantity}x ${loan.component_name} entregado a ${loan.student_name}`,
      });
      return loan;
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleReturnLoan = useCallback(
    async (loanId: string, returnedAt: string) => {
      const updated = await returnLoan(loanId, returnedAt, actorName);
      markLocalAction(updated.id);
      setLoans((prev) => upsertById(prev, updated, sortLoans));
      if (updated.component_id) {
        setComponents((prev) =>
          prev.map((c) =>
            c.id === updated.component_id
              ? { ...c, quantity: c.quantity + updated.quantity }
              : c
          )
        );
      }
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      pushToast({
        type: "success",
        title: "Devolución confirmada",
        description: `${updated.quantity}x ${updated.component_name} reingresado al stock`,
      });
      return updated;
    },
    [actorName, loadSnapshot, pushToast]
  );

  return {
    components,
    loans,
    movements,
    loading,
    connectionState,
    lastSyncAt,
    toasts,
    dismissToast,
    refresh: () => loadSnapshot(false),
    handleCreateComponent,
    handleUpdateComponent,
    handleAdjustStock,
    handleDeleteComponent,
    handleCreateLoan,
    handleReturnLoan,
  };
}
