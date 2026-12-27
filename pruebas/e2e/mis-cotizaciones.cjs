// 20 dic (Cierre de Auto · «Mis cotizaciones» en Mi cuenta) · Por la PANTALLA real (teléfono 390 y escritorio 1440), con las solicitudes creadas por el SERVIDOR
// (apps/web/lib/solicitudes.ts, cargado con pruebas/lib/ts-servidor.cjs contra la base de la prueba) y la lectura REAL (apps/web/lib/mis-solicitudes.ts).
// Crea sus cuentas, sus servicios y sus solicitudes (teléfonos 555 libres, sobre los negocios de la semilla); al terminar deja todo cancelado y atrasado
// (nada se borra: estados) y los negocios como estaban.
//   1. Una persona con una pre-estimación, una cotización y una pieza las ve en /cuenta/cotizaciones, lo más nuevo primero, con su estado en palabras
//      (esperando, con respuestas, cancelada), qué pidió y a cuántos negocios fue y cuántos respondieron.
//   2. Con más de 10, «Ver más» trae el resto por cursor, sin repetir, y salen también elegida, vencida y cerrada por el equipo; el orden es el de la base.
//   3. Abre una y llega a /pre/{número}.
//   4. Otra persona NO ve las de la primera: ni en su página ni llamando a la acción de «Ver más» (la real) con el cursor de la otra.
//   5. Sin sesión, la página manda a entrar. Una persona sin solicitudes ve el estado vacío.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/mis-cotizaciones.cjs [carpeta de capturas]
const path = require('path'), fs = require('fs');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const { execSync } = require('child_process');

