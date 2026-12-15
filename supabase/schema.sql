-- ============================================================================
-- LabStock - Esquema de Base de Datos para Inventario y Préstamos en Tiempo Real
-- Compatible con Supabase (PostgreSQL + Realtime + RPCs atómicas)
-- Es idempotente: puedes ejecutarlo en un proyecto nuevo o sobre uno existente.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tabla de gabinetes y ubicaciones físicas compartidas
create table if not exists public.storage_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  created_by text not null default 'Equipo de oficina',
  created_at timestamptz not null default now()
);

create index if not exists idx_storage_locations_name on public.storage_locations (name);

-- 1.1 Tabla de etiquetas compartidas para clasificar componentes
create table if not exists public.component_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_by text not null default 'Equipo de oficina',
  created_at timestamptz not null default now()
);

create index if not exists idx_component_tags_name on public.component_tags (name);

-- 2. Tabla de componentes electrónicos
create table if not exists public.components (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tag text not null default '',
  quantity integer not null default 0 check (quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  details text not null default '',
  location text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.components add column if not exists tag text not null default '';

create index if not exists idx_components_name on public.components (name);
create index if not exists idx_components_tag on public.components (tag);
create index if not exists idx_components_location on public.components (location);

-- 3. Tabla de préstamos (salidas y devoluciones, individuales o por pedido múltiple)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  loan_group_id uuid,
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

alter table public.loans add column if not exists loan_group_id uuid;

create index if not exists idx_loans_status on public.loans (status);
create index if not exists idx_loans_departure on public.loans (departure_time desc);
create index if not exists idx_loans_component_id on public.loans (component_id);
create index if not exists idx_loans_group_id on public.loans (loan_group_id);

-- 4. Bitácora permanente de movimientos de inventario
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

-- 5. Habilitar Realtime (REPLICA IDENTITY FULL + publicación)
alter table public.storage_locations replica identity full;
alter table public.component_tags replica identity full;
alter table public.components replica identity full;
alter table public.loans replica identity full;
alter table public.inventory_movements replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'storage_locations'
  ) then
    alter publication supabase_realtime add table public.storage_locations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'component_tags'
  ) then
    alter publication supabase_realtime add table public.component_tags;
  end if;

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

-- 6. Políticas RLS para uso interno del departamento (sin login obligatorio)
alter table public.storage_locations enable row level security;
alter table public.component_tags enable row level security;
alter table public.components enable row level security;
alter table public.loans enable row level security;
alter table public.inventory_movements enable row level security;

drop policy if exists "Acceso compartido a ubicaciones" on public.storage_locations;
create policy "Acceso compartido a ubicaciones"
  on public.storage_locations for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acceso compartido a etiquetas" on public.component_tags;
create policy "Acceso compartido a etiquetas"
  on public.component_tags for all
  to anon, authenticated
  using (true)
  with check (true);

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

-- 7. Funciones RPC atómicas

-- 7.1 Guardar o asegurar ubicación compartida
create or replace function public.upsert_storage_location(
  p_name text,
  p_description text default '',
  p_actor_name text default 'Equipo de oficina'
)
returns public.storage_locations
language plpgsql
security invoker
as $$
declare
  v_loc public.storage_locations;
  v_clean text := trim(coalesce(p_name, ''));
begin
  if v_clean = '' then
    raise exception 'El nombre del gabinete o ubicación es obligatorio.';
  end if;

  insert into public.storage_locations (name, description, created_by)
  values (
    v_clean,
    coalesce(trim(p_description), ''),
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  )
  on conflict (name) do update
    set description = case
      when trim(coalesce(p_description, '')) <> '' then trim(p_description)
      else public.storage_locations.description
    end
  returning * into v_loc;

  return v_loc;
end;
$$;

-- 7.2 Renombrar ubicación compartida y sincronizar componentes asociados
create or replace function public.rename_storage_location(
  p_id uuid,
  p_new_name text,
  p_new_description text default ''
)
returns public.storage_locations
language plpgsql
security invoker
as $$
declare
  v_old public.storage_locations;
  v_updated public.storage_locations;
  v_clean text := trim(coalesce(p_new_name, ''));
begin
  if v_clean = '' then
    raise exception 'El nombre de la ubicación no puede estar vacío.';
  end if;

  select * into v_old from public.storage_locations where id = p_id for update;
  if not found then
    raise exception 'La ubicación no existe.';
  end if;

  if exists (
    select 1 from public.storage_locations
    where name = v_clean and id <> p_id
  ) then
    raise exception 'Ya existe otro gabinete o ubicación con el nombre "%".', v_clean;
  end if;

  update public.storage_locations
  set name = v_clean,
      description = coalesce(trim(p_new_description), '')
  where id = p_id
  returning * into v_updated;

  if v_old.name <> v_clean then
    update public.components
    set location = v_clean,
        updated_at = now()
    where location = v_old.name;
  end if;

  return v_updated;
