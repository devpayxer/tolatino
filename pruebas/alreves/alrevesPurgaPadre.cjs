// Prueba al revés de purgaPorPadre (19 dic, 0490, Seguridad · S-22): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const GEN = 'scripts/datos/mapa.mjs', MAPA = 'packages/db/mapa-de-datos.json', LM = 'apps/web/lib/datos/mapa.ts', P = 'apps/web/lib/datos/purgar.ts', EV = 'apps/web/lib/evento-privado.ts', M = 'packages/db/migrations/0490_purga_por_padre.sql';
const G = 'purgaPorPadre';
const casos = [
  [G, GEN, 'export const ROL_POR = "equipo";', 'export const ROL_POR = "persona";'], // la versión anterior de la app aplicaría la fila con una columna que no es de persona
  [G, GEN, 'if (r.accion !== "vaciar" || !r.set || !Object.keys(r.set).length) P.push(', 'if (false) P.push('], // una regla «por» que borra filas
  [G, GEN, '|| (r.fusion && r.fusion !== "no")) P.push(', '|| false) P.push('], // una regla «por» que se mueve al fusionar
  [G, GEN, 'if (b.si !== undefined && !DONDE.test(b.si)) P.push(', 'if (false) P.push('], // una condición libre en el predicado
  [G, GEN, 'if (!pr || pr.por || pr.telefono || pr.accion === "borrar") P.push(', 'if (false) P.push('], // un padre que no es de persona
  [G, GEN, 'for (const c of [b.id, b.persona]) if (!cols.get(b.tabla)?.has(c)) P.push(', 'for (const c of []) if (!cols.get(b.tabla)?.has(c)) P.push('], // un padre con una columna que no existe
  [G, GEN, 'x where x."${b.persona}" = $1::uuid)))`;', 'x where x."${b.persona}" is not null)))`;'], // el predicado alcanza a todas las personas
  [G, LM, '!POR_SQL.test(f.por_sql) || ', ''], // la app acepta cualquier predicado
  [G, LM, 'if (f.rol !== "telefono" && !f.por_sql)', 'if (f.rol !== "telefono")'], // la columna del padre tomada por columna de persona
  [G, P, 'if (f.por_sql) return pasoPorPadre(c, f, cuenta, lote);', 'if (null) return pasoPorPadre(c, f, cuenta, lote);'], // la regla «por» por el paso común
  [G, P, 'where (${f.por_sql}) and (${f.pendiente_sql}) limit $2::int)', 'where (${f.pendiente_sql}) limit $2::int)'], // vaciar sin mirar de quién es
  [G, P, 'select tabla, columna, n::text from datos_purga_pendiente_hijas($1::uuid)', "select 'x' as tabla, 'x' as columna, '0' as n where false"], // la purga cierra con hijas pendientes
  [G, MAPA, '"si": "kind in (\'change_asked\', \'counter\')" } ], "set"', '"si": "kind in (\'change_asked\', \'counter\', \'quote_sent\')" } ], "set"'], // se pisa la nota de otros eventos
  [G, MAPA, '"si": "sender in (\'client\') and kind in (\'texto\')"', '"si": "kind in (\'texto\')"'], // se vacía también lo que escribió el repartidor
  [G, MAPA, '"persona": "author_user_id", "si": "target_kind in (\'comment\')"', '"persona": "author_user_id", "si": "target_kind in (\'post\')"'], // la versión anterior de un comentario ajeno
  [G, MAPA, '"set": { "note_enc": "null", "answers_enc": "null", "near_enc": "null", "close_code": "null", "purge_at": "coalesce(purge_at, now())" }', '"set": { "purge_at": "coalesce(purge_at, now())" }'], // la nota privada queda
  [G, MAPA, '"set": { "note_enc": "null", "answers_enc": "null", "near_enc": "null", "close_code": "null", "purge_at": "coalesce(purge_at, now())" }', '"set": { "note_enc": "null", "answers_enc": "null", "close_code": "null", "purge_at": "coalesce(purge_at, now())" }'], // la fecha cercana de un caso cerrado queda
  [G, MAPA, '"set": { "note_enc": "null", "answers_enc": "null", "near_enc": "null", "close_code": "null", "purge_at": "coalesce(purge_at, now())" }', '"set": { "note_enc": "null", "answers_enc": "null", "near_enc": "null", "purge_at": "coalesce(purge_at, now())" }'], // el motivo del cierre queda
  [G, MAPA, '"token_enc": "null", "webpush_keys_enc": "null"', '"webpush_keys_enc": "null"'], // el token del aparato queda
  [G, EV, '"user", userId, { es: "Pidió un cambio", en: "Asked for a change" });', '"user", userId, { es: `Pidió un cambio: ${nota}`, en: `Asked for a change: ${nota}` });'], // el texto libre en el historial
  [G, M, "  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and new.old_body = '' and", "  if tg_op = 'UPDATE' and new.old_body = '' and"], // cualquiera con update vacía la versión anterior
  [G, M, "and new.old_body = '' and (to_jsonb(new) - 'old_body') = (to_jsonb(old) - 'old_body') then return new; end if;", "and (to_jsonb(new) - 'old_body') = (to_jsonb(old) - 'old_body') then return new; end if;"], // la purga puede escribir otro texto
  [G, M, "  raise exception 'com_edits es solo de inserción';", "  return new;"], // com_edits deja de ser de solo inserción
  [G, M, " and old.kind in ('change_asked', 'counter')\n", "\n"], // la purga puede pisar la nota de cualquier evento
  [G, M, " and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') then\n    return new;", " then\n    return new;"], // la purga puede cambiar el resto del evento
  [G, M, " and old.sender = 'client' and old.kind = 'texto' and new.body = ''", " and old.kind = 'texto' and new.body = ''"], // se vacía el mensaje del repartidor
  [G, M, "create or replace trigger delivery_messages_no_cambia before update or delete on delivery_messages", "create or replace trigger delivery_messages_no_cambia before delete on delivery_messages"], // los mensajes dejan de ser de solo inserción
  [G, M, " and new.note = 'Cuenta borrada' and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') then return new; end if;", " and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') then return new; end if;"], // la purga puede escribir otra nota
  [G, M, "  if current_setting('tl.purga', true) = 'si' and new.token_enc is null and new.webpush_keys_enc is null and", "  if current_setting('tl.purga', true) = 'si' and"], // la purga puede cambiar el token por otro
  [G, M, "    if new.token_enc is null then raise exception 'un token nace con su token'; end if;\n", ''], // un token que nace vacío
  [G, M, "from (values ('com_edits', 'old_body'), ('operation_events', 'note'), ('delivery_messages', 'body')) as x (tabla, col)", "from (values ('com_edits', 'old_body'), ('com_edits', 'target_id'), ('operation_events', 'note'), ('delivery_messages', 'body')) as x (tabla, col)"], // permiso sobre otra columna
  [G, M, "    execute format('grant update (%I) on %s to tolatino_app', r.col, r.t);", "    execute format('grant update on %s to tolatino_app', r.t);"], // el permiso de la tabla entera
  [G, M, "    execute format('revoke delete on %s from tolatino_app', r.t);", "    null;"], // la función de permisos vigente pierde lo que hacía la anterior
  [G, M, "  perform acceso_exigir_sistema('tolatino_privilegios');\n", ''], // cualquiera refresca los permisos
  [G, M, "  perform acceso_exigir_ve_todo('datos_purga_pendiente_hijas');\n", ''], // lo pendiente de cualquier cuenta a la vista
  [G, M, "revoke execute on function datos_purga_pendiente_hijas(uuid) from public;\n", ''], // la función queda pública
  [G, M, "check (por_sql is null or (rol = 'equipo' and accion = 'vaciar'", "check (por_sql is null or (accion = 'vaciar'"], // una fila «por» con rol de persona
];
let bien = 0;
for (const [g, f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (falla) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
