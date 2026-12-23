// E-4 · Familia «cotiza» (Hojalatería 16 y vinilos 21 o tapicería 25, fotos obligatorias): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio del servicio (el alta lo deja sin precio) → el botón de la
// familia en la ficha → «Pedir a hasta 3» y pre-estimado con fotos obligatorias → solicitud → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): RepairPal/Openbay (cotizar un choque con fotos a varios talleres) y Thumbtack (presupuestos comparados). Ayudante y aislamiento:
// pruebas/lib/auto-familia.cjs (ciudad scr, su dueño y su cliente; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql, B, GO } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const { t, c, svc } = await H.tallerConServicio(br, fin, { nombre: 'Cotiza Fam', subs: ['Hojalatería y choques', 'Tapicería automotriz'], ciudad: 'scr', sub: 'NEG-AUTO-16', k: ['cotiza'], cents: 9000, boton: /^Pedir a hasta 3$|^Cotizar$/ });
    const num = await H.presupuestar(c.p, t.id, svc.id, { nota: 'Golpe en la puerta', fotos: true, seguro: true }); ok(/^[A-Z]-\d+$/.test(num), `solicitud ${num}`);
    ok(sql(`select count(*) from service_requests where number = '${num}' and user_id = '${c.uid}'`) === '1', `${num}: es de este cliente`);
    ok(sql(`select count(*) from request_targets rt join service_requests r on r.id = rt.request_id where r.number = '${num}' and rt.business_id = '${t.id}'`) === '1', `${num}: llegó a este taller`);
    await H.verSolicitud(t.p, c.p, t.id, num, svc.name); ok(true, `${num}: el dueño la ve en su panel y el cliente en Mi cuenta › Cotizaciones`);
    console.log('  ✓ auto-fam-cotiza: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
