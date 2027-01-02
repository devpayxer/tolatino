// Prueba al revés de ayudaMediaCitaSinDevolver (22 dic, Citas · salidas S4; guardianes/fragmentos/ayuda-media-cita.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/ayuda-media-cita.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'ayudaMediaCitaSinDevolver', L = 'apps/web/lib/', A = L + 'ayuda-cita.ts', Q = L + 'ayuda-acuerdo.ts', N = L + 'citas-no-atendida.ts', E = L + 'estimados.ts', S = 'apps/web/app/admin/acciones-colas.ts', M = 'packages/db/migrations/0584_ayuda_media_cita.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [A, 'if (h.etapa !== "fuera") { /* nada que devolver ahora */ } else if (dec === "ok"', 'if (dec === "ok"', 'responderAyudaCita: con la cita abierta no se devuelve'],
  [A, 'if (h.etapa !== "fuera" && (await etapaConCandado(c, negocio, h.op)) !== h.etapa) return null;', '', 'responderAyudaCita: con la cita abierta no se devuelve'],
  [A, '    if (h.etapa !== "fuera") {\n      if (!h.deHoy)', '    if (h.etapa === "otra") {\n      if (!h.deHoy)', 'citaAyudaCliente: aceptar a media cita acuerda la rebaja'],
  [S, 'const etapa = await etapaConCandado(c, q.biz, q.op);', 'const etapa = "fuera" as string;', 'decidirSop: el equipo sigue la misma regla'],
  [L + 'ayuda-etapa.ts', ' for update of o`', '`', 'etapaConCandado: el candado de la cita'],
  [L + 'ayuda-etapa.ts', "'xtra', 'ready')", "'xtra')", "la etapa 'media' cubre"],
  [E, 'await aplicarRebaja(c, opId);', 'await c.query(`update help_requests set agreed_state = \'applied\' where operation_id = $1::bigint`, [opId]);', 'se escribe solo en lib/ayuda-acuerdo.ts'],
  [E, '  await aplicarRebaja(c, opId);', '  if (st.estimado) await aplicarRebajaX(c, opId);', 'planLiquidar aplica la rebaja acordada'],
  [Q, 'x.centavos > tope) return', 'false) return', 'nunca más que el total de la cita'],
  [Q, "h.agreed_state = 'agreed' and o.status = 'done' and o.status_detail = 'done'", 'true', 'aplicarRebaja: una vez'],
  [Q, 'idem: `ayr-${h.id}`', 'idem: `ayr-${Date.now()}`', 'devolverRebaja: por devolverOperacion'],
  [E, 'await devolverRebaja(opId)', 'await Promise.resolve(opId)', 'cobrarLiquidacion devuelve la diferencia'],
  [E, 'neto = Math.max(0, final - rebaja)', 'neto = final', 'lo que se cobra al cerrar trae restada'],
  ['packages/db/migrations/0733_minimo_la_visita.sql', 'else cita_deposito(o.id) end)::integer', 'else 0 end)::integer', 'conserva el piso del depósito'],
  [N, "and ${NADIE_ATENDIO} and exists", "and o.status = 'confirmed' and exists", 'cancelarNoAtendida: con el candado'],
  [L + 'ayuda-etapa.ts', 'NADIE_ATENDIO = `(${CITA_SIN_EMPEZAR} or ${LLEGO_SIN_MAS})`', 'NADIE_ATENDIO = `(${CITA_SIN_EMPEZAR} or ${CITA_A_MEDIAS})`', 'cancelarNoAtendida: con el candado'],
  [N, 'deuda = llaveCita(o.razon, o.num, o.hid)', 'deuda = `can-${o.id}`', 'devolverNoAtendida: por la puerta común'],
  [A, "const ANTES_JSON = `jsonb_build_object('at', ", "const ANTES_JSON = `jsonb_build_object('x', ", 'ampliar: una sola vez'],
  [A, "(h.widened_at is null or ${PASO_A_NADIE}) and h.created_at < coalesce(", 'h.created_at < coalesce(', 'ampliar: una sola vez'],
  [A, "PASO_A_NADIE = `(h.reason = 'noatendio' and coalesce(h.first_version ? 'por', false))`", "PASO_A_NADIE = `(h.first_version is not null)`", 'ampliar: una sola vez'],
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
