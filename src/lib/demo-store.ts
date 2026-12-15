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

interface DemoDatabase {
  locations: StorageLocation[];
  tags: ComponentTag[];
  components: ComponentItem[];
  loans: LoanRecord[];
  movements: InventoryMovement[];
}

const STORAGE_KEY = "labstock_demo_db_v1";
const CHANNEL_NAME = "labstock_demo_realtime_v1";

function nowIso(offsetMinutes = 0): string {
  return new Date(Date.now() + offsetMinutes * 60_000).toISOString();
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createInitialSeed(): DemoDatabase {
  const c1 = createId();
  const c2 = createId();
  const c3 = createId();
  const c4 = createId();
  const c5 = createId();
  const c6 = createId();
  const c7 = createId();
  const c8 = createId();

  const components: ComponentItem[] = [
    {
      id: c1,
      name: "Arduino Uno R3",
      tag: "Microcontrolador",
      quantity: 15,
      low_stock_threshold: 5,
      details: "Microcontrolador ATmega328P, cable USB-B incluido, 5V",
      location: "Gabinete A - Cajón 1",
      created_at: nowIso(-2400),
      updated_at: nowIso(-45),
    },
    {
      id: c2,
      name: "ESP32 DevKit V1 (Wi-Fi + BLE)",
      tag: "Microcontrolador",
      quantity: 12,
      low_stock_threshold: 4,
      details: "30 pines, CP2102, 3.3V lógica, compatible Arduino IDE",
      location: "Gabinete A - Cajón 2",
      created_at: nowIso(-2400),
      updated_at: nowIso(-120),
    },
    {
      id: c3,
      name: "Sensor DHT11 (Temperatura y Humedad)",
      tag: "Sensor",
      quantity: 20,
      low_stock_threshold: 5,
      details: "Módulo 3 pines con resistencia pull-up integrada, 3.3V-5V",
      location: "Estante B - Caja 3",
      created_at: nowIso(-2400),
      updated_at: nowIso(-300),
    },
    {
      id: c4,
      name: "Resistencia 220Ω 1/4W (Paquete x10)",
      tag: "Pasivo",
      quantity: 45,
      low_stock_threshold: 10,
      details: "Tolerancia ±5%, película de carbón, ideal para LEDs",
      location: "Estante C - Organizador 1",
      created_at: nowIso(-2400),
      updated_at: nowIso(-500),
    },
    {
      id: c5,
      name: "Protoboard 830 Puntos",
      tag: "Prototipado",
      quantity: 14,
      low_stock_threshold: 5,
      details: "Placa de pruebas sin soldadura con rieles de alimentación",
      location: "Gabinete B - Repisa 1",
      created_at: nowIso(-2400),
      updated_at: nowIso(-90),
    },
    {
      id: c6,
      name: "Sensor Ultrasónico HC-SR04",
      tag: "Sensor",
      quantity: 3,
      low_stock_threshold: 5,
      details: "Rango 2cm - 400cm, 5V DC, trigger/echo",
      location: "Estante B - Caja 4",
      created_at: nowIso(-2400),
      updated_at: nowIso(-30),
    },
    {
      id: c7,
      name: "Driver Puente H L298N",
      tag: "Actuador",
      quantity: 0,
      low_stock_threshold: 3,
      details: "Doble puente H para motores DC / paso a paso hasta 2A",
      location: "Gabinete A - Cajón 4",
      created_at: nowIso(-2400),
      updated_at: nowIso(-180),
    },
    {
      id: c8,
      name: "Multímetro Digital Truper MUT-33",
      tag: "Instrumentación",
      quantity: 6,
      low_stock_threshold: 2,
      details: "Voltaje AC/DC, corriente, resistencia, continuidad y diodos",
      location: "Vitrina Principal - Nivel 2",
      created_at: nowIso(-2400),
      updated_at: nowIso(-600),
    },
  ];

  const uniqueLocNames = Array.from(new Set(components.map((c) => c.location)));
  const locations: StorageLocation[] = uniqueLocNames.map((name) => ({
    id: createId(),
    name,
    description: "",
    created_by: "Sistema",
    created_at: nowIso(-2400),
  }));

  const uniqueTagNames = Array.from(
    new Set(components.map((c) => c.tag).filter(Boolean))
  );
  const tags: ComponentTag[] = uniqueTagNames.map((name) => ({
    id: createId(),
    name,
    created_by: "Sistema",
    created_at: nowIso(-2400),
  }));

  const group1 = createId();
  const loans: LoanRecord[] = [
    {
      id: createId(),
      loan_group_id: group1,
      component_id: c1,
      component_name: "Arduino Uno R3",
      component_location: "Gabinete A - Cajón 1",
      quantity: 3,
      student_name: "Sofía Martínez Hernández",
      student_group: "4°B Mecatrónica",
      classroom: "Laboratorio 204",
      departure_time: nowIso(-45),
      expected_return_time: nowIso(75),
      returned_at: null,
      status: "active",
      notes: "Práctica de semáforo con interrupciones",
      created_at: nowIso(-45),
    },
    {
      id: createId(),
      loan_group_id: group1,
      component_id: c5,
      component_name: "Protoboard 830 Puntos",
      component_location: "Gabinete B - Repisa 1",
      quantity: 2,
      student_name: "Sofía Martínez Hernández",
      student_group: "4°B Mecatrónica",
      classroom: "Laboratorio 204",
      departure_time: nowIso(-45),
      expected_return_time: nowIso(75),
      returned_at: null,
      status: "active",
      notes: "Práctica de semáforo con interrupciones",
      created_at: nowIso(-45),
    },
    {
      id: createId(),
      loan_group_id: createId(),
      component_id: c6,
      component_name: "Sensor Ultrasónico HC-SR04",
      component_location: "Estante B - Caja 4",
      quantity: 2,
      student_name: "Diego Ramírez López",
      student_group: "6°A Electrónica",
      classroom: "Aula C-12",
      departure_time: nowIso(-30),
      expected_return_time: nowIso(60),
      returned_at: null,
      status: "active",
      notes: "Prototipo de robot seguidor con evasión",
      created_at: nowIso(-30),
    },
    {
      id: createId(),
      loan_group_id: createId(),
      component_id: c2,
      component_name: "ESP32 DevKit V1 (Wi-Fi + BLE)",
      component_location: "Gabinete A - Cajón 2",
      quantity: 2,
      student_name: "Valeria Torres Cruz",
      student_group: "5°A Sistemas",
      classroom: "Laboratorio IoT",
      departure_time: nowIso(-240),
      expected_return_time: nowIso(-120),
      returned_at: nowIso(-115),
      status: "returned",
      notes: "Telemetría MQTT",
      created_at: nowIso(-240),
    },
  ];

  const movements: InventoryMovement[] = [
    {
      id: createId(),
      component_id: c6,
      component_name: "Sensor Ultrasónico HC-SR04",
      movement_type: "loan_out",
      quantity_delta: -2,
      quantity_after: 3,
      description:
        "Préstamo de 2 uds. a Diego Ramírez López (6°A Electrónica, Aula C-12)",
      actor_name: "Encargado de Laboratorio",
      created_at: nowIso(-30),
    },
    {
      id: createId(),
      component_id: c1,
      component_name: "Arduino Uno R3",
      movement_type: "loan_out",
      quantity_delta: -3,
      quantity_after: 15,
      description:
        "Préstamo de 3 uds. a Sofía Martínez Hernández (4°B Mecatrónica, Laboratorio 204)",
      actor_name: "Encargado de Laboratorio",
      created_at: nowIso(-45),
    },
    {
      id: createId(),
      component_id: c2,
      component_name: "ESP32 DevKit V1 (Wi-Fi + BLE)",
      movement_type: "loan_return",
      quantity_delta: 2,
      quantity_after: 12,
      description: "Devolución de 2 uds. por Valeria Torres Cruz (5°A Sistemas)",
      actor_name: "Encargado de Laboratorio",
      created_at: nowIso(-115),
    },
  ];

  return { locations, tags, components, loans, movements };
}

function normalizeDb(db: Partial<DemoDatabase>): DemoDatabase {
  const components = (db.components ?? []).map((c) => ({
    ...c,
    tag: typeof c.tag === "string" ? c.tag : "",
  }));
  const loans = db.loans ?? [];
  const movements = db.movements ?? [];
  let locations = db.locations ?? [];
  if (locations.length === 0 && components.length > 0) {
    const names = Array.from(new Set(components.map((c) => c.location).filter(Boolean)));
    locations = names.map((name) => ({
      id: createId(),
      name,
      description: "",
      created_by: "Sistema",
      created_at: new Date().toISOString(),
    }));
  }
  let tags = db.tags;
  if (!Array.isArray(tags)) {
    const tagNames = Array.from(
      new Set(components.map((c) => c.tag.trim()).filter(Boolean))
    );
    tags = tagNames.map((name) => ({
      id: createId(),
      name,
      created_by: "Sistema",
      created_at: new Date().toISOString(),
    }));
  }
  return { locations, tags, components, loans, movements };
}

function readDb(): DemoDatabase {
  if (typeof window === "undefined") {
    return createInitialSeed();
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seed = createInitialSeed();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    return normalizeDb(JSON.parse(raw) as Partial<DemoDatabase>);
  } catch {
    const seed = createInitialSeed();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

function writeDb(db: DemoDatabase): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: "db_updated", ts: Date.now() });
    channel.close();
  }
}

