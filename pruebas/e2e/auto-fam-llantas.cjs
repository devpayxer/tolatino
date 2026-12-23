// E-4 · Familia «llantas» (Llantas y rines 13 y Reparación de rines 14): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio de los servicios →
// (a) llantas «según la medida» (13): el botón «Preguntar precio» lleva a la medida, cuántas y nuevas/usadas → solicitud Z-… que ve el dueño y el cliente en
// Mi cuenta; (b) montaje y balanceo (13) se reserva; (c) reparación de rines (14) se reserva con fotos obligatorias. Comparación (regla 4): Discount Tire
// (la medida del vehículo y precio por llanta instalada) y Tire Rack/Les Schwab (cita para el montaje). Ayudante y aislamiento: pruebas/lib/auto-familia.cjs
// (ciudad wbr, su dueño y su cliente; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const { t, c, svc } = await H.tallerConServicio(br, fin, { nombre: 'Llantas Fam', subs: ['Llantas y rines', 'Reparación de rines'], ciudad: 'wbr', sub: 'NEG-AUTO-13', k: ['goma'], cents: 12000, boton: /^Preguntar precio$/ });
    ok(sql(`select (svc_attrs->>'pm') from items where id = ${svc.id}`) === 'true', 'el servicio de llantas nuevas va «según la medida» (pm)');
    const num = await H.preguntarPieza(c.p, t.id, svc.id, { llanta: true, nota: 'Cuatro llantas' }); ok(/^[A-Z]-\d+$/.test(num), `solicitud ${num}`);
    ok(sql(`select count(*) from request_targets rt join service_requests r on r.id = rt.request_id where r.number = '${num}' and rt.business_id = '${t.id}' and r.user_id = '${c.uid}'`) === '1', `${num}: es de este cliente y llegó a este taller`);
    await H.verSolicitud(t.p, c.p, t.id, num); ok(true, `${num}: el dueño la ve en su panel y el cliente en Mi cuenta › Cotizaciones`);
    // Reservar: montaje y balanceo (13, sin «según la medida») y reparación de rines (14) con fotos obligatorias.
    const S13 = H.serviciosDe(t.id, 'NEG-AUTO-13').filter((x) => x.id !== svc.id && x.k === 'goma'), S14 = H.serviciosDe(t.id, 'NEG-AUTO-14');
    ok(S13.length > 0 && S14.length > 0, `servicios para reservar: ${S13.length} de llantas, ${S14.length} de rines`);
    const citas = [];
    for (const [s, fotos] of [[S13[0], false], [S14.find((x) => x.k === 'desde') || S14[0], true]]) {
      ok((await H.ponerPrecio(t.p, t.id, s.id, 8000)).ok === true, `${s.name}: el dueño le pone precio`);
      await H.fichaBoton(c.p, t.id, s.id, /^Reservar$/); ok(true, `${s.name}: la hoja ofrece «Reservar»`);
      const C = await H.reservar(c.p, t.id, s.id, { fotos }); ok(/^C-\d+$/.test(C), `${s.name}: cita ${C}`);
      if (fotos) ok(sql(`select (jsonb_array_length(coalesce(details->'fotos', '[]'::jsonb)) > 0 or exists (select 1 from media m where m.owner_id::text = '${C}' or m.uploaded_by = '${c.uid}'))::text from operations where number = '${C}'`) === 'true', `${C}: las fotos obligatorias quedan con la cita`);
      await t.p.goto(H.B + `/panel/${t.id}/hoy?det=cita:${C}`, H.GO); await t.p.getByText(s.name, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `${C}: el dueño la ve en su panel`);
      citas.push(s);
    }
    await c.p.goto(H.B + '/cuenta/citas', H.GO);
    for (const s of citas) { await c.p.getByText(s.name, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `Mi cuenta › Citas muestra ${s.name}`); }
    console.log('  ✓ auto-fam-llantas: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
