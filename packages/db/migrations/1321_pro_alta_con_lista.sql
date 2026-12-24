-- 1321 · 24 dic · Profesionales y el alta con destino, juntos: publicar() ya no escribe lo que vende en category_attrs.items (guardián altaConDestino), y los servicios de una
--   oficina siguen naciendo sin vender y con su marca «alta» (1185). La lista entra como argumento; la regla es la misma función de la 1185, no una segunda.
-- compatible: la app anterior llama a la de un argumento, que queda igual. Vuelta atrás: borrar esta forma.
begin;
set local lock_timeout = '5s';

create or replace function pro_servicios_de_alta(bid text, lista jsonb) returns int language plpgsql as $$
declare n int;
begin
  if lista is null or jsonb_typeof(lista) <> 'array' or jsonb_array_length(lista) = 0 then return 0; end if;
  update businesses set category_attrs = coalesce(category_attrs, '{}') || jsonb_build_object('items', lista) where id = bid and category_id = 'NEG-PRO';
  n := pro_servicios_de_alta(bid);
  -- Si no pasó ninguno (ya tenía servicios, o la lista no se entiende), no se queda donde nadie la lee.
  update businesses set category_attrs = category_attrs - 'items' where id = bid and category_id = 'NEG-PRO' and category_attrs ? 'items';
  return n;
end $$;

select tolatino_privilegios();
commit;