end;
$$;

-- 7.2.1 Guardar o asegurar etiqueta compartida
create or replace function public.upsert_component_tag(
  p_name text,
  p_actor_name text default 'Equipo de oficina'
)
returns public.component_tags
language plpgsql
security invoker
as $$
declare
  v_tag public.component_tags;
  v_clean text := trim(coalesce(p_name, ''));
begin
  if v_clean = '' then
    raise exception 'El nombre de la etiqueta es obligatorio.';
  end if;

  insert into public.component_tags (name, created_by)
  values (
    v_clean,
    coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina')
  )
  on conflict (name) do update
    set name = excluded.name
  returning * into v_tag;

  return v_tag;
end;
$$;

-- 7.2.2 Renombrar etiqueta compartida y sincronizar componentes asociados
create or replace function public.rename_component_tag(
  p_id uuid,
  p_new_name text
)
returns public.component_tags
language plpgsql
security invoker
as $$
declare
  v_old public.component_tags;
  v_updated public.component_tags;
  v_clean text := trim(coalesce(p_new_name, ''));
begin
  if v_clean = '' then
    raise exception 'El nombre de la etiqueta no puede estar vacío.';
  end if;

  select * into v_old from public.component_tags where id = p_id for update;
  if not found then
    raise exception 'La etiqueta no existe.';
  end if;

  if exists (
    select 1 from public.component_tags
    where lower(name) = lower(v_clean) and id <> p_id
  ) then
    raise exception 'Ya existe otra etiqueta con el nombre "%".', v_clean;
  end if;

  update public.component_tags
  set name = v_clean
  where id = p_id
  returning * into v_updated;

  if v_old.name <> v_clean then
    update public.components
    set tag = v_clean,
        updated_at = now()
    where tag = v_old.name;
  end if;

  return v_updated;
end;
$$;

-- 7.2.3 Eliminar etiqueta compartida y limpiar referencia en componentes
create or replace function public.delete_component_tag(
  p_id uuid
)
returns void
language plpgsql
security invoker
as $$
declare
  v_old public.component_tags;
begin
  select * into v_old from public.component_tags where id = p_id for update;
  if not found then
    raise exception 'La etiqueta no existe.';
  end if;

  update public.components
  set tag = '',
      updated_at = now()
  where tag = v_old.name;

  delete from public.component_tags where id = p_id;
end;
$$;

-- 7.3 Crear componente + guardar ubicación compartida + bitácora
drop function if exists public.create_component_with_log(text, integer, integer, text, text, text);
create or replace function public.create_component_with_log(
  p_name text,
  p_quantity integer,
  p_low_stock_threshold integer,
  p_details text,
  p_location text,
  p_actor_name text default 'Equipo de oficina',
  p_tag text default ''
)
returns public.components
language plpgsql
security invoker
as $$
declare
  v_comp public.components;
  v_actor text := coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina');
  v_tag text := coalesce(trim(p_tag), '');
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

  insert into public.storage_locations (name, created_by)
  values (trim(p_location), v_actor)
  on conflict (name) do nothing;

  if v_tag <> '' then
    insert into public.component_tags (name, created_by)
    values (v_tag, v_actor)
    on conflict (name) do nothing;
  end if;

  insert into public.components (name, tag, quantity, low_stock_threshold, details, location)
  values (trim(p_name), v_tag, p_quantity, p_low_stock_threshold, coalesce(trim(p_details), ''), trim(p_location))
  returning * into v_comp;

  insert into public.inventory_movements (
    component_id, component_name, movement_type, quantity_delta, quantity_after, description, actor_name
  ) values (
    v_comp.id,
    v_comp.name,
    'create',
    v_comp.quantity,
    v_comp.quantity,
    'Alta de componente en ' || v_comp.location || ' (' || v_comp.quantity || ' uds.)' ||
      case when v_tag <> '' then ' [' || v_tag || ']' else '' end,
    v_actor
  );

  return v_comp;
end;
$$;

