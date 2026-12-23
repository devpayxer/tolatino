// E-4 · Familia «piezas» (Repuestos y autopartes 37 y Yonke / deshuesadero 38 (se llama como el Catálogo vivo)): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → un servicio visible de cada
// especialidad (el alta lo deja sin precio) → «Preguntar por una pieza» → solicitud Z-… → la ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4):
// RockAuto/AutoZone (buscar por vehículo, disponibilidad y precio) y Car-Part.com (yonkes que contestan si tienen la pieza). Ayudante y aislamiento:
// pruebas/lib/auto-familia.cjs (ciudad rdg, su dueño y su cliente; el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
const { ok, sql } = H;
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    const t = await H.crearTaller(br, { nombre: 'Piezas Fam ' + Date.now().toString().slice(-5), subs: [H.nombreSub('NEG-AUTO-37'), H.nombreSub('NEG-AUTO-38')], ciudad: 'rdg' }); fin.negocios.push(t.id); fin.duenos.push(t.uid);
    const c = await H.nuevoCliente(br, 'rdg'); fin.clientes.push(c.uid);
    const nums = [];
    for (const [sub, pieza] of [['NEG-AUTO-37', 'Alternador'], ['NEG-AUTO-38', 'Motor usado']]) {
      const S = H.serviciosDe(t.id, sub); ok(S.length > 0, `${sub}: ${S.length} servicios del alta`);
      const svc = S.find((x) => x.k === 'cotiza') || S[0];
      ok((await H.ponerPrecio(t.p, t.id, svc.id, 5000)).ok === true, `${svc.name}: el dueño pone un servicio visible de la especialidad`);
      await H.fichaBoton(c.p, t.id, svc.id, /Preguntar por una pieza/); ok(true, `${svc.name}: la hoja ofrece «Preguntar por una pieza»`);
      const num = await H.preguntarPieza(c.p, t.id, svc.id, { pieza }); ok(/^[A-Z]-\d+$/.test(num), `${sub}: solicitud ${num}`);
      ok(sql(`select count(*) from request_targets rt join service_requests r on r.id = rt.request_id where r.number = '${num}' and rt.business_id = '${t.id}' and r.user_id = '${c.uid}'`) === '1', `${num}: es de este cliente y llegó a este taller`);
      await t.p.goto(H.B + `/panel/${t.id}/hoy?det=sol:${num}`, H.GO); await t.p.getByText('#' + num).first().waitFor({ timeout: 120000 }); ok(true, `${num}: el dueño la ve en su panel`);
      nums.push([num, pieza]);
    }
    await c.p.goto(H.B + '/cuenta/cotizaciones', H.GO);
    for (const [num, pieza] of nums) { await c.p.getByText(pieza, { exact: false }).first().waitFor({ timeout: 120000 }); ok(true, `Mi cuenta › Cotizaciones muestra ${pieza} (${num})`); }
    console.log('  ✓ auto-fam-piezas: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
