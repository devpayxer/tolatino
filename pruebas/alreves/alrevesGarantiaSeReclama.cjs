// Prueba al revés de HGR-4 (24 dic): garantiaSeReclama. Se inyecta el defecto, el guardián debe fallar; se restaura. Solo textos (sin base).
// Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/garantia-se-reclama.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'garantiaSeReclama', F = 'apps/web/lib/garantia-reclamo.ts', A = 'apps/web/lib/ayuda-cita.ts', GP = 'apps/web/lib/garantia-plan.ts', AA = 'apps/web/app/(app)/cita/[num]/ayuda/acciones.ts';
const AQ = 'apps/web/app/admin/acciones-colas.ts';
const casos = [
  [F, 'at time zone ci.timezone)::date + make_interval', 'at time zone \'UTC\')::date + make_interval'], // otra zona
  [F, '`${HASTA(meses)} >= (now()', '`${HASTA(meses)} > (now()'], // pierde el último día
  ['apps/web/lib/mi-casa.ts', '${VIVA("w.months")}', 'true'], // Mi casa por su cuenta
  [A, 'if (gar.abre) o.ok = true;', 'if (gar) o.ok = true;'], // cualquier cita vieja
  [A, 'if (gar.no) return { ok: false, msg: gar.no };', ''], // la regla no manda
  [F, 'if (x.reason !== mot) return', 'if (!x.reason) return'], // cualquier motivo
  [F, 'x.wants !== "devolver" && x.cents == null', 'x.cents == null'], // pide dinero
  [F, "h.status = 'resolved'\n", "h.status <> 'x'\n"], // segunda con una abierta
  [F, "r.idem_key like 'ay%-v'", "r.idem_key like 'zz'"], // repite la llave del dinero
  [F, 'h.user_id = $2 and ${REABRE}', '$2::uuid is not null and ${REABRE}'], // la de otro
  // HGR-3 · la visita sin cargo de una visita de plan
  [GP, 'o.user_id = $2 and h.user_id = $2`', '$2::uuid is not null`'], // la de otra persona
  [AA, 'return ponerGarantiaCliente(u.id, String(numero ?? ""));', 'return ponerGarantiaCliente(String(numero ?? ""), String(numero ?? ""));'], // la cuenta la manda la pantalla
  [AA, 'export async function ayudaCitaGarantia(numero: string): Promise<R> {\n  if (!(await mismoOrigen())) return NO;', 'export async function ayudaCitaGarantia(numero: string): Promise<R> {'], // desde otro sitio
  ['apps/web/lib/ayuda-plan.ts', "(h.decision = 'ok' or (", "(h.decision <> 'x' or ("], // sin el «sí»
  [GP, 'if (h.ya) return { num: h.ya, dia: h.dia, nueva: false };', ''], // dos vivas
  [GP, 'const det = { warr: h.num,', 'const det = { plan: v.plan, warr: h.num,'], // cuenta como del plan
  [GP, "0, 0, 'none',", "0, 0, 'app',"], // como si se pagara
  [GP, 'where l.number = $1 and l.kind = \'plan\' for update of s`', 'where l.number = $1 and l.kind = \'plan\'`'], // sin el candado del plan (el equipo)
  [GP, 's.home_id::text as home from plan_subscriptions s join operations l on l.id = s.operation_id where l.number = $1 and l.kind = \'plan\' for update of s`', 's.home_id::text as home from plan_subscriptions s join operations l on l.id = s.operation_id where l.number = $1 and l.kind = \'plan\'`'], // y al ponerla
  [A, 'h.wants === "reponer" && h.dada) vuelve', 'h.dada) vuelve'], // nace aunque pidiera otra cosa
  [GP, '...copiaDeLugar(d, s) };', '...copiaDeLugar(d, s), ...d };'], // copia también lo del plan
  ['apps/web/lib/planes.ts', 'landlord: d.landlord ?? null };\n}', 'landlord: d.landlord ?? null, plan: (d as { plan?: string }).plan };\n}'], // por dentro de la copia
  [GP, "h.wants = 'reponer' and h.status = 'resolved' and h.closed_by = 'admin'))", "h.wants = 'reponer'))"], // el equipo sin su «sí» escrito
  [AQ, 'const antes = G ? await cerrar() : null;', 'const antes = null as Awaited<ReturnType<typeof cerrar>> | null;'], // el «sí», después
  [AQ, 'if (G) await G.candadosDeGarantia(c, q.op);', ''], // la solicitud antes que la visita y el plan
];
let bien = 0;
for (const [f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let out = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { out = String(e.stderr) + String(e.stdout); } finally { fs.writeFileSync(ruta, orig); }
  const ok = out.includes(G);
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
