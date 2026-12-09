-- ============================================================================
-- LabStock - Esquema de Base de Datos para Inventario y Préstamos en Tiempo Real
-- Compatible con Supabase (PostgreSQL + Realtime + RPCs atómicas)
-- Ejecuta este script completo en el SQL Editor de tu proyecto Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tabla de componentes electrónicos
create table if not exists public.components (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  quantity integer not null default 0 check (quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  details text not null default '',
  location text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_components_name on public.components (name);
create index if not exists idx_components_location on public.components (location);

-- 2. Tabla de préstamos (salidas y devoluciones)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  component_id uuid references public.components(id) on delete set null,
  component_name text not null,
  component_location text not null default '',
  quantity integer not null check (quantity > 0),
  student_name text not null,
  student_group text not null,
  classroom text not null,
  departure_time timestamptz not null default now(),
  expected_return_time timestamptz,
  returned_at timestamptz,
  status text not null default 'active' check (status in ('active', 'returned')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_loans_status on public.loans (status);
create index if not exists idx_loans_departure on public.loans (departure_time desc);
create index if not exists idx_loans_component_id on public.loans (component_id);

-- 3. Bitácora permanente de movimientos de inventario
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  component_id uuid references public.components(id) on delete set null,
  component_name text not null,
  movement_type text not null check (
    movement_type in ('create', 'update', 'adjust', 'loan_out', 'loan_return', 'delete')
  ),
  quantity_delta integer not null default 0,
  quantity_after integer,
  description text not null,
  actor_name text not null default 'Equipo de oficina',
  created_at timestamptz not null default now()
);

create index if not exists idx_movements_created_at on public.inventory_movements (created_at desc);

-- 4. Habilitar Realtime (REPLICA IDENTITY FULL + publicación)
alter table public.components replica identity full;
alter table public.loans replica identity full;
alter table public.inventory_movements replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'components'
  ) then
    alter publication supabase_realtime add table public.components;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'loans'
  ) then
    alter publication supabase_realtime add table public.loans;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inventory_movements'
  ) then
    alter publication supabase_realtime add table public.inventory_movements;
  end if;
end $$;

-- 5. Políticas RLS para uso interno del departamento (sin login obligatorio)
alter table public.components enable row level security;
alter table public.loans enable row level security;
alter table public.inventory_movements enable row level security;

drop policy if exists "Acceso compartido a componentes" on public.components;
create policy "Acceso compartido a componentes"
  on public.components for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acceso compartido a prestamos" on public.loans;
create policy "Acceso compartido a prestamos"
  on public.loans for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acceso compartido a movimientos" on public.inventory_movements;
create policy "Acceso compartido a movimientos"
  on public.inventory_movements for all
  to anon, authenticated
  using (true)
  with check (true);

-- 6. Funciones RPC atómicas para evitar condiciones de carrera y errores operativos

-- 6.1 Crear componente + bitácora
create or replace function public.create_component_with_log(
  p_name text,
  p_quantity integer,
  p_low_stock_threshold integer,
  p_details text,
  p_location text,
  p_actor_name text default 'Equipo de oficina'
)
returns public.components
language plpgsql
security invoker
as $$
declare
  v_comp public.components;
begin
  if trim(coalesce(p_name, '')) = '' then
    raise exception 'El nombre del componente es obligatorio.';
  end if;
  if trim(coalesce(p_location, '')) = '' then
    raise exception 'La ubicación física es obligatoria.';
  end if;
  if p_quantity < 0 then
    raise exception 'La cantidad inicial no puede ser negativa.';
  end if;
  if p_low_stock_threshold < 0 then
    raise exception 'El umbral de stock bajo no puede ser negativo.';
  end if;

  insert into public.components (name, quantity, low_stock_threshold, details, location)
  values (trim(p_name), p_quantity, p_low_stock_threshold, coalesce(trim(p_details), ''), trim(p_location))
  returning * into v_comp;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_comp.id,
    v_comp.name,
    'create',
    v_comp.quantity,
    v_comp.quantity,
    'Alta de componente en ' || v_comp.location || ' (' || v_comp.quantity || ' uds.)',
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  );

  return v_comp;
end;
$$;