function ensureLocationInDb(db: DemoDatabase, name: string, actorName: string): void {
  const clean = name.trim();
  if (!clean) return;
  if (!db.locations.some((loc) => loc.name.toLowerCase() === clean.toLowerCase())) {
    db.locations.push({
      id: createId(),
      name: clean,
      description: "",
      created_by: actorName || "Equipo de oficina",
      created_at: new Date().toISOString(),
    });
  }
}

function ensureTagInDb(db: DemoDatabase, name: string, actorName: string): void {
  const clean = name.trim();
  if (!clean) return;
  if (!db.tags.some((t) => t.name.toLowerCase() === clean.toLowerCase())) {
    db.tags.push({
      id: createId(),
      name: clean,
      created_by: actorName || "Equipo de oficina",
      created_at: new Date().toISOString(),
    });
  }
}

export function subscribeDemoStore(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = () => onChange();
  }

  return () => {
    window.removeEventListener("storage", handleStorage);
    channel?.close();
  };
}

export function demoFetchAll(): DemoDatabase {
  const db = readDb();
  return {
    locations: [...db.locations].sort((a, b) => a.name.localeCompare(b.name, "es")),
    tags: [...db.tags].sort((a, b) => a.name.localeCompare(b.name, "es")),
    components: [...db.components].sort((a, b) => a.name.localeCompare(b.name, "es")),
    loans: [...db.loans].sort(
      (a, b) => new Date(b.departure_time).getTime() - new Date(a.departure_time).getTime()
    ),
    movements: [...db.movements].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  };
}

