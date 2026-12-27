-- 0713 · 24 dic (Productos) · El puesto de mercado pasa a la cuenta que queda al unir dos cuentas de la misma persona. Antes users_puestos_soltar (0558) lo devolvía al
-- mercado al cerrar la cuenta que se va, y la persona dejaba de verlo. El mapa de datos dice ahora «mover» (mercado_puestos.vendedor_id) y fusionar lo mueve ANTES
-- de cerrar esa cuenta. Aquí, la base:
--   · puestos_antes (la de 0558, igual en lo demás): quien lleva un puesto no cambia por otra persona, lo escriba quien lo escriba, salvo dentro de esa fusión.
--     Quitar al vendedor (a nadie) y aceptar una invitación (de nadie a alguien) siguen igual. La página que enlazó se conserva solo si es de la cuenta que queda.
--   · users_puestos_soltar no cambia: si algo quedara en la cuenta fusionada, vuelve al mercado.
-- compatible: la app anterior solo pone un vendedor donde no hay ninguno, o lo quita. Vuelta atrás: la función de 0558 y «no» en el mapa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function puestos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not es_mercado_agricultores(new.business_id) then raise exception 'puestos: solo en un mercado de agricultores' using errcode = '23514', hint = 'puesto_mercado'; end if;
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  else
    if (new.business_id, new.created_at) is distinct from (old.business_id, old.created_at) or (old.removed_at is not null and new.removed_at is null) then
      raise exception 'puestos: el mercado de un puesto no cambia y uno quitado no vuelve' using errcode = '23514', hint = 'puesto_fijo';
    end if;
    -- De una persona a otra, solo al unir sus dos cuentas (fusion_en_curso: de ESA cuenta a ESA otra, dentro de esa transacción). Lo demás pasa por el mercado: quitar e invitar.
    if old.vendedor_id is not null and new.vendedor_id is not null and new.vendedor_id is distinct from old.vendedor_id and not fusion_en_curso(old.vendedor_id, new.vendedor_id) then
      raise exception 'puestos: quien lleva un puesto no cambia por otra persona' using errcode = '23514', hint = 'puesto_fijo';
    end if;
    -- Al pasar a la cuenta que queda, «Ver su página» sigue solo si esa cuenta es la dueña de ese negocio y está activo.
    if new.pagina_id is not null and new.vendedor_id is distinct from old.vendedor_id and fusion_en_curso(old.vendedor_id, new.vendedor_id)
       and not exists (select 1 from businesses b where b.id = new.pagina_id and b.owner_user_id = new.vendedor_id and b.status = 'active') then
      new.pagina_id := null;
    end if;
    -- El vendedor cambia lo suyo; el nombre, el lugar, los días, quién lo lleva y si To'Latino lo ocultó, no. (Dejar de llevarlo, sí.)
    if (select acceso_usuario()) is not null and ((new.nombre, new.lugar, new.dias, new.status, new.hidden_reason, new.hidden_by, new.removed_at) is distinct from (old.nombre, old.lugar, old.dias, old.status, old.hidden_reason, old.hidden_by, old.removed_at)
         or (new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null and not fusion_en_curso(old.vendedor_id, new.vendedor_id))) then
      raise exception 'puestos: eso lo cambia el mercado' using errcode = '42501', hint = 'puesto_del_mercado';
    end if;
    if (select acceso_negocio()) is not null and ((new.status, new.hidden_reason, new.hidden_by) is distinct from (old.status, old.hidden_reason, old.hidden_by) or (new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null and not fusion_en_curso(old.vendedor_id, new.vendedor_id))) then
      raise exception 'puestos: eso no lo cambia el mercado' using errcode = '42501', hint = 'puesto_del_equipo';
    end if;
  end if;
  if puesto_restringido(concat_ws(' ', new.nombre, new.vende->>'es', new.vende->>'en')) then raise exception 'puestos: alcohol y tabaco no van' using errcode = '23514', hint = 'puesto_restringido'; end if;
  return new;
end $$;
revoke execute on function puestos_antes() from public;

select tolatino_privilegios();
commit;
