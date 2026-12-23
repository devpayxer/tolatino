-- 23 dic (Seguridad · S-53) · La base mira más formas al rechazar un texto con un dato que no se guarda, y lo que ya estaba guardado se vuelve a tapar.
-- (1) texto_con_secretos (0117) es la última red de lo que tapa la app (lib/compa/tapar.ts): el seguro social con cualquier separador o junto a su nombre,
--     y la tarjeta con otros separadores o con más números en el mismo renglón. Solo formas claras: lo dudoso lo decide la app, que sabe tapar; aquí un
--     rechazo dejaría a la persona sin su mensaje. Un teléfono, un pedido o un precio nunca entran.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
-- compatible: la app anterior tapa menos formas; con esta función la base le rechaza un mensaje que trae un seguro social o una tarjeta (la persona ve
-- el error de siempre y lo escribe sin el número) en vez de guardarlo. No cambia la firma ni lo que se guarda bien.
create or replace function texto_con_secretos(t text) returns boolean language plpgsql immutable as $$
declare m text[]; s constant text := '[ .·_/\-‐‑‒–—―−]';
begin
  if t is null then return false; end if;
  -- Un teléfono de otro país (con +, hasta 15 cifras) no es una tarjeta ni un seguro social.
  t := regexp_replace(t, '\+[0-9]{1,3}([ .()-]{0,2}[0-9]){7,12}(?![0-9])', ' ', 'g');
  if t ~ '(^|[^0-9])[0-9]{3}-[0-9]{2}-[0-9]{4}([^0-9]|$)' then return true; end if;
  if t ~ ('(^|[^0-9])[0-9]{3}' || s || '{1,3}[0-9]{2}' || s || '{1,3}[0-9]{4}([^0-9]|$)') then return true; end if;
  if t ~* '(\mssn|\mitin|seguro social|social security|\m(mi|su|tu|my|your) social)\M[^0-9]{0,40}[0-9]{9}([^0-9]|$)' then return true; end if;
  -- Las cifras seguidas o cuatro grupos de cuatro con otros separadores: solo si es una tarjeta (Luhn). «1001 1002 1003 1004» son cuatro pedidos.
  for m in select regexp_matches(t, '(?<![0-9])([0-9]{13,19}|[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4})(?![0-9])', 'g') loop
    if luhn_ok(regexp_replace(m[1], '[^0-9]', '', 'g')) and m[1] !~ '^((19|20)[0-9]{2}[^0-9]+){3}(19|20)[0-9]{2}$' then return true; end if;
  end loop;
  for m in select regexp_matches(t, '((?:[0-9][ -]?){12,18}[0-9])', 'g') loop
    if luhn_ok(regexp_replace(m[1], '[^0-9]', '', 'g'))
       and m[1] !~ '^(1[ -])?([0-9]{10}|[0-9]{3}[ -][0-9]{3}[ -][0-9]{4})[ -]+(1[ -])?([0-9]{9}|[0-9]{3}[ -][0-9]{3}[ -][0-9]{2,3})'
       and m[1] !~ '^((19|20)[0-9]{2}[ -]+){3}(19|20)[0-9]{2}$' then return true; end if;
  end loop;
  return false;
end $$;

-- (2) Lo ya guardado: una sola vez, en esta migración, sin apagar ninguna regla. Donde la base deja cambiar el texto (un chat, su último mensaje, el
--     resumen de un caso, la nota de un reporte) cambia solo el dato por «[tapado]». Donde es solo de inserción se usa lo único que la base permite, la
--     purga: ese texto se vacía una vez y queda la fila (quién, cuándo). En Soporte la persona lo ve como oculto. La función es temporal.
create function pg_temp.retapar(t text) returns text language plpgsql as $$
declare s constant text := '[ .·_/\-‐‑‒–—―−]'; x text := t; m text[]; k constant text := '(\mc[oó]digos?\M|\mcodes?\M|\mpin\M|\motp\M|\mverificaci[oó]n\M|\mverification\M)';
begin
  if x is null or x !~ '[0-9]' then return x; end if;
  for m in select regexp_matches(x, '(?<![0-9])([0-9]{13,19}|[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4})(?![0-9])', 'g') loop
    if luhn_ok(regexp_replace(m[1], '[^0-9]', '', 'g')) and m[1] !~ '^((19|20)[0-9]{2}[^0-9]+){3}(19|20)[0-9]{2}$' then x := replace(x, m[1], '[tapado]'); end if;
  end loop;
  x := regexp_replace(x, '(?<![0-9])[0-9]{3}' || s || '{1,3}[0-9]{2}' || s || '{1,3}[0-9]{4}(?![0-9])', '[tapado]', 'g');
  x := regexp_replace(x, '\m[Aa][ #-]?[0-9]{8,9}\M', '[tapado]', 'g');
  x := regexp_replace(x, '\mA[ #-]{0,2}[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{2,3}(?![0-9])', '[tapado]', 'g');
  x := regexp_replace(x, '((\mssn|\mitin|seguro social|social security|\m(mi|su|tu|my|your) social)\M[^0-9\[]{0,40})[0-9]([ .-]?[0-9]){6,8}(?![0-9])', '\1[tapado]', 'gi');
  x := regexp_replace(x, '((\mssn|\mitin|\msocial)\M[^0-9\[]{0,30}([uú]ltim|\mlast\M)[^0-9\[]{0,20})[0-9]{4}(?![0-9])', '\1[tapado]', 'gi');
  -- Nueve cifras sueltas, salvo dichas como pedido, teléfono de otro país, dinero o factura.
  if x !~* '(pedido|orden|order|factura|invoice|tracking|rastreo|gu[ií]a|tel[eé]fono|celular|phone|whatsapp)' then
    x := regexp_replace(x, '(?<![0-9A-Za-z$#/+_.-])(?<!\+[0-9] )(?<!\+[0-9][0-9] )(?<!\+[0-9][0-9][0-9] )[0-9]{9}(?![0-9A-Za-z])', '[tapado]', 'g');
  end if;
  -- El código de seis cifras lejos de la palabra o antes de ella.
  if x ~* k and x !~* '(pedido|orden|order|factura|invoice|postal|\mzip\M|descuento|promo)' then
    x := regexp_replace(x, '(?<![0-9$#/+.,-])([0-9]{6}|[0-9]{3}[ -][0-9]{3})(?![0-9]|[ .-][0-9]|[.,][0-9])', '[tapado]', 'g');
  end if;
  x := regexp_replace(x, '((\mcontrase[ñn]a|\mpassword|\mclave)\M[^.0-9\n]{1,60}\m(es|is)\M[ :]{1,3})[^\s]{3,80}', '\1[tapado]', 'gi');
  return x;
