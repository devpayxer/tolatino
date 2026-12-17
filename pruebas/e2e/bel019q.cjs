// C-019 · «Para quién atiendes» (Belleza): el control del panel que escribe businesses.category_attrs.who, de punta a punta.
// 1. Panel (teléfono 390): el dueño de una barbería marca Hombres y Niños en Quiénes somos → category_attrs.who = ["h","n"], auditado (panel.about) →
//    /c/belleza?quien=h la trae y ?quien=m no; el Super Admin la ve en el 360° («Para quién atiende: Hombres · Niños»).
// 2. Al desmarcar, deja de salir en ?quien=h (vacío = «sin indicar»).
// 3. Al revés (las acciones REALES del panel, pruebas/lib/panel-acciones.cjs): una clave fuera de la lista cerrada h·m·n·q, algo que no es un arreglo, un
//    negocio que no es de Belleza, alguien que no es del negocio, alguien del equipo sin la parte «page» y sin sesión: ninguno cambia nada.
// Datos propios: una barbería copiada de la semilla, su dueño con teléfono +1570555xxxx libre y las personas del al revés. Al final queda oculta.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', OUT2 = process.env.BEL019Q_CAP || OUT;
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (f, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const who = (id) => sql(`select coalesce(category_attrs->'who', 'null'::jsonb)::text from businesses where id = '${id}'`).replace(/\s/g, '');
// ¿Sale el negocio en /c/belleza con este «Para quién»? Recorre las páginas (12 en escritorio) que haya con ese filtro.
const enLista = async (p, q, nombre) => {
  const total = Number(sql(`select count(*) from businesses b where b.city_id = 'hzl' and b.category_id = 'NEG-BELL' and b.status = 'active' and jsonb_typeof(b.category_attrs->'who') = 'array' and b.category_attrs->'who' ? '${q}'`));
  for (let pg = 1; pg <= Math.ceil(total / 12) + 1; pg++) {
    await p.goto(`${B}/c/belleza?quien=${q}&p=${pg}`); await p.waitForLoadState('domcontentloaded');
    if ((await p.locator('body').innerText()).includes(nombre)) return true;
  }
  return false;
};

(async () => {
  const tel = telLibre(), k = tel.slice(-4), ID = `bel019q-${k}`, NOMBRE = `Barbería Bel019q ${k}`;
  const BASE = sql(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id where b.category_id = 'NEG-BELL' and b.city_id = 'hzl' and b.status = 'active' and b.geo is not null order by b.id limit 1`);
  ok(!!BASE, `precondición: una barbería de Hazleton para copiar (${BASE})`);
  sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, phone, about, filter_values, modules_on, category_attrs, is_demo)
       select '${ID}', city_id, category_id, subcategory_ids, '${NOMBRE}', 'active', 'self', 'local', address, geo, '+1${tel}', about, '{}', modules_on, '{}'::jsonb, false from businesses where id = '${BASE}'`);
  sql(`insert into business_stats_cache (business_id, plan, rating_avg, review_count) values ('${ID}', 'free', 4.4, 3)`);
  const b = await chromium.launch(), err = [];
  try {
    const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await medios(m);
    const p = await m.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrarComo(p, tel, { nombre: 'Rosa', apellido: 'Prueba' });
    sql(`update businesses set owner_user_id = u.id from users u where u.phone = '+1${tel}' and businesses.id = '${ID}'`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access, sort, same_as_business_hours)
         select '${ID}', u.id, 'owner', 'Rosa Prueba', 'active', false, '{all}', 0, true from users u where u.phone = '+1${tel}'`);
    const lista = await (await b.newContext({ viewport: { width: 1440, height: 1500 } })).newPage();
    ok(who(ID) === '{}' || who(ID) === 'null', 'empieza sin «Para quién» (la semilla no lo trae a un negocio nuevo)');
    ok(!(await enLista(lista, 'h', NOMBRE)), '/c/belleza?quien=h: sin marcar, no sale');

    // 1 · El dueño marca Hombres y Niños.
    await p.goto(`${B}/panel/${ID}/pagina/about`); await p.locator('text=PARA QUIÉN ATIENDES').first().waitFor();
    ok(await p.getByText('Si no marcas ninguno').first().isVisible(), 'sin marcar, el panel avisa que no sale al filtrar por «Para quién»');
    await clic(p.getByText('Hombres', { exact: true })); await clic(p.getByText('Niños', { exact: true }));
    ok(!(await p.getByText('Si no marcas ninguno').first().isVisible().catch(() => false)), 'al marcar, el aviso se va');
    await p.locator('text=PARA QUIÉN ATIENDES').first().scrollIntoViewIfNeeded();
    await p.screenshot({ path: OUT2 + 'panel-para-quien-movil.png', fullPage: true });
    await clic(p.getByText('Guardar', { exact: true }));
    ok(await hasta(() => who(ID) === '["h","n"]'), 'el dueño marcó Hombres y Niños: category_attrs.who = ["h","n"]');
    ok(sql(`select count(*) from audit_entries where action = 'panel.about' and target_id = '${ID}' and after->'quien' = '["h","n"]'::jsonb`) === '1', 'el cambio quedó en la auditoría (panel.about)');
    ok(await enLista(lista, 'h', NOMBRE), '/c/belleza?quien=h (Hombres): sale');
    ok(await enLista(lista, 'n', NOMBRE), '/c/belleza?quien=n (Niños): sale');
    ok(!(await enLista(lista, 'm', NOMBRE)), '/c/belleza?quien=m (Mujeres): no sale');
    await lista.goto(`${B}/c/belleza?quien=h`); await lista.waitForLoadState('networkidle').catch(() => {});
    await lista.screenshot({ path: OUT2 + 'belleza-filtrada-hombres.png' });
    await p.goto(`${B}/panel/${ID}/pagina/about`); await p.locator('text=PARA QUIÉN ATIENDES').first().waitFor();

    // Super Admin › 360°: lo ve.
    const ad = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); ad.on('pageerror', (e) => err.push(e.message));
    await entrarComo(ad, '5705550199');
    await ad.goto(`${B}/admin/negocios/${ID}?tab=ficha`); await ad.locator('text=LO QUE VE EL CLIENTE').waitFor();
    ok(await hasta(async () => { const t = await ad.locator('body').innerText(); return t.includes('Para quién atiende') && t.includes('Hombres · Niños'); }), 'el 360° muestra «Para quién atiende: Hombres · Niños»');
    await ad.getByText('Para quién atiende', { exact: true }).first().scrollIntoViewIfNeeded(); await ad.screenshot({ path: OUT2 + 'admin-360-para-quien.png' });
    const esc = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await entrarComo(esc, tel);
    await esc.goto(`${B}/panel/${ID}/pagina/about`); await esc.locator('text=PARA QUIÉN ATIENDES').first().waitFor(); await esc.locator('text=PARA QUIÉN ATIENDES').first().scrollIntoViewIfNeeded(); await esc.screenshot({ path: OUT2 + 'panel-para-quien-escritorio.png' });

    // Super Admin corrige con motivo (Hombres + Mujeres, quita Niños): hoja con casillas, motivo obligatorio, auditoría y marca para el dueño.
    await ad.goto(`${B}/admin/negocios/${ID}?tab=ficha`); await ad.locator('text=LO QUE VE EL CLIENTE').waitFor();
    await clic(ad.getByText('Para quién atiende', { exact: true }).first().locator("xpath=ancestor::*[.//*[normalize-space(text())='Corregir']][1]").getByText('Corregir', { exact: true }));
    await clic(ad.getByText('Mujeres', { exact: true })); await clic(ad.getByText('Niños', { exact: true }));
    const guardar = ad.getByRole('button', { name: 'Guardar', exact: true });
    ok(await hasta(async () => !!(await vis(guardar)) && await (await vis(guardar)).isDisabled()), 'sin motivo, «Guardar» está apagado');
    await (await vis(ad.locator('textarea'))).fill(`bel019q ${k}: atiende mujeres, no niños`);
    await ad.screenshot({ path: OUT2 + 'admin-corregir.png' });
    await clic(guardar);
    ok(await hasta(() => who(ID) === '["h","m"]'), 'el Super Admin corrigió: category_attrs.who = ["h","m"]');
    ok(sql(`select count(*) from audit_entries where action = 'negocio.quien' and target_id = '${ID}' and before->'quien' = '["h","n"]'::jsonb and after->'quien' = '["h","m"]'::jsonb and reason like 'bel019q ${k}:%'`) === '1', 'la corrección quedó en la auditoría con antes, después y motivo');
    ok(sql(`select (admin_edits ? 'quien')::text from businesses where id = '${ID}'`) === 'true', 'quedó la marca admin_edits.quien');
    ok(await enLista(lista, 'm', NOMBRE) && !(await enLista(lista, 'n', NOMBRE)), 'ahora sale en Mujeres y ya no en Niños');
    await p.goto(`${B}/panel/${ID}/pagina/about`);
    ok(await hasta(async () => (await p.locator('body').innerText()).includes('To’Latino ajustó para quién atiendes')), 'el dueño ve «To’Latino ajustó para quién atiendes»');

    // 2 · Desmarcar: deja de salir.
    await p.goto(`${B}/panel/${ID}/pagina/about`); await p.locator('text=PARA QUIÉN ATIENDES').first().waitFor();
    await clic(p.getByText('Hombres', { exact: true })); await clic(p.getByText('Mujeres', { exact: true }));
    await clic(p.getByText('Guardar', { exact: true }));
    ok(await hasta(() => who(ID) === '[]'), 'al desmarcar los dos, category_attrs.who = [] («sin indicar»)');
    ok(sql(`select (admin_edits ? 'quien')::text from businesses where id = '${ID}'`) === 'false', 'al cambiarlo el dueño, la marca de To’Latino se quita');
    ok(!(await enLista(lista, 'h', NOMBRE)) && !(await enLista(lista, 'm', NOMBRE)), 'sin marcar, ya no sale ni en Hombres ni en Mujeres');
    await ad.goto(`${B}/admin/negocios/${ID}?tab=ficha`);
    ok(await hasta(async () => (await ad.locator('body').innerText()).includes('Sin indicar: no sale al filtrar por')), 'el 360° dice «Sin indicar»');

    // 3 · Al revés, por las acciones reales del panel.
    const P = panelAcciones(), A = P.acciones;
    try {
      const dueno = await P.persona('Dueña'), ajeno = await P.persona('Ajeno'), equipo = await P.persona('Equipo');
      const bell = await P.negocio('NEG-BELL', dueno, `Barbería al revés ${k}`), comida = await P.negocio('NEG-FOOD', dueno, `Fonda al revés ${k}`);
      await P.equipoCon(bell.id, equipo, ['ord']);
      const cuerpo = (q) => ({ es: '', en: '', amen: [], quien: q });
      const w = (id) => P.q1(`select coalesce(category_attrs->'who', 'null'::jsonb)::text as w from businesses where id = $1`, [id]).then((r) => r.w.replace(/\s/g, ''));
      await P.sesion(dueno);
      const bien = await A.aboutGuardar(bell.id, cuerpo(['q', 'h', 'h']));
      ok(bien.ok === true && (await w(bell.id)) === '["h","q"]', 'el servidor acepta la lista cerrada (sin repetidos y en el orden de la lista)');
      for (const [q, nombre] of [[['h', 'zzz'], 'una clave fuera de la lista'], [['H'], 'una clave en mayúscula'], ['h', 'algo que no es un arreglo'], [{ 0: 'h' }, 'un objeto'], [[1], 'un número'], [[null], 'un null']]) {
        const r = await A.aboutGuardar(bell.id, cuerpo(q));
        ok(r.ok === false && r.mensaje?.es && r.mensaje?.en && (await w(bell.id)) === '["h","q"]', `el servidor rechaza ${nombre}, en español e inglés, y no cambia nada`);
      }
      const rf = await A.aboutGuardar(comida.id, cuerpo(['h']));
      ok(rf.ok === false && (await w(comida.id)) === 'null', 'un negocio que no es de Belleza no puede guardar «Para quién»');
      const vacio = await A.aboutGuardar(bell.id, cuerpo([]));
      ok(vacio.ok === true && (await w(bell.id)) === '[]', 'vacío se permite («sin indicar»)');
      await A.aboutGuardar(bell.id, cuerpo(['m']));
      await P.sesion(ajeno);
      const ra = await A.aboutGuardar(bell.id, cuerpo(['h']));
      ok(ra.ok === false && (await w(bell.id)) === '["m"]', 'quien no es del negocio no puede guardarlo');
      await P.sesion(equipo);
      const re = await A.aboutGuardar(bell.id, cuerpo(['h']));
      ok(re.ok === false && (await w(bell.id)) === '["m"]', 'alguien del equipo sin la parte «page» no puede guardarlo');
      await P.sesion(dueno); P.otroOrigen(true);
      const ro = await A.aboutGuardar(bell.id, cuerpo(['h']));
      ok(ro.ok === false && (await w(bell.id)) === '["m"]', 'una petición de otro sitio no se guarda (mismo origen)');
      P.otroOrigen(false); P.sinSesion();
      // Super Admin (quienCorregir): sin motivo, clave fuera de la lista, y la persona del equipo que es del negocio.
      const adm = P.accion('app/admin/acciones-negocios'), admId = (await P.q1(`select id::text as id from users where phone = '+15705550199'`)).id;
      await P.sesion(admId);
      const r1 = await adm.quienCorregir(bell.id, ['h'], '   ');
      ok(r1.ok === false && (await w(bell.id)) === '["m"]', 'el Super Admin sin motivo: se rechaza y no cambia nada');
      const r2 = await adm.quienCorregir(bell.id, ['h', 'zzz'], 'motivo de prueba');
      ok(r2.ok === false && (await w(bell.id)) === '["m"]', 'el Super Admin con una clave fuera de la lista: se rechaza');
      const r3 = await adm.quienCorregir(comida.id, ['h'], 'motivo de prueba');
      ok(r3.ok === false && (await w(comida.id)) === 'null', 'el Super Admin sobre un negocio que no es de Belleza: se rechaza');
      const suyo = await P.negocio('NEG-BELL', admId, `Barbería del admin ${k}`);
      const r4 = await adm.quienCorregir(suyo.id, ['h'], 'motivo de prueba');
      ok(r4.ok === false && (await w(suyo.id)) === 'null', 'el Super Admin que es dueño del negocio no lo corrige desde el 360°');
      await P.sesion(ajeno);
      const r6 = await adm.quienCorregir(bell.id, ['q'], 'motivo de prueba');
      ok(r6.ok === false && (await w(bell.id)) === '["m"]', 'quien no es del equipo del Super Admin no corrige');
      P.sinSesion();
      const rs = await A.aboutGuardar(bell.id, cuerpo(['h']));
      ok(rs.ok === false && (await w(bell.id)) === '["m"]', 'sin sesión no se guarda');
    } finally { await P.cerrarSesiones(); }
    ok(!err.length, 'sin errores en la página' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    await b.close();
    sql(`update businesses set status = 'hidden', status_reason = 'bel019q: prueba terminada' where id = '${ID}' or id like 'pn9b-%' and (name like '%al revés ${k}' or name like '%del admin ${k}')`);
  }
  console.log(`bel019q: ${n} comprobaciones`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
