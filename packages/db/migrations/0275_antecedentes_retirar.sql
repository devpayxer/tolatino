-- 0275 · Encargo 9w-9c (revisión de 9w-5) · «Retirar la verificación» de antecedentes, segura para cuando el Super Admin la exponga. Hasta hoy
-- antecedentes_cancelar(verificación) cancelaba cualquier verificación viva (también una «clear» o una adversa en curso) sin decir quién ni por qué; la
-- usaba solo el servidor cuando el proveedor no pudo crear la invitación. Ahora:
-- (1) antecedentes_cancelar(verificación) (la misma firma): SOLO la verificación recién invitada cuya invitación nunca se creó en el proveedor
--     (status 'invited' e invitation_ref vacío), que es su único uso (pedirAntecedentes). Cualquier otra cosa se niega.
-- (2) antecedentes_retirar(verificación, persona del equipo): lo que hace una PERSONA: con Confianza › aprobar (equipo_puede), de la ciudad de la
--     verificación (staff_members.cities vacío = todas) y nunca sobre su persona (cuenta_que_queda, como antecedentes_decidir). El permiso fino de la
--     ciudad del rol y la auditoría (solo inserción, en la misma transacción) los pone lib/repartidor-papeles.ts › retirarAntecedentes; la base vuelve a
--     mirar lo esencial (dos capas). Devuelve el estado en que queda ('cancelled', o el que ya tenía si ya terminó).
-- compatible: la app anterior llama antecedentes_cancelar($1::bigint) solo cuando el proveedor no pudo crear la invitación (invitada y sin invitation_ref),
-- que es justo lo que sigue haciendo; la función nueva solo se suma. Idempotente; ningún dato cambia; nada se borra (estados).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function antecedentes_cancelar(p_check bigint) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  -- El servidor, cuando el proveedor no pudo crear la invitación: nada más. Retirar una verificación es antecedentes_retirar (una persona de Confianza).
  if k.status <> 'invited' or k.invitation_ref is not null then
    raise exception 'antecedentes: retirar una verificación lo hace una persona de Confianza (sin persona, solo la invitación que el proveedor no creó)';
  end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

create or replace function antecedentes_retirar(p_check bigint, p_staff uuid) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_staff is null or not equipo_puede(p_staff, 'conf', 'aprobar') then raise exception 'antecedentes: retirar una verificación lo hace una persona de Confianza'; end if;
  if not exists (select 1 from staff_members m where m.user_id = p_staff and m.status = 'active' and (cardinality(m.cities) = 0 or k.city_id = any(m.cities))) then
    raise exception 'antecedentes: esa verificación no es de tu ciudad';
  end if;
  if cuenta_que_queda(p_staff) = cuenta_que_queda(k.user_id) then raise exception 'antecedentes: nadie retira su propia verificación'; end if;
  if k.status not in ('invited', 'pending', 'consider', 'adverse_pending', 'clear') then return k.status; end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

commit;
