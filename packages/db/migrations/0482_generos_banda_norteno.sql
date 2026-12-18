-- 0482 · 18 dic (C-022, decisión del fundador): los géneros Banda y Norteño. El icono «Banda y norteño» de la cartelera de Eventos (lib/evt-cartelera.ts,
-- claves `banda` y `norteno`) salía apagado porque el catálogo de géneros (event_genres, 0106) no los tenía y ningún organizador los podía marcar.
-- El catálogo es uno solo y lo lee todo: Publica tu evento y la edición del evento en el panel (lib/evt.ts · generos, solo los encendidos, por sort),
-- el Super Admin › Eventos › Catálogo (lib/evt-admin.ts, todos, con su conteo; ahí se renombran, se apagan o se mueven) y la ficha del evento.
-- El texto ES/EN va en label. Entran al final del orden (después de los que ya existen; el Super Admin los mueve si quiere).
--
-- compatible: solo filas nuevas (on conflict do nothing); la app anterior las muestra como un género más del catálogo, sin cambio de código.
-- Vuelta atrás: update event_genres set enabled = false where key in ('banda', 'norteno'); (nada se borra: un evento puede tenerlos marcados).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

insert into event_genres (key, label, sort, enabled)
select x.key, x.label::jsonb, (select coalesce(max(sort), 0) from event_genres) + x.n, true
  from (values ('banda', '{"es":"Banda","en":"Banda"}', 1), ('norteno', '{"es":"Norteño","en":"Norteño"}', 2)) as x (key, label, n)
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
