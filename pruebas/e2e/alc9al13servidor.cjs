// 14 dic (9al-13; plan alcohol.md §7.1, §7.2, §7.4; migración 0443) · Las dos RUTAS de la constancia RAMP con su código REAL (app/api/alcohol/ramp y
// app/api/alcohol/ramp/[id], lib/alcohol-ramp, lib/entrega-privada, lib/alcohol-entrega) cargado por pruebas/lib/ts-servidor.cjs, contra la base de la
// corrida (la app con su sesión REAL de tolatino_app). La sesión, el acceso al panel y la recepción del archivo son dobles (los mide su propia prueba);
// el almacén, en memoria.
//   1. Subir (POST): sin mismo origen 403; sin sesión 401; sin acceso a Entrega, en solo lectura o con el acceso de otra persona 403; con «alcohol.entrega»
//      apagada en la ciudad 403 (el texto lo dice); un repartidor que no es de ESE negocio 400; todo en regla 200, nace en revisión, con su renglón de
//      auditoría en la misma transacción (y sin la llave del archivo en él).
//   2. Ver (GET /api/alcohol/ramp/<id>?h&f): sin sesión del equipo, con la firma de otra persona, vencida o tocada, o sin «aprobar», el MISMO 404 privado;
//      con todo en regla 200, la foto en caja de arena y «private, no-store», y queda en la auditoría; un PDF sale como descarga; si el archivo falta, el
//      mismo 404 (nunca 500) y sin renglón de que alguien vio algo; quien es del negocio de la constancia, el mismo 404.
//   1b. Una fecha que no existe o a más de 5 años: 400 antes de abrir el archivo.
// Precondiciones propias (corre dos veces seguidas): su negocio, su gente y sus constancias (sufijo al azar); no enciende banderas en la base (la bandera
// de la ciudad se lee por un doble de la consulta, solo en la ruta de subir).
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), CIU = 'hzl';
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.AUTH_SECRET = process.env.AUTH_SECRET || `prueba-${RUN}-${crypto.randomBytes(16).toString('hex')}`;

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const DA = cargar('apps/web/lib/db.ts');
const dbApp = DA.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];

const AC = cargar('apps/web/lib/acceso-db.ts', { './db': DA });
const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': AC });
const ID = cargar('apps/web/lib/alcohol-id.ts', { './acceso-db': AC, './alcohol-edad': ED });
// Lo de la constancia en alcohol-entrega no toca el reparto ni el dinero: esas piezas van vacías.
const AE = cargar('apps/web/lib/alcohol-entrega.ts', { './acceso-db': AC, './alcohol-id': ID, './db': DA, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': {}, './cobros': {}, './repartidor': {},
  './cupon-seguidores': {}, './dinero-alertas': {} });
const ALM = new Map();
const medios = { mediosListos: () => true, guardarObjeto: async (k, b, tipo) => { ALM.set(k, { b, tipo }); }, guardarArchivo: async (k, ruta, tipo) => { ALM.set(k, { b: fs.readFileSync(ruta), tipo }); }, borrarObjeto: async (k) => { ALM.delete(k); },
  abrirObjeto: async (k) => { const o = ALM.get(k); return o ? { estado: 200, etag: '"x"', cuerpo: new Blob([o.b]).stream(), largo: o.b.length } : null; } };
const PP = cargar('apps/web/lib/repartidor-papeles.ts', { './db': DA, './formato-imagen': {}, './admin': {}, './acceso-db': AC, './medios': {}, './su-persona': {}, './antecedentes-proveedor': {} });
const ES = cargar('apps/web/lib/alcohol-ramp-estado.ts', { './alcohol-entrega': AE, './db': DA });
const RA = cargar('apps/web/lib/alcohol-ramp.ts', { './acceso-db': AC, './db': DA, './alcohol-entrega': AE, './alcohol-ramp-estado': ES, './medios': medios, './repartidor-papeles': { pdfActivo: PP.pdfActivo },
  './barrido-uno': cargar('apps/web/lib/barrido-uno.ts') });

