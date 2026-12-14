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
const RA = cargar('apps/web/lib/alcohol-ramp.ts', { './acceso-db': AC, './db': DA, './alcohol-entrega': AE, './alcohol-ramp-estado': ES, './medios': medios, './repartidor-papeles': { pdfActivo: PP.pdfActivo } });

// La sesión y el acceso: dobles que la prueba cambia (quién está, qué parte del panel tiene, si es del mismo origen y si la bandera está encendida).
const SES = { yo: null, staff: null, acceso: null, origen: true, flag: false };
const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId, a.city ?? null, a.after ?? null]);
const VER = cargarApp('apps/web/app/api/alcohol/ramp/[id]/route.ts', {
  '@/lib/admin': { staff: async () => SES.staff, auditar }, '@/lib/db': { tx: DA.tx }, '@/lib/alcohol-ramp': RA, 'apps/web/lib/medios.ts': { abrirObjeto: medios.abrirObjeto } });
// La recepción del archivo (lib/subida.ts, con su tope y su turno, la mide su prueba): aquí el multipart se lee entero y se escribe al disco como ella.
const conFotoSubida = async (req, o, hacer) => {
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
  '@/lib/panel': { accesoPanel: async (id, parte) => (SES.acceso && SES.acceso.negocio.id === id && SES.acceso.partes.includes(parte) ? SES.acceso : null) }, '@/lib/alcohol-ramp': RA, '@/lib/subida': { conFotoSubida } });
const subir = async (archivo, textos) => {
  const fd = new FormData();
  if (archivo) fd.append('constancia', new Blob([archivo.b], { type: archivo.tipo }), archivo.nombre);
  for (const [k, v] of Object.entries(textos)) fd.append(k, v);
  const r = await SUB.POST(new NextRequest('http://localhost/api/alcohol/ramp', { method: 'POST', body: fd }));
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
  console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
}
main().catch((e) => { fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 800)}`); })
  .finally(async () => { await db.end().catch(() => undefined); await dbApp.end().catch(() => undefined); console.log(fallas ? `✗ alc9al13servidor: ${fallas} de ${checks} fallaron` : `✓ alc9al13servidor: ${checks} comprobaciones`); process.exit(fallas ? 1 : 0); });
