-- Esquema de la base de datos de YOYO en Supabase (proyecto "yoyo").
-- Ya está aplicado en el proyecto vía el MCP de Supabase (migración yoyo_docs_and_confirm_order).
-- Este archivo sirve para recrear la base en otro proyecto: Supabase > SQL Editor > pegar y ejecutar.

-- Datos de la tienda (productos, pedidos, códigos) como documentos JSON.
create table if not exists public.docs (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists docs_collection_idx on public.docs (collection);
create index if not exists docs_orders_created_idx on public.docs ((data->>'createdAt')) where collection = 'orders';

-- Solo el servidor (service role) accede. Sin políticas públicas = anon/authenticated no ven nada.
alter table public.docs enable row level security;
revoke all on table public.docs from anon, authenticated;

-- Confirmación de pago ATÓMICA e IDEMPOTENTE.
-- Bloquea el pedido y los productos, descuenta stock, suma el uso del código y marca el pedido como pagado.
-- Devuelve: 'committed' (primera vez), 'already' (ya estaba confirmado) o 'not_found'.
create or replace function public.confirm_order(p_ref text, p_payment_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o jsonb;
  item jsonb;
  prod jsonb;
  cur int;
  qty int;
  oversold boolean := false;
  c text;
  now_txt text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select data into o from docs where collection = 'orders' and id = p_ref for update;
  if o is null then return 'not_found'; end if;
  if coalesce(o->>'status', '') <> 'pending' then return 'already'; end if;

  for item in select value from jsonb_array_elements(coalesce(o->'items', '[]'::jsonb)) loop
    qty := coalesce((item->>'qty')::int, 0);
    select data into prod from docs where collection = 'products' and id = item->>'id' for update;
    if prod is not null then
      cur := coalesce((prod->'stock'->>(item->>'size'))::int, 0);
      if cur < qty then oversold := true; end if;
      prod := jsonb_set(prod, array['stock', item->>'size'], to_jsonb(greatest(0, cur - qty)), true);
      update docs set data = prod, updated_at = now() where collection = 'products' and id = item->>'id';
    end if;
  end loop;

  c := nullif(o->>'code', '');
  if c is not null then
    update docs
       set data = jsonb_set(data, '{uses}', to_jsonb(coalesce((data->>'uses')::int, 0) + 1), true), updated_at = now()
     where collection = 'codes' and id = c;
  end if;

  o := o || jsonb_build_object(
    'status', 'paid',
    'paymentId', p_payment_id,
    'paidAt', now_txt,
    'history', coalesce(o->'history', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status', 'paid', 'at', now_txt))
  );
  -- Si se vendió más de lo que había (dos compras simultáneas de la última unidad), queda marcado para revisarlo.
  if oversold then o := o || jsonb_build_object('oversold', true); end if;
  update docs set data = o, updated_at = now() where collection = 'orders' and id = p_ref;
  return 'committed';
end;
$$;

revoke execute on function public.confirm_order(text, text) from public, anon, authenticated;
grant execute on function public.confirm_order(text, text) to service_role;
