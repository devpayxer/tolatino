// 19 dic (C-2a · panel del negocio: responder una cotización de Auto y una pieza, y «Respondidas»; plan C-2a §3, §5, §6 y §8) · Por la PANTALLA real del
// panel (teléfono 390 y escritorio 1440). Las solicitudes las crea el SERVIDOR (apps/web/lib/solicitudes.ts, cargado con pruebas/lib/ts-servidor.cjs, contra
// la base de la prueba) y lo que el taller hace sale de lo que se ve y se toca en la página. Crea sus cuentas y sus servicios; al terminar deja la base
// como estaba (estados: nada se borra).
//   1. El taller ve una cotización de Auto (vehículo, nota; sin «Visita para medir», sin teléfono ni dirección de la persona) y responde con un rango.
//   2. Ve una pieza (qué pieza, parte, lado) y responde «la tengo»: el formulario vacío no trae avisos; un precio 0 se rechaza en pantalla con su mensaje; con precio, condición y garantía entra.
//   3. «La consigo» pide los días; la respuesta de la pieza queda con la forma de la regla única.
//   4. Las respondidas pasan a «Respondidas» con su estado (vista, elegida, vencida, cerrada y el «no» con su propio rótulo), con lo que respondió («en 5 días»,
//      garantía) sin salirse de la pantalla, de 5 en 5 con «Ver más» (por cursor), lo más nuevo primero y sin repetir filas.
//   5. Al cerrarse una (la persona la cancela) o al vencer su respuesta, su detalle ya no muestra nada de la persona: el estado y su propia respuesta.
//      «Hay que verlo» en Auto se cierra con el diagnóstico en el taller, sin hablar de visita.
//   6. El apartado de una pieza se ve donde el panel muestra los apartados, con el nombre de la pieza.
//   7. Un negocio de Hogar sigue viendo «Visita para medir».
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/c2a-panel.cjs [carpeta de capturas]
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const { execSync } = require('child_process');