-- 6.2 Actualizar componente + bitácora
create or replace function public.update_component_with_log(
  p_id uuid,
  p_name text,
  p_quantity integer,
  p_low_stock_threshold integer,
  p_details text,
  p_location text,
  p_reason text default '',
  p_actor_name text default 'Equipo de oficina'
)
returns public.components
language plpgsql
security invoker
as $$
declare
  v_old public.components;
  v_updated public.components;
  v_delta integer;
  v_desc text;
begin
  select * into v_old from public.components where id = p_id for update;
  if not found then
    raise exception 'El componente no existe o fue eliminado.';
  end if;
  if trim(coalesce(p_name, '')) = '' then
    raise exception 'El nombre del componente es obligatorio.';
  end if;
  if trim(coalesce(p_location, '')) = '' then
    raise exception 'La ubicación física es obligatoria.';
  end if;
  if p_quantity < 0 then
    raise exception 'La cantidad no puede ser negativa.';
  end if;

  v_delta := p_quantity - v_old.quantity;

  update public.components
  set
    name = trim(p_name),
    quantity = p_quantity,
    low_stock_threshold = greatest(0, p_low_stock_threshold),
    details = coalesce(trim(p_details), ''),
    location = trim(p_location),
    updated_at = now()
  where id = p_id
  returning * into v_updated;

  if v_delta <> 0 then
    v_desc := 'Ajuste de stock (' || case when v_delta > 0 then '+' else '' end || v_delta || ' uds.)';
    if trim(coalesce(p_reason, '')) <> '' then
      v_desc := v_desc || ' — ' || trim(p_reason);
    end if;
  else
    v_desc := 'Actualización de ficha técnica / ubicación (' || v_updated.location || ')';
  end if;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_updated.id,
    v_updated.name,
    case when v_delta <> 0 then 'adjust' else 'update' end,
    v_delta,
    v_updated.quantity,
    v_desc,
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  );

  return v_updated;
end;
$$;

-- 6.3 Ajuste rápido de stock (+/-) con bloqueo de fila
create or replace function public.adjust_component_stock(
  p_component_id uuid,
  p_delta integer,
  p_reason text default 'Ajuste manual',
  p_actor_name text default 'Equipo de oficina'
)
returns public.components
language plpgsql
security invoker
as $$
declare
  v_comp public.components;
  v_updated public.components;
begin
  select * into v_comp from public.components where id = p_component_id for update;
  if not found then
    raise exception 'El componente no existe.';
  end if;

  if v_comp.quantity + p_delta < 0 then
    raise exception 'Stock insuficiente para realizar el ajuste (disponible actual: %).', v_comp.quantity;
  end if;

  update public.components
  set quantity = quantity + p_delta,
      updated_at = now()
  where id = p_component_id
  returning * into v_updated;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_updated.id,
    v_updated.name,
    'adjust',
    p_delta,
    v_updated.quantity,
    coalesce(nullif(trim(p_reason), ''), 'Ajuste rápido de stock') || ' (' || case when p_delta > 0 then '+' else '' end || p_delta || ')',
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  );

  return v_updated;
end;
$$;

-- 6.4 Registrar préstamo con validación atómica de stock
create or replace function public.create_loan(
  p_component_id uuid,
  p_quantity integer,
  p_student_name text,
  p_student_group text,
  p_classroom text,
  p_departure_time timestamptz default now(),
  p_expected_return_time timestamptz default null,
  p_notes text default '',
  p_actor_name text default 'Equipo de oficina'
)
returns public.loans
language plpgsql
security invoker
as $$
declare
  v_comp public.components;
  v_new_qty integer;
  v_loan public.loans;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'La cantidad a prestar debe ser mayor a cero.';
  end if;
  if trim(coalesce(p_student_name, '')) = '' then
    raise exception 'El nombre del alumno es obligatorio.';
  end if;
  if trim(coalesce(p_student_group, '')) = '' then
    raise exception 'El grupo del alumno es obligatorio.';
  end if;
  if trim(coalesce(p_classroom, '')) = '' then
    raise exception 'El salón / aula es obligatorio.';
  end if;

  -- Bloqueo exclusivo de fila para evitar préstamos simultáneos sin stock
  select * into v_comp from public.components where id = p_component_id for update;
  if not found then
    raise exception 'El componente seleccionado ya no existe en el inventario.';
  end if;

  if v_comp.quantity < p_quantity then
    raise exception 'Stock insuficiente para "%". Disponible actualmente: % uds., solicitado: % uds.',
      v_comp.name, v_comp.quantity, p_quantity;
  end if;

  update public.components
  set quantity = quantity - p_quantity,
      updated_at = now()
  where id = p_component_id
  returning quantity into v_new_qty;

  insert into public.loans (
    component_id,
    component_name,
    component_location,
    quantity,
    student_name,
    student_group,
    classroom,
    departure_time,
    expected_return_time,
    status,
    notes
  ) values (
    v_comp.id,
    v_comp.name,
    v_comp.location,
    p_quantity,
    trim(p_student_name),
    trim(p_student_group),
    trim(p_classroom),
    coalesce(p_departure_time, now()),
    p_expected_return_time,
    'active',
    coalesce(trim(p_notes), '')
  )
  returning * into v_loan;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_comp.id,
    v_comp.name,
    'loan_out',
    -p_quantity,
    v_new_qty,
    'Préstamo de ' || p_quantity || ' uds. a ' || trim(p_student_name) || ' (' || trim(p_student_group) || ', Aula ' || trim(p_classroom) || ')',
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  );

  return v_loan;
