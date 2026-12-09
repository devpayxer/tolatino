// 9w-5 · Lo común de las pruebas de los papeles del repartidor (pruebas/e2e/pap9w5.cjs y pruebas/alreves/alrevesPapeles.cjs): UNA conexión a la base de
// pruebas en UNA transacción que se deshace al final (la base queda como estaba), los archivos REALES (apps/web/lib/repartidor-papeles.ts con
// antecedentes-proveedor.ts, su-persona.ts y barrido-uno.ts, transpilados con ts-servidor.cjs), un almacén de mentira en memoria (guardarObjeto,
// guardarArchivo, borrarObjeto) y los avisos anotados en una lista (nunca se mandan). Con «reparto.independientes» encendido SOLO dentro de la
// transacción, una repartidora de Hazleton (Ana) y otra (Bea), y tres personas del equipo: Rafa (admin: Repartidores y Confianza › aprobar), Sole
// (soporte: Repartidores › ver, sin aprobar) y Cris (admin de Allentown: solo esa ciudad). El secreto de la app (AUTH_SECRET) es uno de prueba si la
// corrida no trae el suyo: firma los enlaces de los documentos y los eventos del simulador.
const path = require('path'), fs = require('fs'), os = require('os');
const { randomUUID, randomBytes } = require('crypto');
const ENT = require('./entorno.cjs');
const { cargar } = require('./ts-servidor.cjs');
const tel = require('./telefono-libre.cjs');
const { hoyCiudad } = require('./hoy-ciudad.cjs');
const RAIZ = ENT.RAIZ;

