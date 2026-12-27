// 23 dic (alta, IV) · Lo que el dueño contesta al dar de alta su negocio llega a la base, a su página, a su panel y a la cola del equipo, en las 17 categorías.
//   Por cada una: alta por la pantalla real (teléfono) → nada viene contestado ni marcado → contesta → publica → su fila de herramienta dice lo mismo → su página lo dice →
//   su panel abre con lo mismo. Lo que no contestó no sale. Una licencia nace «por verificar», con su caso en la cola, y su página no la da por buena ni dice que no tiene.
// Uso: node pruebas/e2e/alta-respuestas.cjs [CAT,CAT…]   (sin nada: las 17). Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const C1 = '[data-screen-label^="ONB-NEG-C1"]', D1 = '[data-screen-label^="ONB-NEG-D1"]', E1 = '[data-screen-label^="ONB-NEG-E1"]';
/* cat y sub: como se tocan · r: pregunta → respuesta (texto de la opción, lista de textos, número o sí/no) · vende: qué marca y con qué precio
   · db: [consulta con $N = su id, lo que devuelve] · pagina / no: lo que su página dice y lo que no puede decir. */
const CASOS = {
  AUTO: { cat: 'Servicios de Auto', sub: 'Cambio de aceite', r: { work: 'Tengo taller', bays: 3 }, db: [['select bays from trade_settings where business_id = $N', '3']] },
  BELL: { cat: 'Belleza y Salud', sub: 'Barbería', r: { team: 'Trabajo solo', walk: 'Solo con cita' }, vende: { 'Corte': 25 },
    db: [[`select filter_values @> '{cita}' and not filter_values @> '{walkin}' from businesses where id = $N`, 't'], [`select count(*) from items where business_id = $N and sell and price_cents = 2500 and svc_kind = 'fijo'`, '1']] },
  FOOD: { cat: 'Comida y Bebidas', sub: 'Comida casera', r: { how: ['Para llevar · recoger', 'Delivery propio'], fee: '$3', efe: true },
    db: [['select pickup, delivery, fee_cents, pay_cash_delivery from delivery_settings where business_id = $N', 't|t|300|t']] },
  HOGAR: { cat: 'Servicios del Hogar', sub: 'Plomería', r: { zone: '20 mi', h24: true }, db: [['select service_radius_mi from businesses where id = $N', '20'], ['select h24 from trade_settings where business_id = $N', 't']] },
  NOCHE: { cat: 'Vida Nocturna', sub: 'Bar', r: { cover: 10, edad: '18+', lista: true, mesas: true }, vende: {}, agrega: ['Paquete de cumpleaños', 150],
    db: [['select cover_cents, min_age, list_on, list_until_min from noche_settings where business_id = $N', '1000|18|t|660'], [`select 'rsv' = any(modules_on) from businesses where id = $N`, 't'], [`select svc_kind is null, price_cents, sell from items where business_id = $N and name->>'es' = 'Paquete de cumpleaños'`, 't|15000|f'], // lo agregado a mano no es la entrada
      [`select svc_kind, price_cents, sell from items where business_id = $N and name->>'es' = 'Entrada general'`, 'cover|1000|t']], pagina: [/18\+/, /\$10/], no: [/EDAD\s+21\+/, /Sin publicar/, /Brugal|Hookah/] },
  MERC: { cat: 'Mercados y Bodegas', sub: 'Supermercado latino', r: { how: ['Para recoger: lo preparo y lo recogen', 'Entrega a domicilio'], fee: '$4', efe: true, min: 20, ebt: true, lb: true }, vende: { 'Plátanos verdes (3)': 2 },
    db: [['select pickup, delivery, fee_cents, min_order_cents, pay_cash_delivery from delivery_settings where business_id = $N', 't|t|400|2000|t'], ['select ebt, weighs_front from retail_settings where business_id = $N', 't|t'], [`select unit, shop_kind, sell from items where business_id = $N`, 'u|unid|t']], no: [/\$3\.99/, /\$4 · mín/],
    // 25 dic · El envío de un mercado se paga con tarjeta (MER-0b): y pide su punto en el mapa: recién dado de alta no sale en su página; con la tarjeta encendida y el punto sale con el precio y el mínimo que contestó.
    luego: [`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($N, 'acct_sim_' || $N, 'enabled', true, true, true); update delivery_settings set pay_card = true where business_id = $N; update businesses set geo = coalesce(geo, st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography) where id = $N`, /\$4 · mín\. \$20/] },
  FIESTA: { cat: 'Fiestas y Celebraciones', sub: 'Renta de mesas y sillas', r: { kind: 'Rento artículos', dep: 100, zone: '30 mi', mont: true }, vende: { 'Mantelería · por mesa': 8 },
    db: [['select deposit_cents from fiesta_settings where business_id = $N', '10000'], ['select service_radius_mi from businesses where id = $N', '30'],
      ['select price_cents, sell from items where business_id = $N', '800|f']] }, // por mesa: sin saber cuántas, cobraría una sola
  SALUD: { cat: 'Doctores y Medicina', sub: 'Medicina general', r: { ins: ['Highmark'], cash: 85, tele: true }, vende: {},
    db: [['select insurers, cash_cents, tele from health_settings where business_id = $N', '{highmark}|8500|t']], pagina: [/Highmark/i, /\$85/] },
  PRO: { cat: 'Servicios Profesionales', sub: 'Notario público', r: { lic: ['Notario público'] },
    db: [[`select status, source from licenses where business_id = $N`, 'review|publica'], [`select count(*) from queue_items where business_id = $N and queue = 'lic' and status = 'open'`, '1']], pagina: [/en revisión|por verificar/i], no: [/Licencia verificada/i] },
  TIENDA: { cat: 'Tiendas', sub: 'Ropa de mujer', r: { hold: true, env: true, efee: 6, dev: '30 días' }, vende: { 'Vestido de fiesta': 65, 'Vestido de quinceañera': 289 },
    db: [['select ship, ship_fee_cents from delivery_settings where business_id = $N', 't|600'], ['select returns_days, layaway from retail_settings where business_id = $N', '30|f'], [`select 'pedidos' = any(modules_on) from businesses where id = $N`, 't'],
      [`select string_agg(price_cents || ':' || price_from || ':' || sell, ',' order by price_cents) from items where business_id = $N`, '6500:false:true,28900:true:false']], // «desde» no se vende a precio cerrado
    abre: '¿Aceptan cambios y devoluciones?', pagina: [/30 días/] },
  TRANS: { cat: 'Transporte', sub: 'Traslado al aeropuerto', r: { kind: 'Viajes privados', h24: true, silla: true }, db: [['select child_seat from trans_settings where business_id = $N', 't'], [`select filter_values @> '{24h}' from businesses where id = $N`, 't']] },
  EDU: { cat: 'Cursos y Educación', sub: 'Clases de inglés', r: { how: ['En el salón', 'En línea'] }, db: [['select how_presencial, how_linea, how_hibrido from insc_settings where business_id = $N', 't|t|f']], pagina: [/en línea/i] },
  NINOS: { cat: 'Niños', sub: 'Guardería', r: { lic: 'Sí, de Pennsylvania (DHS)', ages: ['0 a 2 años', '6 a 12 años'], ccis: true, com: true }, vende: {},
    db: [['select age_min, age_max, ccis, meals, license_pending from insc_settings where business_id = $N', '0|12|t|t|f'], [`select kind, status, source from licenses where business_id = $N`, 'pa_dhs_childcare|review|publica'],
      [`select count(*) from queue_items where business_id = $N and queue = 'lic' and status = 'open'`, '1'], [`select 'Licencia del estado' = any(amenities) from businesses where id = $N`, 'f']],
    pagina: [/Licencia por verificar/], no: [/No tiene licencia/, /Licencia del estado de PA|LICENCIA\s+Sí/, /Todas las edades/] },
  DEPORTE: { cat: 'Vida Activa y Deporte', sub: 'Gimnasio', r: { con: 'Contrato de 12 meses', salir: 50, mes: 35, day: 10, g1: true, guard: true }, vende: {},
    db: [['select contract_m, cancel_fee_cents, childcare from insc_settings where business_id = $N', '12|5000|t'], [`select price_cents, sell, svc_attrs->>'g1' from items where business_id = $N and svc_kind = 'mes'`, '3500|f|true']], // la membresía mensual espera al abogado en su catálogo: su precio se guarda oculto
    pagina: [/12 meses/, /\$10/], no: [/Sin contrato/, /\$35/] },
  FE: { cat: 'Iglesias y Religión', sub: 'Parroquia católica', r: { cul: ['Dom 10 AM', 'Dom 12 PM'], ay: ['Despensa de comida'], idi: 'Español e inglés' },
    db: [[`select string_agg(dow || ':' || start_min || ':' || lang, ',' order by start_min) from worship_times where business_id = $N`, '0:600:bil,0:720:bil'], ['select bil from fe_settings where business_id = $N', 't'], [`select filter_values @> '{despensa}' from businesses where id = $N`, 't']],
    // 27 dic · Se leen los DOS horarios en su pregunta: arriba la página dice solo la próxima misa, y un domingo entre las 10 y las 12 esa ya es la de las 12.
    abre: '¿Hay misa en español?', pagina: [/10(:00)? ?AM/i, /12(:00)? ?PM/i], no: [/Pregunta en la oficina/] },
  INMUEBLE: { cat: 'Bienes Raíces', sub: 'Apartamentos en renta', r: { acc: ['ITIN, sin seguro social', 'Section 8'], lic: true }, panel: true,
    db: [['select itin, s8, pets from inm_settings where business_id = $N', 't|t|f'], [`select kind, status, member_id is null from licenses where business_id = $N`, 'pa_corredor|review|t'],
      [`select count(*) from queue_items where business_id = $N and queue = 'lic' and status = 'open'`, '1'], ['select count(*) from items where business_id = $N', '0']], no: [/Wyoming St ·|Alter St/] },
  DEALER: { cat: 'Venta de Autos', sub: 'Lote de autos usados', r: { fin: 'Sí, también con ITIN', trade: true, gar: true, fee: 100 }, panel: true,
    db: [['select fin, itin, trade, warranty_default, doc_fee_cents from dealer_settings where business_id = $N', 't|t|t|3|10000'], ['select count(*) from items where business_id = $N', '0']], no: [/Honda Civic|\$399/] },
};
const ok = (c, m) => { if (!c) throw new Error(m); };

