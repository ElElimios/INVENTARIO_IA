# LabStock Electrónica — Inventario y Préstamos en Tiempo Real

Aplicación web full-stack para el control compartido de **componentes electrónicos, préstamos a alumnos y devoluciones en tiempo real** para uso interno de oficina o laboratorio departamental.

Lista para subirse a **GitHub** y desplegarse en **Vercel** con **Supabase (PostgreSQL + Realtime)**.

---

## Características principales

### 1. Inventario en tiempo real
- **Sincronización automática:** Cada alta, edición, ajuste de stock, gabinete/ubicación, préstamo o devolución se refleja al instante en las pantallas de todos los usuarios conectados mediante **Supabase Realtime** (sin recargar la página).
- **Gabinetes y ubicaciones compartidas:** Los gabinetes, estantes y cajones se guardan en la base de datos (`storage_locations`) para todo el equipo y pueden administrarse o renombrarse en vivo.
- **Ficha completa por componente:** Nombre, cantidad disponible, umbral personalizable de stock bajo, detalles técnicos (especificaciones, valor, modelo, notas) y ubicación física.
- **Búsqueda y filtros:** Filtrado instantáneo por nombre/detalles, disponibilidad (`Disponible`, `Stock bajo`, `Agotado`) y ubicación física.
- **Indicadores visuales:** Alertas claras en color ámbar para stock bajo y rojo para agotado, más botones rápidos `-1 / +1`.

### 2. Préstamos múltiples y devoluciones sin errores operativos
- **Préstamos con múltiples componentes:** Un alumno puede llevar varios componentes distintos en un solo pedido (`create_multi_loan`), descontando todo en una única transacción atómica.
- **Confirmación segura de devolución:** Se pueden devolver componentes de forma individual o devolver todo el pedido en un clic (`return_loan_ids`), validando atómicamente `status = 'active'` para evitar devoluciones duplicadas.
- **Historial consultable y exportación completa:** Registro permanente de préstamos activos/devueltos con búsqueda, filtro por fecha, bitácora de movimientos, exportación a **CSV** y exportación completa de la base de datos a un único **Excel (`.xlsx`) con 3 hojas** (`Inventario`, `Prestamos` y `Componentes`).

### 3. Modo Demo Local automático
Si aún no has configurado las variables de Supabase, la aplicación arranca automáticamente en **Modo Demo Local** (almacenamiento en `localStorage` y sincronización en vivo entre pestañas con `BroadcastChannel`) para que puedas probar todo el flujo de inmediato.

---

## Stack tecnológico

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Estilos:** Tailwind CSS v4 + Lucide Icons
- **Base de datos y tiempo real:** Supabase (PostgreSQL, Realtime `postgres_changes` y funciones RPC atómicas)
- **Hosting recomendado:** Vercel

---

## Estructura del proyecto

```text
├── .env.example                 # Plantilla de variables de entorno
├── supabase/
│   └── schema.sql               # Tablas, índices, políticas RLS, Realtime y RPCs atómicas
└── src/
    ├── app/                     # Layout, estilos globales y página principal
    ├── components/              # Componentes de interfaz (Inventario, Préstamos, Historial, Modales)
    ├── hooks/                   # Hook useRealtimeInventory (suscripción Realtime + toasts)
    ├── lib/                     # Cliente Supabase, Demo Store, servicio unificado y formateadores
    └── types/                   # Tipos TypeScript compartidos
```

---

## Guía rápida de configuración (Local)

### 1. Instalar dependencias
```bash
npm install
```

### 2. Configurar Supabase
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Ve a **SQL Editor** en tu proyecto de Supabase, pega el contenido completo de [`supabase/schema.sql`](supabase/schema.sql) y ejecútalo (**Run**).
   - Esto creará las tablas `components`, `loans`, `inventory_movements`, habilitará **Realtime**, configurará las políticas de acceso compartido y creará las funciones RPC atómicas (`create_loan`, `return_loan`, `adjust_component_stock`, `create_component_with_log`, `update_component_with_log`).
3. Ve a **Project Settings → API** y copia tu **Project URL** y **anon public key**.

### 3. Configurar variables de entorno
Crea un archivo `.env.local` basado en `.env.example`:
```bash
cp .env.example .env.local
```
Edita `.env.local` con tus credenciales:
```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-clave-anon-publica
```

### 4. Ejecutar en desarrollo
```bash
npm run dev
```
Abre [http://localhost:3000](http://localhost:3000) en dos navegadores o pestañas distintas para comprobar la sincronización en tiempo real.

---

## Subir a GitHub y desplegar en Vercel

### 1. Subir a GitHub
```bash
git init
git add .
git commit -m "feat: sistema de inventario y prestamos en tiempo real"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

### 2. Desplegar en Vercel
1. Entra a [vercel.com/new](https://vercel.com/new) e importa tu repositorio de GitHub.
2. En la sección **Environment Variables**, agrega exactamente las dos variables de `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Haz clic en **Deploy**.
4. ¡Listo! Comparte la URL generada por Vercel con todo tu equipo de oficina/departamento.

> **Nota sobre seguridad interna:** Las políticas en `supabase/schema.sql` permiten acceso directo a quien tenga el enlace de la aplicación, ideal para una herramienta interna rápida. Si más adelante deseas restringir el acceso por correo institucional o contraseña, puedes habilitar **Supabase Auth** y actualizar las políticas RLS para exigir `auth.role() = 'authenticated'`.