export function demoUpsertLocation(
  name: string,
  description: string,
  actorName: string
): StorageLocation {
  const db = readDb();
  const clean = name.trim();
  if (!clean) throw new Error("El nombre del gabinete o ubicación es obligatorio.");

  const existingIdx = db.locations.findIndex(
    (loc) => loc.name.toLowerCase() === clean.toLowerCase()
  );
  if (existingIdx !== -1) {
    const updated: StorageLocation = {
      ...db.locations[existingIdx],
      name: clean,
      description: description.trim() || db.locations[existingIdx].description,
    };
    db.locations[existingIdx] = updated;
    writeDb(db);
    return updated;
  }

  const created: StorageLocation = {
    id: createId(),
    name: clean,
    description: description.trim(),
    created_by: actorName || "Equipo de oficina",
    created_at: new Date().toISOString(),
  };
  db.locations.push(created);
  writeDb(db);
  return created;
}

export function demoRenameLocation(
  id: string,
  newName: string,
  newDescription: string
): StorageLocation {
  const db = readDb();
  const clean = newName.trim();
  if (!clean) throw new Error("El nombre de la ubicación no puede estar vacío.");
  const idx = db.locations.findIndex((l) => l.id === id);
  if (idx === -1) throw new Error("La ubicación no existe.");

  const conflict = db.locations.some(
    (l) => l.id !== id && l.name.toLowerCase() === clean.toLowerCase()
  );
  if (conflict) {
    throw new Error(`Ya existe otra ubicación con el nombre "${clean}".`);
  }

  const oldName = db.locations[idx].name;
  const updated: StorageLocation = {
    ...db.locations[idx],
    name: clean,
    description: newDescription.trim(),
  };
  db.locations[idx] = updated;

  if (oldName !== clean) {
    const now = new Date().toISOString();
    db.components = db.components.map((c) =>
      c.location === oldName ? { ...c, location: clean, updated_at: now } : c
    );
  }

  writeDb(db);
  return updated;
}

