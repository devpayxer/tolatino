// E-4 · Familia «flota» (Mantenimiento de flotas 30 y Traslado de vehículos 39): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio del servicio (el alta lo deja sin precio) → el botón de la
// familia en la ficha → «Pedir a hasta 3» con cuántos vehículos, tipos y cada cuánto → solicitud → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): Fleetio/Samsara (plan de mantenimiento por flota) y Mavis (cotización de servicio por unidades). Ayudante y aislamiento:
// pruebas/lib/auto-familia.cjs (ciudad wbr, su dueño y su cliente; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql, B, GO } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const { t, c, svc } = await H.tallerConServicio(br, fin, { nombre: 'Flota Fam', subs: ['Mantenimiento de flotas', 'Traslado de vehículos'], ciudad: 'wbr', sub: 'NEG-AUTO-30', k: ['cotiza'], cents: 9000, boton: /^Pedir a hasta 3$|^Cotizar$/ });
    const num = await H.presupuestar(c.p, t.id, svc.id, { nota: 'Doce camionetas de reparto', flota: true }); ok(/^[A-Z]-\d+$/.test(num), `solicitud ${num}`);
    ok(sql(`select count(*) from service_requests where number = '${num}' and user_id = '${c.uid}'`) === '1', `${num}: es de este cliente`);
    ok(/12/.test(sql(`select form::text from service_requests where number = '${num}'`)), `${num}: la flota (12 vehículos) queda en la solicitud`);
    ok(sql(`select count(*) from request_targets rt join service_requests r on r.id = rt.request_id where r.number = '${num}' and rt.business_id = '${t.id}'`) === '1', `${num}: llegó a este taller`);
    await H.verSolicitud(t.p, c.p, t.id, num, svc.name); ok(true, `${num}: el dueño la ve en su panel y el cliente en Mi cuenta › Cotizaciones`);
    // 22 dic · El estado de una flota lleva su propio texto, no el de «al ver el vehículo».
    await c.p.goto(`${B}/pre/${num}`, { waitUntil: 'networkidle' }); const tf = await c.p.innerText('body');
    ok(/contaste de tu flota/.test(tf) && !/al ver el vehículo/.test(tf), `${num}: el estado habla de la flota`);
    // Traslado de vehículos (39): el mismo taller, su servicio con precio y su botón; el cliente pide a hasta 3 con lo que la pantalla de traslado pide.
    const S39 = H.serviciosDe(t.id, 'NEG-AUTO-39'), s39 = S39.find((x) => x.k === 'cotiza') || S39[0]; ok(!!s39, `NEG-AUTO-39: servicio ${s39 && s39.name}`);
    ok((await H.ponerPrecio(t.p, t.id, s39.id, 9000)).ok === true, `${s39.name}: el dueño le pone precio`);
    await H.fichaBoton(c.p, t.id, s39.id, /^Pedir a hasta 3$|^Cotizar$/); ok(true, `${s39.name}: la hoja ofrece el botón de cotizar`);
    const n39 = await H.presupuestar(c.p, t.id, s39.id, { nota: 'Traslado de una camioneta al taller', traslado: { origen: c.dir, destino: c.dir2 } }); ok(/^[A-Z]-\d+$/.test(n39), `traslado: solicitud ${n39}`);
    await H.verSolicitud(t.p, c.p, t.id, n39, s39.name); ok(true, `${n39}: el dueño la ve en su panel y el cliente en Mi cuenta`);
    console.log('  ✓ auto-fam-flota: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
