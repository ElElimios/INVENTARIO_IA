import {
  demoAdjustStock,
  demoCreateComponent,
  demoCreateLoan,
  demoCreateMultiLoan,
  demoDeleteComponent,
  demoDeleteLocation,
  demoDeleteTag,
  demoFetchAll,
  demoRenameLocation,
  demoRenameTag,
  demoReturnLoan,
  demoReturnLoanIds,
  demoUpdateComponent,
  demoUpsertLocation,
  demoUpsertTag,
} from "@/lib/demo-store";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  ComponentItem,
  ComponentPayload,
  ComponentTag,
  InventoryMovement,
  LoanPayload,
  LoanRecord,
  MultiLoanPayload,
  StorageLocation,
} from "@/types/inventory";

export interface InventorySnapshot {
  locations: StorageLocation[];
  tags: ComponentTag[];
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

  const [locRes, tagRes, compRes, loansRes, movRes] = await Promise.all([
    supabase.from("storage_locations").select("*").order("name", { ascending: true }),
    supabase.from("component_tags").select("*").order("name", { ascending: true }),
    supabase.from("components").select("*").order("name", { ascending: true }),
    supabase
      .from("loans")
      .select("*")
      .order("departure_time", { ascending: false })
      .limit(1000),
    supabase
      .from("inventory_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  if (compRes.error) throw normalizeError(compRes.error, "No se pudo cargar el inventario.");
  if (loansRes.error) throw normalizeError(loansRes.error, "No se pudo cargar el historial de préstamos.");
  if (movRes.error) throw normalizeError(movRes.error, "No se pudo cargar la bitácora de movimientos.");

  const components = ((compRes.data ?? []) as ComponentItem[]).map((c) => ({
    ...c,
    tag: typeof c.tag === "string" ? c.tag : "",
  }));
  let locations: StorageLocation[] = [];

  if (!locRes.error) {
    locations = (locRes.data ?? []) as StorageLocation[];
  } else {
    // Respaldo por si aún no se ejecuta la migración de storage_locations en Supabase
    const uniqueNames = Array.from(
      new Set(components.map((c) => c.location).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "es"));
    locations = uniqueNames.map((name) => ({
      id: `virtual-${name}`,
      name,
      description: "",
      created_by: "Sistema",
      created_at: new Date().toISOString(),
    }));
  }

  let tags: ComponentTag[] = [];
  if (!tagRes.error) {
    tags = (tagRes.data ?? []) as ComponentTag[];
  } else {
    const uniqueTagNames = Array.from(
      new Set(components.map((c) => c.tag.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "es"));
    tags = uniqueTagNames.map((name) => ({
      id: `virtual-tag-${name}`,
      name,
      created_by: "Sistema",
      created_at: new Date().toISOString(),
    }));
  }

  return {
    locations,
    tags,
    components,
    loans: (loansRes.data ?? []) as LoanRecord[],
    movements: (movRes.data ?? []) as InventoryMovement[],
  };
}

export async function upsertStorageLocation(
  name: string,
  description: string,
  actorName: string
): Promise<StorageLocation> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoUpsertLocation(name, description, actorName);
  }

  const { data, error } = await supabase.rpc("upsert_storage_location", {
    p_name: name,
    p_description: description,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo guardar el gabinete o ubicación.");
  return data as StorageLocation;
}

export async function renameStorageLocation(
  id: string,
  newName: string,
  newDescription: string
): Promise<StorageLocation> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoRenameLocation(id, newName, newDescription);
  }

  const { data, error } = await supabase.rpc("rename_storage_location", {
    p_id: id,
    p_new_name: newName,
    p_new_description: newDescription,
  });

  if (error) throw normalizeError(error, "No se pudo actualizar la ubicación.");
  return data as StorageLocation;
}

export async function deleteStorageLocation(location: StorageLocation): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    demoDeleteLocation(location.id);
    return;
  }

  const { count, error: countErr } = await supabase
    .from("components")
    .select("id", { count: "exact", head: true })
    .eq("location", location.name);

  if (countErr) throw normalizeError(countErr, "Error al verificar componentes en la ubicación.");
  if ((count ?? 0) > 0) {
    throw new Error(
      `No puedes eliminar "${location.name}" porque hay ${count} componente(s) asignados a ella.`
    );
  }

  const { error } = await supabase
    .from("storage_locations")
    .delete()
    .eq("id", location.id);

  if (error) throw normalizeError(error, "No se pudo eliminar la ubicación.");
}

export async function upsertComponentTag(
  name: string,
  actorName: string
): Promise<ComponentTag> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoUpsertTag(name, actorName);
  }

  const { data, error } = await supabase.rpc("upsert_component_tag", {
    p_name: name,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo guardar la etiqueta.");
  return data as ComponentTag;
}

export async function renameComponentTag(
  id: string,
  newName: string
): Promise<ComponentTag> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoRenameTag(id, newName);
  }

  const { data, error } = await supabase.rpc("rename_component_tag", {
    p_id: id,
    p_new_name: newName,
  });

  if (error) throw normalizeError(error, "No se pudo actualizar la etiqueta.");
  return data as ComponentTag;
}

export async function deleteComponentTag(tag: ComponentTag): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    demoDeleteTag(tag.id);
    return;
  }

  const { error } = await supabase.rpc("delete_component_tag", {
    p_id: tag.id,
  });

  if (error) throw normalizeError(error, "No se pudo eliminar la etiqueta.");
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
    p_tag: (payload.tag ?? "").trim(),
  });

  if (error) throw normalizeError(error, "No se pudo crear el componente.");
  const created = data as ComponentItem;
  return { ...created, tag: typeof created.tag === "string" ? created.tag : "" };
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
    p_tag: (payload.tag ?? "").trim(),
  });

  if (error) throw normalizeError(error, "No se pudo actualizar el componente.");
  const updated = data as ComponentItem;
  return { ...updated, tag: typeof updated.tag === "string" ? updated.tag : "" };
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

export async function createMultiLoan(
  payload: MultiLoanPayload,
  actorName: string
): Promise<LoanRecord[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoCreateMultiLoan(payload, actorName);
  }

  const { data, error } = await supabase.rpc("create_multi_loan", {
    p_items: payload.items,
    p_student_name: payload.student_name,
    p_student_group: payload.student_group,
    p_classroom: payload.classroom,
    p_departure_time: payload.departure_time,
    p_expected_return_time: payload.expected_return_time,
    p_notes: payload.notes,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo registrar el préstamo.");
  return (Array.isArray(data) ? data : [data]) as LoanRecord[];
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

export async function returnLoanIds(
  loanIds: string[],
  returnedAt: string,
  actorName: string
): Promise<LoanRecord[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return demoReturnLoanIds(loanIds, returnedAt, actorName);
  }

  const { data, error } = await supabase.rpc("return_loan_ids", {
    p_loan_ids: loanIds,
    p_returned_at: returnedAt,
    p_actor_name: actorName,
  });

  if (error) throw normalizeError(error, "No se pudo confirmar la devolución.");
  return (Array.isArray(data) ? data : [data]) as LoanRecord[];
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
