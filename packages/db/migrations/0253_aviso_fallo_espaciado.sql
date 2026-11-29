-- 0253 · El aviso de un «no» (y el de la espera del plan por la cuenta de cobro del negocio) que no queda ya no se reintenta en cada vuelta del barrido
-- (LAUNCH 9q, 29 nov: «0249: lo que queda» (1), «Queda: el aviso que no queda se reintenta cada minuto hasta las 24 h»). Desde la 0251 esos avisos salen
-- después de decidir y, si uno no queda, el barrido lo vuelve a mandar: cobro-fuera › avisarFallo (offsession_charges 'applied') en cada vuelta de
-- barrerCobrosFuera y planes › avisosPlan (plan_subscriptions.notice_owed) en cada vuelta de barrerPlanes (TOCA_PLAN lo tomaba siempre, y también cada vez
-- que alguien abría el plan), cada minuto durante 24 h: unos 1 440 intentos por aviso, a la misma persona. Ahora, como el «cambia la tarjeta» de la 0236 y
-- el aviso de una verificación de la 0247, cada intento que no quedó se cuenta y el siguiente espera su turno, cada vez más (cobro-fuera ›
-- AVISO_FALLO_ESPERA_MIN: 1, 5, 15 y 30 minutos, y después cada 30), hasta las 24 h de siempre (AVISO_FALLO_HORAS): el último turno nunca pasa de ahí, así
-- la alerta notice_stuck (fallo:<intención>, espera:<plan>) sale a la misma hora que antes.
--   (1) offsession_charges (lo aplicado de un «no», 'applied', con sus avisos en fail_notice):
--         fail_notice_tries    cuántos intentos de mandar sus avisos no quedaron (0 al nacer; solo sube, de uno en uno, mientras está 'applied').
--         fail_notice_next_at  cuándo le toca el siguiente intento (nulo: ya). Solo cambia con el intento que se cuenta, y nunca queda nulo ahí; lo calcula la
--                              app con la lista de esperas (la misma sentencia que cuenta el intento) y nunca pasa de fail_step_at + AVISO_FALLO_HORAS.
--       En el disparador offsession_charges_fallo de la 0251 (misma firma; sigue haciendo exactamente lo mismo con fail_step, fail_step_at y fail_notice).
--   (2) plan_subscriptions (los avisos debidos de su espera, notice_owed):
--         notice_tries    cuántos intentos de mandar los avisos debidos no quedaron (0 al nacer; solo sube, de uno en uno, mientras hay avisos debidos).
--         notice_next_at  cuándo le toca el siguiente intento (nulo: ya). Solo cambia con el intento que se cuenta y nunca pasa de notice_owed.desde +
--                         AVISO_FALLO_HORAS.
--       Cuando notice_owed cambia (avisos nuevos, o vaciados porque quedaron), la base los deja en 0 y nulo: los avisos nuevos empiezan de cero aunque los
--       escriba quien no sabe de estas columnas. Un disparador nuevo, plan_subscriptions_aviso, solo para las tres columnas (update of: el resto de las
--       escrituras del plan no lo pagan).
--     Índice: no hace falta otro. El barrido de los cobros los busca por offsession_charges_fallo2_idx (0251: solo lo debido o aplicado) y el de los planes
--     por plan_subs_aviso_debido_idx (0251: solo los planes con avisos debidos); son pocos y el turno se mira en esas filas.
-- Lo que esperan las lecturas y las escrituras: las columnas son nuevas (la que no admite nulos, con un valor fijo por omisión: no reescriben las tablas).
-- Con el tope de migracionConTope.
-- compatible: las cuatro columnas son nuevas y la app anterior no las lee ni las escribe (las que no admiten nulos, con 0 por omisión); el disparador de offsession_charges conserva su firma y sigue dejando exactamente lo que dejaba la app de la 0251 (owed → applied | done | skipped, applied → done, fail_notice y fail_step_at como antes) y solo cuida las dos columnas nuevas, que la app anterior nunca cambia; el de plan_subscriptions es nuevo, solo mira esas tres columnas y, cuando la app anterior escribe o vacía notice_owed, solo deja los intentos en su valor de nacimiento. Durante el despliegue la app anterior sigue reintentando cada minuto (como hoy) y tras una vuelta atrás también: nada se rompe, solo vuelve el ruido.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- (1) Lo aplicado de un «no»: los intentos de sus avisos.
alter table offsession_charges add column if not exists fail_notice_tries smallint not null default 0;
alter table offsession_charges add column if not exists fail_notice_next_at timestamptz;
create or replace function offsession_charges_fallo() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.fail_step := null; new.fail_step_at := null; new.fail_notice := null; new.fail_notice_tries := 0; new.fail_notice_next_at := null; return new; end if;
  if new.fail_step is distinct from old.fail_step
     and not ((old.fail_step is null and new.fail_step = 'owed' and old.status = 'pending' and new.status = 'failed'
               and (new.kind = 'plan' or (new.kind = 'renta' and new.detail->>'que' in ('tarde', 'dia'))))
           or (old.fail_step = 'owed' and new.fail_step in ('applied', 'done', 'skipped'))
           or (old.fail_step = 'applied' and new.fail_step = 'done')) then
    raise exception 'cobro_fuera_fallo: % no pasa a %', coalesce(old.fail_step, 'nada'), coalesce(new.fail_step, 'nada');
  end if;
  if new.fail_notice is distinct from old.fail_notice and not (old.fail_step = 'owed' and new.fail_step = 'applied' and old.fail_notice is null and new.fail_notice is not null) then
    raise exception 'cobro_fuera_fallo: fail_notice entra con lo aplicado y no cambia';
  end if;
  if new.fail_step is distinct from old.fail_step then new.fail_step_at := now();
  elsif new.fail_step_at is distinct from old.fail_step_at then raise exception 'cobro_fuera_fallo: fail_step_at lo pone la base';
  end if;
  -- 0253 · Los intentos de sus avisos que no quedaron: solo mientras está 'applied' (y sigue así), de uno en uno, cada uno con su próximo turno (no nulo);
  -- sin un intento contado, el próximo turno no cambia.
  if new.fail_notice_tries is distinct from old.fail_notice_tries then
    if old.fail_step is distinct from 'applied' or new.fail_step is distinct from 'applied' or new.fail_notice_tries is distinct from old.fail_notice_tries + 1
       or new.fail_notice_next_at is null then
      raise exception 'cobro_fuera_fallo: los intentos del aviso no pasan de % a %', old.fail_notice_tries, new.fail_notice_tries;
    end if;
  elsif new.fail_notice_next_at is distinct from old.fail_notice_next_at then
    raise exception 'cobro_fuera_fallo: el turno del aviso solo cambia con el intento que no quedó';
  end if;
  return new;