end $$;

-- Cabe en su columna («[tapado]» puede ser más largo que el dato) y, si aun tapado la base lo seguiría rechazando (una tarjeta de otra forma), se vacía
-- entero: una fila vieja nunca para el despliegue.
create function pg_temp.retapar(t text, n int) returns text language sql as $$
  select case when pg_temp.retapar(t) is not distinct from t then t when texto_con_secretos(left(pg_temp.retapar(t), n)) then '[tapado]' else left(pg_temp.retapar(t), n) end $$;

update chat_messages set body = pg_temp.retapar(body, 1000) where body ~ '[0-9]' and pg_temp.retapar(body, 1000) is distinct from body;
update chat_threads set last_text = pg_temp.retapar(last_text, 160) where last_text ~ '[0-9]' and pg_temp.retapar(last_text, 160) is distinct from last_text;
update support_cases set summary = pg_temp.retapar(summary, 500) where summary ~ '[0-9]' and pg_temp.retapar(summary, 500) is distinct from summary;
update content_reports set note = pg_temp.retapar(note, 300) where note ~ '[0-9]' and pg_temp.retapar(note, 300) is distinct from note;
update help_requests set body = pg_temp.retapar(body, 500) where body ~ '[0-9]' and pg_temp.retapar(body, 500) is distinct from body;
update help_requests set first_version = jsonb_set(first_version, '{body}', to_jsonb(pg_temp.retapar(first_version->>'body', 500)))
 where first_version->>'body' ~ '[0-9]' and pg_temp.retapar(first_version->>'body', 500) is distinct from first_version->>'body';

update compa_messages set text = null, purged_at = now() where purged_at is null and text ~ '[0-9]' and pg_temp.retapar(text) is distinct from text;
update compa_handoffs set summary = null, purged_at = now() where purged_at is null and summary ~ '[0-9]' and pg_temp.retapar(summary) is distinct from summary;
update compa_unknowns set query_tapada = null, note = null, purged_at = now()
 where purged_at is null and query_tapada ~ '[0-9]' and pg_temp.retapar(query_tapada) is distinct from query_tapada;
update compa_drafts set summary = null, draft = null, next_step = null, purged_at = now()
 where purged_at is null and concat_ws(' ', summary, draft, next_step) ~ '[0-9]'
   and (pg_temp.retapar(summary), pg_temp.retapar(draft), pg_temp.retapar(next_step)) is distinct from (summary, draft, next_step);
-- Lo que todavía se está procesando o enviando no se vacía a mitad: sale con la retención de los canales (compa_canal_retener_dias).
update compa_inbound set body = null, from_enc = null, purged_at = now()
 where purged_at is null and estado in ('hecho', 'fallo') and body ~ '[0-9]' and pg_temp.retapar(body) is distinct from body;
update compa_outbound set body = null, purged_at = now()
 where purged_at is null and status <> 'pendiente' and body ~ '[0-9]' and pg_temp.retapar(body) is distinct from body;
update support_email_in set subject = null, body = null, from_enc = null, purged_at = now()
 where purged_at is null and concat_ws(' ', subject, body) ~ '[0-9]' and (pg_temp.retapar(subject), pg_temp.retapar(body)) is distinct from (subject, body);
update support_messages set body = null, purged_at = now()
 where purged_at is null and body ~ '[0-9]' and pg_temp.retapar(body) is distinct from body;
commit;
