-- 0235 · La purga a los 30 días y la fusión de cuentas leen cada tabla por un índice de la persona (28 nov, LAUNCH 9b «La purga y la fusión leen
-- columnas de la persona sin índice»; sigue a la 0233, que lo hizo para el archivo de datos).
-- lib/datos/purgar.ts borra, vacía o cuenta con «where <columna de la persona> = $1 … limit n» CADA fila del mapa de datos (no solo las que
-- exportan), datos_purga_pendiente lo vuelve a contar al final (y datos_vaciar_derivados vacía el último texto por dm_threads.last_from), y
-- lib/datos/fusionar.ts mueve cada fila «mover» con «where <columna> = $1». 15 de esas columnas no tenían un índice btree que EMPEZARA por ellas:
-- sin ninguno (notifications.actor_user_id, dm_threads.last_from, reservation_holds, sponsorship_waits y el payer_user_id de subscriptions,
-- subscription_charges, sponsorships, sponsorship_payments y event_sponsorships) o con la persona detrás de otra columna (post_votes,
-- post_poll_votes, post_comment_votes y review_helpful por (cosa, persona); contact_taps por (negocio, persona); sponsorship_entries por (tipo, ref,
-- persona)): cada cuenta purgada recorría esas tablas enteras, la de avisos dos veces (al vaciar y al comprobar). Medido con EXPLAIN (plan genérico)
-- de las consultas reales en la base de pruebas y con la carga a escala 0,2; las cifras, en LAUNCH.
-- Un índice por la columna de la persona, sola: la purga y la fusión no ordenan (no hace falta la llave detrás, como en la 0233). «where <columna>
-- is not null» donde puede ser nula (casi ningún aviso tiene actor_user_id), que «<columna> = $1» cumple. Dos lecturas de la purga que no son
-- columnas del mapa: purge_runs por (user_id, finished_at desc) (el barrido mira cada minuto si cada cuenta vencida ya se purgó o falló hace menos
-- de una hora, y Usuarios 360° › Privacidad lee la última corrida de una cuenta: recorrían purge_runs por la fecha) y compa_drafts por
-- conversation_id (compa_purgar_conversaciones vacía los borradores de las conversaciones de la cuenta y los leía recorriendo la tabla).
-- datos_purga_pendiente: las traducciones (ugc_translations) y las fotos de sus publicaciones (media) se contaban con «target_id in (select …)»
-- dentro de un «or»; eso no entra en el índice (subplan con hash): leía TODAS las traducciones de cada tipo y todas las fotos de publicaciones de
-- la ciudad por cada cuenta. Ahora «= any (array(select …))», que sí entra en el índice que ya existía ((target_kind, target_id), (owner_kind,
-- owner_id)). Misma firma y mismo resultado; purgar.ts hace lo mismo al borrar, vaciar y sacar las fotos. Guardián purgaYFusionConIndice.
-- Sin «concurrently» (como la 0233: migracionConTransaccion; la vía fuera de transacción es del fundador, LAUNCH 9o «Índices sobre tablas grandes
-- en producción»), con el tope de migracionConTope: si una tabla está ocupada al tomar su candado, falla en segundos sin aplicar nada. Lo que el
-- tope NO acota: cada «create index» toma SHARE sobre su tabla y lo guarda hasta el commit, así que las escrituras de cada tabla esperan desde su
-- índice hasta el final de la transacción. Por eso va PRIMERO el más largo (avisos: un índice parcial también lee la tabla entera para
-- construirse) y detrás los chicos: los avisos esperan su construcción más la de los otros 16; cada uno de los demás, solo lo que va detrás de
-- él. statement_timeout es por sentencia: el tope teórico es 17 × 1 min. Medido en una base desechable con la carga a escala 0,2 (1 M de avisos,
-- 100 000 conversaciones): la transacción entera, 0,35 s; el índice de los avisos, 0,25 s; el de dm_threads, 0,08 s; cada uno de los otros 15,
-- menos de 2 ms. O sea: las escrituras de avisos esperan unos 0,35 s, las de dm_threads unos 0,1 s y las demás unos 20 ms. Con 5 M de avisos, del
-- orden de 1,3 s (estimado, lineal; sin medir). Con tablas grandes de verdad, la vía concurrently de 9o.
-- compatible: solo índices nuevos (ninguno único ni con condición que valide algo) y datos_purga_pendiente con la misma firma y el mismo
-- resultado: la app anterior lee y escribe exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function datos_purga_pendiente(cuenta uuid, tel text) returns table (tabla text, columna text, accion text, n bigint) language plpgsql stable as $$
declare m record; k bigint;
begin
  for m in select d.* from data_map d where d.accion in ('borrar', 'vaciar', 'seudonimizar') and d.rol in ('persona', 'telefono') order by d.orden loop
    if m.fn = 'traducciones' then
      -- Las traducciones derivadas de lo que escribió (L680): ninguna queda. «= any (array(…))», no «in (…)»: dentro del «or», solo así va por el
      -- índice (target_kind, target_id).
      select count(*) into k from ugc_translations t
       where (t.target_kind = 'com_post' and t.target_id = any (array(select p.id from com_posts p where p.author_user_id = cuenta)))
          or (t.target_kind = 'com_comment' and t.target_id = any (array(select x.id from com_comments x where x.author_user_id = cuenta)))
          or (t.target_kind in ('review', 'review_reply') and t.target_id = any (array(select r.id from reviews r where r.user_id = cuenta)))
          or (t.target_kind = 'post_comment' and t.target_id = any (array(select x.id from post_comments x where x.user_id = cuenta)))
          or (t.target_kind = 'chat_message' and t.target_id = any (array(select x.id from chat_messages x where x.sender_user_id = cuenta)))
          or (t.target_kind = 'dm_message' and t.target_id = any (array(select x.id from dm_messages x where x.sender_user_id = cuenta)));
    elsif m.tabla = 'compa_conversations' then
      -- 7i · Una conversación ABIERTA espera a cerrarse (el barrido la cierra a las 24 h) y compa_purgar la vacía en la pasada siguiente.
      select count(*) into k from compa_conversations c where c.user_id = cuenta and c.closed_at is not null and c.purged_at is null;
    elsif m.tabla = 'compa_messages' then
      select count(*) into k from compa_messages x join compa_conversations c on c.id = x.conversation_id
       where x.user_id = cuenta and x.text is not null and c.closed_at is not null;
    elsif m.tabla = 'media' then
      -- Sus fotos: las que subió (las personales, no las del negocio), las de sus publicaciones y la de su perfil; ninguna queda sin purgar. Las de sus
      -- publicaciones, por el índice (owner_kind, owner_id): «= any (array(…))».
      execute format('select count(*) from media x where x.purged_at is null and ((x.uploaded_by = $1 and (%s))'
                  || ' or (x.owner_kind = ''com_post'' and x.owner_id = any (array(select p.id::text from com_posts p where p.author_user_id = $1)))'
                  || ' or (x.owner_kind = ''user'' and x.owner_id = $1::text))', coalesce(m.donde_sql, 'true')) into k using cuenta;
    elsif m.rol = 'telefono' then
      if tel is null then continue; end if;
      execute format('select count(*) from %I where %I = $1', m.tabla, m.columna) into k using tel;
    elsif m.accion = 'borrar' then
      execute format('select count(*) from %I where %I = $1 and (%s)', m.tabla, m.columna, coalesce(m.donde_sql, 'true')) into k using cuenta;
    else
      execute format('select count(*) from %I where %I = $1 and (%s) and (%s)', m.tabla, m.columna, coalesce(m.donde_sql, 'true'), coalesce(m.pendiente_sql, 'false')) into k using cuenta;
    end if;
    if k > 0 then tabla := m.tabla; columna := m.columna; accion := m.accion; n := k; return next; end if;
  end loop;
