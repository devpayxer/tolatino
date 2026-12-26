-- 1182 · 24 dic · Profesionales (PR-2a, pieza C): lo que el negocio dijo de verdad. Días, garantía, presupuesto, compañías, «compara», plan de pagos y urgentes tenían un valor de fábrica
--   que salía en su página y en los filtros sin que nadie lo hubiera dicho. `said` guarda cuáles dijo; lo que no está ahí no se publica (lib/salud-pro-comun.ts › dichoPro).
-- Lo que ya hay: la app siempre escribe updated_by; una fila sin él la puso la muestra (solo en pruebas) y se da por dicha entera. En las demás cuenta lo que quedó en la auditoría.
-- compatible: columna nueva con su valor por defecto; la app anterior no la lee y sigue guardando. Lo que ella guarde entre una y otra queda «sin decir» hasta que se vuelva a tocar.
-- Vuelta atrás: la app anterior no depende de ella; puede quedarse. No se borra nada: los valores siguen en su columna. Idempotente.
begin;
set local lock_timeout = '5s';
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pro_settings' and column_name = 'said') then
    alter table pro_settings add column said text[] not null default '{}'
      constraint pro_settings_said_check check (said <@ array['days', 'warr', 'est', 'cos', 'cmp', 'plan', 'urgente']);
    update pro_settings p set said = case when p.updated_by is null then array['days', 'warr', 'est', 'cmp', 'plan', 'urgente'] || case when p.insurers_n is null then '{}'::text[] else array['cos'] end
      else coalesce((select array_agg(distinct m.col) from audit_entries a cross join lateral jsonb_object_keys(case when jsonb_typeof(a.after) = 'object' then a.after else '{}'::jsonb end) k(key)
             join (values ('listo_en', 'days'), ('garantia', 'warr'), ('presupuesto_antes', 'est'), ('companias', 'cos'), ('compara_precios', 'cmp'), ('plan_de_pagos', 'plan'), ('urgentes', 'urgente')) m(key, col) on m.key = k.key
            where a.action = 'herramienta.pro' and a.target_id = p.business_id), '{}') end;
    -- Los filtros «Plan de pagos» y «Urgente» de quien no lo dijo.
    update businesses b set filter_values = array(select f from unnest(b.filter_values) with ordinality u(f, o) where not (f in ('plan', 'urgente') and not exists (select 1 from pro_settings p where p.business_id = b.id and f = any(p.said))) order by o)
     where b.category_id = 'NEG-PRO' and b.filter_values && array['plan', 'urgente'];
  end if;
end $$;
commit;
