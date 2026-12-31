// 22 dic (CA-7a, porción H; P: `porNegocio` para las que no usan oficios) · La «foto» de una categoría como la ven los clientes y los negocios: TODO lo que devuelve el servidor real para
// cada uno de sus negocios. La usan pruebas/e2e/hogar-sin-cambios.cjs (antes y después de cargar el catálogo, apagado y encendido) y, con `ref`, quien quiera
// comparar con el código de otro commit. Se lee con el cliente que se le pasa (una transacción que se deshace): now() es el mismo en las dos fotos.
const { cargarApp } = require('./ts-servidor.cjs');

function lectores(cliente, o = {}) {
  const q = (t, p) => cliente.query(t, p), B = { db: () => ({ query: q }), tx: (f) => f(cliente), qAcceso: (_c, t, p) => q(t, p) }, st = { 'apps/web/lib/db.ts': B };
  const L = (n) => cargarApp(`apps/web/lib/${n}.ts`, st, o);
  return { q, L, OP: L('oficios-publico'), OF: L('oficios'), CAT: L('categoria'), VI: L('categoria-vista'), BU: L('buscar'), BP: L('buscar-platos'), AC: L('onb/alta-catalogo'), CS: L('catalogo-sub'), VP: L('visible-publico') };
}
const plano = (x) => JSON.parse(JSON.stringify(x, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)) ?? 'null');

/* Lo que ve un cliente en la ficha y el dueño en su panel, según el motor de la categoría. Este es el de oficios (Hogar). */
async function deOficios(X, id, cat) {
  const ficha = plano(await X.OP.oficiosPublico(id, null));
  const cuenta = (await X.q(`select ${X.VP.SERVICIOS_CONTADOS('b')} as n, perfil_fuerza(b.id) as f from businesses b where b.id = $1`, [id])).rows[0];
  return { ficha, panel: { ...plano(await X.OF.oficiosPanel(id, cat)), cuenta: cuenta.n, fuerza: cuenta.f } };
}

// 27 dic · semilla: solo los negocios de ejemplo. Los que otra prueba da de alta (alta-respuestas) tienen especialidad y al encender su reserva pide lo suyo: es lo esperado.
async function foto(X, cat, buscar, porNegocio = deOficios, semilla = false) {
  const N = (await X.q(`select id, city_id from businesses where category_id = $1 and (is_demo or not $2::boolean) order by id`, [cat, semilla])).rows, ciudad = N[0].city_id;
  const c = (await X.q(`select st_y(center::geometry) as lat, st_x(center::geometry) as lng from cities where id = $1`, [ciudad])).rows[0];
  const punto = { ciudad, lat: Number(c.lat), lng: Number(c.lng), rad: 60 }, out = { ficha: {}, panel: {}, servicios: {}, ask: {}, lista: {}, vista: {}, buscar: {}, alta: null };
  for (const { id } of N) {
    const v = await porNegocio(X, id, cat);
    out.ficha[id] = v.ficha; out.panel[id] = v.panel;
    // Lo que no cambia ni al encender: sus servicios con su precio, sus citas y sus reglas, y lo que se pregunta al reservar cada uno.
    out.servicios[id] = plano((await X.q(`select (select jsonb_agg(to_jsonb(i) - 'updated_at' order by i.id) from items i where i.business_id = $1) as items,
        (select to_jsonb(p) from booking_policies p where p.business_id = $1) as reglas, (select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'todo', to_jsonb(o) - 'updated_at') order by o.id) from operations o where o.business_id = $1) as citas,
        (select jsonb_agg(to_jsonb(e) order by e.id) from estimates e join operations o on o.id = e.operation_id where o.business_id = $1) as cotizaciones`, [id])).rows[0]);
    for (const i of out.servicios[id].items ?? []) if (i.module === 'svc' && !i.removed_at) out.ask[i.id] = plano(await X.CS.askServicio(id, String(i.id)));
  }
  for (const orden of ['rel', 'near']) { out.lista[orden] = []; for (let pagina = 0; pagina < 5; pagina++) { const r = plano(await X.CAT.resultados({ punto, cat, sub: null, filtros: [], orden, pagina })); out.lista[orden].push(r); if (pagina + 1 >= r.paginas) break; } }
  for (const lang of ['es', 'en']) {
    const c = await X.VI.contextoVista(cat, lang, await X.CAT.filtros(cat, lang)), cfg = X.VI.CFGS[cat];
    // Las pestañas de arriba y los filtros tal como los arma la página: cada opción con su rótulo y su ícono.
    out.vista[lang] = { ctx: plano(c), subs: plano(await X.VI.contarSubs(punto, cat, null, [])), pestanas: plano(cfg.pestanas(c)), grupos: Object.fromEntries(cfg.grupos(c).map((g) => [g.id, plano(g)])), nGrupos: cfg.grupos(c).length };
  }
  for (const t of buscar) {
    const E = await X.BU.entender(t), n = await X.BU.negocios(E, { punto, limite: 50 }), p = await X.BP.platos(E, { punto });
    out.buscar[t] = plano({ negocios: n, platos: p, porque: await X.BP.porQue(E, { punto, ids: n.items.map((x) => x.id) }) });
  }
  out.alta = plano(await X.AC.datosAltaCat(cat));
  return { n: N.length, punto, out };
}
/* Los caminos (a.b.c) que cambian entre dos fotos. */
function difiere(a, b, en = '', L = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return L;
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) difiere(a[k], b[k], en ? `${en}.${k}` : k, L); return L; }
  L.push(en); return L;
}
module.exports = { lectores, foto, difiere, plano };
