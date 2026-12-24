-- Seguridad · S-36. Los avisos de Iglesias con nombre viejo (insc_fe_*) que otra rama añadió después de la 0816 llevan también el texto de su par neutro (insc_fen_*).
-- La app ya no los manda (tplFe): esto es para que ninguno que quede por salir diga el lugar.
-- Repetible: dos veces deja lo mismo. Compatible con la app anterior: mismas llaves; las variables que ya no se usan se ignoran.
-- Vuelta atrás: no hace falta para que la app anterior funcione.
begin;
update notif_templates f set title = n.title, body = n.body, updated_at = now() from notif_templates n
 where starts_with(f.key, 'insc_fe_') and n.key = replace(f.key, 'insc_fe_', 'insc_fen_') and (f.title, f.body) is distinct from (n.title, n.body);
commit;
