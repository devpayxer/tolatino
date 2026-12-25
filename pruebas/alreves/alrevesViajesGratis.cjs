// Prueba al revés de viajesGratis (23 dic, Transporte TR-2; guardianes/fragmentos/viajes-gratis.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'viajesGratis', L = 'apps/web/lib/', VG = L + 'viajes-gratis.ts', V = L + 'viajes.ts', T = L + 'trans-publico.ts', S = L + 'viajes-salidas.ts';
// [archivo, texto a cambiar (una vez), por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [VG, '!r.pro && r.lleno ? "tope" : null', 'null', 'Free sin tope', 'Citas, pausa y tope'],
  [VG, 'r.pausa ? "pausa" : ', '', 'en pausa y recibe', 'Citas, pausa y tope'],
  [VG, "cfg_int('free_ops_cap')", '10', 'el tope escrito a mano', 'el mismo tope de las demás'],
  [VG, "o.kind <> 'table'", "o.kind = 'trip'", 'otro contador', 'el mismo contador'],
  [VG, 'mes: r && !r.pro ? r.mes : null', 'mes: r ? r.mes : null', 'a un Pro se le cuenta', 'con Pro no cuenta'],
  [VG, 'pg_advisory_xact_lock(hashtext', 'length((', 'dos a la vez pasan el tope', 'primero el candado'],
  [VG, "coalesce(s.plan, 'free') = 'pro' as pro", 'true as pro', 'todos son Pro', 'lo dice su plan guardado'],
  [VG, "coalesce(s.plan, 'free') <> 'pro'", "coalesce(s.plan, 'free') <> 'free'", 'el candado no lo toma Free', 'todo el que no es Pro'],
  [V, "select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))", 'select $1::text, $2::text', 'dos toques son dos viajes', 'el mismo envío dos veces'],
  [V, 'if (!cupo.ok) { await c.query("rollback");', 'if (cupo.por === "pausa") { await c.query("rollback");', 'reservar con el tope lleno', 'antes de la tarjeta'],
  [V, 'entorno !== "produccion", cupo.mes]', 'entorno !== "produccion", null]', 'la reserva no cuenta', 'guarda su mes'],
  [V, 'booking: (await viajesEnLinea(c, negocio)).ok && ', 'booking: ', 'la pantalla de reservar no mira', 'bookingViaje'],
  [T, 'booking: enLinea.ok && ', 'booking: ', 'la ficha no mira', 'la ficha: pregunta'],
  [T, 'const enLinea = await viajesEnLinea(db(), negocio);', 'const enLinea = await viajesEnLinea(db(), negocio); const soloPro = (b as { plan?: string }).plan === "pro";', 'otra vez por el plan', 'no se decide por el plan'],
  [S, 'export async function barrerSalidasViaje(', 'export const mira = (c: never) => viajesEnLinea(c, "x");\nexport async function barrerSalidasViaje(', 'el tope corta un viaje ya pedido', 'nunca en un viaje ya pedido'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { l = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
