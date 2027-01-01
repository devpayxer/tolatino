// Prueba al revés del guardián precioDeLineaUno (23 dic, C-6: el precio de una línea del menú lo suma una sola función; las partes de un combo van por su clase de impuesto).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([precioDeLineaUno]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'precioDeLineaUno';
const LM = 'apps/web/lib/linea-menu.ts', CB = 'apps/web/lib/combos.ts', CG = 'apps/web/lib/combo-grupos.ts', AC = 'apps/web/app/panel/acciones-combo.ts', CE = 'apps/web/app/panel/ComboEditor.tsx', M = 'packages/db/migrations/0853_combos.sql';
const PE = 'apps/web/lib/pedir.ts', MC = 'apps/web/app/(app)/n/[id]/MenuCliente.tsx';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) Otra suma, y la deuda que ya no lo es.
  [CB, 'type Q = Pick', 'export const s1 = (ops: { cents: number }[]) => ops.reduce((a, o) => a + o.cents, 0);\ntype Q = Pick', 'suma centavos de opciones o de partes por su cuenta'],
  [CG, 'const entero = ', 'export const s2 = (h: HuecoCombo) => h.partes.reduce((a, p) => a + p.extra, 0);\nconst entero = ', 'suma centavos de opciones o de partes por su cuenta'],
  [CG, 'const entero = ', 'export const s3 = (g: GrpLinea, u: number) => { let t = 0; t += g.o[u]!.cents; return t; };\nconst entero = ', 'suma centavos de opciones o de partes por su cuenta'],
  [CE, 'const cuantos = ', 'export const s4 = (o: { cents: number }, base: number) => base + o.cents;\nconst cuantos = ', 'suma centavos de opciones o de partes por su cuenta'],
  [CB, 'x.extra_cents as extra', 'sum(x.extra_cents) as extra', 'suma centavos de opciones o de partes por su cuenta'],
  [PE, 'unit: X.unit,', 'unit: fila.cents + X.ops.reduce((a, o) => a + o.cents, 0),', 'suma centavos de opciones o de partes por su cuenta'],
  [MC, 'it.grp.reduce((a, gk) => a + (ch[gk] || []).reduce((x, i) => x + (m.grps[gk]?.o[i]?.cents ?? 0), 0), 0)', '0', 'quítalo de DEUDA'],
  // (b) Un redondeo, una suma.
  [LM, 'unit += o.cents * veces', 'unit += Math.round(o.cents * veces)', 'se redondea una sola vez'],
  [LM, 'Math.round((unit * cuartos) / 4)', 'Math.round(unit * l.lb!)', 'se redondea una sola vez'],
  [LM, 'unit += o.cents * veces', 'unit += o.cents', 'por las veces que se eligió'],
  // (c) Por clase, no por porcentaje.
  [M, 'combo_clase(p_combo) is distinct from combo_clase(p_parte)', "tasa_articulo_o_nula(p_combo, 'hzl') is distinct from tasa_articulo_o_nula(p_parte, 'hzl')", 'una parte de otra clase de impuesto'],
  [M, 'select coalesce(i.tax_class, t.tax_class,', 'select coalesce(i.tax_pct::text, t.tax_class,', 'combo_clase es la clase de impuesto'],
  [CB, 'combo_parte_mal(k.id, p.id) as mal', 'case when k.tax_pct <> p.tax_pct then \'impuesto\' end as mal', 'sin comparar porcentajes'],
  [CG, 'if (p.viva && p.mal) return no(p.mal, p.name);', '', 'no se vende'],
  [CG, 'if (!k.pro) return no("pro");', '', 'no se vende'],
  // (d) Quién guarda.
  [AC, 'accesoPanel(negocio, "cat")', 'accesoPanel(negocio)', 'acceso a «Lo que vendes»'],
  [AC, 'if (!(await menuCompleto(c)))', 'if (false)', 'el interruptor menu_completo'],
  [AC, 'accion === "guardar" && !(await esProNegocio(c, a.negocio.id))', 'false', 'el interruptor menu_completo'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