end $$;

-- El más largo primero (ver arriba): los avisos.
create index if not exists notifications_actor_user_id_purga_idx on notifications (actor_user_id) where actor_user_id is not null;
create index if not exists contact_taps_user_id_purga_idx on contact_taps (user_id) where user_id is not null;
create index if not exists dm_threads_last_from_purga_idx on dm_threads (last_from) where last_from is not null;
create index if not exists post_votes_user_id_purga_idx on post_votes (user_id);
create index if not exists post_poll_votes_user_id_purga_idx on post_poll_votes (user_id);
create index if not exists post_comment_votes_user_id_purga_idx on post_comment_votes (user_id);
create index if not exists review_helpful_user_id_purga_idx on review_helpful (user_id);
create index if not exists sponsorship_entries_user_id_purga_idx on sponsorship_entries (user_id) where user_id is not null;
create index if not exists compa_drafts_conversation_id_purga_idx on compa_drafts (conversation_id);
create index if not exists reservation_holds_user_id_purga_idx on reservation_holds (user_id);
create index if not exists sponsorship_waits_user_id_purga_idx on sponsorship_waits (user_id);
create index if not exists subscription_charges_payer_user_id_purga_idx on subscription_charges (payer_user_id);
create index if not exists sponsorship_payments_payer_user_id_purga_idx on sponsorship_payments (payer_user_id);
create index if not exists sponsorships_payer_user_id_purga_idx on sponsorships (payer_user_id);
create index if not exists event_sponsorships_payer_user_id_purga_idx on event_sponsorships (payer_user_id);
create index if not exists subscriptions_payer_user_id_purga_idx on subscriptions (payer_user_id) where payer_user_id is not null;
create index if not exists purge_runs_user_id_purga_idx on purge_runs (user_id, finished_at desc);

commit;
