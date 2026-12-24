// Prueba al revés del mandato C-2b, segunda parte (llantas por medida, 20 dic): llantaPorCantidad (la cantidad con Number() y Math.trunc, la medida
// normalizada y solo al vehículo propio, un servicio «precio según la medida» no entra por enviarVisita sin pre), garantiaSinCargo (una unidad; con pm,
// solo con la garantía confirmada), piezaRespuestaForma (la línea del apartado toma la cantidad de la solicitud y el precio de la respuesta) y
// purgaDentroDeJson (la medida sale al borrar la cuenta). Se inyecta el defecto, el guardián debe fallar; se restaura. Solo textos (sin base).
// Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/llanta-medida.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const OT = 'apps/web/lib/oficios-texto.ts', V = 'apps/web/lib/visitas.ts', A = 'apps/web/lib/apartados.ts', S = 'apps/web/lib/solicitudes.ts', MAPA = 'packages/db/mapa-de-datos.json';
const L = 'llantaPorCantidad', W = 'garantiaSinCargo', F = 'piezaRespuestaForma', J = 'purgaDentroDeJson';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // ── llantaPorCantidad ──
  [L, OT, '(x === undefined ? 1 : Math.trunc(Number(x)))', '(x === undefined ? 1 : (x as number))'], // la cantidad cruda
  [L, V, 'const q1: PedidoVisita = { ...q0, n: cantidadPedida(q0?.n) };', 'const q1: PedidoVisita = q0;'], // horasVisita con la cantidad cruda
  [L, OT, 'export const MEDIDA_RE = /^[0-9]{3}\\/[0-9]{2}R[0-9]{2}$/;', 'export const MEDIDA_RE = /^.{3,20}$/;'], // una medida que la base no acepta
  [L, V, '  if (medida === false) return no(', '  if (medida === null) return no('], // lo que no es medida pasa
  [L, V, 'where id = $1::uuid and user_id = $2 and removed_at is null`, [veh.id, userId, medida]', 'where id = $1::uuid and removed_at is null`, [veh.id, userId, medida]'], // la medida en el vehículo de otro
  [L, V, 'from user_vehicles where user_id = $1 and removed_at is null and ($2::uuid is null or id = $2::uuid)', 'from user_vehicles where removed_at is null and ($2::uuid is null or id = $2::uuid)'], // el carro de otra persona
  [L, V, 'from service_requests where user_id = $1 and number = $2`, [userId, String(f.pre)]', 'from service_requests where number = $2 and $1::text is not null`, [userId, String(f.pre)]'], // AUT-16 · la cotización de otra persona
  [L, V, '[veh.id, userId, medida]', '[String(f.veh ?? veh.id), userId, medida]'], // el vehículo lo dice la pantalla
  [L, V, '...(calc.u === "goma" && medida ? { medida } : {}),', '...(medida ? { medida } : {}),'], // la medida en un servicio que no es por llanta
  [L, V, '  if (s.a?.pm && !conPre) return PM;\n', ''], // un servicio pm se reserva directo
  [L, V, 'const P = await preparar(c, negocio, q, !!f.pre);', 'const P = await preparar(c, negocio, q, true);'], // enviarVisita sin mirar el pre
  [L, V, 'const c = db(), P = await preparar(c, negocio, q1, conPre);', 'const c = db(), P = await preparar(c, negocio, q1, true);'], // horasVisita da horas a un pm
  [L, OT, '({ ...cantidadDe(det), m: medidaCita(det),', '({ n: Number((det as { n?: number })?.n ?? 1), u: null, m: medidaCita(det),'], // la vista lee la cantidad cruda
  // ── garantiaSinCargo ──
  [W, 'apps/web/lib/visita-garantia.ts', 'name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2::jsonb, 1,', 'name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2::jsonb, 4,'], // garantía por varias llantas
  [W, 'apps/web/lib/visita-garantia.ts', 'if (r.decidida) return DECIDIDA;', ''], // el equipo devolvió y además se reserva gratis
  [W, 'apps/web/lib/ayuda-cita.ts', " and h.closed_by is distinct from 'admin'`, [h.id])", '`, [h.id])'], // lo decidido vuelve a revisión sin fin
  [W, 'apps/web/lib/ayuda-cita.ts', " and h.closed_by is distinct from 'admin'`, [a.id])", '`, [a.id])'], // la ayuda sigue ofreciendo la visita
  [W, 'apps/web/app/(app)/n/[id]/visita/page.tsx', ' and h.user_id = $3`, [id, sp.warr, u.id]', '`, [id, sp.warr]'], // el teléfono de un negocio que no se ve
  [W, 'apps/web/lib/visita-garantia.ts', 'if (!v.ok) return await mal(', 'if (false) return await mal('], // una garantía inventada abre un servicio pm sin pre
  ['trasladoDosLugares', 'apps/web/lib/lugar-auto.ts', 'o.user_id = $3::uuid and x.id = $2::bigint and x.user_id = $3::uuid', 'o.user_id = $3::uuid and x.id = $2::bigint'], // el lugar se copia sin mirar de quién es la cita
  // ── piezaRespuestaForma ──
  [F, A, "case when r.form ? 'medida' and r.form->>'n' ~ '^[1-6]$' then (r.form->>'n')::int else 1 end as n", "coalesce((r.form->>'n')::int, 1) as n"], // la cantidad sin tope
  [F, A, '$4::int, $3::int, $3::int * $4::int, 0)`, [op, JSON.stringify(LINEA_PIEZA), v.precio, v.n]);', '$4::int, $3::int, $3::int, 0)`, [op, JSON.stringify(LINEA_PIEZA), v.precio, v.n]);'], // el total de la línea por una llanta
  [F, A, 'JSON.stringify(det), v.precio * v.n, f.clave,', 'JSON.stringify(det), v.precio, f.clave,'], // el total del apartado por una llanta
  [F, A, '[op, JSON.stringify(LINEA_PIEZA), v.precio, v.n]);', '[op, JSON.stringify(LINEA_PIEZA), v.precio, Number((f as { n?: number }).n ?? v.n)]);'], // la cantidad la manda el cliente
  [F, S, 'nL = cantidadEntrada(f.n),', 'nL = f.n as number,'], // la cantidad de la pregunta, cruda
  [F, S, 'nL >= 1 && nL <= LL_TOPE', 'nL >= 1'], // más de 6 llantas
  [F, S, '    if (admiteLlanta(s) !== !!llanta) return no(', '    if (false) return no('], // el servicio dejó de ser pm entre mirar y guardar
  // ── reservaPorServicio ──
  ['reservaPorServicio', V, '    if (P === PM) { await c.query("rollback"); return no(', '    if (P === PM && dep < 0) { await c.query("rollback"); return no('], // el pm se rechaza después de retener (o nunca)
  // ── purgaDentroDeJson ──
  [J, MAPA, 'seguro.nombre,pieza,medida"', 'seguro.nombre,pieza"'], // la medida queda en la cita al borrar la cuenta
  [J, MAPA, 'casa.dir,pieza,parte,lado,medida"', 'casa.dir,pieza,parte,lado"'], // la medida queda en la solicitud
  [L, V, 'export function calcularVisita(', '// la medida no cambia el precio\nexport function calcularVisita(', false], // control: un comentario
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
