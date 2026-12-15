"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { logClientActivity } from "@/lib/activity-logger";
import { subscribeDemoStore } from "@/lib/demo-store";
import {
  adjustComponentStock,
  createComponent,
  createMultiLoan,
  deleteComponent,
  deleteComponentTag,
  deleteStorageLocation,
  fetchInventorySnapshot,
  renameComponentTag,
  renameStorageLocation,
  returnLoanIds,
  updateComponent,
  upsertComponentTag,
  upsertStorageLocation,
} from "@/lib/inventory-service";
import { getSupabaseClient, SUPABASE_CONFIGURED } from "@/lib/supabase";
import type { ActivityLogRecord } from "@/types/auth";
import type {
  ComponentItem,
  ComponentPayload,
  ComponentTag,
  ConnectionState,
  InventoryMovement,
  LoanRecord,
  MultiLoanPayload,
  StorageLocation,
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

const sortLocations = (a: StorageLocation, b: StorageLocation) =>
  a.name.localeCompare(b.name, "es");

const sortTags = (a: ComponentTag, b: ComponentTag) =>
  a.name.localeCompare(b.name, "es");

const sortComponents = (a: ComponentItem, b: ComponentItem) =>
  a.name.localeCompare(b.name, "es");

const sortLoans = (a: LoanRecord, b: LoanRecord) =>
  new Date(b.departure_time).getTime() - new Date(a.departure_time).getTime();

const sortMovements = (a: InventoryMovement, b: InventoryMovement) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

export function useRealtimeInventory(actorName: string) {
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [tags, setTags] = useState<ComponentTag[]>([]);
  const [components, setComponents] = useState<ComponentItem[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    SUPABASE_CONFIGURED ? "connecting" : "demo"
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [restHealthy, setRestHealthy] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const recentLocalIds = useRef<Set<string>>(new Set());

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markLocalAction = (id: string) => {
    recentLocalIds.current.add(id);
    setTimeout(() => {
      recentLocalIds.current.delete(id);
    }, 3000);
  };

  const refreshActivityLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/activity-logs?limit=300");
      if (!res.ok) return;
      const data = (await res.json()) as { logs?: ActivityLogRecord[] };
      if (Array.isArray(data.logs)) {
        setActivityLogs(data.logs);
      }
    } catch {
      // ignora errores transitorios
    }
  }, []);

  const loadSnapshot = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!silent) setLoading(true);
      try {
        const snapshot = await fetchInventorySnapshot();
        setLocations(snapshot.locations);
        setTags(snapshot.tags);
        setComponents(snapshot.components);
        setLoans(snapshot.loans);
        setMovements(snapshot.movements);
        setLastSyncAt(new Date().toISOString());
        setRestHealthy(true);
        void refreshActivityLogs();
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Error cargando datos del servidor.";
        setRestHealthy(false);
        if (SUPABASE_CONFIGURED) {
          setConnectionState("error");
          setConnectionError(`Error al consultar Supabase: ${message}`);
        }
        if (!silent) {
          pushToast({
            type: "error",
            title: "Error de sincronización",
            description: message,
          });
        }
        return false;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pushToast, refreshActivityLogs]
  );

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    void loadSnapshot(false);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setConnectionState("demo");
      setConnectionError(null);
      const unsubscribe = subscribeDemoStore(() => {
        void loadSnapshot(true);
      });
      return unsubscribe;
    }

    setConnectionState("connecting");
    setConnectionError(null);

    const uniqueTopic = `labstock-realtime-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const channel = supabase
      .channel(uniqueTopic)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "storage_locations" },
        (payload) => {
          if (cancelled) return;
          setLastSyncAt(new Date().toISOString());
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setLocations((prev) => prev.filter((l) => l.id !== oldRow.id));
            }
            return;
          }
          const row = payload.new as StorageLocation;
          setLocations((prev) => upsertById(prev, row, sortLocations));
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "component_tags" },
        (payload) => {
          if (cancelled) return;
          setLastSyncAt(new Date().toISOString());
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setTags((prev) => prev.filter((t) => t.id !== oldRow.id));
            }
            return;
          }
          const row = payload.new as ComponentTag;
          setTags((prev) => upsertById(prev, row, sortTags));
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "components" },
        (payload) => {
          if (cancelled) return;
          setLastSyncAt(new Date().toISOString());
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setComponents((prev) => prev.filter((c) => c.id !== oldRow.id));
            }
            return;
          }
          const row = payload.new as ComponentItem;
          setComponents((prev) =>
            upsertById(
              prev,
              { ...row, tag: typeof row.tag === "string" ? row.tag : "" },
              sortComponents
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "loans" },
        (payload) => {
          if (cancelled) return;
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
            } else if (
              payload.eventType === "UPDATE" &&
              row.status === "returned"
            ) {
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
          if (cancelled) return;
          const row = payload.new as InventoryMovement;
          setMovements((prev) =>
            upsertById(prev, row, sortMovements).slice(0, 500)
          );
        }
      )
      .subscribe((status, err) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          setConnectionState("realtime");
          setConnectionError(null);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionState("error");
          const detail = err?.message
            ? `Detalle Realtime (${status}): ${err.message}`
            : status === "TIMED_OUT"
              ? "Tiempo de espera agotado al conectar con WebSocket de Supabase Realtime."
              : "El canal de Supabase Realtime devolvió CHANNEL_ERROR. Verifica que las tablas estén en la publicación supabase_realtime y que tu clave anon/publishable sea válida.";
          setConnectionError(detail);

          if (!retryTimer) {
            retryTimer = setTimeout(() => {
              if (!cancelled) {
                setReconnectTick((t) => t + 1);
              }
            }, 8000);
          }
        }
      });

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      void supabase.removeChannel(channel);
    };
  }, [loadSnapshot, pushToast, reconnectTick]);

  // Respaldo automático cada 6s si el WebSocket Realtime falla pero REST responde
  useEffect(() => {
    if (!SUPABASE_CONFIGURED || connectionState !== "error" || !restHealthy) {
      return;
    }
    const interval = setInterval(() => {
      void loadSnapshot(true);
    }, 6000);
    return () => clearInterval(interval);
  }, [connectionState, restHealthy, loadSnapshot]);

  const reconnectRealtime = useCallback(() => {
    setReconnectTick((t) => t + 1);
  }, []);

  const handleUpsertLocation = useCallback(
    async (name: string, description: string) => {
      const saved = await upsertStorageLocation(name, description, actorName);
      setLocations((prev) => upsertById(prev, saved, sortLocations));
      void logClientActivity(
        "location_create",
        "location",
        `Guardó ubicación/gabinete "${saved.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title: "Ubicación guardada",
        description: `${saved.name} disponible para todo el equipo`,
      });
      return saved;
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleRenameLocation = useCallback(
    async (id: string, newName: string, newDescription: string) => {
      const prevLoc = locations.find((l) => l.id === id);
      const updated = await renameStorageLocation(id, newName, newDescription);
      setLocations((prev) => upsertById(prev, updated, sortLocations));
      if (prevLoc && prevLoc.name !== updated.name) {
        setComponents((prev) =>
          prev.map((c) =>
            c.location === prevLoc.name ? { ...c, location: updated.name } : c
          )
        );
      }
      void logClientActivity(
        "location_rename",
        "location",
        `Actualizó ubicación "${prevLoc?.name ?? updated.name}" → "${updated.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title: "Ubicación actualizada",
        description: updated.name,
      });
      return updated;
    },
    [loadSnapshot, locations, pushToast, refreshActivityLogs]
  );

  const handleDeleteLocation = useCallback(
    async (location: StorageLocation) => {
      await deleteStorageLocation(location);
      setLocations((prev) => prev.filter((l) => l.id !== location.id));
      void logClientActivity(
        "location_delete",
        "location",
        `Eliminó ubicación "${location.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "info",
        title: "Ubicación eliminada",
        description: location.name,
      });
    },
    [loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleUpsertTag = useCallback(
    async (name: string) => {
      const saved = await upsertComponentTag(name, actorName);
      setTags((prev) => upsertById(prev, saved, sortTags));
      void logClientActivity(
        "tag_create",
        "tag",
        `Agregó etiqueta "${saved.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title: "Etiqueta guardada",
        description: `"${saved.name}" disponible para todo el equipo`,
      });
      return saved;
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleRenameTag = useCallback(
    async (id: string, newName: string) => {
      const prevTag = tags.find((t) => t.id === id);
      const updated = await renameComponentTag(id, newName);
      setTags((prev) => upsertById(prev, updated, sortTags));
      if (prevTag && prevTag.name !== updated.name) {
        setComponents((prev) =>
          prev.map((c) =>
            c.tag === prevTag.name ? { ...c, tag: updated.name } : c
          )
        );
      }
      void logClientActivity(
        "tag_rename",
        "tag",
        `Renombró etiqueta "${prevTag?.name ?? updated.name}" → "${updated.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title: "Etiqueta actualizada",
        description: updated.name,
      });
      return updated;
    },
    [loadSnapshot, pushToast, refreshActivityLogs, tags]
  );

  const handleDeleteTag = useCallback(
    async (tag: ComponentTag) => {
      await deleteComponentTag(tag);
      setTags((prev) => prev.filter((t) => t.id !== tag.id));
      setComponents((prev) =>
        prev.map((c) => (c.tag === tag.name ? { ...c, tag: "" } : c))
      );
      void logClientActivity(
        "tag_delete",
        "tag",
        `Eliminó etiqueta "${tag.name}"`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "info",
        title: "Etiqueta eliminada",
        description: tag.name,
      });
    },
    [loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleCreateComponent = useCallback(
    async (payload: ComponentPayload) => {
      const created = await createComponent(payload, actorName);
      markLocalAction(created.id);
      setComponents((prev) => upsertById(prev, created, sortComponents));
      await logClientActivity(
        "inventory_create",
        "component",
        `Agregó componente "${created.name}"${created.tag ? ` [${created.tag}]` : ""} (${created.quantity} uds. en ${created.location})`
      );
      void loadSnapshot(true);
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
      await logClientActivity(
        "inventory_update",
        "component",
        `Actualizó componente "${updated.name}" (Stock: ${updated.quantity} uds., Ubicación: ${updated.location})`
      );
      void loadSnapshot(true);
      pushToast({
        type: "success",
        title: "Componente actualizado",
        description: `${updated.name} — Stock actual: ${updated.quantity} uds.`,
      });
      return updated;
    },
    [actorName, loadSnapshot, pushToast]
  );

  const handleImportComponents = useCallback(
    async (
      rows: ComponentPayload[],
      mode: "upsert" | "create_only"
    ): Promise<{ created: number; updated: number; skipped: number }> => {
      const existingByName = new Map(
        components.map((c) => [c.name.trim().toLowerCase(), c])
      );

      let created = 0;
      let updated = 0;
      let skipped = 0;

      for (const payload of rows) {
        const existing = existingByName.get(payload.name.trim().toLowerCase());
        if (existing) {
          if (mode === "create_only") {
            skipped++;
            continue;
          }
          const isUnchanged =
            existing.name === payload.name &&
            existing.tag === payload.tag &&
            existing.quantity === payload.quantity &&
            existing.low_stock_threshold === payload.low_stock_threshold &&
            existing.location === payload.location &&
            existing.details === payload.details;
          if (isUnchanged) {
            skipped++;
            continue;
          }
          const saved = await updateComponent(
            existing.id,
            { ...payload, reason: "Importación desde Excel" },
            actorName
          );
          markLocalAction(saved.id);
          updated++;
        } else {
          const saved = await createComponent(payload, actorName);
          markLocalAction(saved.id);
          existingByName.set(saved.name.trim().toLowerCase(), saved);
          created++;
        }
      }

      const parts: string[] = [];
      if (created > 0) parts.push(`${created} creado(s)`);
      if (updated > 0) parts.push(`${updated} actualizado(s)`);
      if (skipped > 0) parts.push(`${skipped} sin cambios/omitido(s)`);

      await logClientActivity(
        "inventory_import",
        "excel",
        `Importó Excel de inventario (${parts.join(", ") || "sin cambios"})`
      );
      await loadSnapshot(true);

      pushToast({
        type: "success",
        title: "Importación de Excel completada",
        description: parts.length > 0 ? parts.join(" · ") : "Sin cambios aplicados",
      });

      return { created, updated, skipped };
    },
    [actorName, components, loadSnapshot, pushToast]
  );

  const handleAdjustStock = useCallback(
    async (componentId: string, delta: number, reason: string) => {
      const updated = await adjustComponentStock(
        componentId,
        delta,
        reason,
        actorName
      );
      markLocalAction(updated.id);
      setComponents((prev) => upsertById(prev, updated, sortComponents));
      void logClientActivity(
        "inventory_adjust",
        "component",
        `Ajustó stock de "${updated.name}" (${delta > 0 ? `+${delta}` : delta}, stock final: ${updated.quantity})`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "info",
        title: "Stock ajustado",
        description: `${updated.name}: ${updated.quantity} uds. disponibles`,
      });
      return updated;
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleDeleteComponent = useCallback(
    async (component: ComponentItem) => {
      await deleteComponent(component, actorName);
      setComponents((prev) => prev.filter((c) => c.id !== component.id));
      void logClientActivity(
        "inventory_delete",
        "component",
        `Eliminó componente "${component.name}" (${component.location})`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "info",
        title: "Componente eliminado",
        description: component.name,
      });
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleCreateMultiLoan = useCallback(
    async (payload: MultiLoanPayload) => {
      const createdLoans = await createMultiLoan(payload, actorName);
      for (const loan of createdLoans) {
        markLocalAction(loan.id);
      }
      setLoans((prev) => {
        let next = [...prev];
        for (const loan of createdLoans) {
          next = upsertById(next, loan, sortLoans);
        }
        return next;
      });
      setComponents((prev) =>
        prev.map((c) => {
          const deducted = createdLoans
            .filter((l) => l.component_id === c.id)
            .reduce((sum, l) => sum + l.quantity, 0);
          return deducted > 0
            ? { ...c, quantity: Math.max(0, c.quantity - deducted) }
            : c;
        })
      );
      const totalUnits = createdLoans.reduce((s, l) => s + l.quantity, 0);
      const summaryItems = createdLoans
        .map((l) => `${l.quantity}x ${l.component_name}`)
        .join(", ");
      void logClientActivity(
        "loan_create",
        "loan",
        `Registró préstamo a ${payload.student_name} (${payload.student_group}, Aula ${payload.classroom}): ${summaryItems}`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title:
          createdLoans.length > 1
            ? `Préstamo múltiple registrado (${createdLoans.length} componentes)`
            : "Préstamo registrado",
        description: `${totalUnits} uds. entregadas a ${payload.student_name}`,
      });
      return createdLoans;
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  const handleReturnLoans = useCallback(
    async (loanIds: string[], returnedAt: string) => {
      const updatedLoans = await returnLoanIds(loanIds, returnedAt, actorName);
      for (const loan of updatedLoans) {
        markLocalAction(loan.id);
      }
      setLoans((prev) => {
        let next = [...prev];
        for (const loan of updatedLoans) {
          next = upsertById(next, loan, sortLoans);
        }
        return next;
      });
      setComponents((prev) =>
        prev.map((c) => {
          const restored = updatedLoans
            .filter((l) => l.component_id === c.id)
            .reduce((sum, l) => sum + l.quantity, 0);
          return restored > 0 ? { ...c, quantity: c.quantity + restored } : c;
        })
      );
      const totalUnits = updatedLoans.reduce((s, l) => s + l.quantity, 0);
      const summaryItems = updatedLoans
        .map((l) => `${l.quantity}x ${l.component_name} (${l.student_name})`)
        .join(", ");
      void logClientActivity(
        "loan_return",
        "loan",
        `Confirmó devolución de ${totalUnits} uds.: ${summaryItems}`
      );
      if (!SUPABASE_CONFIGURED) void loadSnapshot(true);
      else void refreshActivityLogs();
      pushToast({
        type: "success",
        title:
          updatedLoans.length > 1
            ? `Devolución múltiple confirmada (${updatedLoans.length} ítems)`
            : "Devolución confirmada",
        description: `${totalUnits} uds. reingresadas al stock disponible`,
      });
      return updatedLoans;
    },
    [actorName, loadSnapshot, pushToast, refreshActivityLogs]
  );

  return {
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
    lastSyncAt,
    toasts,
    dismissToast,
    refresh: () => loadSnapshot(false),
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
  };
}