end $$;

-- (2) Los avisos debidos del plan: sus intentos.
alter table plan_subscriptions add column if not exists notice_tries smallint not null default 0;
alter table plan_subscriptions add column if not exists notice_next_at timestamptz;
create or replace function plan_subscriptions_aviso() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.notice_tries := 0; new.notice_next_at := null; return new; end if;
  -- Avisos nuevos (o vaciados): empiezan de cero, los escriba quien los escriba.
  if new.notice_owed is distinct from old.notice_owed then new.notice_tries := 0; new.notice_next_at := null; return new; end if;
  if new.notice_tries is distinct from old.notice_tries then
    if old.notice_owed is null or new.notice_tries is distinct from old.notice_tries + 1 or new.notice_next_at is null then
      raise exception 'plan_aviso: los intentos no pasan de % a %', old.notice_tries, new.notice_tries;
    end if;
  elsif new.notice_next_at is distinct from old.notice_next_at then
    raise exception 'plan_aviso: el turno solo cambia con el intento que no quedó';
  end if;
  return new;
end $$;
drop trigger if exists plan_subscriptions_aviso on plan_subscriptions;
create trigger plan_subscriptions_aviso before insert or update of notice_owed, notice_tries, notice_next_at on plan_subscriptions for each row execute function plan_subscriptions_aviso();

commit;
