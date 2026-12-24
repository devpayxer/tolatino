// Prueba al revés del guardián direccionDelPedido (22 dic: dónde vive cada quien, en un pedido).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([direccionDelPedido]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'direccionDelPedido';
const L = 'apps/web/lib/', LU = L + 'lugar-pedido.ts', PE = L + 'pedidos.ts', PI = L + 'pedir.ts';
const casos = [
  [G, LU, "interval '24 hours'", "interval '24 days'"],
  [G, LU, " and hr.reply_at > now() - interval '24 hours'", ''],
  [G, LU, " and ${o}.scheduled_at > now() - interval '48 hours'", ''],
  [G, LU, "(${SIN_PAGAR(o)}), false) or", "(${SIN_PAGAR(o)}), true) or"],
  [G, LU, "interval '30 days'", "interval '300 days'"],
  [G, LU, " and dp.status in ('needs_response', 'under_review')", ''],
  [G, LU, "VE_LA_NOTA = (o: string) => `(${NOTA(o, `${o}.status = 'confirmed'`)})`", "VE_LA_NOTA = (o: string) => `(${NOTA(o, `true`)})`"],
  [G, LU, "'confirmed' and ${o}.scheduled_at > now() - interval '48 hours'`)})`", "'confirmed'`)})`"],
  [G, L + 'apartados.ts', 'soloVer ? "false" : VE_AL_CLIENTE("o")', 'VE_AL_CLIENTE("o")'],
  [G, L + 'apartados.ts', 'nullif(case when ${VE} then concat_ws(', 'nullif(case when true then concat_ws('],
  [G, 'apps/web/app/panel/[id]/[[...r]]/page.tsx', 'apartadoPanel(d.id, ruta.det.slice(4), !!acc.soloVer)', 'apartadoPanel(d.id, ruta.det.slice(4))'],
  [G, L + 'repartidor-ofertas.ts', "calle_sin_numero(o.details->'to'->>'street') as calle, (o", "o.details->'to'->>'street' as calle, (o"],
  [G, L + 'repartidor-ofertas.ts', "calle_sin_numero(o.details->'to'->>'street') as calle, b.name", "o.details->'to'->>'street' as calle, b.name"],
  [G, PE, 'case when ${soloVer ? "false" : VE_LA_NOTA("o")} then o.customer_note end as customer_note', 'o.customer_note'],
  [G, PE, 'case when $2::boolean then instructions end as instructions', 'instructions'],
  [G, L + 'encargos-panel.ts', 'case when ${soloLectura() ? "false" : VE_LA_NOTA("o")} then o.customer_note end as nota', 'o.customer_note as nota'],
  [G, L + 'reservas.ts', 'case when ${NOTA} then o.customer_note end as nota,', 'o.customer_note as nota,'],
  [G, L + 'reservas.ts', '...(lee ? {} : { nota: null, occ: null, needs: [], otro: null })', '...(lee ? {} : { occ: null, needs: [], otro: null })'],
  [G, L + 'datos/exportar.ts', ' and ${VE_LA_NOTA("o")} then o.customer_note end as nota_del_cliente', ' then o.customer_note end as nota_del_cliente'],
  [G, L + 'encargos-panel.ts', "o.details->'to'->>'zip' as zip", "o.details->'to'->>'street' as zip"],
  [G, PE, 'const o = r.rows[0]', "await db().query(`select o.details->'to'->>'street' as calle from operations o`); const o = r.rows[0]"],
  [G, PI, '{ pickupNote: b.pickup_note ?? null }', '{ pickupNote: b.pickup_note ?? null, address: b.address }'],
  [G, L + 'mercado.ts', 'const nG = notaLinea(p.nota);', 'const nG = { ok: true as const, nota: String(p.nota ?? "") };'],
  [G, L + 'reservas.ts', 'const nx = notaLinea(f.note);', 'const nx = { ok: true as const, nota: String(f.note ?? "") };'],
  [G, L + 'evento-privado.ts', 'const nx = notaLinea(nota, 300); if (!nx.ok) return nx;', ''],
  [G, L + 'apartados.ts', 'const nx = notaLinea(nota); if (!nx.ok) return nx;', ''],
  [G, LU, "(${UN_DIA_MAS(o)}), false)`;\n/*", "(${UN_DIA_MAS(o)}), true)`;\n/*"],
  [G, LU, "'zip', ${o}.details->'to'->'zip',", "'street', ${o}.details->'to'->'street', 'zip', ${o}.details->'to'->'zip',"],
  [G, LU, "- 'to' - 'drop')", "- 'to')"],
  [G, PE, 'const VE = soloVer ? "false" : VE_AL_CLIENTE("o");', 'const VE = VE_AL_CLIENTE("o");'],
  [G, PE, '${DETALLES_PARA_NEGOCIO("o", VE)} as details', 'o.details'],
  [G, PE, 'case when ${VT} then u.phone end as phone', 'u.phone'],
  [G, 'apps/web/app/panel/[id]/[[...r]]/page.tsx', 'pedidoNegocio(d.id, ruta.det.slice(4), !!acc.soloVer)', 'pedidoNegocio(d.id, ruta.det.slice(4))'],
  ...['pedir', 'mercado', 'apartados', 'evento-privado', 'rentas', 'correo/recibos', 'citas', 'fiestas-reservas', 'noche-reservas', 'viajes', 'inscripciones'].map((f) => [G, `${L}${f}.ts`, 'b.works_from_home and not ${VE_LA_CASA("o")} then null', "b.works_from_home and o.status not in ('confirmed', 'done') then null"]),
  [G, `${L}mayoreo.ts`, '(not $4::boolean and ${VE_AL_CLIENTE("o")})', '${VE_AL_CLIENTE("o")}'],
  [G, `${L}mayoreo.ts`, '${DETALLES_PARA_NEGOCIO("o", VE_LA_ENTREGA)} as det', 'o.details as det'],
  [G, `${L}mayoreo.ts`, 'case when $3::boolean then calle end as calle', 'calle'],
  [G, `${L}mayoreo.ts`, 'case when $4::boolean then telefono end', 'case when $3::boolean then telefono end'],
  [G, `${L}mayoreo.ts`, '${VE_LA_ENTREGA} as "veTel"', 'true as "veTel"'],
  [G, `${L}mayoreo.ts`, 'giro: k?.giro ?? null, dir', 'giro: k?.giro ?? null, telefono: k?.telefono ?? null, dir'],
  [G, `${L}mayoreo.ts`, 'b.works_from_home and not ${VE_LA_CASA("o")} then null', "b.works_from_home and o.status not in ('confirmed', 'done') then null"],
  [G, PI, 'const nCli = notaLinea(p.nota);', 'const nCli = { ok: true as const, nota: String(p.nota ?? "") };'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
