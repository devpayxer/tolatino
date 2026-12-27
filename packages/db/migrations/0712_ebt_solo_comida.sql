-- 0712 · 24 dic (MER-0b). La marca EBT / SNAP va atada a lo que el producto es: comida para la casa y bebidas. Limpieza, desechables y mascotas nunca la llevan.
--   · items_ebt_de_su_clase: al guardar un producto con otra clase de impuesto, la marca se quita sola (corre después de items_de_su_plantilla).
--   · Lo guardado: se quita donde la clase ya lo dice, y en los productos de ejemplo del sandbox que no son comida.
-- compatible: la app anterior puede seguir mandando la marca; la base la corrige. Idempotente. Nada se borra.
-- Volver atrás: drop trigger items_ebt_de_su_clase on items.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function items_ebt_de_su_clase() returns trigger language plpgsql as $$
begin
  if new.ebt and new.tax_class is not null and new.tax_class not in ('comida_casa', 'bebida_azucarada') then new.ebt := false; end if;
  return new;
end $$;
drop trigger if exists items_ebt_de_su_clase on items;
create trigger items_ebt_de_su_clase before insert or update on items for each row execute function items_ebt_de_su_clase();

update items set ebt = false where ebt and tax_class is not null and tax_class not in ('comida_casa', 'bebida_azucarada');
update items set ebt = false where ebt and business_id = 'la-economica'
  and name->>'es' in ('Detergente líquido', 'Esponjas (3)', 'Bolsas de basura (10)', 'Comida de perro 15 lb', 'Comida de gato 7 lb', 'Arena para gato 20 lb');

select tolatino_privilegios();
commit;
