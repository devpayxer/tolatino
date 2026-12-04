// Prueba al revés del bloque 9w-9 (4 dic; plan repartidor-envios-mandao.md §6.5-§6.6): cada guardián nuevo (simuladorEsLaCotizacion, adminDineroConMotivo,
// trianguloReparto) caza SU defecto sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Uso: node pruebas/alreves/alrevesTarifasAdmin.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const L = 'apps/web/lib/reparto-tarifas.ts', A = 'apps/web/app/admin/acciones-tarifas.ts', P = 'apps/web/app/admin/Tarifas.tsx', T = 'pruebas/e2e/tar9w9.cjs';
const AR = 'apps/web/app/admin/acciones-repartidores.ts', D = 'apps/web/lib/repartidor-dinero.ts';
const MIG = 'packages/db/migrations/0270_envios_mandao_tramos.sql';
const extra = (f, s) => [f, s];
const casos = [
  // ── simuladorEsLaCotizacion ──
  ['simuladorEsLaCotizacion', 'el simulador deja de llamar a la función de la base', L, 'select cotizacion_calcular(jsonb_populate_record', 'select 1 as q, jsonb_populate_record', true],
  ['simuladorEsLaCotizacion', 'el simulador suma montos por su cuenta', L, 'const mins = Math.round(a.millas * SIM_MIN_POR_MILLA + SIM_MIN_BASE);', 'const mins = Math.round(a.millas * SIM_MIN_POR_MILLA + SIM_MIN_BASE); const _x = valores.base_cents * 2;', true],
  ['simuladorEsLaCotizacion', 'el simulador no valida con la regla de nuevaTarifa', L, 'const malo = valorMalo(valores);', 'const malo = null as unknown as never;', true],
  ['simuladorEsLaCotizacion', 'la acción calcula con su propia consulta', A, 'await simularViaje(s, ', 'await db().query("select cotizacion_calcular(") && await simularViaje(s, ', true],
    ['simuladorEsLaCotizacion', 'otro archivo nombra cotizacion_calcular', 'apps/web/lib/reparto-comun.ts', '/* El número de un pedido que el Repartidor lleva', 'export const sembrado = "select cotizacion_calcular(r)";\n/* El número de un pedido que el Repartidor lleva', true],
  ['simuladorEsLaCotizacion', 'control: un comentario nombra cotizacion_calcular', 'apps/web/lib/reparto-comun.ts', '/* El número de un pedido que el Repartidor lleva', '// cotizacion_calcular es la cuenta de la base\n/* El número de un pedido que el Repartidor lleva', false],
  // ── adminDineroConMotivo ──
  ['adminDineroConMotivo', 'nuevaTarifa deja de pedir el motivo', L, 'if (m.length < 3 || m.length > 200) return no("Escribe por qué cambia la tarifa', 'if (m.length > 200) return no("Escribe por qué cambia la tarifa', true],
  ['adminDineroConMotivo', 'anularTarifa audita sin el motivo', L, 'after: { anulada: id }, reason: m', 'after: { anulada: id }', true],
  ['adminDineroConMotivo', 'pausarPagos deja de pedir permiso', D, 'if (!s.puede("tx", "aprobar")) return no("No tienes permiso para pausar pagos."', 'if (!s) return no("No tienes permiso para pausar pagos."', true],
  ['adminDineroConMotivo', 'una acción manda un motivo fijo', A, 'String(ciudad ?? ""), String(id ?? ""), String(motivo ?? ""))', 'String(ciudad ?? ""), String(id ?? ""), "sin motivo")', true],
  ['adminDineroConMotivo', 'una acción de pagos manda un motivo vacío', AR, 'String(uid ?? ""), pausar === true, String(motivo ?? ""))', 'String(uid ?? ""), pausar === true, "")', true],
  ['adminDineroConMotivo', 'una acción de tarifas no recibe el motivo', A, 'export async function tarifaAnular(ciudad: string, id: string, motivo: string)', 'export async function tarifaAnular(ciudad: string, id: string)', true],
  ['adminDineroConMotivo', 'una pantalla llama a pausarPagos directo', 'apps/web/app/admin/Repartidor360.tsx', 'const money =', 'const _p = () => pausarPagos(null as never, "", true, "");\nconst money =', true],
  ['adminDineroConMotivo', 'control: la acción de pagos manda el motivo recibido', AR, 'if (!r.ok) return no(es ? r.msg.es : r.msg.en);', 'if (!r.ok) return no(es ? r.msg.es : r.msg.en); /* motivo */', false],
  // ── pruebaSinDesempate (la inestabilidad de tar9w9) ──
  ['pruebaSinDesempate', 'una prueba elige «la primera cuenta» sin desempate', T, 'select id from users order by created_at, id limit 1', 'select id from users order by created_at limit 1', true],
  ['pruebaSinDesempate', 'control: la misma elección con desempate', T, 'select id from users order by created_at, id limit 1', 'select id from users order by created_at, id limit 1 ', false],
  // ── sinRetornoTrasEscribir (revisión de Opus, B1) ──
  ['sinRetornoTrasEscribir', 'un return no(…) después del insert de la tarifa', L, '    if (picos) {\n      for (const p of picos) await c.query(', '    if (picos && !picos.length) return no("x", "x");\n    if (picos) {\n      for (const p of picos) await c.query(', true],
  ['sinRetornoTrasEscribir', 'otro archivo: un return no(…) después del update de pausarPagos', D, '    if (u.rowCount) return 1;', '    if (u.rowCount) return no("x", "x");', true],
  ['sinRetornoTrasEscribir', 'control: el return no(…) va ANTES del insert', L, '    let aPartir: string | null = null;', '    if (!s) return no("x", "x");\n    let aPartir: string | null = null;', false],
  // ── adminDineroConMotivo: «ni vacío» (la comprobación que nunca corría) ──
  ['adminDineroConMotivo', 'una acción conserva el motivo y manda un argumento vacío', A, 'String(ciudad ?? ""), String(id ?? ""), String(motivo ?? ""));', 'String(ciudad ?? ""), String(id ?? ""), String(motivo ?? ""), "");', true],
  // ── trianguloReparto: la aserción, no solo el nombre ──
  ['trianguloReparto', 'el efecto de un campo ya no compara nada (ok(true, …))', T, "ok((await cot('pedido')).pagoRepartidorCents === b0.pagoRepartidorCents + 100, 'base_cents:", "ok(true, 'base_cents:", true],
  // ── simuladorEsLaCotizacion: cualquier cuenta de montos en la pantalla ──
  ['simuladorEsLaCotizacion', 'la pantalla guarda el simulador en un alias y calcula', P, '  const pill = (on: boolean)', '  const _t = sim?.nueva; const _x = _t ? _t.totalCents * 2 : 0;\n  const pill = (on: boolean)', true],
  ['simuladorEsLaCotizacion', 'la pantalla suma al total que enseña', P, '{n ? dinero(n.totalCents) : "—"}', '{n ? dinero(n.totalCents + 100) : "—"}', true],
  ['simuladorEsLaCotizacion', 'control: un comentario en la pantalla nombra totalCents', P, '  const pill = (on: boolean)', '  // totalCents se enseña tal cual\n  const pill = (on: boolean)', false],
  // ── trianguloReparto ──
  ['trianguloReparto', 'un campo de la pantalla sin su efecto probado', T, "'per_mile_cents', ", '', true],
  ['trianguloReparto', 'una columna sin editar ni preservar', T, "'search_minutes', ", '', true],
  ['trianguloReparto', 'un interruptor fuera de la prueba', T, "'reparto.mandao', ", '', true],
  ['trianguloReparto', 'un interruptor que nace prendido', MIG, "('reparto.mandao', false, true,", "('reparto.mandao', true, true,", true],
  ['trianguloReparto', 'la pestaña de Tarifas sin su permiso', 'apps/web/app/admin/repartidores/page.tsx', 'tarifas={s.puede("plan", "ver")}', 'tarifas={true}', true],
  ['trianguloReparto', 'la página de Tarifas sin permiso', 'apps/web/app/admin/repartidores/tarifas/page.tsx', 'requerir("plan", "ver")', 'requerir("dlv", "ver")', true],
  ['trianguloReparto', 'control: un comentario nuevo en la prueba', T, "const EFECTOS = [", "// nota\nconst EFECTOS = [", false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  if (debeCaer === null) continue; // (caso descartado)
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
