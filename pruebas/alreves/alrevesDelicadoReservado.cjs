// Prueba al revés de delicadoReservado (23 dic, Seguridad · S-36; guardianes/fragmentos/delicado-reservado.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/compa-confidencial-s36.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'delicadoReservado', L = 'apps/web/lib/', D = L + 'delicado.ts', K = L + 'compa/conversacion.ts', I = L + 'compa/interruptores.ts', RA = L + 'compa/respuesta-auto.ts', MS = L + 'mensajes.ts', PN = 'apps/web/app/panel/',
  M = 'packages/db/migrations/0805_subcategorias_delicadas.sql', N1 = 'packages/db/migrations/1261_compa_por_especialidad.sql';
// [archivo, texto (una vez) o null (se crea y se quita), defecto, mensaje que tiene que salir]
const casos = [
  [M, 'if not exists delicada boolean;', 'if not exists delicada boolean not null default false;', 'nacen sin valor'],
  [M, 'where s.id = p_subcategoria), true)', 'where s.id = p_subcategoria), false)', 'cuenta como delicada'],
  [M, 'where s.id = p_subcategoria), false)', 'where s.id = p_subcategoria), true)', 'o que no existe, El Compa no lee'],
  [M, "select b.category_id in ('NEG-SALUD', 'NEG-FE')\n", "select b.category_id in ('NEG-SALUD')\n", 'un negocio es delicado'],
  [M, "where not subcategoria_compa_lee(x.id))", "where false)", 'solo si puede en todas sus subcategorías'],
  [I, 'let caso: CasoMensajes | null = "reservado";', 'let caso: CasoMensajes | null = null;', 'ante la duda, El Compa no entra'],
  [I, 'if (r) caso = r.caso;', 'caso = r?.caso ?? null;', 'ante la duda, El Compa no entra'],
  [I, "when negocio_compa_lee(${b}.id) is not true then 'reservado'", "", 'pregunta a la base si El Compa puede leer'],
  [I, "negocio_compa_lee(${b}.id) is not true", "negocio_compa_lee(${b}.id) is false", 'pregunta a la base si El Compa puede leer'],
  [I, 'borrador && caso === "profesionales" ? null : caso', 'borrador && (caso === "profesionales" || caso === "reservado") ? null : caso', 'no hay ni borrador'],
  [L + 'alreves-freno.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select negocio_compa_lee($1) as v`, [n]);\n', 'otro freno de El Compa'],
  [K, '  if (await frenoMensajes(negocio, false, donde)) return false;', '', 'debeContestarAuto: donde'],
  [K, '  if (await frenoMensajes(t.negocio, false, t.id)) return comoAntes(t, "ya_no");', '', 'unaRespuestaAuto: donde'],
  [K, '  if (freno) return { off: true, porque: freno };', '', 'respuestaAuto: donde'],
  [K, '  if (await frenoMensajes(x.negocio.id)) return null;', '', 'respuestaAutoCanal: donde'],
  [K, 'const freno = await frenoMensajes(String(x.negocio), false, "ajustes");', 'const freno = null as "salud" | null;', 'probarAuto: donde'],
  [K, 'const freno = await frenoMensajes(negocio, true, b.hilo);', 'const freno = null as "salud" | null;', 'borradorNegocio: donde'],
  [L + 'compa/canales.ts', '  if (negocio && (await frenoMensajes(negocio))) return { result: await avisoFijo(e, n, tel) };\n', '', 'el aviso fijo sale antes de mirar'],
  [RA, 'x.enabled === true ? await frenoMensajes(negocio, false, "ajustes") : null;', 'null as "salud" | null;', 'guardarAuto: donde'],
  [RA, 'ciudad: r.ciudad, negocio, mensajes: true, donde: hilo })', 'ciudad: r.ciudad, negocio, donde: hilo })', 'el botón no se ofrece'],
  [RA, 'on: !caso && enabled', 'on: enabled', 'el panel recibe que está apagado'],
  [RA, 'on: !caso && r.pro', 'on: r.pro', 'el panel recibe que está apagado'],
  [RA, ' and (${casoAjustesSql("b", "$3", "$4")}) is null as enabled', ' as enabled', 'el Super Admin no lo ve encendido'],
  [PN + 'CompaPanel.tsx', '  if (a.caso) {', '  if (false) {', 'el panel dice por qué está apagado'],
  [PN + 'MensajesPanel.tsx', 'caso === "reservado" ? [{', 'caso === "salud" ? [{', 'el panel dice por qué está apagado'],
  // 1261 · Por servicio: el negocio, la operación, la conversación, el candado y volver a mirar.
  [I, "negocio_compa_principal(${b}.id) is not true then 'reservado' when hilo_compa_lee(${hilo}::bigint, ${b}.id) is not true then 'chat'", "negocio_compa_principal(${b}.id) is not true then 'reservado'", 'pregunta a la base si El Compa puede leer'],
  [I, 'donde === null ? `select ${casoSql(', 'donde === null ? `select ${casoAjustesSql(', 'sin decir de qué conversación se habla'],
  [I, 'borrador = false, donde: Donde = null, c?', 'borrador = false, donde: Donde = "ajustes", c?', 'sin decir de qué conversación se habla'],
  [I, 'where id = $1::bigint for update`', 'where id = $1::bigint`', 'primero toma el hilo'],
  [N1, 'or subcategoria_compa_lee(b.subcategory_ids[1])', 'or true', 'en la especialidad principal'],
  [N1, 'and (negocio_compa_lee(o.business_id) or not exists (select 1 from unnest(e.l) x (id) where x.id is null))', '', 'uno sin especialidad'],
  [N1, "where t.id = p_hilo), 'infinity')", "where t.id = p_hilo), '-infinity')", 'de una conversación que no se ve no va nada'],
  [RA, 'rollback to savepoint compa_lee`); return false;', 'rollback to savepoint compa_lee`); return true;', 'si falla El Compa no entra'],
  [N1, 'select t.compa_reservado_at is null and negocio_compa_principal', 'select negocio_compa_principal', 'una conversación marcada no se lee'],
  [N1, '       and not compa_trato_reservado(t.user_id, t.business_id)\n', '', 'una conversación marcada no se lee'],
  [N1, 'or compa_origen_vale(t.compa_origen_at, t.compa_origen_op, t.compa_origen_srv_at))', 'or t.compa_origen_at is not null)', 'una conversación marcada no se lee'],
  [N1, "end > now() - interval '7 days'", "end > now() - interval '70 days'", 'hasta 7 días después'],
  [N1, "p_srv > now() - interval '7 days'", 'p_srv is not null', 'hasta 7 días después'],
  [N1, "o.status = 'done' then o.done_at", "o.status = 'done' then now()", 'hasta 7 días después'],
  [N1, "o.details->>'item' ~", "o.details->>'otro' ~", 'uno sin especialidad'],
  [N1, 'h.compa_reservado_at is not null or conversacion_reservada(h.business_id)', 'conversacion_reservada(h.business_id)', 'un chat que quedó reservado también'],
  [N1, 'elsif de is null and p_seguir is not true then', 'elsif false then', 'borra de dónde nacía'],
  [N1, "= 'true' or negocio_delicado(o.business_id) from", "= 'true' from", 'la regla ancha'],
  [N1, 't.compa_reservado_at is not null or conversacion_reservada(t.business_id)', 'conversacion_reservada(t.business_id)', 'la copia que guarda El Compa'],
  [N1, 't.user_id = o.user_id and t.business_id = o.business_id and t.compa_reservado_at is null for update skip locked);', 't.user_id = o.user_id and t.business_id = o.business_id and t.compa_reservado_at is null for update);', 'no espera por la conversación'],
  [N1, 't.user_id = p and t.business_id = new.business_id and t.compa_reservado_at is null for update skip locked);', 't.user_id = p and t.business_id = new.business_id and t.compa_reservado_at is null for update);', 'no espera por la conversación'],
  [MS, '[t.id, deOp?.op ?? null, servicioDe(srv), seguir]', '[t.id, deOp?.op ?? null, servicioDe(srv), true]', 'dicen la puerta'],
  ['apps/web/app/(app)/n/[id]/FichaNueva.tsx', '${srv ? `?srv=${encodeURIComponent(srv)}` : ""}', '?de=msj', 'lleva cuál'],
  ['apps/web/app/(app)/n/[id]/Dealer.tsx', 'v.acc.escribir((x ?? s)!.id)', 'v.acc.escribir()', 'lleva cuál'],
  [N1, 'new.compa_reservado_at := old.compa_reservado_at;', 'null;', 'la marca de una conversación no se quita'],
  [N1, 'if not operacion_compa_lee(new.operation_id) then new.compa_reservado_at := now();', 'if false then null;', 'a una operación o a un servicio que no se lee'],
  [N1, 'create constraint trigger compa_hilo_linea', 'create trigger compa_hilo_linea', 'al cerrar cada operación'],
  [K, '    if (await frenoConCandado(c, t.negocio, false, t.id)) return null; // antes de guardar', '    // antes de guardar', 'antes de guardar lo que escribió y antes de contestar'],
  [K, '    if (await frenoConCandado(c, t.negocio, false, t.id)) return null; // y antes de contestar', '    // y antes de contestar', 'antes de guardar lo que escribió y antes de contestar'],
  [K, 'if (x.sigue && !(await x.sigue().catch(() => false))) {', 'if (x.sigue && !(await x.sigue().catch(() => true))) {', 'justo antes de llamar al modelo'],
  [K, '  if (cambio) return { ok: false, msg: TXT_FRENO[cambio] };', '', 'el borrador vuelve a mirar'],
  [MS, ' && (await compaLee(b.id, t.id, c));', ';', 'solo si lee ESA conversación'],
  [L + 'alreves-hilo.ts', null, 'export const x = "select compa_reservado_at from chat_threads";\n', 'lo dice frenoMensajes'],
  [PN + 'MensajesPanel.tsx', 'if (x.sinCompa && ', 'if (false && ', 'en qué chats calla'],
  [D, '  hoy_guardado: ["sal_hoy", "del_hoy"],\n', '', 'hoy_guardado tiene su versión reservada'],
  [D, 'if (!b || b.cat === "NEG-SALUD" ', 'if (!b) return tpl; if (b.cat === "NEG-SALUD" ', 'sin saber de quién es, el neutro'],
  [D, ' || b.cat === "NEG-FE") return p[0];', ') return p[0];', 'Doctores, Iglesias o sin saber'],
  [D, 'b.cat === "NEG-PRO" || b.delicado !== false ? p[1] : tpl', 'b.cat === "NEG-PRO" ? p[1] : tpl', 'los delicados, sin el texto'],
  [MS, 'avisar(u.id, "biz_msg", v, { deNegocio: negocio, ', 'avisar(u.id, "biz_msg", v, { ', 'el aviso biz_msg dice de qué negocio es'],
  [L + 'canales/barrido.ts', '{ deNegocio: a.bid, ', '{ ', 'el aviso busqueda_hay dice de qué negocio es'],
  [L + 'novedades.ts', "n.tpl in ('sal_oferta', 'del_oferta') and ", "n.tpl in ('sal_oferta') and ", 'también cuenta para el tope'],
  [M, "('sal_msg', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{\"es\":\"Tienes un mensaje nuevo\"", "('sal_msg', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{\"es\":\"Mensaje de {negocio}\"", 'sin ninguna variable y privada'],
  [M, "('biz_sal_msg', 'biz', null, true, 'sin_push', true, true,", "('biz_sal_msg', 'biz', null, true, 'sin_push', true, false,", 'sin ninguna variable y privada'],
  [M, '{negocio} publicó algo nuevo. Míralo', '{negocio}: {titulo}. Míralo', 'puede decir el negocio, nunca el texto'],
  [L + 'fe-horario.ts', "w.kind in ('misa', 'culto', 'oracion')", "w.kind <> ''", 'su horario de misas o cultos, sin los grupos'],
  [L + 'fe-horario.ts', '" Nuestro horario de siempre:"', '" Hoy:"', 'nunca de hoy ni de una fecha'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8'), n = a === null ? (fs.existsSync(ruta) ? 0 : 1) : orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${String(a).slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
