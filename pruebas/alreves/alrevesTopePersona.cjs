// Prueba al revés de topePorPersona (23 dic, Hogar H-1b, regla 13; guardianes/fragmentos/tope-por-persona.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/tope-persona.cjs.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'topePorPersona', L = 'apps/web/lib/', C = L + 'citas.ts', V = L + 'visitas.ts', S = L + 'citas-salud.ts', P = L + 'citas-pro.ts', M = archivoUltimaFn('tope_persona');
const PASA = 'pasa por topeSolicitudes antes de guardarla', DIA = 'en cualquier estado';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [C, 'await topeSolicitudes(c, userId, P.x, dep > 0)', 'null', PASA],
  [V, 'await topeSolicitudes(c, userId, x, dep > 0)', 'null', PASA],
  [S, 'await topeSolicitudes(c, userId, x)', 'null', PASA],
  [P, 'await topeSolicitudes(c, userId, x)', 'null', PASA],
  [C, 'await topeSolicitudes(c, userId, P.x, dep > 0)', 'await topeSolicitudes(c, userId, P.x)', 'si la cita lleva depósito'],
  [S, 'if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }', 'void tope;', 'la cita no se guarda y se explica'],
  [P, "await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);", '', 'después del candado del negocio'],
  [L + 'pedir.ts', 'await topePersona(c, userId, { id: p.negocio, name: nombreNeg }, "order")', 'null', 'la lista declara 0'],
  [L + 'pedir.ts', 'if (topeP) { await c.query("rollback"); return no(topeP.es, topeP.en); }', 'void topeP;', 'el pedido no se guarda y se explica'],
  [L + 'mayoreo.ts', 'await topePersona(c, userId, b, "market_order"', 'await Promise.resolve(null', 'la lista declara 0'],
  [L + 'cambio-cita.ts', 'export const cambioTarde', "export const otra = (c) => c.query(`insert into operations (number) values (1)`);\nexport const cambioTarde", 'la lista declara 0'],
  [L + 'mercado.ts', 'await topePersona(c, userId, { id: b.id, name: b.name }, "market_order"', 'await Promise.resolve(null', 'la lista declara 0'],
  [L + 'fiestas-reservas.ts', 'insert into operations (', "${await topePersona(c, userId, negocio, 'order')} insert into operations (", 'ya pasa por el tope'],
  [L + 'visita-garantia.ts', '{ negocio, bloquear: true }', '{ negocio }', 'una sola vez por ayuda aceptada'],
  [L + 'visita-garantia.ts', '(warranty_op_id is null or garantia_perdida(warranty_op_id))', 'true', 'una sola vez por ayuda aceptada'],
  [L + 'citas-tope.ts', 'topePersona(c, userId, negocio, "appointment", { conDeposito })', 'topePersona(c, userId, negocio, "appointment")', 'usa la función común'],
  [M, "  perform pg_advisory_xact_lock(hashtext('persona:' || p_user::text));\n", '', 'toma el candado de la persona antes de contar'],
  [M, "(y.espera or y.status = 'confirmed') and y.futura", 'y.espera and y.futura', 'lo confirmado que todavía no pasa'],
  [M, "and (o.sent_at > now() - interval '24 hours' or o.status in", 'and (o.status in', DIA],
  [M, "coalesce(coalesce(o.scheduled_at, o.ready_at) > now(), false)", 'coalesce(o.scheduled_at > now(), true)', 'solo hasta su hora'],
  [L + 'tope-persona.ts', 'por delante en ${x}. Podrás pedir otro cuando recibas uno de los que ya tienes', 'por delante en ${x}. Cancela uno', 'no se le manda cancelarlos'],
  [M, "coalesce(o.respond_by > now(), true)", 'true', 'lo que ya venció'],
  [M, "and not (o.details ?| array['plan', 'emer', 'warr'])", '', 'ni la garantía'],
  [M, "and o.free_quota_month = v_mes)", "and o.free_quota_month = v_mes and o.status <> 'cancelled')", 'cuenta todo lo enviado'],
  [M, "  if n.esp_aqui >= tope_persona_valor(p_kind, 'esperando_negocio') then return 'esperando_negocio'; end if;\n", '', 'la regla «esperando_negocio»'],
  [M, '  if v_mes is not null and', "  if n.esp_aqui >= tope_persona_valor(p_kind, 'esperando_negocio') then return 'esperando_negocio'; end if;\n  if v_mes is not null and", 'cupo y enviadas van antes'],
  [M, "if n.dia >= tope_persona_valor(p_kind, 'dia_total')", 'if n.dia >= 15', 'la regla «enviadas_total»'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
