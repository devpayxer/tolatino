// Prueba al revés del encargo W2 (10 dic; LAUNCH «Envío de un negocio que nadie tomó, en el panel», plan §3.6): el negocio cancela SU Envío con devolución completa
// por el MISMO camino de devolución (devolucionDelNegocio › intencionDevolucionTramo; cancelarDevuelveMismoCamino, sin excepciones) y con las reglas del negocio
// que pagó (cancelarEnvioNegocioDevuelve). Solo textos (sin base): cada caso
// siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes
// quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/cnl9w2.cjs (la librería) y pruebas/e2e/pan9w2.cjs (la pantalla).
// Uso: node pruebas/alreves/alreves9w2c.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const EC = 'apps/web/lib/envios-cancelar.ts', RD = 'apps/web/lib/repartidor-dinero.ts', AC = 'apps/web/app/panel/acciones-envios.ts', UI = 'apps/web/app/panel/Envios.tsx';
const G = 'cancelarEnvioNegocioDevuelve', G2 = 'cancelarDevuelveMismoCamino';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  [G, 'el monto lo manda la pantalla', EC, 'llave: string, pagar: boolean): Promise<Cancelado | { ok: false; msg: Bi }> {', 'llave: string, centavos = 0): Promise<Cancelado | { ok: false; msg: Bi }> {', true],
  [G, 'otra sentencia que escribe una devolución', EC, '        devs.push(x.id);', '        await c.query("insert into leg_charge_refunds (charge_id) values (1)");\n        devs.push(x.id);', true],
  [G2, 'envios-cancelar.ts vuelve a escribir su devolución dentro de cancelarEnvioConDevolucion', EC, '        devs.push(x.id);', '        await c.query("insert into leg_charge_refunds (charge_id) values (1)");\n        devs.push(x.id);', true],
  [G, 'una devolución que no se puede deja el envío cancelado', EC, 'if (x && "ok" in x) throw new NoDevuelve(x);', 'if (x && "ok" in x) continue;', true],
  [G, 'no cancela los tramos (la devolución sin cancelar)', EC, 'tramo_mover(', 'tramo_mover_(', true],
  [G, 'el cobro sin su candado (for update)', EC, 'order by k.id for update`', 'order by k.id`', true],
  [G, 'el negocio pide un monto (no «resto»)', RD, '"resto", m, String(idem));', '1, m, String(idem));', true],
  [G, 'el negocio sin mirar que el tramo ya esté cancelado', RD, ' || t.paso !== "cancelled" || ', ' || ', true],
  [G, 'el negocio sin mirar que el envío sea suyo', RD, 't.negocio !== s.devuelveNegocio || ', '', true],
  [G, 'el negocio sin mirar que sea un Envío', RD, ' || t.servicio !== "envio"', '', true],
  [G, 'el negocio sin la alternativa «Entrega» (dlv) del panel', RD, "equipo_hoy_puede($1, $2::uuid, array['dlv'])", "equipo_hoy_puede($1, $2::uuid, array['all'])", true],
  [G, 'el negocio devuelve el cobro de cancelación ($3 para el repartidor)', RD, ' || !["leg", "tip"].includes(t.clase)', '', true],
  [G, 'el negocio devuelve el cobro de un tramo que no canceló', RD, ' || !s.tramos.includes(t.tramo)', '', true],
  [G, 'cancelar busca también el cobro de cancelación', EC, "and k.kind in ('leg', 'tip') and k.status", 'and k.status', true],
  [G, 'cancelar no pasa los tramos que canceló', EC, '`dev-env-${llave}-c${k.id}`, ids);', '`dev-env-${llave}-c${k.id}`, [k.id]);', true],
  [G, 'una devolución que falla no dice que no se canceló nada', EC, 'return no(`No se canceló nada: ${x.x.msg.es}`, `Nothing was canceled: ${x.x.msg.en}`);', 'return x.x;', true],
  [G, 'el negocio sin mirar su persona activa', RD, "equipo_hoy_puede($1, $2::uuid, array['dlv'])", "exists (select 1 from business_members where business_id = $1 and user_id = $2::uuid)", true],
  [G, 'el negocio sin mirar el interruptor', RD, "flag_en_ciudad('reparto.envios', $3) and equipo_hoy_puede", 'true and equipo_hoy_puede', true],
  [G, 'el negocio auditado como «staff»', RD, "values ('user', $1, 'repartidor.devolver_tramo'", "values ('staff', $1, 'repartidor.devolver_tramo'", true],
  [G, 'el negocio no pasa por intencionDevolucionTramo', RD, '  return intencionDevolucionTramo(c, { devuelveNegocio:', '  return (async () => null)() ?? intencionDevolucionTramo(c, { devuelveNegocio:', true],
  [G, 'el negocio escribe su devolución en otra función de repartidor-dinero.ts', RD, '  return intencionDevolucionTramo(c, { devuelveNegocio:', '  void "insert into leg_charge_refunds (charge_id) values (1)";\n  return intencionDevolucionTramo(c, { devuelveNegocio:', true],
  [G, 'la misma llave lee devoluciones con un like sobre la llave', EC, "const dv = (ya.devs ?? []).filter((x) => /^\\d{1,18}$/.test(x));", "const dv = (await db().query<{ id: string }>(`select r.id::text from leg_charge_refunds r where r.idem_key like $1`, [`dev-env-${llave}-c%`])).rows.map((x) => x.id);", true],
  [G, 'el envío no tiene que ser del negocio de quien llama', EC, "s.business_id = $2 and s.service = 'envio'", "s.service = 'envio'", true],
  [G, 'cancela con el interruptor apagado', EC, 'if (!e.en) return no(', 'if (false) return no(', true],
  [G, 'cancela con un repartidor en camino', EC, 'if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s)))', 'if (false)', true],
  [G, 'cancela lo ya recogido', EC, 'enPie.some((t) => !PASOS_CANCELABLES.has(t.s))', 'false', true],
  [G, 'la misma llave otra vez cancela y devuelve de nuevo', EC, "a.after->>'llave' = $3 order by", "a.after->>'llave' = $3 and false order by", true],
  [G, 'lo retenido se suelta sin el candado del tramo', EC, 'soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS })', '(await import("./repartidor-dinero")).sinRepartidorDetalle(id)', true],
  [G, 'la devolución no va a Stripe por la función de siempre', EC, 'const e = await RD.ejecutarDevolucionTramo(id).catch(() => "pending" as const);', 'const e = "pending" as const;', true],
  [G, 'la devolución por el pool y no por la transacción', EC, 'await RD.devolucionDelNegocio(c, quien,', 'await RD.devolucionDelNegocio(db() as never, quien,', true],
  [G, 'la acción del panel manda un monto', AC, 'cancelarEnvioConDevolucion(quien(a), String(numero ?? ""), String(llave), !!(await accesoPanel(id, "pay")))', 'cancelarEnvioConDevolucion(quien(a), String(numero ?? ""), String(llave), 1)', true],
  [G, 'la pantalla manda otra llave en cada toque', UI, 'envCancelar(id, n, canc.llave)', 'envCancelar(id, n, uuid())', true],
  [G2, 'envios-cancelar.ts escribe una devolución fuera de su función', EC, 'export function textoCancelado', 'async function _otra(c: { query: (q: string) => Promise<unknown> }) { await c.query("insert into leg_charge_refunds (charge_id) values (1)"); }\nexport function textoCancelado', true],
  [G, 'control: un comentario más', EC, 'const NUM_ENVIO = /^E-\\d{1,12}$/;', '// nota\nconst NUM_ENVIO = /^E-\\d{1,12}$/;', false],
  [G, 'control: un comentario más en repartidor-dinero.ts', RD, 'export type DevuelveNegocio', '// nota\nexport type DevuelveNegocio', false],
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