export function demoDeleteLocation(id: string): void {
  const db = readDb();
  const idx = db.locations.findIndex((l) => l.id === id);
  if (idx === -1) throw new Error("La ubicación no existe.");
  const target = db.locations[idx];
  const inUse = db.components.some((c) => c.location === target.name);
  if (inUse) {
    throw new Error(
      `No puedes eliminar "${target.name}" porque hay componentes asignados a ella.`
    );
  }
  db.locations.splice(idx, 1);
  writeDb(db);
}

export function demoUpsertTag(name: string, actorName: string): ComponentTag {
  const db = readDb();
  const clean = name.trim();
  if (!clean) throw new Error("El nombre de la etiqueta es obligatorio.");

  const existing = db.tags.find(
    (t) => t.name.toLowerCase() === clean.toLowerCase()
  );
  if (existing) {
    return existing;
  }

  const created: ComponentTag = {
    id: createId(),
    name: clean,
    created_by: actorName || "Equipo de oficina",
    created_at: new Date().toISOString(),
  };
  db.tags.push(created);
  writeDb(db);
  return created;
}

export function demoRenameTag(id: string, newName: string): ComponentTag {
  const db = readDb();
  const clean = newName.trim();
  if (!clean) throw new Error("El nombre de la etiqueta no puede estar vacío.");
  const idx = db.tags.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error("La etiqueta no existe.");

  const conflict = db.tags.some(
    (t) => t.id !== id && t.name.toLowerCase() === clean.toLowerCase()
  );
  if (conflict) {
    throw new Error(`Ya existe otra etiqueta con el nombre "${clean}".`);
  }

  const oldName = db.tags[idx].name;
  const updated: ComponentTag = {
    ...db.tags[idx],
    name: clean,
  };
  db.tags[idx] = updated;

  if (oldName !== clean) {
    const now = new Date().toISOString();
    db.components = db.components.map((c) =>
      c.tag === oldName ? { ...c, tag: clean, updated_at: now } : c
    );
  }

  writeDb(db);
  return updated;
}

export function demoDeleteTag(id: string): void {
  const db = readDb();
  const idx = db.tags.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error("La etiqueta no existe.");
  const target = db.tags[idx];
  const now = new Date().toISOString();
  db.components = db.components.map((c) =>
    c.tag === target.name ? { ...c, tag: "", updated_at: now } : c
  );
  db.tags.splice(idx, 1);
  writeDb(db);
}

export function demoCreateComponent(payload: ComponentPayload, actorName: string): ComponentItem {
  const db = readDb();
  const name = payload.name.trim();
  const location = payload.location.trim();
  if (!name) throw new Error("El nombre del componente es obligatorio.");
  if (!location) throw new Error("La ubicación física es obligatoria.");
  if (payload.quantity < 0) throw new Error("La cantidad no puede ser negativa.");

  ensureLocationInDb(db, location, actorName);

  const now = new Date().toISOString();
  const tag = (payload.tag ?? "").trim();
  if (tag) {
    ensureTagInDb(db, tag, actorName);
  }
  const newComp: ComponentItem = {
    id: createId(),
    name,
    tag,
    quantity: payload.quantity,
    low_stock_threshold: Math.max(0, payload.low_stock_threshold),
    details: payload.details.trim(),
    location,
    created_at: now,
    updated_at: now,
  };

  db.components.push(newComp);
  db.movements.unshift({
    id: createId(),
    component_id: newComp.id,
    component_name: newComp.name,
    movement_type: "create",
    quantity_delta: newComp.quantity,
    quantity_after: newComp.quantity,
    description: `Alta de componente en ${newComp.location} (${newComp.quantity} uds.)${tag ? ` [${tag}]` : ""}`,
    actor_name: actorName || "Equipo de oficina",
    created_at: now,
  });

  writeDb(db);
  return newComp;
}