const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const NEG = 'taller-hermanos-pena', FICHA = 'hojalateria-el-chino', YONKE = 'autopartes-yonke-el-cibaeno';
const VISTAS = [{ k: 'telefono', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'escritorio', w: 1440, h: 900, dsf: 2, mobile: false }];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { t = t.replace(/^\+1/, ''); await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
const MANI = ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json';
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(MANI, 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return { st: x.status, t: await x.text() }; }, [id, args]);
  const l = r.t.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = (t, p) => C.query(t, p);
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = async (f) => { await C.query('begin'); try { const r = await f(C); await C.query('commit'); return r; } catch (e) { await C.query('rollback'); throw e; } };
  const DB = { db: () => ({ query: q, connect: async () => ({ query: q, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const AV = { avisarNegocio: async () => {}, avisar: async () => {} };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DB }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': DB, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': DB, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './solicitudes-comun': cargar('apps/web/lib/solicitudes-comun.ts'),
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': { lugarCita: async () => null, lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, entradaLugar: () => null, direccionCita: async () => null, millasCasa: () => 'null::float8' },
    './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const M = cargar('apps/web/lib/mis-solicitudes.ts', { './db': DB, './solicitudes': S, './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }) });
  const pon = (k, v) => q(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]);
  const quita = (k) => q(`delete from platform_config where key = $1`, [k]);

  const usuarios = [], items = [];
  let guardado = null;
  const usuario = async (nombre) => {
    const t = await tel.telNuevo((x, p) => v1(x, p));
    await q(`delete from otp_codes where phone = $1`, [t]);
    const u = { id: (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id, tel: t, nombre };
    u.veh = (await v1(`insert into user_vehicles (user_id, year, make, model, size, is_default, plate, vin) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true, 'MC1234', null) returning id::text as id`, [u.id])).id;
    usuarios.push(u.id); return u;
  };
  const foto = async (u) => (await v1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, '/mis-cot-' || gen_random_uuid() || '.jpg', $1::uuid, 'visible') returning id::text as id`, [u])).id;
  const limpiar = async () => {
    try {
      if (usuarios.length) {
        await q(`update request_targets set notified_at = notified_at - interval '3 days' where request_id in (select id from service_requests where user_id = any($1::uuid[]))`, [usuarios]);
        await q(`update service_requests set status = case when status in ('sent', 'answered') then 'cancelled' else status end, created_at = created_at - interval '3 days', updated_at = updated_at - interval '3 days' where user_id = any($1::uuid[])`, [usuarios]);
        await q(`update sessions set signed_out_at = now() where user_id = any($1::uuid[]) and signed_out_at is null`, [usuarios]);
      }
      if (items.length) await q(`update items set sell = false, removed_at = now() where id = any($1::bigint[])`, [items]);
      if (guardado) {
        for (const [b, g] of Object.entries(guardado)) {
          await q(`update businesses set status = $2, city_id = $3, modules_off = $4::jsonb, category_attrs = $5::jsonb where id = $1`, [b, g.status, g.city, JSON.stringify(g.off), JSON.stringify(g.attrs)]);
          if (g.plan) await q(`update business_stats_cache set plan = $2 where business_id = $1`, [b, g.plan]);
        }
      }
      await quita('sol_pq_max_neg');
    } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); }
  };

  const br = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  try {
    await pon('sol_pq_max_neg', 200);
    guardado = {};
    for (const b of [NEG, FICHA, YONKE]) {
      const x = await v1(`select b.status, b.city_id as city, coalesce(b.modules_off, '{}'::jsonb) as off, coalesce(b.category_attrs, '{}'::jsonb) as attrs, (select plan from business_stats_cache where business_id = b.id) as plan from businesses b where b.id = $1`, [b]);
      if (!x) throw new Error(`falta la semilla: ${b}`);
      guardado[b] = x;
      await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot',
                 category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = $1`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = excluded.plan`, [b, b === NEG ? 'pro' : 'free']);
    }
    const nuevo = async (b, sub, nombre) => { const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, 'cotiza', $3, true, 'live') returning id::text as id`, [b, JSON.stringify({ es: nombre, en: nombre + ' EN' }), sub])).id; items.push(id); return id; };
    const svCot = await nuevo(FICHA, 'NEG-AUTO-17', 'Cotizar un golpe MC'), svPz = await nuevo(YONKE, 'NEG-AUTO-37', 'Piezas usadas MC'), svPre = await nuevo(NEG, 'NEG-AUTO-17', 'Pre-estimado MC');
    await nuevo(NEG, 'NEG-AUTO-37', 'Piezas del taller MC');
    const actor = (await v1(`select m.user_id::text as id from business_members m where m.business_id = $1 and m.status = 'active' order by m.user_id limit 1`, [NEG])).id;
    const cursorDe = async (num) => { const r = await v1(`select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || id::text as c from service_requests where number = $1`, [num]); return r.c; };

    for (const V of VISTAS) {
      console.log(`\n=== ${V.k} · ${V.w} ===`);
      parte('Preparando las solicitudes');
      const ana = await usuario('Ana'), beto = await usuario('Beto'), cris = await usuario('Cris');
      // Doce solicitudes viejas por SQL (elegida, vencida, cerrada por el equipo y canceladas), para pasar de una página; de 1 a 12 días atrás, sin repetir hora.
      const ESTADOS = [['used', null], ['expired', null], ['cancelled', 'equipo'], ['cancelled', null], ['taken', null], ['nobody', null], ['cancelled', null], ['expired', null], ['cancelled', null]];
      for (let i = 0; i < ESTADOS.length; i++) {
        const [st, por] = ESTADOS[i];
        await q(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, status, respond_by, created_at, updated_at)
                 values ('P-' || nextval('service_request_seq'), 'pre', $1::uuid, 'hzl', 'NEG-AUTO', 'auto', $2::uuid, $3::jsonb, $4, now() - interval '5 days', now() - make_interval(days => $5), now() - make_interval(days => $5))`,
          [ana.id, ana.veh, JSON.stringify({ svc: { es: `Servicio viejo ${i + 1}`, en: `Old service ${i + 1}` }, k: 'cotiza', nota: 'Relleno de la prueba.', ...(por ? { cierre: { por, motivo: null } } : {}) }), st, i + 2]);
      }
      const pre = await S.pedirPre(ana.id, { negocio: NEG, svc: svPre, nota: 'Ruido al frenar y vibra el volante.', cuando: 'sem', luces: [], fotos: [await foto(ana.id)], clave: UUID() });
      const qq = await S.pedirPq(ana.id, { negocio: FICHA, svc: svCot, negocios: [NEG], nota: 'Golpe en la puerta del chofer, quiero precio.', fotos: [await foto(ana.id)], clave: UUID(), resp: [] });
      const zz = await S.pedirPz(ana.id, { negocio: YONKE, svc: svPz, negocios: [NEG], pieza: 'Alternador MC', parte: 'AL-9', lado: 'izq', clave: UUID() });
      ok(pre.ok && qq.ok && zz.ok, `el servidor crea el pre-estimado, la cotización y la pieza (${pre.numero}, ${qq.numero}, ${zz.numero})`);
      if (!(pre.ok && qq.ok && zz.ok)) { console.log(pre, qq, zz); continue; }
      const rQ = await S.responderSolicitud(NEG, qq.numero, actor, { que: 'rng', lo: 18000, hi: 26000, inc: ['Reparar la puerta'] });
      ok(rQ.ok, 'el taller responde la cotización con un rango');
      const cx = await S.solicitudCliente(ana.id, pre.numero, 'cancelar');
      ok(cx.ok, 'la persona cancela el pre-estimado');
      // Beto: una sola solicitud suya. Cris: ninguna (estado vacío).
      const bz = await S.pedirPz(beto.id, { negocio: YONKE, svc: svPz, negocios: [NEG], pieza: 'Espejo de Beto', lado: 'der', clave: UUID() });
      ok(bz.ok, `Beto pide una pieza (${bz.numero})`);

      const c = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      const cap = async (nom) => {
        if (!FOTOS) return;
        await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' }).catch(() => {});
        const alto = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
        await p.setViewportSize({ width: V.w, height: Math.min(Math.max(alto, V.h), 6000) });
        await p.waitForTimeout(250);
        await p.screenshot({ path: `${FOTOS}/${nom}-${V.k}.png`, fullPage: true });
        await p.setViewportSize({ width: V.w, height: V.h });
      };
      const sinDesborde = async () => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); // contra la ventana real: en la corrida por dispositivo el ancho es el del dispositivo, no V.w
      const numeros = async () => (await p.getByText(/^(Pieza|Cotización|Pre-estimado|Urgencia) #[PQZE]-\d+$/).allInnerTexts()).map((x) => x.split('#')[1]);
      const fila = async (num) => (await p.locator('[role="link"]', { hasText: `#${num}` }).first().innerText()).replace(/\s+/g, ' ');

      parte('1 · Sin sesión, la página manda a entrar');
      const anon = await c.newPage();
      await anon.goto(`${B}/cuenta/cotizaciones`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await anon.waitForURL(/\/entrar/, { timeout: 60000 }).catch(() => {});
      ok(/\/entrar/.test(anon.url()) && decodeURIComponent(anon.url()).includes('/cuenta/cotizaciones'), `sin sesión va a /entrar y vuelve a la página (${anon.url().replace(B, '')})`);
      await anon.close();

      parte('2 · Ana ve sus solicitudes');
      await entrar(p, ana.tel);
      await p.goto(`${B}/cuenta/cotizaciones`, { waitUntil: 'networkidle' });
      await p.getByText(`#${zz.numero}`).first().waitFor({ timeout: 60000 });
      ok(await p.getByText('Mis cotizaciones').first().isVisible(), 'la página dice «Mis cotizaciones»');
      let n1 = await numeros();
      ok(n1.length === 10, `la primera página trae 10 (${n1.length})`);
      ok(n1[0] === zz.numero && n1[1] === qq.numero && n1[2] === pre.numero, `lo más nuevo primero: pieza, cotización y pre-estimado (${n1.slice(0, 3).join(', ')})`);
      const fZ = await fila(zz.numero), fQ = await fila(qq.numero), fP = await fila(pre.numero);
      ok(/Pieza/.test(fZ) && /Alternador MC/.test(fZ) && /ESPERANDO/.test(fZ) && /Taller Hermanos Peña/.test(fZ) && /0 respondieron/.test(fZ), `la pieza: qué pidió, ESPERANDO, a qué negocio fue y cuántos respondieron (${fZ})`);
      ok(/Cotización/.test(fQ) && /Cotizar un golpe MC/.test(fQ) && /CON RESPUESTAS/.test(fQ) && /Taller Hermanos Peña · 1 respondió/.test(fQ), `la cotización: servicio, CON RESPUESTAS y 1 respondió (${fQ})`);
      ok(/Pre-estimado/.test(fP) && /Pre-estimado MC/.test(fP) && /CANCELADA/.test(fP), `el pre-estimado: CANCELADA (${fP})`);
      ok(await sinDesborde(), 'la página no se sale del ancho de la pantalla');
      const cuerpo1 = await p.locator('body').innerText();
      ok(!cuerpo1.includes('Espejo de Beto') && !cuerpo1.includes(beto.nombre), 'no aparece nada de Beto');
      ok(!/\b570\d{7}\b/.test(cuerpo1) && !/MC1234/.test(cuerpo1), 'sin teléfono ni placa en la lista');
      await cap('cotizaciones');
      ok(await p.getByRole('button', { name: 'Ver más' }).isVisible(), 'hay «Ver más»');
      await p.getByRole('button', { name: 'Ver más' }).scrollIntoViewIfNeeded();
      await p.getByRole('button', { name: 'Ver más' }).click();
      await p.waitForFunction(() => (document.body.innerText.match(/#[PQZE]-\d+/g) ?? []).length > 10, null, { timeout: 60000 });
      const n2 = await numeros();
      ok(n2.length === 12, `«Ver más» trae el resto (${n1.length} → ${n2.length})`);
      ok(new Set(n2).size === n2.length, 'sin repetir filas');
      ok(!(await p.getByRole('button', { name: 'Ver más' }).count()), 'y «Ver más» desaparece');
      const enBase = sql(`select number from service_requests where user_id = '${ana.id}' order by created_at desc, id desc`).split('\n');
      ok(JSON.stringify(enBase) === JSON.stringify(n2), 'el orden de la pantalla es el de la base (created_at, id)');
      const cuerpo2 = await p.locator('body').innerText();
      ok(/ELEGIDA/.test(cuerpo2) && /VENCIDA/.test(cuerpo2) && /CERRADA POR EL EQUIPO/.test(cuerpo2) && /CANCELADA/.test(cuerpo2), 'salen ELEGIDA, VENCIDA, CANCELADA y CERRADA POR EL EQUIPO');
      ok(await sinDesborde(), 'la lista completa tampoco se sale del ancho');
      await cap('cotizaciones-mas');

      parte('3 · Abrir una');
      await p.getByText(`#${qq.numero}`).first().click();
      await p.waitForURL(new RegExp(`/pre/${qq.numero}$`), { timeout: 60000 });
      await p.getByText(`#${qq.numero}`).first().waitFor({ timeout: 60000 });
      ok(true, `abre /pre/${qq.numero}`);
      ok((await p.locator('body').innerText()).includes(qq.numero), 'y esa página muestra su número');

      parte('4 · Beto no ve las de Ana');
      const cb = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); cb.setDefaultNavigationTimeout(180000);
      const pb = await cb.newPage();
      await entrar(pb, beto.tel);
      await pb.goto(`${B}/cuenta/cotizaciones`, { waitUntil: 'networkidle' });
      await pb.getByText(`#${bz.numero}`).first().waitFor({ timeout: 60000 });
      const tb = await pb.locator('body').innerText();
      ok(tb.includes(bz.numero) && ![zz.numero, qq.numero, pre.numero].some((x) => tb.includes(x)) && !tb.includes('Alternador MC'), 'Beto ve la suya y ninguna de Ana');
      const ids = await pb.evaluate(() => (document.body.innerText.match(/#[PQZE]-\d+/g) ?? []).length);
      ok(ids === 1, `Beto ve exactamente 1 solicitud (${ids})`);
      const ver = idDe('misSolicitudesMas', 'cotizaciones/acciones');
      const cA = await cursorDe(pre.numero);
      const r = await accion(pb, ver, [cA]);
      ok(r && r.ok === true && Array.isArray(r.filas) && r.filas.length === 0 && r.sigue === null, `la acción «Ver más» de Beto con el cursor de Ana no trae filas de Ana (${r && r.filas ? r.filas.length : 'sin respuesta'})`);
      const cB = await cursorDe(bz.numero), r2b = await accion(pb, ver, [cB]);
      ok(r2b && r2b.ok === true && r2b.filas.length === 0, 'ni con el cursor de su propia fila hay nada más');
      const lib = await M.misSolicitudes(beto.id, await cursorDe(zz.numero));
      ok(lib.filas.every((x) => x.numero === bz.numero) || lib.filas.length === 0, 'la lectura, con el cursor de Ana, solo da filas de Beto');
      const libA = await M.misSolicitudes(ana.id, null), libA2 = await M.misSolicitudes(ana.id, libA.sigue);
      ok(libA.filas.length === 10 && libA2.filas.length === 2 && libA2.sigue === null && !libA2.filas.some((x) => libA.filas.some((y) => y.numero === x.numero)), 'la lectura de Ana: 10 y luego 2, por cursor y sin repetir');
      ok(await accion(pb, ver, ['basura']).then((x) => x && x.ok === true && x.filas.length <= 1), 'un cursor mal escrito no rompe: da la primera página de Beto');
      await cap('cotizaciones-otra');
      await cb.close();

      parte('5 · Estado vacío');
      const cc = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); cc.setDefaultNavigationTimeout(180000);
      const pc = await cc.newPage();
      await entrar(pc, cris.tel);
      await pc.goto(`${B}/cuenta/cotizaciones`, { waitUntil: 'networkidle' });
      await pc.getByText('Todavía no has pedido cotizaciones').first().waitFor({ timeout: 60000 });
      ok(await pc.getByText('Todavía no has pedido cotizaciones').isVisible() && !(await pc.getByRole('button', { name: 'Ver más' }).count()), 'sin solicitudes: el estado vacío con su texto y sin «Ver más»');
      if (FOTOS) { await pc.addStyleTag({ content: 'nextjs-portal { display: none !important; }' }).catch(() => {}); await pc.screenshot({ path: `${FOTOS}/cotizaciones-vacio-${V.k}.png`, fullPage: true }); }
      await cc.close();
      ok(errores.length === 0, `sin errores de página (${errores.slice(0, 2).join(' | ')})`);
      await c.close();
    }
  } catch (e) {
    fallas++; console.log('  ✗ la prueba se detuvo:', e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n') : e);
  } finally {
    await br.close().catch(() => {});
    await limpiar();
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? 'FALLA' : 'OK'}`);
  process.exit(fallas ? 1 : 0);
})();