const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const NEG = 'taller-hermanos-pena', DUENO = '5705550211', HOGAR = 'plomeria-rodriguez', DUENO_HOGAR = '5705550222';
const FICHA = 'hojalateria-el-chino', YONKE = 'autopartes-yonke-el-cibaeno';
const VISTAS = [{ k: 'telefono', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'escritorio', w: 1440, h: 900, dsf: 2, mobile: false }];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const UUID = () => require('crypto').randomUUID();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };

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
  const LAY = { planDe: async () => null, barrerPlanes: async () => {}, cerrarPlanPendiente: async () => {}, reglaPlan: async () => null, repararPlanes: async () => {} };
  const AP = cargar('apps/web/lib/apartados.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './formas-lugar': cargar('apps/web/lib/formas-lugar.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './db': DB }), './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './devolucion-sola': {}, './salida-tienda': { tomarCobros: async () => {}, deber: async () => false }, './menu': cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': DB, './menu-ventas': {} }), './como-se-pago': cargar('apps/web/lib/como-se-pago.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts') }), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DB }), './vista-equipo': { soloLectura: () => false },
    './config': CFG, './db': DB, './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'),
    './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => tx(f) }, './menu-ventas': { populares: () => [], ventasSqlDe: () => 'select 1' },
    './punto': cargar('apps/web/lib/punto.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './avisos': AV, './layaway': LAY,
  });
  const pon = (k, v) => q(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]);
  const quita = (k) => q(`delete from platform_config where key = $1`, [k]);

  const usuarios = [], items = [];
  let guardado = null;
  const usuario = async (nombre) => {
    const t = await tel.telNuevo((x, p) => v1(x, p));
    await q(`delete from otp_codes where phone = $1`, [t]);
    const u = { id: (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text as id`, [t, nombre])).id, tel: t, nombre };
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default, plate, vin) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true, 'C2P123', null)`, [u.id]);
    usuarios.push(u.id); return u;
  };
  const foto = async (u) => (await v1(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, '/c2a-panel-' || gen_random_uuid() || '.jpg', $1::uuid, 'visible') returning id::text as id`, [u])).id;
  const limpiar = async () => {
    try {
      if (usuarios.length) {
        await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), updated_at = now() where user_id = any($1::uuid[]) and status in ('pending', 'confirmed', 'change_proposed')`, [usuarios]);
        await q(`update request_targets set notified_at = notified_at - interval '3 days' where request_id in (select id from service_requests where user_id = any($1::uuid[]))`, [usuarios]);
        await q(`update service_requests set status = case when status in ('sent', 'answered') then 'cancelled' else status end, created_at = created_at - interval '3 days', updated_at = updated_at - interval '3 days' where user_id = any($1::uuid[])`, [usuarios]);
        await q(`update sessions set signed_out_at = now() where user_id = any($1::uuid[]) and signed_out_at is null`, [usuarios]);
      }
      if (items.length) await q(`update items set sell = false, removed_at = now() where id = any($1::bigint[])`, [items]);
      if (guardado) {
        for (const [b, g] of Object.entries(guardado)) {
          await q(`update businesses set status = $2, city_id = $3, modules_off = $4::jsonb, category_attrs = $5::jsonb where id = $1`, [b, g.status, g.city, JSON.stringify(g.off), JSON.stringify(g.attrs)]);
          if (g.plan) await q(`update business_stats_cache set plan = $2 where business_id = $1`, [b, g.plan]);
          if (g.horas) { await q(`delete from business_hours where business_id = $1 and module = ''`, [b]); if (g.horas.length) await q(`insert into business_hours select * from jsonb_populate_recordset(null::business_hours, $1::jsonb)`, [JSON.stringify(g.horas)]); }
        }
      }
      for (const k of ['sol_pq_max_neg', 'sol_pq_dia', 'sol_pq_abiertas']) await quita(k);
    } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); }
  };

  const br = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  try {
    // Lo de fábrica, salvo los topes que esta prueba sube para llenar la lista (se quitan al terminar).
    for (const k of ['sol_pq_n', 'sol_pq_h', 'sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'sol_pq_auto', 'apartado_h']) await quita(k);
    await pon('sol_pq_max_neg', 200);
    guardado = {};
    for (const b of [NEG, FICHA, YONKE]) {
      const x = await v1(`select b.status, b.city_id as city, coalesce(b.modules_off, '{}'::jsonb) as off, coalesce(b.category_attrs, '{}'::jsonb) as attrs, (select plan from business_stats_cache where business_id = b.id) as plan,
                                 (select coalesce(jsonb_agg(to_jsonb(h) order by h.weekday), '[]'::jsonb) from business_hours h where h.business_id = b.id and h.module = '') as horas from businesses b where b.id = $1`, [b]);
      if (!x) throw new Error(`falta la semilla: ${b}`);
      guardado[b] = x;
    }
    // El taller: Pro, activo, de Hazleton, para carros Honda, con horario todo el día y un servicio que se cotiza (NEG-AUTO-17) y otro de piezas (NEG-AUTO-37).
    for (const b of [NEG, FICHA, YONKE]) {
      await q(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot',
                 category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = $1`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = excluded.plan`, [b, b === NEG ? 'pro' : 'free']);
    }
    await q(`delete from business_hours where business_id = $1 and module = ''`, [NEG]);
    await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [NEG]);
    await q(`update special_hours set status = 'removed' where business_id = $1 and status = 'active'`, [NEG]).catch(() => {});
    const nuevo = async (b, sub, nombre, kind = 'cotiza') => { const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 5000, $3, $4, true, 'live') returning id::text as id`, [b, JSON.stringify({ es: nombre, en: nombre }), kind, sub])).id; items.push(id); return id; };
    await nuevo(NEG, 'NEG-AUTO-17', 'Prueba panel cotizar'); await nuevo(NEG, 'NEG-AUTO-37', 'Prueba panel piezas');
    const svCot = await nuevo(FICHA, 'NEG-AUTO-17', 'Cotizar un golpe');
    const svPz = [await nuevo(YONKE, 'NEG-AUTO-37', 'Piezas usadas A'), await nuevo(YONKE, 'NEG-AUTO-37', 'Piezas usadas B'), await nuevo(YONKE, 'NEG-AUTO-37', 'Piezas usadas C')];

    // 4 · El relleno de «Respondidas»: 24 piezas que el taller contesta «no la tengo» por el servidor (8 personas, 3 servicios cada una), para pasar de 20.
    parte('Preparando 24 respondidas');
    for (let i = 0; i < 8; i++) {
      const u = await usuario(`Relleno${i}`);
      for (const sv of svPz) {
        const r = await S.pedirPz(u.id, { negocio: YONKE, svc: sv, negocios: [NEG], pieza: `Relleno ${i} ${sv.slice(-2)}`, clave: UUID() });
        if (!r.ok) throw new Error('no se pudo crear el relleno: ' + r.msg.es);
        const rr = await S.responderSolicitud(NEG, r.numero, (await v1(`select m.user_id::text as id from business_members m where m.business_id = $1 and m.status = 'active' order by m.user_id limit 1`, [NEG])).id, { que: 'no' });
        if (!rr.ok) throw new Error('no se pudo responder el relleno: ' + rr.msg.es);
      }
    }

    for (const V of VISTAS) {
      console.log(`\n=== ${V.k} · ${V.w} ===`);
      const ana = await usuario('Ana'), beto = await usuario('Beto'), cris = await usuario('Cris');
      const nA = (await S.pedirPq(ana.id, { negocio: FICHA, svc: svCot, negocios: [NEG], nota: 'Golpe en la puerta del chofer, quiero precio.', fotos: [await foto(ana.id)], clave: UUID(), resp: [] }));
      const nB = await S.pedirPz(beto.id, { negocio: YONKE, svc: svPz[0], negocios: [NEG], pieza: 'Alternador', parte: 'AL-1234', lado: 'izq', nota: 'Es para el motor 1.8.', clave: UUID() });
      const nC = await S.pedirPz(cris.id, { negocio: YONKE, svc: svPz[1], negocios: [NEG], pieza: 'Espejo lateral', lado: 'der', clave: UUID() });
      ok(nA.ok && nB.ok && nC.ok, `el servidor crea la cotización y las dos piezas (${nA.numero}, ${nB.numero}, ${nC.numero})`);
      if (!(nA.ok && nB.ok && nC.ok)) { console.log(nA, nB, nC); continue; }
      const c = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      await entrar(p, DUENO);
      // Otras tres que el taller ya contestó por el servidor: una pieza con su precio vencido, una cotización «no lo hacemos» y una «hay que verlo».
      const dora = await usuario('Dora'), eli = await usuario('Eli'), fer = await usuario('Fer');
      const nD = await S.pedirPz(dora.id, { negocio: YONKE, svc: svPz[2], negocios: [NEG], pieza: 'Bomba de agua', nota: 'Para el mismo carro.', clave: UUID() });
      const nE = await S.pedirPq(eli.id, { negocio: FICHA, svc: svCot, negocios: [NEG], nota: 'Rayones en la tapa.', fotos: [await foto(eli.id)], clave: UUID(), resp: [] });
      const nF = await S.pedirPq(fer.id, { negocio: FICHA, svc: svCot, negocios: [NEG], nota: 'Ruido raro al frenar.', fotos: [await foto(fer.id)], clave: UUID(), resp: [] });
      ok(nD.ok && nE.ok && nF.ok, `el servidor crea otras tres (${nD.numero}, ${nE.numero}, ${nF.numero})`);
      if (!(nD.ok && nE.ok && nF.ok)) { console.log(nD, nE, nF); continue; }
      const actor = (await v1(`select m.user_id::text as id from business_members m where m.business_id = $1 and m.status = 'active' order by m.user_id limit 1`, [NEG])).id;
      const rD = await S.responderSolicitud(NEG, nD.numero, actor, { que: 'ten', pz: { precio: 5000, cond: 'usada', gar: 10 } });
      const rE = await S.responderSolicitud(NEG, nE.numero, actor, { que: 'no' });
      const rF = await S.responderSolicitud(NEG, nF.numero, actor, { que: 'see', lo: 10000, hi: 40000, nota: 'Hay que revisarlo.' });
      ok(rD.ok && rE.ok && rF.ok, 'el taller las contesta (la tengo, no lo hacemos, hay que verlo)');
      await q(`update request_targets t set reply = jsonb_set(t.reply, '{hasta}', to_jsonb(to_char(now() - interval '2 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))) from service_requests r where r.id = t.request_id and r.number = $1`, [nD.numero]);
      // La captura de la página entera con el viewport alto (la barra de abajo y la cabecera fijas quedan donde van: abajo y arriba) y sin la insignia del servidor de desarrollo.
      const cap = async (nom) => {
        if (!FOTOS) return;
        await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' }).catch(() => {});
        const alto = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
        await p.setViewportSize({ width: V.w, height: Math.min(Math.max(alto, V.h), 6000) });
        await p.waitForTimeout(250); // un respiro corto para que el diseño se acomode al nuevo alto
        await p.screenshot({ path: `${FOTOS}/${nom}-${V.k}.png`, fullPage: true });
        await p.setViewportSize({ width: V.w, height: V.h });
      };
      // En el teléfono, el contenido ancho agranda el viewport: se compara con el ancho del dispositivo, no con innerWidth.
      const sinDesborde = async () => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); // contra la ventana real: en la corrida por dispositivo el ancho es el del dispositivo, no V.w
      const abrir = async (num) => { await p.goto(`${B}/panel/${NEG}/hoy?det=sol:${num}`, { waitUntil: 'networkidle' }); await detalleOPagina(p).getByText(`#${num}`).first().waitFor({ timeout: 60000 }); };
      const D = () => detalleOPagina(p);
      const texto = async () => (await D().innerText()).replace(/\s+/g, ' ');
      const PAG = 5; // «Respondidas» muestra 5 y cada «Ver más» trae 5 más
      const filasResp = () => p.getByText(/^(Pieza|Presupuesto|Pre-estimado) #[PQZ]-\d+$/);
      // Abre las primeras páginas de «Respondidas» (cada «Ver más» trae PAG más): las de esta corrida son las más nuevas y caben en las primeras tres.
      const abrirTodas = async (paginas = 2) => {
        for (let i = 0; i < paginas; i++) {
          const b = p.getByRole('button', { name: 'Ver más' }); // GUARDIAN-OK: «Ver más» de «Respondidas» es de Hoy, sin detalle abierto
          if (!(await b.count())) return;
          const n = await filasResp().count();
          await b.first().scrollIntoViewIfNeeded(); await b.first().click();
          await p.waitForFunction((k) => (document.body.innerText.match(/(Pieza|Presupuesto|Pre-estimado) #[PQZ]-\d+/g) ?? []).length > k, n, { timeout: 60000 });
        }
      };
      const manda = async () => { const r = p.waitForResponse((x) => x.request().method() === 'POST' && !!x.request().headers()['next-action'], { timeout: 60000 }); await D().getByRole('button', { name: 'Mandar respuesta' }).click(); await r; };

      parte('1 · Hoy y la cotización de Auto');
      await p.goto(`${B}/panel/${NEG}/hoy`, { waitUntil: 'networkidle' });
      await p.getByText(`#${nA.numero}`).first().waitFor({ timeout: 60000 });
      ok(await p.getByText(`#${nB.numero}`).first().isVisible(), 'Hoy lista la cotización y la pieza que esperan');
      ok(/ESPERA TU RESPUESTA/.test(await p.locator('body').innerText()), 'la pieza dice «ESPERA TU RESPUESTA»');
      await cap('panel-hoy');
      await abrir(nA.numero);
      let t = await texto();
      ok(/honda Civic/i.test(t) && /Golpe en la puerta del chofer/.test(t), 've el vehículo y la nota de la cotización');
      ok(!/VISITA PARA MEDIR/i.test(t) && !/DÓNDE\b/.test(t) && !/CASA/.test(t), 'sin «Visita para medir», sin áreas ni casa');
      ok(!/\b570\d{7}\b|\(570\)/.test(t) && !/Calle|Street/i.test(t), 'sin teléfono ni dirección de la persona');
      await cap('panel-cotizacion-form');
      ok(!/Pon desde y hasta/.test(t), 'el formulario del rango, vacío, no trae aviso');
      await D().getByRole('button', { name: 'Mandar respuesta' }).click();
      ok(/Pon desde y hasta/.test(await texto()), 'al intentar mandar vacío sale «Pon desde y hasta»');
      ok(sql(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nA.numero}' and t.business_id = '${NEG}'`) === 'sent', 'y no se mandó nada: el destino sigue «sent»');
      await D().getByLabel('DESDE · DÓLARES').fill('180'); await D().getByLabel('HASTA · DÓLARES').fill('260');
      await D().getByLabel('LO QUE INCLUYE · UNA COSA POR LÍNEA').fill('Reparar la puerta\nPintura');
      await cap('panel-cotizacion');
      await manda();
      await p.waitForLoadState('networkidle');
      await abrir(nA.numero);
      t = await texto();
      ok(/Mandaste el rango/.test(t) && /\$180/.test(t) && /\$260/.test(t), 'la cotización queda respondida con su rango');
      ok(/rng/.test(sql(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nA.numero}' and t.business_id = '${NEG}'`)), 'en la base: el destino quedó «rng»');
      await cap('panel-cotizacion-respondida');

      parte('2 · La pieza: «la tengo»');
      await abrir(nB.numero);
      t = await texto();
      ok(/Alternador/.test(t) && /AL-1234/.test(t) && /Izquierdo/.test(t), 've qué pieza, su número de parte y el lado');
      ok(/Es para el motor 1\.8/.test(t), 've la nota');
      ok(!/Pon el precio exacto/.test(await texto()), 'el formulario de la pieza, vacío, no trae el aviso «Pon el precio exacto»');
      await cap('panel-pieza-form');
      await D().getByRole('button', { name: 'Mandar respuesta' }).click();
      ok(/Pon el precio exacto/.test(await texto()), 'al intentar mandar vacío sale «Pon el precio exacto»');
      ok(sql(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nB.numero}' and t.business_id = '${NEG}'`) === 'sent', 'y no se mandó nada: el destino sigue «sent»');
      await D().getByLabel('PRECIO EXACTO · DÓLARES').fill('0');
      await D().getByLabel('GARANTÍA · DÍAS').fill('30');
      ok(/Pon el precio exacto/.test(await texto()), 'con precio 0 sale el mensaje «Pon el precio exacto»');
      await D().getByRole('button', { name: 'Mandar respuesta' }).click();
      ok(/Pon el precio exacto/.test(await texto()) && sql(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nB.numero}' and t.business_id = '${NEG}'`) === 'sent', 'con precio 0, «Mandar respuesta» no manda y el mensaje sigue');
      await cap('panel-pieza-precio-cero');
      await D().getByLabel('PRECIO EXACTO · DÓLARES').fill('85.50');
      await D().getByRole('button', { name: 'Usada' }).click();
      await D().getByLabel('TU MENSAJE · OPCIONAL').fill('Es la original, la aparto con gusto.');
      await cap('panel-pieza');
      ok(await D().getByRole('button', { name: 'Mandar respuesta' }).isEnabled(), 'con precio, condición y garantía se puede mandar');
      await manda();
      await p.waitForLoadState('networkidle');
      const rb = sql(`select t.status || '|' || (t.reply->>'precio') || '|' || (t.reply->>'cond') || '|' || (t.reply->>'gar') || '|' || coalesce(t.reply->>'dias', 'sin') from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nB.numero}' and t.business_id = '${NEG}'`);
      ok(rb === 'ten|8550|usada|30|sin', `en la base: ten, 8550 centavos, usada, 30 días, sin «dias» (${rb})`);
      await abrir(nB.numero);
      ok(/la tienes/.test(await texto()) && /\$85\.50/.test(await texto()), 'el detalle repite lo que respondió');

      parte('3 · «La consigo» pide los días');
      await abrir(nC.numero);
      await D().getByRole('button', { name: 'La consigo' }).click();
      await D().getByLabel('PRECIO EXACTO · DÓLARES').fill('40');
      await D().getByLabel('GARANTÍA · DÍAS').fill('90');
      ok(!/Los días para conseguirla van de/.test(await texto()), 'el campo de los días, sin tocar, no trae su aviso todavía');
      await D().getByRole('button', { name: 'Mandar respuesta' }).click();
      ok(/Los días para conseguirla van de 1 a 60/.test(await texto()), 'al intentar mandar sin los días dice cuántos días caben');
      ok(sql(`select t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nC.numero}' and t.business_id = '${NEG}'`) === 'sent', 'y sin los días no se manda: el destino sigue «sent»');
      await D().getByLabel('DÍAS PARA CONSEGUIRLA').fill('5');
      await manda();
      await p.waitForLoadState('networkidle');
      const rc = sql(`select t.status || '|' || (t.reply->>'precio') || '|' || (t.reply->>'dias') from request_targets t join service_requests r on r.id = t.request_id where r.number = '${nC.numero}' and t.business_id = '${NEG}'`);
      ok(rc === 'con|4000|5', `en la base: con, 4000 centavos, 5 días (${rc})`);

      parte('4 · Respondidas');
      await p.goto(`${B}/panel/${NEG}/hoy`, { waitUntil: 'networkidle' });
      await p.getByText('RESPONDIDAS').first().waitFor({ timeout: 60000 });
      ok(await sinDesborde(), 'Hoy no se sale del ancho de la pantalla (sin desplazamiento de lado)');
      const n1 = await filasResp().count();
      ok(n1 === PAG, `la primera página trae ${PAG} (${n1})`);
      ok(await p.getByRole('button', { name: 'Ver más' }).isVisible(), 'hay «Ver más»');
      const prim = await filasResp().first().innerText();
      ok(prim.endsWith(nC.numero), `lo más nuevo primero (${prim})`);
      ok(await p.getByText('VISTA').first().isVisible(), 'una respondida dice «VISTA»');
      const lineas = (await p.locator('body').innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
      const iC = lineas.findIndex((x) => x === `Pieza #${nC.numero}`);
      const filaC = lineas.slice(iC, iC + 6).join(' ');
      ok(iC >= 0 && /en 5 días/.test(filaC) && /\$40/.test(filaC), `«la consigo» dice «en 5 días» y su precio en su fila (${filaC})`);
      await cap('panel-respondidas');
      await p.getByRole('button', { name: 'Ver más' }).scrollIntoViewIfNeeded();
      await p.getByRole('button', { name: 'Ver más' }).click();
      await p.waitForFunction((n) => document.body.innerText.match(/(Pieza|Presupuesto|Pre-estimado) #[PQZ]-\d+/g)?.length > n, n1, { timeout: 60000 });
      const n2 = await filasResp().count();
      ok(n2 === n1 + PAG, `«Ver más» trae ${PAG} más (${n1} → ${n2})`);
      const nums = (await filasResp().allInnerTexts()).map((x) => x.split('#')[1]);
      ok(new Set(nums).size === nums.length, `«Ver más» no repite filas (${nums.length} filas, ${new Set(nums).size} distintas)`);
      const dbOrden = sql(`select r.number from request_targets t join service_requests r on r.id = t.request_id where t.business_id = '${NEG}' and t.answered_at is not null and r.mode in ('pre', 'pq', 'pz') order by t.answered_at desc, t.id desc limit ${nums.length}`).split('\n');
      ok(JSON.stringify(dbOrden) === JSON.stringify(nums), 'las dos páginas van en el orden de la base: lo más nuevo primero');
      await abrirTodas(1);
      ok((await filasResp().count()) === 3 * PAG, `la tercera página trae otras ${PAG} (${await filasResp().count()})`);
      const cuerpo = await p.locator('body').innerText();
      ok(/NO LA TIENES/.test(cuerpo), 'lo que respondió «no» a una pieza dice «NO LA TIENES»');
      ok(/NO LO HACES/.test(cuerpo), 'lo que respondió «no» a una cotización dice «NO LO HACES»');
      ok(/VENCIDA/.test(cuerpo), 'la pieza con el precio vencido dice «VENCIDA»');
      ok(await sinDesborde(), 'la lista completa tampoco se sale del ancho');
      await cap('panel-respondidas-mas');

      parte('5 · Se cierra una: su detalle ya no muestra a la persona');
      const cc = await S.solicitudCliente(ana.id, nA.numero, 'cancelar');
      ok(cc.ok, 'la persona cancela la cotización');
      await abrir(nA.numero);
      t = await texto();
      ok(/Esta solicitud ya se cerró\./.test(t), 'dice «Esta solicitud ya se cerró.»');
      ok(!/Ana/.test(t) && !/honda/i.test(t) && !/Golpe en la puerta/.test(t) && !/C2P123/.test(t), 'no hay nombre, vehículo, nota ni placa');
      ok(t.includes(nA.numero), 'sí queda el número');
      await cap('panel-cerrada');
      await p.goto(`${B}/panel/${NEG}/hoy`, { waitUntil: 'networkidle' });
      await p.getByText('RESPONDIDAS').first().waitFor({ timeout: 60000 });
      await abrirTodas();
      ok(await p.getByText('CERRADA').first().isVisible(), '«Respondidas» la marca «CERRADA»');

      await abrir(nD.numero);
      t = await texto();
      ok(/Vencida/.test(t) && /Tu respuesta ya venció/.test(t), 'la pieza con el precio vencido dice «Vencida» y «Tu respuesta ya venció.»');
      ok(/\$50 · Usada/.test(t) && !/Dora/.test(t) && !/Bomba de agua/.test(t) && !/Para el mismo carro/.test(t) && !/honda/i.test(t) && !/C2P123/.test(t), 'queda su propia respuesta y nada de la persona (nombre, pieza, nota, vehículo, placa)');
      await cap('panel-vencida');
      await abrir(nE.numero);
      t = await texto();
      ok(/Dijiste que no/.test(t) && !/Eli/.test(t) && !/Rayones/.test(t) && !/honda/i.test(t), 'la que dijo «no lo hacemos» queda cerrada y sin nada de la persona');
      await abrir(nF.numero);
      t = await texto();
      ok(/Se cierra con el diagnóstico en tu taller\./.test(t) && !/visita/i.test(t), '«Hay que verlo» en Auto: «Se cierra con el diagnóstico en tu taller.», sin hablar de visita');
      ok(/Ruido raro al frenar/.test(t), 'con su respuesta vigente sigue viendo lo de la persona');
      await cap('panel-hay-que-verlo');

      parte('6 · El apartado de la pieza');
      const dias = (await AP.opcionesPieza(beto.id, nB.numero, NEG));
      ok(!!dias && dias.dias.length > 0, 'la persona puede apartar con la respuesta');
      const dia = dias.dias.find((d) => (d.horas ?? []).length) ?? dias.dias[0];
      const ap = await AP.apartarPieza(beto.id, { numero: nB.numero, negocio: NEG, dia: dia.f, hora: (dia.horas ?? [])[0] ?? 600, clave: UUID() }, 'pruebas');
      ok(ap.ok, `se aparta (${ap.ok ? ap.numero : ap.msg.es})`);
      if (ap.ok) {
        await p.goto(`${B}/panel/${NEG}/hoy`, { waitUntil: 'networkidle' });
        await p.getByText(`#${ap.numero}`).first().waitFor({ timeout: 60000 });
        ok(true, 'el apartado sale en Hoy, donde el panel ya muestra los apartados');
        await p.goto(`${B}/panel/${NEG}/hoy?det=apt:${ap.numero}`, { waitUntil: 'networkidle' });
        await D().getByText(`#${ap.numero}`).first().waitFor({ timeout: 60000 });
        t = await texto();
        ok(/Alternador/.test(t) && /Pieza/.test(t) && /\$85\.50/.test(t), 'el detalle del apartado lleva el nombre de la pieza y su precio');
        await cap('panel-apartado-pieza');
        await p.goto(`${B}/panel/${NEG}/hoy`, { waitUntil: 'networkidle' });
        await p.getByText('RESPONDIDAS').first().waitFor({ timeout: 60000 });
        await abrirTodas();
        await p.getByText('ELEGIDA').first().waitFor({ timeout: 60000 });
        ok(true, '«Respondidas» marca la pieza «ELEGIDA»');
      }
      ok(errores.length === 0, `sin errores de página (${errores.slice(0, 2).join(' | ')})`);
      await c.close();
    }

    parte('7 · Un negocio de Hogar sigue viendo «Visita para medir»');
    const dani = await usuario('Dani');
    const dir = (await v1(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ($1::uuid, 'casa', '100 Calle de Prueba', '18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, 'numero', 'hzl', true) returning id::text as id`, [dani.id])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1::uuid, $2::uuid, 'dueno', true)`, [dani.id, dir]);
    const svH = (await v1(`select i.id::text as id from items i where i.business_id = $1 and i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live' order by i.id limit 1`, [HOGAR]))?.id;
    const gh = await v1(`select status, modules_off from businesses where id = $1`, [HOGAR]);
    await q(`update businesses set modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = $1`, [HOGAR]);
    const nH = svH ? await S.pedirPq(dani.id, { negocio: HOGAR, svc: svH, negocios: [HOGAR], nota: 'Se rompió el tubo de la cocina, quiero precio.', areas: ['cocina'], fotos: [await foto(dani.id)], clave: UUID() }) : { ok: false, msg: { es: 'sin servicio' } };
    ok(nH.ok, `el servidor crea la cotización de Hogar (${nH.ok ? nH.numero : nH.msg.es})`);
    if (nH.ok) {
      const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage();
      await entrar(p, DUENO_HOGAR);
      await p.goto(`${B}/panel/${HOGAR}/hoy?det=sol:${nH.numero}`, { waitUntil: 'networkidle' });
      await detalleOPagina(p).getByText(`#${nH.numero}`).first().waitFor({ timeout: 60000 });
      const t = (await detalleOPagina(p).innerText()).replace(/\s+/g, ' ');
      ok(/VISITA PARA MEDIR/i.test(t), 'el negocio de Hogar ve «Visita para medir»');
      if (FOTOS) await p.screenshot({ path: `${FOTOS}/panel-hogar-telefono.png`, fullPage: true });
      await c.close();
    }
    if (gh) await q(`update businesses set modules_off = $2::jsonb where id = $1`, [HOGAR, JSON.stringify(gh.modules_off ?? {})]);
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