export function demoUpdateComponent(
  id: string,
  payload: ComponentPayload,
  actorName: string
): ComponentItem {
  const db = readDb();
  const idx = db.components.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error("El componente no existe.");

  const old = db.components[idx];
  const name = payload.name.trim();
  const location = payload.location.trim();
  if (!name) throw new Error("El nombre del componente es obligatorio.");
  if (!location) throw new Error("La ubicación física es obligatoria.");
  if (payload.quantity < 0) throw new Error("La cantidad no puede ser negativa.");

  ensureLocationInDb(db, location, actorName);

  const now = new Date().toISOString();
  const delta = payload.quantity - old.quantity;
  const tag = (payload.tag ?? "").trim();
  if (tag) {
    ensureTagInDb(db, tag, actorName);
  }
  const updated: ComponentItem = {
    ...old,
    name,
    tag,
    quantity: payload.quantity,
    low_stock_threshold: Math.max(0, payload.low_stock_threshold),
    details: payload.details.trim(),
    location,
    updated_at: now,
  };

  db.components[idx] = updated;
  db.movements.unshift({
    id: createId(),
    component_id: updated.id,
    component_name: updated.name,
    movement_type: delta !== 0 ? "adjust" : "update",
    quantity_delta: delta,
    quantity_after: updated.quantity,
    description:
      delta !== 0
        ? `Ajuste de stock (${delta > 0 ? `+${delta}` : delta} uds.)${payload.reason ? ` — ${payload.reason}` : ""}`
        : `Actualización de ficha técnica / ubicación (${updated.location})`,
    actor_name: actorName || "Equipo de oficina",
    created_at: now,
  });

  writeDb(db);
  return updated;
}

export function demoAdjustStock(
  componentId: string,
  delta: number,
  reason: string,
  actorName: string
): ComponentItem {
  const db = readDb();
  const idx = db.components.findIndex((c) => c.id === componentId);
  if (idx === -1) throw new Error("El componente no existe.");

  const comp = db.components[idx];
  if (comp.quantity + delta < 0) {
    throw new Error(`Stock insuficiente para realizar el ajuste (disponible actual: ${comp.quantity}).`);
  }

  const now = new Date().toISOString();
  const updated: ComponentItem = {
    ...comp,
    quantity: comp.quantity + delta,
    updated_at: now,
  };
  db.components[idx] = updated;
  db.movements.unshift({
    id: createId(),
    component_id: updated.id,
    component_name: updated.name,
    movement_type: "adjust",
    quantity_delta: delta,
    quantity_after: updated.quantity,
    description: `${reason || "Ajuste rápido de stock"} (${delta > 0 ? `+${delta}` : delta})`,
    actor_name: actorName || "Equipo de oficina",
    created_at: now,
  });

  writeDb(db);
  return updated;
}

export function demoCreateMultiLoan(
  payload: MultiLoanPayload,
  actorName: string
): LoanRecord[] {
  const db = readDb();
  if (!payload.items || payload.items.length === 0) {
    throw new Error("Debes seleccionar al menos un componente para prestar.");
  }

  const studentName = payload.student_name.trim();
  const studentGroup = payload.student_group.trim();
  const classroom = payload.classroom.trim();
  if (!studentName || !studentGroup || !classroom) {
    throw new Error("Nombre del alumno, grupo y salón/aula son obligatorios.");
  }

  // Agrupa cantidades si se repitió un mismo componente
  const aggregated = new Map<string, number>();
  for (const item of payload.items) {
    if (item.quantity <= 0) {
      throw new Error("Todas las cantidades a prestar deben ser mayores a cero.");
    }
    aggregated.set(
      item.component_id,
      (aggregated.get(item.component_id) ?? 0) + item.quantity
    );
  }

  // Validación previa de todos los ítems antes de mutar (atomicidad)
  for (const [compId, reqQty] of aggregated.entries()) {
    const comp = db.components.find((c) => c.id === compId);
    if (!comp) {
      throw new Error("Uno de los componentes seleccionados ya no existe en el inventario.");
    }
    if (comp.quantity < reqQty) {
      throw new Error(
        `Stock insuficiente para "${comp.name}". Disponible actualmente: ${comp.quantity} uds., solicitado: ${reqQty} uds.`
      );
    }
  }

  const now = new Date().toISOString();
  const groupId = createId();
  const createdLoans: LoanRecord[] = [];

  for (const [compId, reqQty] of aggregated.entries()) {
    const compIdx = db.components.findIndex((c) => c.id === compId);
    const comp = db.components[compIdx];
    const newQty = comp.quantity - reqQty;
    db.components[compIdx] = {
      ...comp,
      quantity: newQty,
      updated_at: now,
    };

    const newLoan: LoanRecord = {
      id: createId(),
      loan_group_id: groupId,
      component_id: comp.id,
      component_name: comp.name,
      component_location: comp.location,
      quantity: reqQty,
      student_name: studentName,
      student_group: studentGroup,
      classroom,
      departure_time: payload.departure_time || now,
      expected_return_time: payload.expected_return_time || null,
      returned_at: null,
      status: "active",
      notes: payload.notes.trim(),
      created_at: now,
    };

    db.loans.unshift(newLoan);
    createdLoans.push(newLoan);

    db.movements.unshift({
      id: createId(),
      component_id: comp.id,
      component_name: comp.name,
      movement_type: "loan_out",
      quantity_delta: -reqQty,
      quantity_after: newQty,
      description: `Préstamo de ${reqQty} uds. a ${studentName} (${studentGroup}, Aula ${classroom})`,
      actor_name: actorName || "Equipo de oficina",
      created_at: now,
    });
  }

  writeDb(db);
  return createdLoans;
}

