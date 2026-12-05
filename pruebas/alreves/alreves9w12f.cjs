// Prueba al revés del encargo 9w-12f (5 dic): lo acordado que Ganancias le enseña al repartidor FIJO (fijoAcordadoAlMomento) y, de la revisión de Opus,
// «Llamar» del link solo donde el servidor lo deja (linkLlamaSoloDondeVale). Solo textos (sin base): cada caso siembra el defecto de
// fijoAcordadoAlMomento y el guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// El caso con dinero (lo acordado al momento de cada entrega: cambiar lo acordado después no reescribe lo entregado antes) está de punta a punta en
// pruebas/e2e/dlv9w12f.cjs. Uso: node pruebas/alreves/alreves9w12f.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const GA = 'apps/web/lib/repartidor-ganancias.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts';
const EL = 'apps/web/app/envio/[token]/EnvioLink.tsx', PG = 'apps/web/app/envio/[token]/page.tsx', LL = 'apps/web/lib/llamada.ts';
const G1 = 'fijoAcordadoAlMomento', G2 = 'linkLlamaSoloDondeVale';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  [G1, 'el pedido toma lo aceptado hasta hoy, no hasta su entrega', GA, 'x.accepted_at is not null and x.accepted_at <= o.done_at', 'x.accepted_at is not null', true],
  [G1, 'el pedido toma lo vigente hoy (sin mirar cuándo terminó)', GA, 'and (x.ended_at is null or x.ended_at > o.done_at)', 'and x.ended_at is null', true],
  [G1, 'el tramo toma lo aceptado hasta hoy', GA, 'x.accepted_at is not null and x.accepted_at <= coalesce(l.returned_at, l.delivered_at)', 'x.accepted_at is not null', true],
  [G1, 'el tramo toma lo vigente hoy', GA, 'and (x.ended_at is null or x.ended_at > coalesce(l.returned_at, l.delivered_at))', 'and x.ended_at is null', true],
  [G1, 'lo acordado de otro repartidor', GA, 'where x.driver_id = d.id and x.accepted_at is not null and x.accepted_at <= o.done_at', 'where x.business_id = d.business_id and x.accepted_at is not null and x.accepted_at <= o.done_at', true],
  [G1, 'las entregas sin acuerdo valen cero en silencio (pedidos)', GA, '(count(*) filter (where k.pay_per_delivery_cents is null))::int as sin\n         from operations', '0::int as sin\n         from operations', true],
  [G1, 'conAcuerdo sale de otra cosa', GA, 'conAcuerdo: fuentes.rows.some((f) => f.pago != null)', 'conAcuerdo: true', true],
  [G1, 'el viaje ya no trae su reclamo', GA, "g.kind = 'clawback'", "g.kind = 'tip'", true],
  [G1, 'la pantalla multiplica entregas por el pago', CB, 'v: money(f.acordadoHoy)', 'v: money(f.hoy * n.acordadoCents)', true],
  [G1, 'la pantalla ya no enseña lo acordado del servidor', CB, 'v: money(f.acordadoSemana)', 'v: money(f.propinasSemana)', true],
  [G1, 'la pantalla lo dice como un pago hecho', CB, 'según lo que aceptaste, no un pago hecho.', 'según lo que aceptaste, un pago.', true],
  [G1, 'la pantalla lo dice como un pago hecho (EN)', CB, 'not a payment made', 'a payment', true],
  // Revisión de Opus · «Llamar» del link solo donde el servidor lo deja (el de «Compartir» no llama).
  [G2, 'la pantalla vuelve a dibujar «Llamar» en todo link con repartidor (también «Compartir»)', EL, '{llamarEn.includes(tramo.id) ? <button', '{v.tramos.length ? <button', true],
  [G2, 'un segundo «Llamar» fuera de la lista del servidor', EL, '{!esperando && e !== "cancelled" ? <OrderTracker', '<button type="button" aria-label={E2("Llamar", "Call")} onClick={() => start(async () => { await lkLlamar(token, tramo.id); })} />{!esperando && e !== "cancelled" ? <OrderTracker', true],
  [G2, 'la página inventa la lista (todos los tramos)', PG, 'const llamarEn = r?.ok && disp ? await tramosParaLlamarDesdeLink(token, disp) : [];', 'const llamarEn = r?.ok ? r.envio.tramos.map((t) => t.id) : [];', true],
  [G2, 'el link de «Compartir» entra en la lista', LL, "x.expires_at > now() and x.role in ('counterpart', 'origin')", "x.expires_at > now() and x.role in ('counterpart', 'origin', 'follow')", true],
  [G2, 'la lista no mira que su parte esté en ese tramo', LL, '\n        and x.party_id in (l.pickup_party_id, l.dropoff_party_id)', '', true],
  [G2, 'la lista no mira el interruptor de la ciudad', LL, "and flag_en_ciudad('reparto.llamada_oculta', l.city_id) and llamada_bajo_tope() and llamada_par_valido(l.id, x.role, 'driver')`", "and llamada_bajo_tope() and llamada_par_valido(l.id, x.role, 'driver')`", true],
  [G2, 'la lista sin proveedor de voz', LL, '  if (!V.proveedorVoz() || !V.numeroVoz()) return [];\n  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16) return [];', '  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16) return [];', true],
  // Controles: no deben caer.
  [G2, 'control: otro orden de la lista', LL, 'array_agg(l.id::text order by l.seq) as ids', 'array_agg(l.id::text order by l.seq, l.id) as ids', false],
  [G1, 'control: otro rótulo', CB, 'E2("ACORDADO HOY", "AGREED TODAY")', 'E2("ACORDADO DE HOY", "AGREED FOR TODAY")', false],
  [G1, 'control: otro orden de desempate', GA, 'order by x.accepted_at desc, x.id desc limit 1) k on true\n        where d.user_id = $1::uuid and d.kind = \'fixed\' and o.kind', 'order by x.id desc, x.accepted_at desc limit 1) k on true\n        where d.user_id = $1::uuid and d.kind = \'fixed\' and o.kind', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
