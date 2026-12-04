// Prueba al revés del bloque 9w-7 (4 dic; plan repartidor-envios-mandao.md §8 9w-7): la app del Repartidor (turno, oferta, viaje, «Entregado»).
// Solo textos (sin base): el guardián ofertaDiceCuantoPaga caza SU defecto sembrado ([guardián] en la salida) y un control que no debe caer; cada archivo se
// restaura siempre y los guardianes quedan limpios. Los casos de la pantalla de punta a punta (oferta vencida, ya la tomó otro, sin conexión, soltar, código
// malo…) están en pruebas/e2e/dlv9w7.cjs.
// Uso: node pruebas/alreves/alreves9w7.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const T = 'apps/web/app/repartidor/turno-bloques.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx';
const KP = '{ k: E2("PAGAS", "YOU EARN"), v: o.pago, bg: "var(--tl-ink)", fg: "var(--tl-white)" }, ';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['ofertaDiceCuantoPaga', 'la oferta sin el pago', T, KP, '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin las millas', T, '{ k: E2("MILLAS", "MILES"), v: o.millas }', '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin la zona', T, '{ k: E2("ZONA", "AREA"), v: o.zona }, ', '', true],
  ['ofertaDiceCuantoPaga', 'el pago se muestra después de «Aceptar»', T, KP, '', true, 'onClick: a.pedirRechazo }] });\n', `onClick: a.pedirRechazo }] });\n    B.push({ type: "kpis", items: [${KP.replace(/, $/, '')}] });\n`],
  ['ofertaDiceCuantoPaga', 'la pantalla calcula el pago del viaje', T, 'o.pago.cents != null ? money(o.pago.cents) :', 'o.pago.cents != null ? money(Math.round(o.pago.cents * 0.8)) :', true],
  ['ofertaDiceCuantoPaga', 'el pedido del negocio sin lo acordado', T, 'const acordado = pagoNeg[o.negocio.nombre];', 'const acordado = undefined as number | undefined;', true],
  ['ofertaDiceCuantoPaga', 'el pedido del negocio sin millas', T, ' millas: mi(o.mi),', '', true],
  ['ofertaDiceCuantoPaga', 'otra pantalla acepta el viaje por su cuenta', RP, '  const rechazarOferta = (o: OfertaVista)', '  const aceptarRapido = (id: string) => void repTramoAceptar(id);\n  const rechazarOferta = (o: OfertaVista)', true],
  ['ofertaDiceCuantoPaga', 'un botón «Aceptar» propio fuera del pintor', RP, '  const hayFuentes = turno.fuentes.length > 0;', '  const hayFuentes = turno.fuentes.length > 0;\n  const extraAcep = { l: E2("Aceptar", "Accept"), v: "primary" };', true],
  ['ofertaDiceCuantoPaga', 'las ofertas ya no pasan por el pintor', RP, '...bloquesOferta({ E2, o,', '...ofertaPropia({ E2, o,', true],
  ['ofertaDiceCuantoPaga', 'control: la zona con otro separador', T, '`${o.recogida ?? "—"} → ${o.entrega ?? "—"}`', '`${o.recogida ?? "—"} › ${o.entrega ?? "—"}`', false],
  ['ofertaDiceCuantoPaga', 'control: otro título de la oferta', T, 'E2("Nuevo pedido", "New order")', 'E2("Pedido nuevo", "New order")', false],
  ['ofertaDiceCuantoPaga', 'control: un comentario que nombra la llamada', RP, '  const rechazarOferta = (o: OfertaVista)', '  // repTramoAceptar( solo desde aceptarOferta\n  const rechazarOferta = (o: OfertaVista)', false],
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
