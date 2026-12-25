-- 1283 · 24 dic · Alergias (0855) con la única lectura del equipo (1240): quién atiende pedidos en un negocio lo dice equipo_hoy_puede, no una condición aparte.
-- Va después de la 1240 porque la función la usa; el disparador de la 0855 la llama al contestar una petición, nunca antes.
-- compatible: una función; no cambia ninguna tabla ni ningún dato.
begin;
create or replace function atiende_pedidos(p_negocio text, p_persona uuid) returns boolean language sql stable as $$
  select equipo_hoy_puede(p_negocio, p_persona, array['ord']) $$;
comment on function atiende_pedidos(text, uuid) is 'Esta persona atiende hoy los pedidos de este negocio («Hoy y pedidos», todo el panel o la dueña).';
select tolatino_privilegios();
commit;
