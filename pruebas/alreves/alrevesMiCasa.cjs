// Prueba al revés de Hogar H-7 (23 dic): casaSoloSuya. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/mi-casa.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'casaSoloSuya', MC = 'apps/web/lib/mi-casa.ts', RC = 'apps/web/lib/recordatorios-casa.ts', D = 'apps/web/app/(app)/cuenta/casas/', MAPA = 'packages/db/mapa-de-datos.json';
const casos = [
  [G, 'apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select 1 from home_equipment";'], // el panel del negocio lee los equipos
  [G, MC, 'where e.user_id = $1 and e.home_id = $2::uuid', 'where e.home_id = $2::uuid'], // los equipos de cualquiera
  [G, MC, 'update home_services set removed_at = now() where id = $1::uuid and user_id = $2', 'update home_services set removed_at = now() where id = $1::uuid'], // quita lo de otro
  [G, MC, "from user_homes h join user_addresses a on a.id = h.address_id\n   where h.user_id = $1 and", "from user_homes h join user_addresses a on a.id = h.address_id\n   where h.user_id is not null and h.id = $1::uuid and"], // la casa sin la persona
  [G, MC, "await c.query(`update home_equipment set removed_at", "await c.query(`delete from home_equipment where user_id is null`); await c.query(`update home_equipment set removed_at"], // borra
  [G, MC, " and status in ('active', 'paused') limit 1", " and status = 'active' limit 1"], // el plan en pausa
  [G, MC, "    if (r.rowCount) await c.query(`update home_reminders set status = 'apagado'", "    if (r.rowCount) await c.query(`update home_reminders set status = 'hecho'"], // el recordatorio sigue
  [G, MC, 'left join operation_warranties w on w.operation_id = o.id', 'left join work_warranties w on w.business_id = o.business_id'], // la garantía de hoy
  [G, MC, "where o.user_id = $1 and o.kind = 'appointment'", "where o.kind = 'appointment' and $1::uuid is not null"], // las citas de cualquiera en esa casa
  [G, RC, 'where r.id = $1::uuid and r.user_id = $2 and r.removed_at is null`', 'where r.id = $1::uuid and r.removed_at is null and r.user_id is not null and $2::uuid is not null`'], // busca el de otro
  [G, RC, 'if ((await valor("casa_recordatorios")) !== 1) return 0;', ''], // sin interruptor
  [G, RC, 'for update of r skip locked', 'for update of r'], // dos barridos chocan
  [G, RC, ', unaVez: `casa_rec:${x.id}:${x.ciclo}:${x.snz ?? 0}`', ''], // puede salir dos veces
  [G, RC, 'removed_at is null and cycle = $3`', 'removed_at is null and $3::int >= 0`'], // dos toques = dos ciclos
  [G, D + 'acciones.ts', '(await mismoOrigen()) ? await yo() : null', 'await yo()'], // otro origen
  [G, D + 'acciones.ts', 'export async function equipoQuitar(id: string) { const u = await quien();', 'export async function equipoQuitar(id: string, u?: { id: string }) {'], // la persona llega de afuera
  [G, D + '[id]/page.tsx', 'if (!c) notFound();', 'if (!c) redirect("/cuenta/casas");'], // la página no contesta 404
  [G, MAPA, '"exporta": "casas_equipos", ', ''], // no se exporta
  [G, MAPA, '"exporta": "casas_recordatorios", "fusion": "mover"', '"exporta": "casas_recordatorios", "fusion": "no"'], // no se mueve al fusionar
  [G, 'packages/db/migrations/0840_mi_casa_equipos.sql', 'constraint home_services_su_casa foreign key (home_id, user_id) references user_homes (id, user_id)', 'constraint home_services_su_casa foreign key (home_id) references user_homes (id)'], // la casa de otro
  [G, RC, 'where r.user_id = $1 and r.home_id = $2::uuid', 'where r.home_id = $2::uuid and $1::uuid is not null'], // los recordatorios de la casa de cualquiera
  [G, RC, 'where e.id = $3::uuid and e.user_id = $1 and', 'where e.id = $3::uuid and $1::uuid is not null and'], // le crea uno a otra persona
  [G, MC, 'select h.id::text, a.zip, h.kind', 'select h.id::text, a.zip, a.street, h.kind'], // el 360 enseña la calle
  [G, RC, ')) !== false) continue;', ')) !== undefined) continue;'], // el aviso que falló no vuelve
  [G, 'packages/db/migrations/0840_mi_casa_equipos.sql', 'and removed_at is null for share;', 'and removed_at is null;'], // el plan nace a la vez que se quita la casa
  [G, 'apps/web/lib/oficios-publico.ts', 'return tx(async (c) => {\n    await candado(c, userId);\n    if (!(await c.query(`select 1 from user_addresses', 'return tx(async (c) => {\n    if (!(await c.query(`select 1 from user_addresses'], // dos guardados a la vez
  [G, MC, 'export const MAX_EQUIPOS', '// los topes\nexport const MAX_EQUIPOS', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map((c) => c[0]), R); // un proceso por guardián, con el árbol limpio
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(g));
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
