export async function logClientActivity(
  action: string,
  entityType: string,
  details: string
): Promise<void> {
  try {
    await fetch("/api/activity-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, entityType, details }),
    });
  } catch {
    // El registro de auditoría no debe bloquear la operación principal
  }
}
