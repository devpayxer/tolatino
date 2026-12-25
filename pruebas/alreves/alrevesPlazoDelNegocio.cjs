// Prueba al revés de plazoDelNegocioCuentaAbierto (23 dic, Hogar H-1b; guardianes/fragmentos/plazo-del-negocio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/plazo-citas.cjs y plazo-ayuda.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'plazoDelNegocioCuentaAbierto', L = 'apps/web/lib/', A = 'apps/web/app/(app)/', M = 'packages/db/migrations/', Z = "(select vence from z)", RELOJ = "now() + interval '2 hours'";
const cuenta = (k) => `${k}: el plazo que contesta un negocio cuenta con el local abierto`, quita = (k, n) => `${k}: ya no escribe ${n} plazo(s) por reloj`;
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'citas.ts', Z, RELOJ, cuenta('citas.ts › enviarCita')],
  [L + 'citas-salud.ts', Z, RELOJ, cuenta('citas-salud.ts › enviarCitaSalud')],
  [L + 'citas-pro.ts', Z, RELOJ, cuenta('citas-pro.ts › enviarCitaPro')],
  [L + 'visitas.ts', Z, RELOJ, cuenta('visitas.ts › enviarVisita')],
  [L + 'citas-salidas.ts', Z, RELOJ, cuenta('citas-salidas.ts › moverHora')],
  [L + 'visitas-cambio.ts', '${PLAZO_CAMBIO("$8", "$4::timestamptz", EN("$5", "$6", "$7"))}', "least($4::timestamptz, now() + interval '2 hours')", cuenta('visitas-cambio.ts › cambiarVisita')],
  [L + 'visitas-inm.ts', 'const p = await plazo(c, x.id, ini);', 'const p = { rb: new Date(Date.now() + 144e5).toISOString(), abre: null, ok: true };', cuenta('visitas-inm.ts › pedirVisita')],
  [L + 'pedir.ts', "coalesce($33::timestamptz, (select vence from z))", "coalesce($33::timestamptz, now() + interval '10 minutes')", cuenta('pedir.ts › crearPedido')],
  [L + 'encargos.ts', '${PLAZO_HORAS("$6::text", "$5", "p.prep")} as resp', 'least(now() + make_interval(hours => $5::int), p.prep) as resp', 'salen de PLAZO_HORAS'],
  [L + 'plazo-negocio.ts', 'least(${tope}, cita_tope_envio(now()))', '${tope}', 'PLAZO_HORAS pide el plazo'],
  [L + 'pedir.ts', 'plazo_negocio($3, now(), ${PEDIDO_MIN},', 'plazo_negocio($3, now(), 10,', 'salen de PEDIDO_MIN'],
  [A + 'n/[id]/acciones-pedido.ts', 'min: PEDIDO_MIN,', 'min: 10,', 'salen de PEDIDO_MIN'],
  [L + 'pedir.ts', 'return Math.min(x.programado, Math.max(minimo,', 'return Math.max(x.programado, Math.max(minimo,', 'nunca pasa de la hora prometida'],
  [L + 'pedidos.ts', 'if (!aj) await (await import("./avisos")).avisarPedido(num, "ord_exp")', 'if (aj) await (await import("./avisos")).avisarPedido(num, "ord_exp")', 'la persona siempre recibe su aviso'],
  [L + 'apartados-encargo.ts', 'plan.para, plan.respondBy,', 'plan.para, f.respondBy,', 'encargar guarda como respond_by el del plan'],
  // Un plazo nuevo donde no había, y uno más en una función que ya está en la lista.
  [L + 'envios.ts', 'confirmed_at = now(), respond_by = null,', "confirmed_at = now(), respond_by = now() + interval '3 hours',", cuenta('envios.ts › aceptarPrecio')],
  [L + 'viajes.ts', "status = 'change_proposed', answered_at = now(), respond_by = least(now() + interval '24 hours', scheduled_at),", "status = 'change_proposed', answered_at = now(), respond_by = scheduled_at, respond_by = least(now() + interval '24 hours', scheduled_at),", cuenta('viajes.ts › responderViaje')],
  // El arreglado sale de la lista.
  [L + 'solicitudes.ts', 'now() + make_interval(hours => ${cfgSql("sol_pre_h")})', '(select vence from plazo_negocio($14, now(), 240))', quita('solicitudes.ts › pedirPre', 1)],
  [L + 'plazo-negocio.ts', 'with z as materialized (select vence, abre, horas from plazo_cita(${biz}, ${hora}))', 'with z as materialized (select now() as vence, now() as abre, 2 as horas)', 'piden el plazo a la cuenta de la base'],
  [L + 'plazo-negocio.ts', '(select vence from plazo_cita(${biz}, least(${vieja}, ${nueva})))', '(select least(${vieja}, ${nueva}))', 'piden el plazo a la cuenta de la base'],
  [L + 'plazo-negocio.ts', "from plazo_negocio($1, now(), cfg_int('vis_responder_h') * 60, $2::timestamptz - interval '1 hour')", "from (select now() + interval '4 hours' as vence, null as abre) y", 'piden el plazo a la cuenta de la base'],
  [M + '0598_plazo_de_la_ayuda.sql', 'update help_requests h set respond_by = plazo_ayuda(h.business_id, coalesce(h.widened_at, h.created_at))', "update help_requests h set respond_by = now() + interval '24 hours'", 'una migración no pone el plazo del negocio por reloj'],
  [M + '0598_plazo_de_la_ayuda.sql', 'add column if not exists respond_by timestamptz;', "add column if not exists respond_by timestamptz default (now() + interval '24 hours');", 'una migración no pone el plazo del negocio por reloj'],
  [M + '0598_plazo_de_la_ayuda.sql', "select z.vence from plazo_negocio(p_biz, p_desde, cfg_int('plazo_min_abierto_h') * 60, p_desde + interval '7 days', p_desde + make_interval(hours => cfg_int('ayuda_negocio_h'))) z", "select p_desde + make_interval(hours => cfg_int('ayuda_negocio_h'))", 'plazo_ayuda sale de plazo_negocio'],
  [M + '0596_plazo_del_negocio.sql', 'cross join lateral plazo_negocio(p_biz, p_desde,', 'cross join lateral otra_cuenta(p_biz, p_desde,', 'plazo_cita sale de plazo_negocio'],
  [L + 'citas-no-atendida.ts', 'and ${AYUDA_VENCIDA("h.")} and', "and coalesce(h.widened_at, h.created_at) + make_interval(hours => cfg_int('ayuda_negocio_h')) <= now() and", 'el plazo de la Ayuda se lee con'],
  [A + 'cita/[num]/Estado.tsx', '`${who1} no contestó a tiempo. `', '`${who1} no contestó en ${c.pol} horas. `', 'una cita dice hasta cuándo contesta el negocio'],
  [A + 'n/[id]/Oficios.tsx', 'Es una solicitud: el negocio la confirma.', 'Es una solicitud: el negocio la confirma en 2 horas.', 'una cita dice hasta cuándo contesta el negocio'],
  [A + 'n/[id]/visita/Visita.tsx', '`Cancelas hasta ${op.pol.cxh} h antes`', '`${op.negocio.nombre} tiene ${op.pol.cxh} h para contestar`', 'una cita dice hasta cuándo contesta el negocio'],
  [A + 'cita/[num]/ayuda/AyudaCita.tsx', 'sf ? [E2(`${quien} tiene ${v.plazoH} h para contestar.`', 'sf ? [E2(`${quien} tiene 24 h para contestar.`', 'las horas de la Ayuda salen de la base'],
  [A + 'cita/[num]/ayuda/AyudaCita.tsx', '] : [E2(`${quien} tiene ${v.plazoH} h para contestar.`', '] : [E2(`${quien} tiene 24 h para contestar.`', 'las horas de la Ayuda salen de la base'], // y con «no llegaste»
  [A + 'n/[id]/cita/Booking.tsx', '<PlazoAntes negocio=', '<Nada negocio=', 'antes de enviar se dice hasta cuándo contesta el negocio'],
  [A + 'cita/[num]/Estado.tsx', 'plazoFrase(c.plazo, who1, !!es)', 'String(c.resp)', 'la cita enviada dice la hora límite guardada'],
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
