-- Ejecutar una vez en Supabase > SQL Editor. Guarda productos, pedidos y códigos como documentos JSON.
create table if not exists public.docs (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists docs_collection_idx on public.docs (collection);

-- Solo el servidor (service role) accede: se activa RLS sin políticas públicas.
alter table public.docs enable row level security;
