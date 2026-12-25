-- 1357 · 24 dic · S-120 · Lo que un caso abierto retiene no lo toca ningún borrado automático.
--   · foto_se_queda: la foto que espera su copia aparte (1123) o que guarda un aviso de derechos de autor con el caso vivo (1227). La preguntan todos los barridos que borran fotos.
--   · compa_purgar (0124): la cuenta cuya purga espera a un caso vivo (derechos_retiene_cuenta) tampoco pierde sus casos de Soporte ni sus conversaciones; salen cuando se cierre.
-- compatible: una función nueva y una redefinida que solo borra menos. Vuelta atrás: compa_purgar como en 0124 y drop function foto_se_queda(uuid). Repetible.
begin;
set local lock_timeout = '5s';

create or replace function foto_se_queda(p_media uuid) returns boolean language sql stable set search_path = public, pg_temp as $$
  select retencion_espera(p_media) or derechos_caso_vivo('media', p_media::text) $$;

create or replace function compa_purgar(lim integer default 500) returns jsonb language plpgsql as $$
declare meses integer := cfg_int('compa_retener_meses'); a bigint[]; k bigint[]; b bigint[]; ra integer; rk integer; rb integer;
begin
  select coalesce(array_agg(x.id), '{}') into a from (
    select id from compa_conversations where purged_at is null and closed_at is not null and started_at < now() - make_interval(months => meses)
     order by started_at limit lim) x;
  ra := compa_purgar_conversaciones(a);
  select coalesce(array_agg(x.id), '{}') into k from (
    select c.id from users u join support_cases c on c.user_id = u.id
     where c.purged_at is null and not derechos_retiene_cuenta(u.id) and ((u.delete_at is not null and u.delete_at <= now()) or u.status = 'deleted')
     order by c.id limit lim) x;
  rk := soporte_purgar_casos(k);
  select coalesce(array_agg(x.id), '{}') into b from (
    select cv.id from users u join compa_conversations cv on cv.user_id = u.id
     where cv.purged_at is null and cv.closed_at is not null and not derechos_retiene_cuenta(u.id) and ((u.delete_at is not null and u.delete_at <= now()) or u.status = 'deleted')
    union
    select cv.id from compa_conversations cv join support_cases c on c.id = cv.support_case_id
     where cv.use = 'copilot' and cv.purged_at is null and cv.closed_at is not null and c.purged_at is not null
    limit lim) x;
  rb := compa_purgar_conversaciones(b);
  return jsonb_build_object('retencion', ra, 'casos', rk, 'borradas', rb);
end $$;

select tolatino_privilegios();
commit;
