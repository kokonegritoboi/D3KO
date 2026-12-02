-- ============================================================================
-- D3KO + EKO ‚Äî Esquema relacional MVP en Supabase (Postgres + RLS)
-- ============================================================================
create extension if not exists "pgcrypto";

create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  nombre text not null,
  sede text not null,
  fecha timestamptz not null,
  aforo_maximo integer not null default 120,
  max_invitaciones_por_miembro integer not null default 2,
  asistencias_para_miembro integer not null default 2,
  pedidos_en_barra_activos boolean not null default true,
  metodos_pago_validados jsonb not null default '["EFECTIVO","TRANSFERENCIA","TERMINAL"]'::jsonb,
  estado text not null default 'ACTIVO' check (estado in ('BORRADOR','ACTIVO','FINALIZADO')),
  created_at timestamptz not null default now()
);

create table if not exists public.miembros (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  instagram text unique not null,
  nombre text not null,
  rol text not null default 'INVITADO' check (rol in ('INVITADO','MIEMBRO')),
  invitado_por_id uuid references public.miembros(id) on delete set null,
  asistencias_reales_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.boletos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  miembro_id uuid not null references public.miembros(id) on delete cascade,
  invitado_por_id uuid references public.miembros(id) on delete set null,
  folio text unique not null,
  qr_token text unique not null default encode(gen_random_bytes(12), 'hex'),
  estado_pago text not null default 'PENDIENTE' check (estado_pago in ('PENDIENTE','PAGADO','CORTESIA')),
  precio_pagado numeric(10,2) not null default 0,
  metodo_pago text,
  estado_acceso text not null default 'PENDIENTE' check (estado_acceso in ('PENDIENTE','DENTRO','SALIO')),
  created_at timestamptz not null default now(),
  unique (evento_id, miembro_id)
);

create table if not exists public.staff_links (
  id uuid primary key default gen_random_uuid(),
  token text unique not null default encode(gen_random_bytes(16), 'hex'),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  rol_asignado text not null check (rol_asignado in ('PUERTA','BARRA','MESERO','DJ','CAJA','ADMIN')),
  expira_at timestamptz not null,
  usado boolean not null default false,
  usado_por uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null,
  evento_id uuid not null references public.eventos(id) on delete cascade,
  nombre text not null,
  rol text not null check (rol in ('PUERTA','BARRA','MESERO','DJ','CAJA','ADMIN')),
  porcentaje_reparto numeric(5,2) not null default 0,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (auth_user_id, evento_id)
);

create table if not exists public.movimientos_acceso (
  id uuid primary key default gen_random_uuid(),
  boleto_id uuid not null references public.boletos(id) on delete cascade,
  tipo text not null check (tipo in ('ENTRADA','SALIDA')),
  hora timestamptz not null default now(),
  staff_id uuid references public.staff(id) on delete set null
);

create table if not exists public.insumos_barra (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  nombre text not null,
  unidad text not null check (unidad in ('ml','pz','gr')),
  stock_actual numeric(12,2) not null default 0,
  stock_minimo numeric(12,2) not null default 0
);

create table if not exists public.productos_menu (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  nombre text not null,
  categoria text not null default 'DRINKS',
  precio numeric(10,2) not null,
  activo boolean not null default true
);

create table if not exists public.recetas_producto (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos_menu(id) on delete cascade,
  insumo_id uuid not null references public.insumos_barra(id) on delete cascade,
  cantidad numeric(10,2) not null
);

create table if not exists public.mesas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  codigo text not null,
  nombre text not null,
  qr_slug text unique not null,
  unique (evento_id, codigo)
);

create table if not exists public.ordenes (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  mesa_id uuid references public.mesas(id) on delete set null,
  boleto_id uuid references public.boletos(id) on delete set null,
  tipo_entrega text not null check (tipo_entrega in ('MESA','BARRA')),
  codigo_retiro text,
  codigo_expira_at timestamptz,
  estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','PREPARANDO','LISTA','ENTREGADA','CANCELADA')),
  total numeric(10,2) not null default 0,
  metodo_pago text not null default 'EFECTIVO',
  cobrado_por_staff_id uuid references public.staff(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.orden_items (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes(id) on delete cascade,
  producto_id uuid not null references public.productos_menu(id) on delete restrict,
  cantidad integer not null default 1,
  precio_unitario numeric(10,2) not null
);

create table if not exists public.eko_sesiones (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  boleto_id uuid references public.boletos(id) on delete set null,
  canal text not null default 'DJ-EN-VIVO',
  tiempo_enfoque_seg integer not null default 0,
  tickets_ruleta integer not null default 0,
  estado text not null default 'ACTIVO' check (estado in ('ACTIVO','PAUSADO','FINALIZADO')),
  updated_at timestamptz not null default now()
);

create table if not exists public.eko_ruleta_premios (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos(id) on delete cascade,
  titulo text not null,
  tipo text not null check (tipo in ('DESCUENTO','SHOT_GRATIS','TRAGO_GRATIS','OTRO')),
  peso integer not null default 1,
  stock integer not null default 10
);

create table if not exists public.eko_ruleta_giros (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.eko_sesiones(id) on delete cascade,
  premio_id uuid references public.eko_ruleta_premios(id) on delete set null,
  codigo_canje text unique not null,
  canjeado boolean not null default false,
  created_at timestamptz not null default now()
);

alter publication supabase_realtime add table public.boletos, public.ordenes, public.eko_sesiones;

alter table public.eventos enable row level security;
alter table public.miembros enable row level security;
alter tabaîÅ¡’â±•åπâΩ±ï—ΩÃÅïπÖâ±îÅ…Ω‹Å±ïŸï∞ÅÕïç’…•—‰Ï)Ö±—ï»Å—Öâ±îÅ¡’â±•åπΩ……ëïπïÃÅïπÖâ±îÅ…Ω‹Å±ïŸï∞ÅÕïç’…•—‰Ï)Ö±—ï»Å—Öâ±îÅ¡’â±•åπï≠Ω}ÕïÕ•ΩπïÃÅïπÖâ±îÅ…Ω‹Å±ïŸï∞ÅÕïç’…•—‰Ï