// La sesión y el acceso: dobles que la prueba cambia (quién está, qué parte del panel tiene, si es del mismo origen y si la bandera está encendida).
const SES = { yo: null, staff: null, acceso: null, origen: true, flag: false, recibidos: 0, topes: [] };
const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId, a.city ?? null, a.after ?? null]);
const VER = cargarApp('apps/web/app/api/alcohol/ramp/[id]/route.ts', {
  '@/lib/admin': { staff: async () => SES.staff, auditar }, '@/lib/db': { tx: DA.tx }, '@/lib/alcohol-ramp': RA, 'apps/web/lib/medios.ts': { abrirObjeto: medios.abrirObjeto } });
// La recepción del archivo (lib/subida.ts, con su tope y su turno, la mide su prueba): aquí el multipart se lee entero y se escribe al disco como ella.
const conFotoSubida = async (req, o, hacer) => {
  SES.recibidos++;
  const fd = await req.formData(), a = fd.get(o.campo);
  if (!a || typeof a === 'string') return o.sinArchivo({});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alc9al13s-')), ruta = path.join(dir, 'foto');
  try {
    fs.writeFileSync(ruta, Buffer.from(await a.arrayBuffer()));
    const f = { ruta, bytes: fs.statSync(ruta).size, tipo: a.type, textos: Object.fromEntries((o.textos ?? []).map((k) => [k, String(fd.get(k) ?? '')])) };
    return (o.antes ? await o.antes(f) : null) ?? (await hacer(f));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
const dbRuta = { db: () => ({ query: (t, v) => (/flag_en_ciudad\('alcohol\.entrega'/.test(t) ? Promise.resolve({ rows: [{ on: SES.flag }], rowCount: 1 }) : dbApp.query(t, v)) }) };
const SUB = cargarApp('apps/web/app/api/alcohol/ramp/route.ts', {
  '@/lib/cuenta': { mismoOrigen: async () => SES.origen, yo: async () => SES.yo }, '@/lib/db': dbRuta, '@/lib/medios': { mediosListos: medios.mediosListos },
  '@/lib/panel': { accesoPanel: async (id, parte) => (SES.acceso && SES.acceso.negocio.id === id && SES.acceso.partes.includes(parte) ? SES.acceso : null) }, '@/lib/alcohol-ramp': RA, '@/lib/subida': { conFotoSubida },
  // Seguridad · S-08 · El tope compartido: la MISMA ventana de la base (tope_sumar, rate_counters), con la llave de la prueba (sin la huella del entorno).
  '@/lib/topes': { dentroDelTope: async (scope, k, tope, v) => { SES.topes.push([scope, k, tope, v]); return (await dbApp.query(`select tope_sumar($1, $2, $3::int, 1) as n`, [scope, `al13s-${RUN}-${k}`, v])).rows[0].n <= tope; } } });
const subir = async (archivo, textos) => {
  // Seguridad · S-08 · negocio, repartidor y vencimiento en la dirección; el cuerpo solo trae el archivo (como el panel).
  const fd = new FormData();
  if (archivo) fd.append('constancia', new Blob([archivo.b], { type: archivo.tipo }), archivo.nombre);
  const r = await SUB.POST(new NextRequest(`http://localhost/api/alcohol/ramp?${new URLSearchParams(textos)}`, { method: 'POST', body: fd }));
  return { st: r.status, j: await r.json().catch(() => null) };
};
const ver = async (url) => { const u = new URL(url, 'http://localhost'); return VER.GET(new NextRequest(u), { params: Promise.resolve({ id: u.pathname.split('/').pop() }) }); };
const rol = (id, cities, permisos) => ({ id, cities, puede: (s, a) => permisos.includes(`${s}.${a}`) });
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const p2 = (n) => String(n).padStart(2, '0');

async function main() {
  const t0 = Date.now();
  const persona = async (n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Al13s', $3, true) returning id::text`, [await telNuevo(), n, CIU])).id;
  const [duena, fede, dario, eva, ivo] = [await persona('Duena'), await persona('Fede'), await persona('Dario'), await persona('Eva'), await persona('Ivo')];
  const B = `a9al13s-${RUN}`, B2 = `a9al13t-${RUN}`;
  for (const [b, tel] of [[B, '+15705550145'], [B2, '+15705550146']])
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ($1, $2, 'NEG-FOOD', $3, 'active', '{pedidos}', $4, '18 N Wyoming St, Hazleton PA 18201', $5::uuid)`, [b, CIU, `Prueba ${b}`, tel, duena]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $3::uuid, 'owner', 'Duena Al13s', 'active'), ($2, $3::uuid, 'owner', 'Duena Al13s', 'active'), ($1, $4::uuid, 'staff', 'Fede Al13s', 'active')`, [B, B2, duena, fede]);
  for (const u of [eva, ivo]) await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [u]);
  const dDario = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2::uuid, 'Dario Al13s', $3, 'active', true) returning id::text`, [B, dario, await telNuevo()])).id;
  const dOtro = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2::uuid, 'Fede Al13s', $3, 'active', true) returning id::text`, [B2, fede, await telNuevo()])).id;
  const hoy = (await q1(`select fecha_en_ciudad($1, now())::text as h`, [CIU])).h;
  const dia = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
  const sharp = require(require.resolve('sharp', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
  const FOTO = { b: await sharp({ create: { width: 500, height: 320, channels: 3, background: { r: 220, g: 225, b: 215 } } }).jpeg().toBuffer(), tipo: 'image/jpeg', nombre: 'constancia.jpg' };
  const PDF = { b: Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'), tipo: 'application/pdf', nombre: 'c.pdf' };
  const acceso = (yo, o = {}) => ({ negocio: { id: B, city_id: CIU }, yo: { id: yo }, soloVer: !!o.soloVer, partes: o.partes ?? ['dlv', 'ord'] });
  const T = { negocio: B, repartidor: dDario, vence: dia(300) };
  const filas = async () => (await q1(`select count(*)::int as n from driver_alcohol_certs where business_id = $1`, [B])).n;

  console.log('1 · Subir la constancia (POST /api/alcohol/ramp)');
  SES.yo = { id: duena }; SES.acceso = acceso(duena); SES.flag = false; SES.origen = false;
  const s0 = await subir(FOTO, T);
  ok(s0.st === 403, `sin mismo origen: 403 (${s0.st})`);
  SES.origen = true; SES.yo = null;
  const s1 = await subir(FOTO, T);
  ok(s1.st === 401 && s1.j?.mensaje?.es && s1.j?.mensaje?.en, `sin sesión: 401 con su texto ES/EN (${s1.st})`);
  SES.yo = { id: fede }; SES.acceso = { ...acceso(fede), partes: ['ord'] };
  const s2 = await subir(FOTO, T);
  SES.acceso = acceso(fede, { soloVer: true });
  const s3 = await subir(FOTO, T);
  SES.yo = { id: fede }; SES.acceso = acceso(duena);
  const s4 = await subir(FOTO, T);
  ok(s2.st === 403 && s3.st === 403 && s4.st === 403 && (await filas()) === 0, `sin la parte Entrega, en solo lectura o con el acceso de otra persona: 403 y nada se guarda (${s2.st}/${s3.st}/${s4.st})`);
  SES.yo = { id: duena }; SES.acceso = acceso(duena);
  const s5 = await subir(FOTO, T);
  ok(s5.st === 403 && /no está disponible/.test(s5.j?.mensaje?.es ?? '') && /not available/.test(s5.j?.mensaje?.en ?? '') && (await filas()) === 0, `con «alcohol.entrega» apagada en la ciudad: 403 y lo dice (${s5.st})`);
  SES.flag = true;
  const s6 = await subir(FOTO, { ...T, repartidor: dOtro }), s6b = await subir(FOTO, { ...T, repartidor: 'x' });
  ok(s6.st === 400 && s6b.st === 400 && /no está activo/.test(s6.j?.mensaje?.es ?? '') && (await filas()) === 0, `el repartidor de otro negocio (o uno que no existe): 400 (${s6.st}/${s6b.st})`);
  const s7f = await subir(FOTO, { ...T, vence: '2027-02-30' }), s7g = await subir(FOTO, { ...T, vence: '2099-01-01' });
  ok(s7f.st === 400 && s7g.st === 400 && /5 años/.test(s7f.j?.mensaje?.es ?? '') && (await filas()) === 0, `una fecha que no existe, o a más de 5 años: 400 antes de abrir el archivo (${s7f.st}/${s7g.st})`);
  const s7 = await subir(null, T);
  ok(s7.st === 400 && (await filas()) === 0, `sin archivo: 400 (${s7.st})`);
  const n0 = ALM.size;
  const s8 = await subir(FOTO, T);
  const c8 = s8.j?.ok ? await q1(`select status, object_key as k, created_by::text as por from driver_alcohol_certs where id = $1::bigint`, [s8.j.id]) : null;
  const a8 = s8.j?.ok ? await q1(`select count(*)::int as n, max(after::text) as t from audit_entries where action = 'panel.alcohol_ramp_subir' and target_id = $1 and actor_id = $2`, [B, duena]) : null;
  ok(s8.st === 200 && c8?.status === 'review' && c8.por === duena && ALM.size === n0 + 1 && ALM.has(c8.k) && /^privado\/ramp\//.test(c8.k), `todo en regla: 200, nace en revisión y el archivo queda en privado/ramp/ (${s8.st})`);
  ok(a8?.n === 1 && /RAMP en revisión/.test(a8.t) && !/privado|object_key/.test(a8.t), 'deja su renglón de auditoría (sin la llave del archivo)');
  ok(!JSON.stringify(s8.j).includes('privado'), 'la respuesta no dice dónde quedó el archivo');

  console.log('1c · Seguridad · S-08: lo que decide, antes de recibir el archivo; tope por persona y hora');
  ok(SES.recibidos === 2 && s7.st === 400, `los 403/400 de permiso, bandera, repartidor y fecha contestan SIN recibir el archivo (lo recibieron ${SES.recibidos}: sin archivo y en regla)`);
  ok(SES.topes.length === 2 && SES.topes.every(([sc, k, t, v]) => sc === 'ramp_subir' && k === duena && t === RA.RAMP_SUBIDAS_HORA && v === 3600), 'cada subida que llega a recibir su archivo cuenta en la ventana de la hora de esa persona («ramp_subir», compartida)');
  await q(`select tope_sumar('ramp_subir', $1, 3600, $2)`, [`al13s-${RUN}-${duena}`, RA.RAMP_SUBIDAS_HORA]);
  const nA = ALM.size, nF = await filas(), rec0 = SES.recibidos;
  const sT = await subir(FOTO, T);
  ok(sT.st === 429 && sT.j?.mensaje?.es === RA.RAMP_TOPE_TEXTO.es && sT.j?.mensaje?.en === RA.RAMP_TOPE_TEXTO.en && ALM.size === nA && (await filas()) === nF && SES.recibidos === rec0,
    `pasado el tope (${RA.RAMP_SUBIDAS_HORA} por hora): 429 con su texto ES/EN, sin recibir el archivo y sin guardar nada (${sT.st})`);
  await q(`delete from rate_counters where scope = 'ramp_subir' and key_hash = $1`, [`al13s-${RUN}-${duena}`]);
  await q(`insert into rate_counters (scope, key_hash, window_start, n) values ('ramp_subir', $1, now() - interval '30 minutes', 1), ('qr', $1, now() - interval '30 minutes', 1)`, [`al13s-${RUN}-viejo`]);
  await q(`select topes_purgar()`);
  const vent = (await q(`select scope from rate_counters where key_hash = $1 order by scope`, [`al13s-${RUN}-viejo`])).map((x) => x.scope).join(',');
  ok(vent === 'ramp_subir', `el barrido de los topes guarda la ventana de la hora de «ramp_subir» y purga las de un minuto (${vent})`);
  await q(`delete from rate_counters where key_hash = $1`, [`al13s-${RUN}-viejo`]);

  console.log('2 · Ver el archivo (GET /api/alcohol/ramp/<id>)');
  const EVA = rol(eva, [], ['dlv.ver', 'dlv.aprobar']);
  const e1 = await RA.enlaceRamp(EVA, s8.j.id);
  const privado404 = (r) => r.status === 404 && r.headers.get('cache-control') === 'private, no-store';
  SES.staff = null;
  ok(privado404(await ver(e1.url)), 'sin sesión del equipo: 404 privado');
  SES.staff = rol(ivo, [], ['dlv.ver', 'dlv.aprobar']);
  ok(privado404(await ver(e1.url)), 'con la sesión de otra persona del equipo: el mismo 404');
  SES.staff = rol(eva, [], ['dlv.ver']);
  ok(privado404(await ver(e1.url)), 'sin «aprobar» (aunque la firma sea suya): el mismo 404');
  SES.staff = EVA;
  const tocada = e1.url.replace(/f=(.)/, (_x, c) => `f=${c === 'a' ? 'b' : 'a'}`);
  ok(privado404(await ver(tocada)) && privado404(await ver(e1.url.replace(/h=\d+/, `h=${Math.floor(Date.now() / 1000) - 5}`))) && privado404(await ver(`/api/alcohol/ramp/${s8.j.id}`)), 'firma tocada, vencida o sin firma: el mismo 404');
  const vistas0 = (await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.ver' and actor_id = $1`, [eva])).n;
  const r1 = await ver(e1.url);
  const b1 = Buffer.from(await r1.arrayBuffer());
  ok(r1.status === 200 && r1.headers.get('content-type') === 'image/jpeg' && r1.headers.get('cache-control') === 'private, no-store' && /^sandbox;/.test(r1.headers.get('content-security-policy') ?? '')
    && r1.headers.get('content-disposition') === 'inline' && b1.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), 'quien revisa, con su enlace: 200, la foto, en caja de arena y sin guardarse');
  ok((await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.ver' and actor_id = $1 and target_id = $2`, [eva, dario])).n === vistas0 + 1, 'y queda en la auditoría que el equipo la vio');
  // Lo suyo: Ivo entra al equipo del negocio; su propio enlace ya no abre (el mismo 404).
  const IVO = rol(ivo, [], ['dlv.ver', 'dlv.aprobar']), eI = await RA.enlaceRamp(IVO, s8.j.id);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'staff', 'Ivo Al13s', 'active', '{ord}')`, [B, ivo]);
  SES.staff = IVO;
  ok(!!eI && privado404(await ver(eI.url)), 'del equipo del negocio de la constancia: el mismo 404 aunque traiga su propio enlace');
  SES.staff = EVA;
  const s9 = await subir(PDF, T);
  const e9 = s9.j?.ok ? await RA.enlaceRamp(EVA, s9.j.id) : null;
  const r9 = e9 ? await ver(e9.url) : null;
  ok(s9.st === 200 && r9?.status === 200 && r9.headers.get('content-type') === 'application/pdf' && r9.headers.get('content-disposition') === 'attachment; filename="constancia-ramp.pdf"', 'un PDF sale como descarga');
  const k9 = (await q1(`select object_key as k from driver_alcohol_certs where id = $1::bigint`, [s9.j.id])).k;
  ALM.delete(k9);
  const vistas1 = (await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.ver' and actor_id = $1`, [eva])).n;
  ok(privado404(await ver((await RA.enlaceRamp(EVA, s9.j.id)).url)) && (await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.ver' and actor_id = $1`, [eva])).n === vistas1,
    'si el archivo falta: el mismo 404 (nunca 500) y ningún renglón de que alguien vio algo');

  console.log('3 · Seguridad · S-08: la foto de la constancia que ya no vale sale del almacén a los 30 días');
  // Las fechas viejas no se pueden escribir por las funciones (ponen la hora de la base): solo ellas se escriben así, con la regla de escritura apagada.
  const conReplica = async (f) => { const c = await db.connect(); try { await c.query('begin'); await c.query(`set local session_replication_role = replica`); await f(c); await c.query('commit'); }
    catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  const viejas = [['rejected', 31], ['withdrawn', 40], ['withdrawn', 10], ['rejected', 29]];
  const ids3 = [];
  await conReplica(async (c3) => {
    for (const [st, dias] of viejas) {
      const k = `privado/ramp/${crypto.randomUUID()}.jpg`; ALM.set(k, { b: FOTO.b, tipo: 'image/jpeg' });
      ids3.push((await c3.query(`insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, status, reject_code, created_by, reviewed_by, reviewed_at, ended_at, ended_by, created_at)
        values ($1::uuid, $2::bigint, $3, $4, $5, $6::date, $7, $8, $9::uuid, $10::uuid, now() - make_interval(days => $11), $12::timestamptz, $13::uuid, now() - make_interval(days => $11 + 2)) returning id::text`,
        [dario, dDario, B, CIU, k, dia(100), st, st === 'rejected' ? 'ilegible' : null, duena, st === 'withdrawn' ? null : eva, dias, st === 'rejected' ? null : new Date(Date.now() - dias * 864e5).toISOString(), st === 'withdrawn' ? duena : null])).rows[0].id);
    }
    // Una APROBADA cuya fecha ya pasó (la de Fede en el otro negocio): la pasa a «expired» el barrido, no la prueba.
    const k = `privado/ramp/${crypto.randomUUID()}.jpg`; ALM.set(k, { b: FOTO.b, tipo: 'image/jpeg' });
    ids3.push((await c3.query(`insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, status, created_by, reviewed_by, reviewed_at, created_at)
      values ($1::uuid, $2::bigint, $3, $4, $5, $6::date, 'approved', $7::uuid, $8::uuid, now() - interval '400 days', now() - interval '401 days') returning id::text`, [fede, dOtro, B2, CIU, k, dia(-40), duena, eva])).rows[0].id);
  });
  const llave = async (id) => (await q1(`select object_key as k, purged_at is not null as p, status as st, ended_at > now() - interval '5 minutes' as recien from driver_alcohol_certs where id = $1::bigint`, [id]));
  const vivas0 = [s8.j.id, s9.j.id];
  const ant = await Promise.all([...ids3, ...vivas0].map(llave));
  const enl = await RA.enlaceRamp(EVA, ids3[0]);
  await RA.purgarRamp();
  const des = await Promise.all([...ids3, ...vivas0].map(llave));
  const purg = des.map((x) => x.p);
  ok(purg.join() === 'true,true,false,false,false,false,false', `rechazada de 31 días y retirada de 40: purgadas; retirada de 10, rechazada de 29, la aprobada recién vencida, la retirada al renovar y la que está en revisión: no (${purg.join()})`);
  ok(des[4].st === 'expired' && des[4].recien === true, `la aprobada cuya fecha pasó queda «expired» por el barrido y su plazo empieza ahora (${des[4].st})`);
  ok(!ALM.has(ant[0].k) && !ALM.has(ant[1].k) && ALM.has(ant[2].k) && ALM.has(ant[3].k) && ALM.has(ant[4].k) && ALM.has(ant[5].k), 'su archivo salió del almacén; el de las demás sigue');
  ok((await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.purgar' and target_id = $1 and after->'ref'->>'constancia' = any($2::text[]) and after::text not like '%privado%'`, [dario, [ids3[0], ids3[1]]])).n === 2,
    'cada purga deja su renglón de auditoría (sin la llave del archivo)');
  ok(!!enl && privado404(await ver(enl.url)) && (await RA.enlaceRamp(EVA, ids3[0])) === null, 'una constancia purgada: su enlace de antes da el mismo 404 y ya no se firma otro');
  await conReplica((c) => c.query(`update driver_alcohol_certs set ended_at = now() - interval '31 days' where id = $1::bigint`, [ids3[4]]));
  await RA.purgarRamp();
  ok((await llave(ids3[4])).p && !ALM.has(ant[4].k), 'pasados 30 días, la vencida también se purga');
  const marca = async () => JSON.stringify(await q(`select id::text, purged_at::text as p from driver_alcohol_certs where id = any($1::bigint[]) order by driver_alcohol_certs.id`, [[...ids3, ...vivas0]]));
  const aud = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'repartidor.ramp.purgar' and after->'ref'->>'constancia' = any($1::text[])`, [ids3])).n;
  const m0 = await marca(), a0 = await aud();
  await RA.purgarRamp();
  ok((await marca()) === m0 && (await aud()) === a0 && a0 === 3, `otra vuelta no vuelve a purgar ni a anotar nada de estas constancias (${a0} purgas)`);
  const rechaza = async (sqlTxt, v) => { try { await q(sqlTxt, v); return false; } catch { return true; } };
  ok(await rechaza(`update driver_alcohol_certs set purged_at = null where id = $1::bigint`, [ids3[0]]), 'la base no deja deshacer una purga');
  ok(await rechaza(`update driver_alcohol_certs set purged_at = now() where id = $1::bigint`, [s9.j.id]), 'la base no deja purgar una constancia en revisión');
  ok((await q1(`select alcohol_ramp_purgada($1::bigint) as ok`, [ids3[2]])).ok === false && !(await llave(ids3[2])).p, 'antes del plazo, alcohol_ramp_purgada no purga');
  // 0464 · Decisión del fundador (14 dic): la que estuvo APROBADA (la revisó el equipo) y después se retiró guarda su foto 365 días desde que se retiró.
  let apr = null;
  await conReplica(async (c3) => {
    const k = `privado/ramp/${crypto.randomUUID()}.jpg`; ALM.set(k, { b: FOTO.b, tipo: 'image/jpeg' });
    apr = (await c3.query(`insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, status, created_by, reviewed_by, reviewed_at, ended_at, ended_by, created_at)
      values ($1::uuid, $2::bigint, $3, $4, $5, $6::date, 'withdrawn', $7::uuid, $8::uuid, now() - interval '100 days', now() - interval '31 days', $7::uuid, now() - interval '101 days') returning id::text`,
      [dario, dDario, B, CIU, k, dia(100), duena, eva])).rows[0].id;
  });
  const kApr = (await llave(apr)).k;
  await RA.purgarRamp();
  ok(!(await llave(apr)).p && ALM.has(kApr) && (await q1(`select alcohol_ramp_purgada($1::bigint) as ok`, [apr])).ok === false,
    'una aprobada que se retiró hace 31 días no se purga (guarda su foto un año desde que se retiró)');
  await conReplica((c) => c.query(`update driver_alcohol_certs set ended_at = now() - interval '366 days', reviewed_at = now() - interval '400 days', created_at = now() - interval '401 days' where id = $1::bigint`, [apr]));
  await RA.purgarRamp();
  ok((await llave(apr)).p && !ALM.has(kApr), 'a los 366 días de retirada, la que estuvo aprobada sí se purga');
  const sinSistema = async (t) => { const c = await dbApp.connect(); try { await c.query(t, [ids3[2]]); return false; } catch { return true; } finally { c.release(); } };
  ok(await sinSistema(`select alcohol_ramp_purgada($1::bigint)`) && await sinSistema(`select alcohol_ramp_vencer(200 + 0 * $1::bigint::int)`), 'la app sin declararse como el barrido no puede marcar una purga ni vencer constancias (solo el sistema)');
  console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
}
main().catch((e) => { fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 800)}`); })
  .finally(async () => { await db.end().catch(() => undefined); await dbApp.end().catch(() => undefined); console.log(fallas ? `✗ alc9al13servidor: ${fallas} de ${checks} fallaron` : `✓ alc9al13servidor: ${checks} comprobaciones`); process.exit(fallas ? 1 : 0); });