/* Contesta una pregunta como la persona: toca la opción, el interruptor o el «+» hasta llegar al número. */
async function contesta(p, k, v) {
  const q = p.locator(`[data-q="${k}"]`); await q.waitFor({ timeout: 5000 });
  if (typeof v === 'boolean') { const s = q.locator('[role=switch]'); ok(await s.getAttribute('aria-checked') === 'false', `${k}: el interruptor ya venía encendido`); if (v) await s.click(); return; }
  if (typeof v === 'number') {
    const num = q.locator('[aria-label="+"]').locator('xpath=preceding-sibling::span[1]');
    for (let i = 0; i < 80; i++) { const t = await num.innerText(); if (Number(t.replace(/[^\d.]/g, '') || NaN) === v) return; await q.locator('[aria-label="+"]').click(); await p.waitForTimeout(15); }
    throw new Error(`${k}: no llegó a ${v} (dice ${await num.innerText()})`);
  }
  for (const t of [].concat(v)) await q.getByText(t, { exact: true }).first().click();
}
async function una(br, k) {
  const x = CASOS[k], ctx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }); await N.medios(ctx);
  const p = await ctx.newPage(), tel = N.telLibre(), foto = async (pg, n) => { if (CAP) await pg.screenshot({ path: path.join(CAP, `${k.toLowerCase()}-${n}.png`), fullPage: true }); };
  const err = []; p.on('pageerror', (e) => err.push(String(e.message).slice(0, 120)));
  try {
    await hastaD1(p, B, tel, x.cat, [x.sub], `Alta ${k} ${tel.slice(-4)}`, [async () => {
      const previas = await p.locator(`${C1} [role=switch][aria-checked=true]`).count(); ok(!previas, 'una pregunta de sí o no ya venía en sí');
      for (const [q, v] of Object.entries(x.r)) await contesta(p, q, v);
      await foto(p, '1-preguntas');
    }], { marca: false });
    const d = p.locator(D1).first();
    if (x.panel) ok(/en tu panel/.test(await d.innerText()), 'lo que vende: dice que se agrega en su panel');
    else if (x.vende) {
      const filas = d.locator('[role=checkbox]');
      for (const [n, precio] of Object.entries(x.vende)) { const f = filas.filter({ hasText: n }).first(); ok(await f.getAttribute('aria-checked') === 'false', `«${n}» ya venía marcado`); await f.click(); await f.locator('xpath=..').locator('input').fill(String(precio)); }
      if (!(await d.locator('[role=checkbox][aria-checked=true]').count())) await filas.first().click();
    } else if (await d.locator('[role=checkbox]').count() && !(await d.locator('[role=checkbox][aria-checked=true]').count())) await d.locator('[role=checkbox]').first().click();
    if (x.agrega) { await d.getByText('Agregar otro', { exact: true }).click(); await d.getByLabel('Nombre', { exact: true }).fill(x.agrega[0]); await d.getByLabel('Precio', { exact: true }).last().fill(String(x.agrega[1])); await d.getByText('Agregar', { exact: true }).click(); }
    await foto(p, '2-vendes');
    await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click();
    await p.locator(E1).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
    const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await direccionE1(p); await p.waitForTimeout(400);
    await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
    await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(800);
    await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);
    const mal = [];
    for (const [q, v] of x.db) { const r = sql(q.replace(/\$N/g, `'${id}'`)); if (r !== v) mal.push(`base: ${q.slice(0, 110)} → «${r}», se esperaba «${v}»`); }
    if (sql(`select category_attrs ? 'items' from businesses where id = '${id}'`) !== 'f') mal.push('base: lo que vende volvió al JSON category_attrs.items');
    if (Number(sql(`select count(*) from licenses where business_id = '${id}' and status = 'valid'`))) mal.push('base: una licencia nació verificada');
    const pub = await ctx.newPage(); await pub.goto(B + '/n/' + id); await pub.waitForTimeout(1200); if (x.abre) { await pub.getByText('Antes de ir', { exact: true }).first().click(); const b = pub.getByRole('button', { name: x.abre }).filter({ visible: true }).first(); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await pub.waitForTimeout(300); } const t = (await pub.locator('body').innerText()).replace(/\u00ad/g, '').replace(/[ \u00a0]+/g, ' ');
    await foto(pub, '3-pagina');
    for (const re of x.pagina ?? []) if (!re.test(t)) mal.push(`página: falta ${re}`);
    if (x.luego) { sql(x.luego[0].replace(/\$N/g, `'${id}'`)); let t2 = ''; for (let i = 0; i < 10 && !x.luego[1].test(t2); i++) { await pub.reload(); await pub.waitForTimeout(1000); t2 = await pub.locator('body').innerText(); } if (!x.luego[1].test(t2)) mal.push(`página, después: falta ${x.luego[1]}`); }
    for (const re of x.no ?? []) if (re.test(t)) mal.push(`página: dice ${re} («${t.match(re)[0].replace(/\s+/g, ' ')}»)`);
    const pan = await ctx.newPage(), r = await pan.goto(B + '/panel/' + id + '/vendes'); await pan.waitForTimeout(1200); if (!r || r.status() >= 400) mal.push(`panel: ${r?.status()}`); await foto(pan, '4-panel');
    if (process.env.PRUEBAS_TEXTO) fs.writeFileSync(path.join(process.env.PRUEBAS_TEXTO, k + '.txt'), t + '\n=====PANEL\n' + await pan.locator('body').innerText());
    if (err.length) mal.push('errores en la pantalla: ' + err.slice(0, 2).join(' | '));
    ok(!mal.length, mal.join('\n      ')); console.log(`  ✓ ${k}: ${Object.keys(x.r).length} respuestas en su lugar (${id})`); return true;
  } catch (e) { console.log(`  ✗ ${k}: ${String(e.message).split('\nCall log')[0]}`); await p.screenshot({ path: path.join(process.env.PRUEBAS_TEXTO || ENT.SALIDA || '/tmp', `alta-${k}.png`) }).catch(() => {}); return false; }
  finally { await ctx.close(); }
}
(async () => {
  const L = (process.argv[2] || Object.keys(CASOS).join(',')).split(',').filter((k) => CASOS[k]), br = await chromium.launch(); let bien = 0, i = 0;
  // De tres en tres: 17 altas enteras en ~2 min.
  await Promise.all([0, 1, 2].map(async () => { while (i < L.length) { const k = L[i++]; if (await una(br, k)) bien++; } }));
  await br.close(); console.log(`alta-respuestas: ${bien}/${L.length} categorías`); process.exit(bien === L.length ? 0 : 1);
})();
