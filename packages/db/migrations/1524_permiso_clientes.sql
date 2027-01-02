-- 1524 · 2 ene 2027 · Permiso «Clientes» (docs/diseno/plan/comida-conectar-panel.md, parte B). Ver a los clientes de un negocio de Comida y escribir su nota es una parte propia del panel: «cli».
--   · La tienen el dueño y quien abre todo el panel; a los demás se les da a mano en Equipo. «Hoy y pedidos» no la incluye y aquí no se reparte a nadie.
--   · La nota la lee y la escribe, en la base, la persona que declara quien pide y que hoy lleva «Clientes» en ese negocio; además, el equipo de To'Latino y el sistema, como antes.
-- compatible: una función nueva, la política y el disparador de una tabla que todavía no usa nadie (comida.clientes nace apagado). Ningún dato cambia. Repetible.
-- Vuelta atrás: apagar el interruptor comida.clientes; el código de antes con la política de la 1508 y el disparador de la 1512.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function atiende_clientes(p_negocio text, p_persona uuid) returns boolean language sql stable as $$
  select equipo_hoy_puede(p_negocio, p_persona, array['cli']) $$;
comment on function atiende_clientes(text, uuid) is 'Esta persona lleva hoy los clientes de este negocio («Clientes», todo el panel o la dueña).';

drop policy if exists acceso on cliente_notas;
create policy acceso on cliente_notas to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(atiende_clientes(business_id, (select acceso_usuario())), false))
  with check ((select acceso_ve_todo()) or coalesce(atiende_clientes(business_id, (select acceso_usuario())), false));

create or replace function cliente_notas_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.dueno := negocio_dueno_al(new.business_id, now()); -- lo pone la base, nunca quien escribe
  else
    if new.business_id <> old.business_id then raise exception 'nota: no cambia de negocio' using errcode = '23514', hint = 'nota_ajena'; end if;
    if new.user_id <> old.user_id then
      if fusion_en_curso(old.user_id, new.user_id) then return new; end if;
      raise exception 'nota: no cambia de persona' using errcode = '23514', hint = 'nota_ajena';
    end if;
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return new; end if;
    if cuenta_que_queda(new.dueno) is distinct from cuenta_que_queda(old.dueno) then raise exception 'nota: no cambia de dueño' using errcode = '23514', hint = 'nota_ajena'; end if;
    if (to_jsonb(new) - 'escrita_por' - 'dueno') = (to_jsonb(old) - 'escrita_por' - 'dueno') then return new; end if;
  end if;
  if new.escrita_por is null or not coalesce(atiende_clientes(new.business_id, new.escrita_por), false) then raise exception 'nota: la escribe quien lleva Clientes ahí' using errcode = '23514', hint = 'nota_quien'; end if;
  if not exists (select 1 from operations o where o.business_id = new.business_id and o.user_id = new.user_id and o.kind = 'order' and o.status = 'done') then raise exception 'nota: solo de quien ya pidió ahí' using errcode = '23514', hint = 'nota_sin_pedido'; end if;
  if new.nota is not null then
    perform 1 from users u where u.id = new.user_id and u.purged_at is null for share; -- si se está borrando ahora, espera
    if not found then raise exception 'nota: esa cuenta ya se borró' using errcode = '23514', hint = 'nota_cuenta_borrada'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

select tolatino_privilegios();
commit;
