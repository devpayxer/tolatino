// Prueba al revés del bloque 9w-9b (5 dic): el guardián repartoAdminPantallas caza SU defecto sembrado ([guardián] en la salida) y un control que no debe
// caer; se restaura siempre y los guardianes quedan limpios.
// Uso: node pruebas/alreves/alrevesRepartoAdmin.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const A = 'apps/web/app/admin/acciones-reparto.ts', L = 'apps/web/lib/admin-reparto-9w.ts', V = 'apps/web/app/admin/Reparto9w.tsx', PG = 'apps/web/app/admin/transacciones/envios/page.tsx';
const casos = [
  ['repartoAdminPantallas', 'una acción deja de pedir su permiso', A, 'if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', 'if (!s) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', true],
  ['repartoAdminPantallas', 'quitar deja de preguntar el estado del tramo', A, '!PASOS_QUITABLES.has(e.estado)', 'false', true],
  ['repartoAdminPantallas', 'una acción nueva sin su llamada en la prueba', A, '/* Papeles: el enlace de 5 minutos', 'export async function accionSinPrueba(): Promise<ResAdm> { const s = await staff(); if (!s || !s.puede("tx", "ver")) return no("x"); return no("y"); }\n/* Papeles: el enlace de 5 minutos', true],
  ['repartoAdminPantallas', 'una lectura nueva sin su llamada en la prueba', L, '/* ════════════════════ Dinero de los repartidores ════════════════════ */', 'export async function lecturaSinPrueba(): Promise<number> { return 1; }\n/* ════════════════════ Dinero de los repartidores ════════════════════ */', true],
  ['repartoAdminPantallas', 'la lectura del tramo trae un teléfono', L, 'd.display_name as repartidor, d.id::text as "repartidorId"', 'd.display_name as repartidor, d.phone as telefono, d.id::text as "repartidorId"', true],
  ['repartoAdminPantallas', 'una lectura usa operations.created_at', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\nconst _x = "select o.created_at from operations o";', true],
  ['repartoAdminPantallas', 'una lectura une por leg_charges.operation_id', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\nconst _y = "select 1 from leg_charges c join operations o on o.id = c.operation_id";', true],
  ['repartoAdminPantallas', 'la pantalla llama una acción de dinero fuera de la confirmación', V, 'const money = (c: number) => usd(c);', 'const money = (c: number) => usd(c);\nconst _fuera = () => repDevolver("1", "1", "x", "k");', true],
  ['repartoAdminPantallas', 'devolver manda un motivo fijo y no el que escribió la persona', V, 'hacer: (m, _x, v) => repDevolver(c.id, v, m, llave)', 'hacer: (m, _x, v) => repDevolver(c.id, v, "sin motivo", llave)', true],
  ['repartoAdminPantallas', 'soltar se presenta como castigo', V, 'es una línea del tramo con su motivo: no es una sanción.', 'es una línea del tramo con su motivo: es un castigo.', true],
  ['repartoAdminPantallas', 'la página del envío sin su permiso', PG, 'requerir("tx", "ver")', 'requerir("tx", "aprobar")', true],
  ['repartoAdminPantallas', 'control: un comentario nombra phone y operations.created_at', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\n// nunca phone ni o.created_at ni c.operation_id', false],
  ['repartoAdminPantallas', 'control: una acción de la pantalla con su motivo', V, 'hacer: (m, _x, v) => repDevolver(c.id, v, m, llave)', 'hacer: (m, _x, v) => repDevolver(c.id, v, m.trim(), llave)', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
