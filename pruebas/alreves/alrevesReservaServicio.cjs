// Prueba al revés de reservaPorServicio (19 dic, 0487, decisión CR, mandato B): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const V = 'apps/web/lib/visitas.ts', S = 'apps/web/lib/solicitudes.ts', L = 'apps/web/lib/catalogo-sub.ts', M = 'packages/db/migrations/0487_auto_reserva_por_servicio.sql', MAPA = 'packages/db/mapa-de-datos.json';
const G = 'reservaPorServicio';
const casos = [
  [G, S, 'respuestasDe(f.resp, (await pideEm(f.ek)).preguntas)', 'respuestasDe(f.resp, f.preguntas)'], // H-2 · la urgencia con preguntas que no leyó el servidor
  [G, V, 'const A = await askServicio(negocio, s.id, c)', 'const A = await askServicio(negocio, String(f.svc), c)'], // el servicio que diga el cliente
  [G, S, 'respuestasDe(f.resp, A?.preguntas ?? [])', 'respuestasDe(f.resp, (f as { preguntas?: Bi[] }).preguntas ?? [])'], // las preguntas que mande el cliente
  [G, L, '    const a = txt(L[i], 200);', '    const a = String(L[i] ?? "");'], // respuestas sin recortar
  [G, L, '    if (TEL_R.test(a)) return { ok: false,', '    if (false) return { ok: false,'], // teléfonos en las respuestas
  [G, L, '    out.push({ q: { es: q.es, en: q.en || q.es }, a });', '    out.push({ q: (L[i] as Respuesta).q, a });'], // la pregunta que mande el cliente
  [G, L, 'where i.id = $1::bigint and i.business_id = $2', 'where i.id = $1::bigint'], // el servicio de otro negocio
  [G, V, 'if (A?.ask.fotos === "req" && !fotos.length && !f.pre) {', 'if (false) {'], // fotos obligatorias sin validar antes de retener
  [G, V, '...(veh ? { veh: { id: veh.id, t: veh.t, size: veh.size, mi: veh.mileage } } : {}),', '...(veh ? { veh: { id: veh.id, t: veh.t, size: veh.size, mi: veh.mileage, vin: veh.vin } } : {}),'], // el VIN dentro de details
  [G, V, 'const pv = veh && pidePlacaVin(A) ? { plate: veh.plate, vin: veh.vin }', 'const pv = veh ? { plate: veh.plate, vin: veh.vin }'], // la copia aunque el perfil no la pida
  [G, S, 'const pv = pidePlacaVin(A) ? u.pv : { placa: null, vin: null };', 'const pv = u.pv;'], // la copia en la solicitud aunque el perfil no la pida
  [G, L, 'A?.ask.vin === "req" || A?.ask.vin === "opt";', 'A?.ask.vin !== undefined;'], // «no» también copia
  [G, 'apps/web/lib/citas-panel.ts', 'case when not $3::boolean and ${PV_VISIBLE} then o.customer_plate end as placa', 'o.customer_plate as placa'], // sin plazo y a la vista del equipo
  [G, 'apps/web/lib/citas-panel.ts', 'export const PV_DIAS = 30;', 'export const PV_DIAS = 3650;'], // diez años a la vista
  [G, S, "case when x.vivo and not $3::boolean then r.customer_vin end as vin", 'r.customer_vin as vin'], // el VIN al negocio que ya no tiene la solicitud
  [G, S, 'resp: soloLectura() ? [] : ', 'resp: '], // las respuestas a la vista del equipo
  [G, MAPA, '"plate": "null", "vin": "null", ', ''], // placa y VIN quedan al borrar la cuenta
  [G, MAPA, '"customer_note": "null", "customer_answers": "null", ', '"customer_note": "null", '], // las respuestas de la cita quedan al borrar la cuenta
  [G, MAPA, '"set": { "customer_answers": "null", "customer_plate": "null", "customer_vin": "null", "address_text"', '"set": { "customer_answers": "null", "customer_plate": "null", "address_text"'], // el VIN de la solicitud queda al borrar la cuenta
  [G, M, 'check (vin is null or vin_valido(vin))', 'check (true)'], // cualquier VIN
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
