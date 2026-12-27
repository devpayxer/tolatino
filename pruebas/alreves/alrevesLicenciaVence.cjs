// Prueba al revés de licenciaVenceAvisa (Hogar H-3, 24 dic). Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/hogar-licencia-vence.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'licenciaVenceAvisa', L = 'apps/web/lib/cita-licencia.ts', M = 'packages/db/migrations/1260_permiso_vigente_una_sola.sql';
const casos = [
  [L, " || ':' || c.user_id)", ')'], // la llave no es la que guarda avisar(): vuelve cada minuto y tapa a las últimas
  [M, " or (l.status = 'review' and l.updated_at < now() - interval '3 days')", ''], // una renovación eterna deja al cliente sin saberlo
  [L, "`o.status = 'confirmed'", "`o.status in ('confirmed', 'done')"], // una ya cerrada
  [L, "in ('', 'road')", "in ('', 'road', 'in', 'work')"], // con el trabajo empezado
  [L, " and o.details->>'rubro' = 'hogar'", ''], // otra categoría
  [L, "and not o.details ? 'lic_vencida' and o.scheduled_at > now()", "and not o.details ? 'lic_vencida'"], // una pasada
  [L, "= 'vencida' order by", "is distinct from 'vale' order by"], // sin que haya vencido
  [L, "= 'vale' order by", "is distinct from 'vencida' order by"], // en revisión y se quita
  [L, 'import { fechaEn } from "./zona";', 'import { fechaEn } from "./zona";\nconst _x = "update operations set status = 1";'], // cancela
  [M, "coalesce(l.expires_on, l.sin_fecha_hasta) < fecha", "l.expires_on < fecha"], // la verificada sin fecha, pasado su plazo, se queda sin aviso
  [M, "case when permiso_vigente(p_business, n.clase) then 'vale'", "case when true then 'vale'"], // vale sin mirar
  [M, "(l.status = 'valid' and not licencia_vale(l.id) and coalesce(l.expires_on, l.sin_fecha_hasta) < fecha_en_ciudad(l.city_id, now()))", "l.status = 'valid'"], // una vigente cuenta como vencida
  ['apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "update operations set details = details - \'lic_vencida\'";'], // el panel la borra
  ['apps/web/lib/citas-salidas.ts', '&& o.det.lic_vencida ?', '&& false ?'], // cancelar cuesta
  ['apps/web/lib/citas-salidas.ts', 'const pierde = (razon === "tarde"', 'const pierde = (razon === "lic_vencida" || razon === "tarde"'], // se queda el depósito
  ['apps/web/lib/citas-flujo.ts', 'lic ? "lic_vencida" : conf ?', 'conf ?'], // queda como tarde
  ['apps/web/lib/citas-flujo.ts', 'lic ? "licencia" : "nollego"', '"nollego"'], // no se sabe por qué se repuso
  ['apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = { lic_vencida: 1 };'], // el panel la escribe
  ['apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select details->>\'lic_vencida\' from operations";', false], // control: leerla sí
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map(() => G), R); // un proceso por guardián, con el árbol limpio
for (const [f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(G));
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