async function preparar() {
  if (!ENT.DBURL) throw new Error('falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)');
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w5-${randomBytes(24).toString('hex')}`;
  const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`).catch((e2) => { e.message += ` (y al deshacer el savepoint: ${e2.message})`; }); throw e; } };
  let cola = Promise.resolve();
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  // tx(): como lib/db.ts, pero dentro de un savepoint (si algo falla, solo eso se deshace).
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  // Las horas dentro de UNA transacción no corren (now() es fijo): para «la espera terminó» o «el seguro venció» se mueven las fechas guardadas con los
  // triggers apagados (session_replication_role = replica, solo en este savepoint). Solo en pruebas.
  // rep12i1 · Sin «finally» que consulte: si la consulta falla, la transacción queda abortada y una consulta en el finally taparía el error de verdad
  // con «current transaction is aborted» (CI 48274217972). El «rollback to savepoint» de conSp deshace también el «set local».
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));

  // El almacén de mentira y los avisos anotados.
  const almacen = new Map(), avisos = [];
  const M = {
    mediosListos: () => true,
    guardarObjeto: async (k, cuerpo, tipo) => { almacen.set(k, { cuerpo: Buffer.from(cuerpo), tipo, fecha: new Date() }); },
    guardarArchivo: async (k, ruta, tipo) => { almacen.set(k, { cuerpo: fs.readFileSync(ruta), tipo, fecha: new Date() }); },
    borrarObjeto: async (k) => { almacen.delete(k); },
    // 5 dic (9w-12d) · Listar como S3 (ListObjectsV2: en orden, desde una llave, hasta max): el barrido de los huérfanos de privado/docs/.
    listarObjetos: async ({ prefijo, despuesDe = null, max = 1000 }) => {
      const k = [...almacen.keys()].filter((x) => x.startsWith(prefijo) && (!despuesDe || x > despuesDe)).sort();
      const sale = k.slice(0, max);
      return { objetos: sale.map((x) => ({ clave: x, bytes: almacen.get(x).cuerpo.length, fecha: almacen.get(x).fecha })), truncada: k.length > max, siguiente: null };
    },
  };
  // auditar: el mismo insert que lib/admin.ts (en la transacción de quien llama).
  const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
  const P = cargar('apps/web/lib/antecedentes-proveedor.ts', { './entorno': { ENTORNO: 'pruebas' } });
  const PAP = cargar('apps/web/lib/repartidor-papeles.ts', {
    './db': B, './admin': { auditar }, './medios': M, './antecedentes-proveedor': P,
    './avisos': { avisar: async (u, tpl, vars, o) => { avisos.push({ u, tpl, vars, unaVez: o?.unaVez ?? null }); return true; } },
  });

  await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.independientes'`);
  const usuario = async (n, ciudad = 'hzl') => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', $3, true) returning id::text`,
    [await tel.telNuevo((q, p) => v1(q, p)), n, ciudad])).id;
  const repartidor = async (n, ciudad = 'hzl') => { const u = await usuario(n, ciudad); await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, $2, $3)`, [u, ciudad, `${n} Prueba`]); return u; };
  // Una persona del equipo: su fila (la base mira role_permissions con equipo_puede) y su Staff como lo arma lib/admin.ts (puede, ciudades).
  const PERMISOS = {};
  for (const r of (await suelta(`select role, section || ':' || action as p from role_permissions where allowed`)).rows) (PERMISOS[r.role] ??= new Set()).add(r.p);
  const equipo = async (n, rol, ciudades = []) => {
    const u = await usuario(n);
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1, $2, $3, 'active')`, [u, rol, ciudades]);
    return { id: u, role: rol, roleName: rol, cities: ciudades, ciudadesRol: ciudades, ciudadVista: null, colas: [], puede: (s, a) => !!PERMISOS[rol]?.has(`${s}:${a}`) };
  };
  const ana = await repartidor('Ana'), bea = await repartidor('Bea');
  const rafa = await equipo('Rafa', 'admin'), sole = await equipo('Sole', 'soporte'), cris = await equipo('Cris', 'admin', ['alw']);

  // Un archivo como el que deja conFotoSubida en el disco: una foto PNG de verdad (sharp la vuelve JPEG) o un PDF.
  const sharp = require(path.join(RAIZ, 'apps/web/node_modules/sharp'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-papeles-'));
  const archivo = async (que = 'foto') => {
    const ruta = path.join(dir, randomUUID());
    if (que === 'pdf') fs.writeFileSync(ruta, Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'));
    else if (que === 'texto') fs.writeFileSync(ruta, Buffer.from('esto no es una foto'));
    else fs.writeFileSync(ruta, await sharp({ create: { width: 64, height: 40, channels: 3, background: '#7a8899' } }).png().toBuffer());
    return { ruta, bytes: fs.statSync(ruta).size };
  };
  // La fecha de la ciudad (Hazleton), no la de UTC: de las 7 u 8 PM a la medianoche UTC ya es mañana.
  const fecha = (dias) => hoyCiudad('America/New_York', new Date(Date.now() + dias * 864e5));
  // Subir un documento (como la ruta, con el archivo ya en el disco) y revisarlo.
  const subir = async (u, tipo, vence = fecha(200), que = 'foto') => PAP.guardarDocumento(u, { tipo, vence, ...(await archivo(que)) });
  // 5 dic (9w-12d) · La nota de quien revisa es obligatoria en la función (va en la auditoría, en la misma transacción).
  const aprobar = (s, id) => PAP.revisarDocumento(s, id, { aprobar: true, nota: 'Revisado en la prueba' });
  const estado = async (u) => (await v1(`select indep_status as s, indep_status_reason as r from driver_profiles where user_id = $1::uuid`, [u]));
  const banco = (u) => suelta(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, status, payouts_enabled, simulated) values ($1, 'hzl', $2, 'enabled', true, true)`, [u, `acct_sim_${randomBytes(6).toString('hex')}`]);
  // Los tres documentos aprobados y el banco: lista para pedir los antecedentes.
  const papelesListos = async (u) => { for (const t of ['license', 'insurance', 'registration']) { const d = await subir(u, t); if (!d.ok) throw new Error(`subir ${t}: ${d.msg.es}`); const r = await aprobar(rafa, d.id); if (!r.ok) throw new Error(`aprobar ${t}: ${r.msg.es}`); } await banco(u); };
  // Consentir y pedir: la verificación invitada y su invitación.
  const pedir = async (u) => {
    const av = await PAP.avisoAntecedentes();
    const c = await PAP.consentirAntecedentes(u, av.version);
    if (!c.ok) throw new Error(`consentir: ${c.msg.es}`);
    const p = await PAP.pedirAntecedentes(u, c.consentimiento);
    if (!p.ok) throw new Error(`pedir: ${p.msg.es}`);
    return { ...p, inv: new URL(p.url, 'http://x').searchParams.get('inv'), consentimiento: c.consentimiento };
  };
  const verif = async (id) => v1(`select status, result, decision, decided_by::text, revised_result, disputed_at, pre_adverse_at, adverse_wait_until, final_adverse_at, report_ref, renew_due::text from driver_background_checks where id = $1::bigint`, [id]);
  const cerrar = async () => { await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); };
  return { C, B, P, PAP, M, almacen, avisos, suelta, falla, v1, atrasar, cerrar, usuario, repartidor, equipo, ana, bea, rafa, sole, cris, archivo, fecha, subir, aprobar, estado, banco, papelesListos, pedir, verif };
}

module.exports = { preparar };
