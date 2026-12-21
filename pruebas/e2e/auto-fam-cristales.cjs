// E-4 · Familia «cristales» (Cristales y parabrisas, 19): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio del servicio (el alta lo deja sin precio) → el botón de la
// familia en la ficha → «Cotizar» → pre-estimado con «¿Va por seguro?» y fotos → solicitud → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): Safelite (cotizar el parabrisas con el seguro y el vehículo) y Glass.com (precio por fotos). Ayudante y aislamiento:
// pruebas/lib/auto-familia.cjs (ciudad alw, su dueño y su cliente; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql, B, GO } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const { t, c, svc } = await H.tallerConServicio(br, fin, { nombre: 'Cristales Fam', subs: ['Cristales y parabrisas'], ciudad: 'alw', sub: 'NEG-AUTO-19', k: ['desde', 'cotiza'], cents: 9000, boton: /^Cotizar$/ });
    const num = await H.preEstimar(c.p, t.id, svc.id, { nota: 'Piedra en el parabrisas', fotos: true, seguro: true }); ok(/^[A-Z]-\d+$/.test(num), `solicitud ${num}`);
    ok(sql(`select count(*) from service_requests where number = '${num}' and user_id = '${c.uid}'`) === '1', `${num}: es de este cliente`);
    ok(sql(`select (form->>'seguro') from service_requests where number = '${num}'`) === 'true', `${num}: «¿Va por seguro?» queda en la solicitud`);
    ok(sql(`select count(*) from request_targets rt join service_requests r on r.id = rt.request_id where r.number = '${num}' and rt.business_id = '${t.id}'`) === '1', `${num}: llegó a este taller`);
    await H.verSolicitud(t.p, c.p, t.id, num, svc.name); ok(true, `${num}: el dueño la ve en su panel y el cliente en Mi cuenta › Cotizaciones`);
    console.log('  ✓ auto-fam-cristales: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
