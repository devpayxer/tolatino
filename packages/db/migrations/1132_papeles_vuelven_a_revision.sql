-- 1132 · 24 dic · Seguridad · S-47. Un documento aprobado del repartidor que vuelve a revisión: mientras un Admin decide no recibe pedidos nuevos de To'Latino.
-- La pausa es la de siempre por papeles (driver_indep_al_dia, papeles:<tipo>): termina lo que lleva, y si el documento sigue valiendo se reactiva sola.
-- Lo que lee es lo de cualquiera con sus papeles en revisión.
--
-- compatible: mismas firmas; la app anterior enseña «en pausa». Vuelta atrás: driver_papeles_falta y driver_documentos_vigentes con su cuerpo de 0449. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function driver_papel_en_revision(u uuid, k text) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_papel_en_revision');
  -- El vigente, hasta que se decida del todo; y uno que ya se aprobó y después venció o se cambió por otro, mientras espera.
  return exists (select 1 from driver_documents d join retencion_papeles r on r.clase = 'documento' and r.papel_id = d.id
    where d.user_id = u and d.kind = k and (d.status = 'approved' and r.estado <> 'levantada' or d.reviewed_at is not null and r.estado = 'espera' and papel_contenido_retenido('documento', d.id)));
end $$;

-- Las de 0449: un documento en revisión todavía no cuenta como aprobado.
create or replace function driver_documentos_vigentes(u uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_documentos_vigentes');
  return (select count(distinct d.kind) = 3 from driver_documents d
           where d.user_id = u and d.status = 'approved' and d.kind in ('license', 'insurance', 'registration') and d.expires_on >= hoy_en_ciudad(d.city_id)
             and not driver_papel_en_revision(u, d.kind));
end $$;
create or replace function driver_papeles_falta(u uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_papeles_falta');
  return coalesce(
    (select 'papeles:' || k from unnest(array['license', 'insurance', 'registration']) with ordinality t(k, n)
      where driver_papel_en_revision(u, t.k)
         or not exists (select 1 from driver_documents d where d.user_id = u and d.kind = t.k and d.status = 'approved' and d.expires_on >= hoy_en_ciudad(d.city_id))
      order by t.n limit 1),
    case when not driver_antecedentes_vigentes(u) then 'antecedentes' end,
    case when not exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused) then 'pagos' end);
end $$;

-- Lo que lee la persona de su estado y de cada documento, en la app y en su archivo de datos: en pausa solo porque uno volvió a revisión, «en revisión».
create or replace function driver_indep_visible(u uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_indep_visible');
  return (select case when p.indep_status = 'paused' and p.indep_status_reason like 'papeles:%' and exists (select 1 from unnest(array['license', 'insurance', 'registration']) k where driver_papel_en_revision(u, k))
      and not exists (select 1 from unnest(array['license', 'insurance', 'registration']) k where not exists (select 1 from driver_documents d where d.user_id = u and d.kind = k and d.status = 'approved' and d.expires_on >= hoy_en_ciudad(d.city_id)))
    then 'review' else p.indep_status end from driver_profiles p where p.user_id = u);
end $$;
create or replace function driver_documento_visible(u uuid, k text, p_estado text) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_documento_visible');
  return case when p_estado = 'approved' and driver_papel_en_revision(u, k) then 'pending' else p_estado end;
end $$;

-- Cada paso de un documento apartado pone al día a su persona.
create or replace function retencion_papeles_al_dia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform driver_indep_al_dia(new.de_quien);
  return null;
end $$;
drop trigger if exists retencion_papeles_al_dia_i on retencion_papeles;
create trigger retencion_papeles_al_dia_i after insert on retencion_papeles for each row when (new.clase = 'documento' and new.de_quien is not null) execute function retencion_papeles_al_dia();
drop trigger if exists retencion_papeles_al_dia_u on retencion_papeles;
create trigger retencion_papeles_al_dia_u after update of estado on retencion_papeles for each row
  when (new.clase = 'documento' and new.de_quien is not null and new.estado is distinct from old.estado) execute function retencion_papeles_al_dia();

revoke execute on function driver_papel_en_revision(uuid, text), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_visible(uuid), driver_documento_visible(uuid, text, text), retencion_papeles_al_dia() from public;
revoke execute on function driver_papel_en_revision(uuid, text) from tolatino_app;
grant execute on function driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_visible(uuid), driver_documento_visible(uuid, text, text) to tolatino_app;

-- El aviso a los Admin cuando un caso tiene a alguien en pausa. Neutro: no dice de quién ni de qué.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('adm_caso_espera', 'mod', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Un caso te espera","en":"A case is waiting"}',
    '{"es":"Hay un caso que decide un Admin, y alguien no puede trabajar mientras tanto.","en":"There is a case for an Admin to decide, and someone can''t work in the meantime."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