end;
$$;

-- 6.5 Confirmar devolución de préstamo (idempotente y bloqueada contra doble devolución)
create or replace function public.return_loan(
  p_loan_id uuid,
  p_returned_at timestamptz default now(),
  p_actor_name text default 'Equipo de oficina'
)
returns public.loans
language plpgsql
security invoker
as $$
declare
  v_loan public.loans;
  v_updated_loan public.loans;
  v_new_qty integer;
begin
  -- Bloqueo exclusivo de fila del préstamo
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'El registro de préstamo no existe.';
  end if;

  if v_loan.status <> 'active' then
    raise exception 'Este préstamo ya fue marcado como devuelto anteriormente.';
  end if;

  update public.loans
  set status = 'returned',
      returned_at = coalesce(p_returned_at, now())
  where id = p_loan_id and status = 'active'
  returning * into v_updated_loan;

  if v_loan.component_id is not null then
    update public.components
    set quantity = quantity + v_loan.quantity,
        updated_at = now()
    where id = v_loan.component_id
    returning quantity into v_new_qty;
  end if;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_loan.component_id,
    v_loan.component_name,
    'loan_return',
    v_loan.quantity,
    v_new_qty,
    'Devolución de ' || v_loan.quantity || ' uds. por ' || v_loan.student_name || ' (' || v_loan.student_group || ')',
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  );

  return v_updated_loan;
end;
$$;

-- 7. Datos iniciales de ejemplo (solo se insertan si la tabla está vacía)
insert into public.components (name, quantity, low_stock_threshold, details, location)
select * from (
  values
    ('Arduino Uno R3', 18, 5, 'Microcontrolador ATmega328P, cable USB-B incluido, 5V', 'Gabinete A - Cajón 1'),
    ('ESP32 DevKit V1 (Wi-Fi + BLE)', 14, 4, '30 pines, CP2102, 3.3V lógica, compatible Arduino IDE', 'Gabinete A - Cajón 2'),
    ('Sensor DHT11 (Temperatura y Humedad)', 22, 5, 'Módulo 3 pines con resistencia pull-up integrada, 3.3V-5V', 'Estante B - Caja 3'),
    ('Resistencia 220Ω 1/4W (Paquete x10)', 45, 10, 'Tolerancia ±5%, película de carbón, ideal para LEDs', 'Estante C - Organizador 1'),
    ('Protoboard 830 Puntos', 16, 5, 'Placa de pruebas sin soldadura con rieles de alimentación', 'Gabinete B - Repisa 1'),
    ('Sensor Ultrasónico HC-SR04', 4, 5, 'Rango 2cm - 400cm, 5V DC, trigger/echo', 'Estante B - Caja 4'),
    ('Driver Puente H L298N', 0, 3, 'Doble puente H para motores DC / paso a paso hasta 2A', 'Gabinete A - Cajón 4'),
    ('Multímetro Digital Truper MUT-33', 6, 2, 'Voltaje AC/DC, corriente, resistencia, continuidad y diodos', 'Vitrina Principal - Nivel 2')
) as seed(name, quantity, low_stock_threshold, details, location)
where not exists (select 1 from public.components limit 1);
