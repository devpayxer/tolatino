-- 1165 · 23 dic · Deshacer lo que todavía no pasó (hallazgos ADM-20 y ADM-40 de la revisión de pantallas).
--   (1) fee_rules: una comisión PROGRAMADA se anula (voided_at, voided_by, void_reason, voided_from): la fila queda y deja de contar. Una que ya rige (o empieza en menos de un minuto) no se anula, una anulada no
--       vuelve y nada más de la regla cambia (disparador fee_rules_antes). La comisión de hoy (margen_comision_hoy y la app) no mira las anuladas.
--   (2) sensitive_changes.status 'withdrawn': lo retiró quien lo pidió, y solo esa persona (la base lo exige). Con eso se puede volver a pedir.
--   (3) biz_comision_anulada: el aviso a los negocios que recibieron el de la tasa programada («biz_comision_cambio»): ya no cambia.
--
-- compatible: columnas nuevas vacías y un estado más; la app anterior no los usa. Vuelta atrás: la app anterior no conoce voided_at, así que al anular la fecha pasa a
-- 'infinity' y la original queda en voided_from: una anulada no llega a regir con ninguna versión. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (1) Anular una comisión programada ──
alter table fee_rules add column if not exists voided_at timestamptz;
alter table fee_rules add column if not exists voided_by uuid references users (id);
alter table fee_rules add column if not exists void_reason text;
alter table fee_rules add column if not exists voided_from timestamptz; -- la fecha en que iba a regir
alter table fee_rules drop constraint if exists fee_rules_anulada_check;
alter table fee_rules add constraint fee_rules_anulada_check check (
  (voided_at is null and voided_by is null and void_reason is null and voided_from is null and isfinite(effective_from))
  or (voided_at is not null and voided_by is not null and void_reason is not null and char_length(btrim(void_reason)) between 3 and 200
      and voided_from is not null and voided_at < voided_from and effective_from = 'infinity'));

create or replace function fee_rules_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.voided_at := null; new.voided_by := null; new.void_reason := null; new.voided_from := null;
    return new;
  end if;
  if (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'voided_from', 'effective_from']) is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'voided_from', 'effective_from']) then
    raise exception 'comisiones: una regla no se edita; se programa otra' using errcode = '23514';
  end if;
  if old.voided_at is not null then
    raise exception 'comisiones: ese cambio ya estaba anulado' using errcode = '23514', hint = 'comision_ya_anulada';
  end if;
  if old.effective_from <= clock_timestamp() then
    raise exception 'comisiones: solo se anula un cambio que todavía no rige' using errcode = '23514', hint = 'comision_ya_rige';
  end if;
  if old.effective_from <= clock_timestamp() + interval '1 minute' then
    raise exception 'comisiones: ese cambio empieza en menos de un minuto' using errcode = '23514', hint = 'comision_por_regir';
  end if;
  -- La fecha solo se mueve al anular: de la suya a nunca, con la suya guardada.
  if new.voided_by is null or new.effective_from is distinct from 'infinity'::timestamptz or new.voided_from is distinct from old.effective_from then
    raise exception 'comisiones: una regla no se edita; se programa otra' using errcode = '23514';
  end if;
  new.voided_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists fee_rules_antes on fee_rules;
create trigger fee_rules_antes before insert or update on fee_rules for each row execute function fee_rules_antes();

-- Igual que en 0415, sin las anuladas.
create or replace function margen_comision_hoy(p_city text) returns integer language sql stable as $$
  select coalesce((select comision_bp from margen_vigente(p_city)),
                  (select f.rate_bp from fee_rules f where f.kind = 'ped' and f.effective_from <= now() and f.voided_at is null order by f.effective_from desc, f.id desc limit 1), 0)
$$;

-- ── (2) Retirar lo que uno mismo pidió ──
alter table sensitive_changes drop constraint if exists sensitive_changes_status_check;
alter table sensitive_changes add constraint sensitive_changes_status_check check (status in ('pending', 'applied', 'rejected', 'withdrawn'));
alter table sensitive_changes drop constraint if exists sensitive_changes_retirado_check;
alter table sensitive_changes add constraint sensitive_changes_retirado_check check (status <> 'withdrawn' or (decided_by is not null and decided_at is not null and decision_reason is not null));
create or replace function sensitive_changes_retiro() returns trigger language plpgsql as $$
begin
  if old.status <> 'pending' then raise exception 'cambio_retirar: ese cambio ya se decidió' using errcode = '23514'; end if;
  if cuenta_que_queda(new.decided_by) is distinct from cuenta_que_queda(old.requested_by) then raise exception 'cambio_retirar: solo quien lo pidió lo retira' using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists sensitive_changes_retiro on sensitive_changes;
create trigger sensitive_changes_retiro before update on sensitive_changes for each row when (new.status = 'withdrawn') execute function sensitive_changes_retiro();

-- ── (3) El aviso de que ya no cambia ──
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_comision_anulada', 'biz', null, true, 'sin_push', true, false, '{"es":"La comisión de To''Latino ya no cambia","en":"To''Latino''s fee is no longer changing"}', '{"es":"{negocio}: se anuló el cambio de la comisión de {tipo} que te avisamos para el {fecha}. Sigue en {antes}.","en":"{negocio}: the change to the fee on {tipo} that we told you about for {fecha} was canceled. It stays at {antes}."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