-- 7.4 Actualizar componente + guardar ubicación compartida + bitácora
drop function if exists public.update_component_with_log(uuid, text, integer, integer, text, text, text, text);
create or replace function public.update_component_with_log(
  p_id uuid,
  p_name text,
  p_quantity integer,
  p_low_stock_threshold integer,
  p_details text,
  p_location text,
  p_reason text default '',
  p_actor_name text default 'Equipo de oficina',
  p_tag text default ''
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
  v_actor text := coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina');
  v_tag text := coalesce(trim(p_tag), '');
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

  insert into public.storage_locations (name, created_by)
  values (trim(p_location), v_actor)
  on conflict (name) do nothing;

  if v_tag <> '' then
    insert into public.component_tags (name, created_by)
    values (v_tag, v_actor)
    on conflict (name) do nothing;
  end if;

  v_delta := p_quantity - v_old.quantity;

  update public.components
  set
    name = trim(p_name),
    tag = v_tag,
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
    v_actor
  );

  return v_updated;
end;
$$;

-- 7.5 Ajuste rápido de stock (+/-) con bloqueo de fila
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

-- 7.6 Registrar préstamo de múltiples componentes en una sola transacción atómica
create or replace function public.create_multi_loan(
  p_items jsonb,
  p_student_name text,
  p_student_group text,
  p_classroom text,
  p_departure_time timestamptz default now(),
  p_expected_return_time timestamptz default null,
  p_notes text default '',
  p_actor_name text default 'Equipo de oficina'
)
returns setof public.loans
language plpgsql
security invoker
as $$
declare
  v_group_id uuid := gen_random_uuid();
  v_item record;
  v_comp public.components;
  v_new_qty integer;
  v_loan public.loans;
  v_actor text := coalesce(nullif(trim(p_actor_name), ''), 'Equipo de oficina');
  v_student text := trim(coalesce(p_student_name, ''));
  v_group text := trim(coalesce(p_student_group, ''));
  v_room text := trim(coalesce(p_classroom, ''));
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Debes seleccionar al menos un componente para prestar.';
  end if;
  if v_student = '' then
    raise exception 'El nombre del alumno es obligatorio.';
  end if;
  if v_group = '' then
    raise exception 'El grupo del alumno es obligatorio.';
  end if;
  if v_room = '' then
    raise exception 'El salón / aula es obligatorio.';
  end if;

  -- Ordenamos por component_id y agrupamos cantidades por seguridad transaccional
  for v_item in
    select
      (elem->>'component_id')::uuid as component_id,
      sum((elem->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem->>'component_id')::uuid
    order by (elem->>'component_id')::uuid
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Todas las cantidades a prestar deben ser mayores a cero.';
    end if;

    select * into v_comp from public.components where id = v_item.component_id for update;
    if not found then
      raise exception 'Uno de los componentes seleccionados ya no existe en el inventario.';
    end if;

    if v_comp.quantity < v_item.quantity then
      raise exception 'Stock insuficiente para "%". Disponible actualmente: % uds., solicitado: % uds.',
        v_comp.name, v_comp.quantity, v_item.quantity;
    end if;

    update public.components
    set quantity = quantity - v_item.quantity,
        updated_at = now()
    where id = v_comp.id
    returning quantity into v_new_qty;

    insert into public.loans (
      loan_group_id,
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
      v_group_id,
      v_comp.id,
      v_comp.name,
      v_comp.location,
      v_item.quantity,
      v_student,
      v_group,
      v_room,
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
      -v_item.quantity,
      v_new_qty,
      'Préstamo de ' || v_item.quantity || ' uds. a ' || v_student || ' (' || v_group || ', Aula ' || v_room || ')',
      v_actor
    );

    return next v_loan;
  end loop;

  return;
end;
$$;

-- 7.7 Registrar préstamo individual (compatibilidad)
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
  v_loan public.loans;
begin
  select * into v_loan
  from public.create_multi_loan(
    jsonb_build_array(jsonb_build_object('component_id', p_component_id, 'quantity', p_quantity)),
    p_student_name,
    p_student_group,
    p_classroom,
    p_departure_time,
    p_expected_return_time,
    p_notes,
    p_actor_name
  )
  limit 1;

  return v_loan;
end;
$$;

-- 7.8 Confirmar devolución individual (idempotente y bloqueada contra doble devolución)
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

-- 7.9 Confirmar devolución de múltiples préstamos de un pedido
create or replace function public.return_loan_ids(
  p_loan_ids uuid[],
  p_returned_at timestamptz default now(),
  p_actor_name text default 'Equipo de oficina'
)
returns setof public.loans
language plpgsql
security invoker
as $$
declare
  v_id uuid;
  v_res public.loans;
begin
  if p_loan_ids is null or array_length(p_loan_ids, 1) is null then
    raise exception 'No se especificaron préstamos a devolver.';
  end if;

  foreach v_id in array p_loan_ids loop
    select * into v_res from public.return_loan(v_id, p_returned_at, p_actor_name);
    return next v_res;
  end loop;

  return;
end;
$$;

-- 8. Datos iniciales de ejemplo
insert into public.components (name, tag, quantity, low_stock_threshold, details, location)
select * from (
  values
    ('Arduino Uno R3', 'Microcontrolador', 18, 5, 'Microcontrolador ATmega328P, cable USB-B incluido, 5V', 'Gabinete A - Cajón 1'),
    ('ESP32 DevKit V1 (Wi-Fi + BLE)', 'Microcontrolador', 14, 4, '30 pines, CP2102, 3.3V lógica, compatible Arduino IDE', 'Gabinete A - Cajón 2'),
    ('Sensor DHT11 (Temperatura y Humedad)', 'Sensor', 22, 5, 'Módulo 3 pines con resistencia pull-up integrada, 3.3V-5V', 'Estante B - Caja 3'),
    ('Resistencia 220Ω 1/4W (Paquete x10)', 'Pasivo', 45, 10, 'Tolerancia ±5%, película de carbón, ideal para LEDs', 'Estante C - Organizador 1'),
    ('Protoboard 830 Puntos', 'Prototipado', 16, 5, 'Placa de pruebas sin soldadura con rieles de alimentación', 'Gabinete B - Repisa 1'),
    ('Sensor Ultrasónico HC-SR04', 'Sensor', 4, 5, 'Rango 2cm - 400cm, 5V DC, trigger/echo', 'Estante B - Caja 4'),
    ('Driver Puente H L298N', 'Actuador', 0, 3, 'Doble puente H para motores DC / paso a paso hasta 2A', 'Gabinete A - Cajón 4'),
    ('Multímetro Digital Truper MUT-33', 'Instrumentación', 6, 2, 'Voltaje AC/DC, corriente, resistencia, continuidad y diodos', 'Vitrina Principal - Nivel 2')
) as seed(name, tag, quantity, low_stock_threshold, details, location)
where not exists (select 1 from public.components limit 1);

-- Sincroniza ubicaciones existentes hacia storage_locations
insert into public.storage_locations (name, created_by)
select distinct trim(location), 'Sistema'
from public.components
where trim(coalesce(location, '')) <> ''
on conflict (name) do nothing;

-- Sincroniza etiquetas existentes hacia component_tags
insert into public.component_tags (name, created_by)
select distinct trim(tag), 'Sistema'
from public.components
where trim(coalesce(tag, '')) <> ''
on conflict (name) do nothing;

-- ============================================================================
-- 9. Usuarios de acceso web (Admin / Operadores) con 2FA (Google Authenticator)
--    y Bitácora de Actividad de Usuarios
-- ============================================================================

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  display_name text not null,
  role text not null default 'operator' check (role in ('admin', 'operator')),
  password_hash text not null,
  totp_secret text not null,
  totp_enabled boolean not null default false,
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_by text not null default 'Sistema',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_app_users_username_lower
  on public.app_users (lower(username));

create table if not exists public.app_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.app_users(id) on delete set null,
  username text not null,
  display_name text not null,
  user_role text not null default 'operator',
  action text not null,
  entity_type text not null default '',
  details text not null,
  ip_address text not null default '',
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_app_activity_logs_created_at
  on public.app_activity_logs (created_at desc);

create index if not exists idx_app_activity_logs_username
  on public.app_activity_logs (username);

alter table public.app_users enable row level security;
alter table public.app_activity_logs enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.storage_locations to anon, authenticated, service_role;
grant select, insert, update, delete on table public.component_tags to anon, authenticated, service_role;
grant select, insert, update, delete on table public.components to anon, authenticated, service_role;
grant select, insert, update, delete on table public.loans to anon, authenticated, service_role;
grant select, insert, update, delete on table public.inventory_movements to anon, authenticated, service_role;
grant select, insert, update, delete on table public.app_users to anon, authenticated, service_role;
grant select, insert, update, delete on table public.app_activity_logs to anon, authenticated, service_role;

drop policy if exists "Acceso compartido a usuarios app" on public.app_users;
create policy "Acceso compartido a usuarios app"
  on public.app_users for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Acceso compartido a logs actividad" on public.app_activity_logs;
create policy "Acceso compartido a logs actividad"
  on public.app_activity_logs for all
  to anon, authenticated
  using (true)
  with check (true);
