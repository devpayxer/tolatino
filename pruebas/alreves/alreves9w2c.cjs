// Prueba al revés del encargo W2 (10 dic; LAUNCH «Envío de un negocio que nadie tomó, en el panel», plan §3.6): el negocio cancela SU Envío con devolución completa
// por su propio camino y lo vigila cancelarEnvioNegocioDevuelve (más la excepción declarada en cancelarDevuelveMismoCamino). Solo textos (sin base): cada caso
// siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes
// quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/cnl9w2.cjs (la librería) y pruebas/e2e/pan9w2.cjs (la pantalla).
// Uso: node pruebas/alreves/alreves9w2c.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const EC = 'apps/web/lib/envios-cancelar.ts', AC = 'apps/web/app/panel/acciones-envios.ts', UI = 'apps/web/app/panel/Envios.tsx';
const G = 'cancelarEnvioNegocioDevuelve', G2 = 'cancelarDevuelveMismoCamino';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  [G, 'el monto lo manda la pantalla', EC, 'llave: string): Promise<Cancelado | { ok: false; msg: Bi }> {', 'llave: string, centavos = 0): Promise<Cancelado | { ok: false; msg: Bi }> {', true],
  [G, 'otra sentencia que escribe una devolución', EC, '        const fila = ins ??', '        await c.query("insert into leg_charge_refunds (charge_id) values (1)");\n        const fila = ins ??', true],
  [G, 'no cancela los tramos (la devolución sin cancelar)', EC, 'tramo_mover(', 'tramo_mover_(', true],
  [G, 'el cobro sin su candado (for update)', EC, 'order by k.id for update`', 'order by k.id`', true],
  [G, '«lo que falta» vuelve a ofrecer lo que va en camino', EC, "x.status not in ('failed', 'rejected')", "x.status = 'done'", true],
  [G, 'el envío no tiene que ser del negocio de quien llama', EC, "s.business_id = $2 and s.service = 'envio'", "s.service = 'envio'", true],
  [G, 'cancela con el interruptor apagado', EC, 'if (!e.en) return no(', 'if (false) return no(', true],
  [G, 'cancela con un repartidor en camino', EC, 'if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s)))', 'if (false)', true],
  [G, 'cancela lo ya recogido', EC, 'enPie.some((t) => !PASOS_CANCELABLES.has(t.s))', 'false', true],
  [G, 'la misma llave otra vez cancela y devuelve de nuevo', EC, "a.after->>'llave' = $3 order by", "a.after->>'llave' = $3 and false order by", true],
  [G, 'lo retenido se suelta sin el candado del tramo', EC, 'soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS })', '(await import("./repartidor-dinero")).sinRepartidorDetalle(id)', true],
  [G, 'la devolución no va a Stripe por la función de siempre', EC, 'const e = await RD.ejecutarDevolucionTramo(id).catch(() => "pending" as const);', 'const e = "pending" as const;', true],
  [G, 'la devolución por el pool y no por la transacción', EC, 'const ins = (await c.query<{ id: string }>(', 'const ins = (await db().query<{ id: string }>(', true],
  [G, 'la acción del panel manda un monto', AC, 'cancelarEnvioConDevolucion(quien(a), String(numero ?? ""), String(llave))', 'cancelarEnvioConDevolucion(quien(a), String(numero ?? ""), String(llave), 1)', true],
  [G, 'la pantalla manda otra llave en cada toque', UI, 'envCancelar(id, n, canc.llave)', 'envCancelar(id, n, uuid())', true],
  [G2, 'envios-cancelar.ts escribe una devolución fuera de su función', EC, 'export function textoCancelado', 'async function _otra(c: { query: (q: string) => Promise<unknown> }) { await c.query("insert into leg_charge_refunds (charge_id) values (1)"); }\nexport function textoCancelado', true],
  [G, 'control: un comentario más', EC, 'const NUM_ENVIO = /^E-\\d{1,12}$/;', '// nota\nconst NUM_ENVIO = /^E-\\d{1,12}$/;', false],
  [G2, 'control: un comentario más', EC, 'const NUM_ENVIO = /^E-\\d{1,12}$/;', '// nota\nconst NUM_ENVIO = /^E-\\d{1,12}$/;', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
