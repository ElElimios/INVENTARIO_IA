import {
  demoAdjustStock,
  demoCreateComponent,
  demoCreateLoan,
  demoDeleteComponent,
  demoFetchAll,
  demoReturnLoan,
  demoUpdateComponent,
} from "@/lib/demo-store";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  ComponentItem,
  ComponentPayload,
  InventoryMovement,
  LoanPayload,
  LoanRecord,
} from "@/types/inventory";

export interface InventorySnapshot {
  components: ComponentItem[];
  loans: LoanRecord[];
  movements: InventoryMovement[];
}

function normalizeError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const msg = String((error as { message: unknown }).message);
    return new Error(msg || fallback);
  }
  return new Error(fallback);
}

export async function fetchInventorySnapshot(): Promise<InventorySnapshot> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoFetchAll();
  }

  const [compRes, loansRes, movRes] = await Promise.all([
    supabase.from("components").select("*").order("name", { ascending: true }),
    supabase
      .from("loans")
      .select("*")
      .order("departure_time", { ascending: false })
      .limit(500),
    supabase
      .from("inventory_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  if (compRes.error) throw normalizeError(compRes.error, "No se pudo cargar el inventario.");
  if (loansRes.error) throw normalizeError(loansRes.error, "No se pudo cargar el historial de préstamos.");
  if (movRes.error) throw normalizeError(movRes.error, "No se pudo cargar la bitácora de movimientos.");

  return {
    components: (compRes.data ?? []) as ComponentItem[],
    loans: (loansRes.data ?? []) as LoanRecord[],
    movements: (movRes.data ?? []) as InventoryMovement[],
  };
}

export async function createComponent(
  payload: ComponentPayload,
  actorName: string
): Promise<ComponentItem> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoCreateComponent(payload, actorName);
  }

  const { data, error } = await supabase.rpc("create_component_with_log", {
    p_name: payload.name,
    p_quantity: payload.quantity,
    p_low_stock_threshold: payload.low_stock_threshold,
    p_details: payload.details,
    p_location: payload.location,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo crear el componente.");
  return data as ComponentItem;
}

export async function updateComponent(
  id: string,
  payload: ComponentPayload,
  actorName: string
): Promise<ComponentItem> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoUpdateComponent(id, payload, actorName);
  }

  const { data, error } = await supabase.rpc("update_component_with_log", {
    p_id: id,
    p_name: payload.name,
    p_quantity: payload.quantity,
    p_low_stock_threshold: payload.low_stock_threshold,
    p_details: payload.details,
    p_location: payload.location,
    p_reason: payload.reason ?? "",
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo actualizar el componente.");
  return data as ComponentItem;
}

export async function adjustComponentStock(
  componentId: string,
  delta: number,
  reason: string,
  actorName: string
): Promise<ComponentItem> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoAdjustStock(componentId, delta, reason, actorName);
  }

  const { data, error } = await supabase.rpc("adjust_component_stock", {
    p_component_id: componentId,
    p_delta: delta,
    p_reason: reason,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo ajustar el stock.");
  return data as ComponentItem;
}

export async function createLoan(
  payload: LoanPayload,
  actorName: string
): Promise<LoanRecord> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoCreateLoan(payload, actorName);
  }

  const { data, error } = await supabase.rpc("create_loan", {
    p_component_id: payload.component_id,
    p_quantity: payload.quantity,
    p_student_name: payload.student_name,
    p_student_group: payload.student_group,
    p_classroom: payload.classroom,
    p_departure_time: payload.departure_time,
    p_expected_return_time: payload.expected_return_time,
    p_notes: payload.notes,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo registrar el préstamo.");
  return data as LoanRecord;
}

export async function returnLoan(
  loanId: string,
  returnedAt: string,
  actorName: string
): Promise<LoanRecord> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoReturnLoan(loanId, returnedAt, actorName);
  }

  const { data, error } = await supabase.rpc("return_loan", {
    p_loan_id: loanId,
    p_returned_at: returnedAt,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo confirmar la devolución.");
  return data as LoanRecord;
}

export async function deleteComponent(
  component: ComponentItem,
  actorName: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    demoDeleteComponent(component.id, actorName);
    return;
  }

  const { count, error: countErr } = await supabase
    .from("loans")
    .select("id", { count: "exact", head: true })
    .eq("component_id", component.id)
    .eq("status", "active");

  if (countErr) throw normalizeError(countErr, "Error al verificar préstamos activos.");
  if ((count ?? 0) > 0) {
    throw new Error("No se puede eliminar un componente con préstamos activos pendientes.");
  }

  const { error } = await supabase.from("components").delete().eq("id", component.id);
  if (error) throw normalizeError(error, "No se pudo eliminar el componente.");

  await supabase.from("inventory_movements").insert({
    component_id: null,
    component_name: component.name,
    movement_type: "delete",
    quantity_delta: -component.quantity,
    quantity_after: 0,
    description: `Baja de componente "${component.name}" (${component.location})`,
    actor_name: actorName || "Equipo de oficina",
  });
}
