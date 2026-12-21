// Prueba al revés del mandato E de Auto, pieza E-2 (21 dic; 0512): Analítica › Auto por subcategoría y la cola de urgencias del equipo. Se inyecta el
// defecto, el guardián debe fallar; se restaura. Solo textos (sin base). Lo que pasa en la base y en el navegador está en pruebas/e2e/admin-auto-sub.cjs.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const A = 'apps/web/lib/admin-analitica.ts', M = 'packages/db/migrations/0512_auto_e2_subcategoria.sql', CP = 'apps/web/app/admin/catalogo/page.tsx', U = 'apps/web/lib/admin-urgencias.ts';
const MIN = 'autoAnaliticaMinimo', SP = 'analiticaSinPersonas', LC = 'lugarDelCarro';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // ── autoAnaliticaMinimo ──
  [MIN, A, '(x.v > 0 and x.v < m.n) as h1', '(x.v > 0 and x.v < 1) as h1'], // la celda de 1 caso sale
  [MIN, A, 'm as (select ${cfgSql("ana_auto_min")} as n)', 'm as (select 1 as n)'], // el mínimo fijo, fuera de Configuración
  [MIN, A, 'case when h1 or (v > 0 and rk = 1 and nh >= 1 and (nh = 1 or sh < n)) then null else v end as v', 'case when h1 then null else v end as v'], // sin la supresión de la complementaria
  [MIN, A, 'case when t.sol >= m.n and (t.con = 0 or t.con >= m.n) and (t.sol - t.con = 0 or t.sol - t.con >= m.n) then', 'case when t.sol > 0 then'], // la conversión de 1 de 2
  [MIN, A, 'case when t.rn >= m.n then round(t.rm)', 'case when t.rn > 0 then round(t.rm)'], // la mediana de una sola respuesta
  [MIN, A, "where o.kind = 'appointment' and b.category_id = 'NEG-AUTO' and not b.is_demo and", "where o.kind = 'appointment' and b.category_id = 'NEG-AUTO' and"], // las citas de ejemplo cuentan
  [MIN, A, 'where t.request_id = r.id and not b.is_demo)', 'where t.request_id = r.id)'], // las solicitudes de ejemplo cuentan
  [MIN, A, "                  from service_requests r\n", "                  from service_requests r join users u on u.id = r.user_id\n"], // une a la persona
  [MIN, M, '  new.subcategory_id := null; -- la decide la base, nunca lo que llega en el insert\n', ''], // la subcategoría la manda el cliente
  [MIN, M, "('ana_auto_min', 3, 50, 5,", "('ana_auto_min', 1, 50, 5,"], // el mínimo puede bajar a 1
  [MIN, CP, 'if (sub.cat === "NEG-AUTO" && s.puede("analit", "ver")) {', 'if (sub.cat === "NEG-AUTO") {'], // la actividad sin permiso de Analítica
  [MIN, A, '/* E-2 (mandato E de Auto; plan auto-e.md', '/* E-2 (x < N): el mínimo (mandato E de Auto; plan auto-e.md', false], // control: un comentario
  // ── analiticaSinPersonas (ampliado) ──
  [SP, A, 'sub: string; es: string; en: string; familia: string | null;', 'sub: string; es: string; en: string; familia: string | null; zona: string;'], // devuelve la zona
  [SP, A, 'return (await dbAnalisis().query<{ id: string; ciudad: string; status: string;', 'return (await dbAnalisis().query<{ id: string; ciudad: string; status: string; lat: number;'], // una coordenada en otra función
  // ── lugarDelCarro (la cola de urgencias del equipo) ──
  [LC, U, "r.form->'svc' as tipo,", "r.form->'svc' as tipo, r.address_text as lugar,"], // el lugar de la persona
  [LC, U, "r.form->'svc' as tipo,", "r.form->>'nota' as nota, r.form->'svc' as tipo,"], // la nota
  [LC, U, "r.form->'svc' as tipo,", "r.customer_plate as p, r.form->'svc' as tipo,"], // la placa
  [LC, U, "where r.mode = 'em' and r.rubro = 'auto'", "where r.mode = 'em'"], // también las de Hogar (la casa)
  [LC, U, "when r.respond_by < now() then 'nadie'", "when r.status = 'expired' then 'nadie'"], // vencida por status
  [LC, U, '  if (!s.puede("colas", "ver")) return null;\n', ''], // sin permiso
  [LC, U, "and (cardinality($2::text[]) = 0 or r.city_id = any($2::text[]))", ''], // otras ciudades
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