export function demoCreateLoan(payload: LoanPayload, actorName: string): LoanRecord {
  const [created] = demoCreateMultiLoan(
    {
      items: [{ component_id: payload.component_id, quantity: payload.quantity }],
      student_name: payload.student_name,
      student_group: payload.student_group,
      classroom: payload.classroom,
      departure_time: payload.departure_time,
      expected_return_time: payload.expected_return_time,
      notes: payload.notes,
    },
    actorName
  );
  return created;
}

export function demoReturnLoanIds(
  loanIds: string[],
  returnedAt: string,
  actorName: string
): LoanRecord[] {
  const db = readDb();
  if (loanIds.length === 0) throw new Error("No se especificaron préstamos.");

  const now = new Date().toISOString();
  const returnedLoans: LoanRecord[] = [];

  for (const loanId of loanIds) {
    const loanIdx = db.loans.findIndex((l) => l.id === loanId);
    if (loanIdx === -1) throw new Error("Uno de los préstamos no existe.");
    const loan = db.loans[loanIdx];
    if (loan.status !== "active") {
      throw new Error(`El préstamo de "${loan.component_name}" ya fue devuelto anteriormente.`);
    }
  }

  for (const loanId of loanIds) {
    const loanIdx = db.loans.findIndex((l) => l.id === loanId);
    const loan = db.loans[loanIdx];
    const updatedLoan: LoanRecord = {
      ...loan,
      status: "returned",
      returned_at: returnedAt || now,
    };
    db.loans[loanIdx] = updatedLoan;
    returnedLoans.push(updatedLoan);

    let newQty: number | null = null;
    if (loan.component_id) {
      const compIdx = db.components.findIndex((c) => c.id === loan.component_id);
      if (compIdx !== -1) {
        const comp = db.components[compIdx];
        newQty = comp.quantity + loan.quantity;
        db.components[compIdx] = {
          ...comp,
          quantity: newQty,
          updated_at: now,
        };
      }
    }

    db.movements.unshift({
      id: createId(),
      component_id: loan.component_id,
      component_name: loan.component_name,
      movement_type: "loan_return",
      quantity_delta: loan.quantity,
      quantity_after: newQty,
      description: `Devolución de ${loan.quantity} uds. por ${loan.student_name} (${loan.student_group})`,
      actor_name: actorName || "Equipo de oficina",
      created_at: now,
    });
  }

  writeDb(db);
  return returnedLoans;
}

export function demoReturnLoan(loanId: string, returnedAt: string, actorName: string): LoanRecord {
  const [returned] = demoReturnLoanIds([loanId], returnedAt, actorName);
  return returned;
}

export function demoDeleteComponent(componentId: string, actorName: string): void {
  const db = readDb();
  const idx = db.components.findIndex((c) => c.id === componentId);
  if (idx === -1) throw new Error("El componente no existe.");
  const comp = db.components[idx];
  const hasActiveLoans = db.loans.some((l) => l.component_id === componentId && l.status === "active");
  if (hasActiveLoans) {
    throw new Error("No se puede eliminar un componente con préstamos activos pendientes de devolución.");
  }

  db.components.splice(idx, 1);
  db.movements.unshift({
    id: createId(),
    component_id: null,
    component_name: comp.name,
    movement_type: "delete",
    quantity_delta: -comp.quantity,
    quantity_after: 0,
    description: `Baja de componente "${comp.name}" (${comp.location})`,
    actor_name: actorName || "Equipo de oficina",
    created_at: new Date().toISOString(),
  });
  writeDb(db);
}
