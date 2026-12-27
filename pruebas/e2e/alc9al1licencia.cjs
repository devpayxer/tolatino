// 9al-1 (13 dic; BQ; plan docs/diseno/plan/alcohol.md §3.1, §3.2, §4.1, §4.5, §4.7, §4.8, §7.5 y §9) · La LICENCIA de licor y las REGLAS del alcohol, con
// los archivos REALES (lib/alcohol-licencia.ts, lib/alcohol-reglas.ts y el barrido de lib/licencias.ts) transpilados por pruebas/lib/ts-servidor.cjs, contra
// la base de la corrida (migraciones 0438 y 0439). Sin navegador: todavía no hay pantalla (9al-2 y 9al-7 la ponen).
//   1. El catálogo: las claves de alcohol (pa_plcb, pa_plcb_food, pa_plcb_merc) y los tipos; las reglas de fábrica R, H y E «sin confirmar por el abogado».
//   2. Sin licencia no vende. Enviada: en revisión, no vende, con su caso en la cola «Licencias», su evento y su auditoría.
//   3. La de una persona del equipo no vale para alcohol (alc_licencia_persona). Verifica quien no es del equipo: no (alc_verifica_equipo). Verifica la
//      persona del equipo dueña del negocio: no (alc_verifica_suyo). Verifica el equipo: vende, «verificada», alcohol_ok, el caso decidido.
//   4. Lo verificado no cambia sin verificarlo otra vez (alc_verificado). La de Noche de un negocio no le sirve a otro.
//   5. El reloj: a las 23:59 del día en que vence (hora de la ciudad) vende; a las 00:00 del siguiente, no; el cambio de horario de 2027 no la mueve.
//   6. Renovar: sigue vendiendo con la fecha vieja; el equipo la verifica (evento «renovada») o la rechaza (sigue con la vieja).
//   7. El barrido: la vencida deja su evento «vencida», vuelve a la cola con prioridad alta, alcohol_ok en falso y el aviso; la que vence en 5 días, el aviso
//      de 7; una segunda pasada no repite nada.
//   8. Revocar y retirar apagan la venta al instante, con su evento.
//   9. Las reglas: horas (con el domingo con permiso y el cambio de horario), máximos por clase y permiso, versión nueva solo del equipo y auditada.
//  10. Las zonas sin entrega: por código postal, por polígono, fuera de PA, sin ubicación exacta, retirar.
// Precondiciones propias (corre dos veces seguidas): sus negocios (copias de la semilla con un id al azar), su cuenta de dueño y sus zonas; al final retira
// sus licencias y zonas, cierra sus negocios y deja las reglas como estaban. Guardián alcoholSoloConLicencia; al revés: alrevesAlcoholLicencia.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex');
// El equipo de la semilla por su teléfono (sus uuid cambian con cada semilla): el admin verifica, soporte es dueña de NOCHE, «ciudad» es de otra ciudad.
let ADMIN, SOPORTE, CIUDAD;

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

// Como la app (rol tolatino_app, sin ser el dueño de la base): lo que la base exige a quien verifica se ejerce de verdad. En una transacción.
const comoApp = (c) => c.query('set local session authorization tolatino_app');
const comun = cargar('apps/web/lib/alcohol-comun.ts');
const ACC = cargar('apps/web/lib/acceso-db.ts', { './db': D });
const LIC = cargar('apps/web/lib/alcohol-licencia.ts', { './db': D, './alcohol-comun': comun, './acceso-db': ACC });
const REG = cargar('apps/web/lib/alcohol-reglas.ts', { './db': D, './alcohol-comun': comun, './acceso-db': ACC });
// El aviso REAL (lib/avisos.ts; sin push ni SMS): escribe la campana y la marca notif_once que dice «entregado». Por encima, el registro de lo que se
// pidió y un interruptor para que el aviso de los negocios de esta corrida falle (el reintento).
const avisosReal = cargar('apps/web/lib/avisos.ts', { './silencio': cargar('apps/web/lib/silencio.ts'), './solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), './delicado': cargar('apps/web/lib/delicado.ts', { './db': D }), './aviso-neutro': { neutroDe: async () => null }, './db': D, './entorno': { MODO_SMS: 'pruebas' }, './sms': { enviarSms: async () => null },
  './push/cola': { canales: async () => [], destino: (u, app, can) => `t.user_id = ${u} and t.app = ${app} and t.provider = any(${can})`, encolar: async () => 0, estadoPushSql: (_u, _tp, _tz, can) => `(case when ${can} is null then 'no' else 'no' end)` },
  './cifrado': { huella: (t) => crypto.createHash('sha256').update(String(t)).digest('hex'), cifrar: (t) => t }, './devolucion-cancelar': {} });
const avisados = [];
let fallarA = [];
const avisos = { avisar: async (u, tpl, vars, o) => {
  if (u == null) throw new Error('aviso a una dueña sin cuenta');
  if (fallarA.includes(u)) { avisados.push({ u, tpl, unaVez: o?.unaVez, fallo: true }); throw new Error('el envío no salió (prueba)'); }
  avisados.push({ u, tpl, vars, unaVez: o?.unaVez });
  return avisosReal.avisar(u, tpl, vars, o);
} };
const deLic = (lic) => avisados.filter((a) => String(a.unaVez).startsWith(`alc_lic:${lic}:`));
const barrer = async () => { try { return { r: await BARRIDO.barrerLicenciasAlcohol(), err: null }; } catch (e) { return { r: null, err: String(e.message) }; } };
const fechaLarga = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const BARRIDO = cargar('apps/web/lib/licencias.ts', { './db': D, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './avisos': avisos, './licencias-comun': cargar('apps/web/lib/licencias-comun.ts'), './admin-alcohol-comun': cargar('apps/web/lib/admin-alcohol-comun.ts'),
  './ninos': { recalcularFiltrosNinos: async () => undefined }, './transporte': { recalcularFiltrosTrans: async () => undefined }, './salud-pro': { recalcularFiltrosSP: async () => undefined } }); // los filtros de su categoría no son de esta prueba

const vigente = async (b, en) => (await q1(`select alcohol_licencia_vigente($1, coalesce($2::timestamptz, now()))::text as id`, [b, en ?? null])).id;
const okDe = async (b) => (await q1(`select alcohol_ok from business_stats_cache where business_id = $1`, [b]))?.alcohol_ok;
const eventos = async (lic) => (await q(`select kind, actor from alcohol_license_events where license_id = $1::bigint order by id`, [lic])).map((e) => `${e.kind}:${e.actor}`);
const hoyLocal = async () => (await q1(`select fecha_en_ciudad('hzl', now())::text as d`)).d;
const masDias = async (n) => (await q1(`select (fecha_en_ciudad('hzl', now()) + $1::int)::text as d`, [n])).d;

// Copia un negocio de la semilla (activo, sin dueño) con un id de esta corrida, y su fila de derivados.
async function negocio(base, suf) {
  const id = `alc-${RUN}-${suf}`;
  await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, address, geo, phone, founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, is_demo)
           select $1, city_id, category_id, subcategory_ids, $2, 'active', 'self', address, geo, null, founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, false
             from businesses where id = $3`, [id, `Alcohol ${RUN} ${suf}`, base]);
  await q(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing`, [id]);
  if (!(await q1(`select 1 as x from businesses where id = $1`, [id]))) throw new Error(`no se creó ${id} (copia de ${base})`);
  return id;
}

(async () => {
  const t0 = Date.now();
  const del = async (tel) => (await q1(`select u.id::text from users u join staff_members s on s.user_id = u.id and s.status = 'active' where u.phone = $1`, [tel]))?.id;
  ADMIN = await del('+15705550199'); SOPORTE = await del('+15705550677');
  CIUDAD = (await q1(`select user_id::text as id from staff_members where status = 'active' and cardinality(cities) > 0 and not ('hzl' = any(cities)) order by user_id limit 1`))?.id;
  if (!ADMIN || !SOPORTE || !CIUDAD) throw new Error('la semilla no trae al admin, a soporte o a una persona del equipo de otra ciudad');
  const FOOD = await negocio('antojitos-la-guera', 'f'), MERC = await negocio('bodega-don-pepe', 'm'), NOCHE = await negocio('la-terraza-night', 'n');
  const DUENO = (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, 'Dueña', 'Alcohol', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre()])).id;
  const OTRO = (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, 'Vecino', 'Alcohol', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre()])).id;
  // La persona de soporte es dueña de NOCHE (su negocio: no la puede verificar ella).
  await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Soporte dueña', $2::uuid, 'active')`, [NOCHE, SOPORTE]);
  // La dueña de FOOD y MERC recibe los avisos del barrido (con la marca de entregado). MERC tiene una segunda dueña; FOOD, además, una dueña sin cuenta
  // (user_id null: no se le pide nada). SIN no tiene dueñas activas (no hay a quién avisar).
  const DUENO2 = (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, 'Socia', 'Alcohol', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre()])).id;
  for (const b of [FOOD, MERC]) await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Dueña', $2::uuid, 'active')`, [b, DUENO]);
  await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Socia', $2::uuid, 'active')`, [MERC, DUENO2]);
  await q(`insert into business_members (business_id, kind, display_name, status) values ($1, 'owner', 'Dueña sin cuenta', 'active')`, [FOOD]);
  const SIN = await negocio('bodega-don-pepe', 's');
  const BARMAN = (await q1(`insert into business_members (business_id, kind, display_name, status) values ($1, 'staff', 'Barman', 'active') returning id::text`, [NOCHE])).id;

  console.log('1. El catálogo y las reglas de fábrica');
  const claves = (await q(`select key, category_id from license_kinds where alcohol order by key`)).map((k) => `${k.key}:${k.category_id}`);
  ok(JSON.stringify(claves) === JSON.stringify(['pa_plcb:NEG-NOCHE', 'pa_plcb_food:NEG-FOOD', 'pa_plcb_merc:NEG-MERC']), `las claves de licor son las tres del plan (${claves.join(', ')})`);
  ok(comun.CLAVE_LICENCIA_ALCOHOL['NEG-FOOD'] === 'pa_plcb_food' && comun.CLAVE_LICENCIA_ALCOHOL['NEG-MERC'] === 'pa_plcb_merc' && comun.CLAVE_LICENCIA_ALCOHOL['NEG-NOCHE'] === 'pa_plcb', 'el mapa de la app dice lo mismo que la base');
  const tipos = (await q(`select key from alcohol_license_types where status = 'active' order by key`)).map((t) => t.key).join(',');
  ok(tipos === 'E,H,R', `los tipos sembrados son R, H y E (${tipos})`);
  const fab = await q(`select type_key, verificado_por_abogado, licor_ml_max, cerveza_ml_max from alcohol_rules where fabrica order by type_key`);
  ok(fab.length === 3 && fab.every((r) => r.verificado_por_abogado === false && r.licor_ml_max === 0 && r.cerveza_ml_max === 5678), 'las reglas de fábrica R, H y E: sin confirmar por el abogado, licor 0, cerveza 5678 ml');
  // Bien formada (fabrica y sin autor: el check la deja), pero desde la app: el disparador la rechaza.
  ok((await pista(() => enTx(async (c) => { await comoApp(c); await c.query(`insert into alcohol_rules (state, type_key, hours, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases, fabrica, created_by, reason)
      values ('PA', 'R', '{"1":[540,1380]}'::jsonb, 1, 1, 1, 1, '{cerveza}', true, null, 'prueba de fábrica')`); }))) === 'alc_regla_fabrica',
    'una regla «de fábrica» no se mete por fuera de una migración (el disparador: alc_regla_fabrica)');

  console.log('2. Sin licencia, y enviada');
  ok((await vigente(FOOD)) === null, 'sin licencia: no vende');
  ok((await LIC.estadoLicenciaAlcohol(FOOD)).estado === 'sin', 'estado «sin»');
  const venceF = '2027-03-14';
  const malas = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, tipo: 'R', numero: 'R-1234', vence: '2020-01-01' }));
  ok(!malas.ok && /venció/.test(malas.msg.es) && /expired/.test(malas.msg.en), 'una licencia ya vencida no entra (ES/EN)');
  const env = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, tipo: 'R', numero: 'R-1234', lid: '123456', vence: venceF, doc: `privado/docs/${crypto.randomUUID()}.pdf` }));
  ok(env.ok, 'el negocio la envía');
  const LF = env.licencia;
  ok((await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, tipo: 'R', numero: 'R-1234', vence: venceF }))).ok === false, 'enviarla dos veces: la segunda dice «usa Renovar»');
  ok((await vigente(FOOD)) === null, 'en revisión: no vende');
  ok((await LIC.estadoLicenciaAlcohol(FOOD)).estado === 'revision', 'estado «revision»');
  ok(!!(await q1(`select 1 as x from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [LF])), 'su caso abierto en la cola «Licencias»');
  ok(JSON.stringify(await eventos(LF)) === JSON.stringify(['enviada:negocio']), 'evento «enviada» del negocio');
  ok(!!(await q1(`select 1 as x from audit_entries where action = 'panel.licencia_alcohol_enviar' and target_id = $1`, [FOOD])), 'auditada');
  const mer = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: MERC, usuario: DUENO, tipo: 'D', numero: 'D-9', vence: '2027-12-31' }));
  ok(!mer.ok, 'un tipo que no está sembrado (D) no entra');

  console.log('3. Quién la verifica');
  const lPersona = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, member_id, number) select id, city_id, 'pa_plcb', '{}', 'review', 'panel', $2::uuid, 'P-1' from businesses where id = $1 returning id::text`, [NOCHE, BARMAN])).id;
  ok((await pista(() => q(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, expires_on) values ($1::bigint, 'x', 'hzl', 'R', '2027-06-01')`, [lPersona]))) === 'alc_licencia_persona',
    'la licencia de una persona del equipo no vale para alcohol (alc_licencia_persona)');
  await q(`update licenses set status = 'withdrawn' where id = $1::bigint`, [lPersona]);
  const perm = { vino: true, rtd: false, domingo: true, transportista: false };
  const otro = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: OTRO, tipo: 'R', vence: venceF, permisos: perm }));
  ok(!otro.ok && /equipo/.test(otro.msg.es), 'quien no es del equipo no la verifica (la base: alc_verifica_equipo)');
  const envN = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: NOCHE, usuario: SOPORTE, tipo: 'R', numero: 'N-77', vence: '2027-08-01' }));
  ok(envN.ok, 'Noche la envía');
  ok((await q1(`select es_su_negocio($1::uuid, array[$2]) as s`, [SOPORTE, NOCHE])).s === true, '(precondición) NOCHE es negocio de soporte');
  const suyo = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envN.licencia, staff: SOPORTE, tipo: 'R', vence: '2027-08-01', permisos: perm }));
  ok(!suyo.ok && /tuyo/.test(suyo.msg.es), 'soporte no verifica la de su propio negocio');
  ok((await pista(() => enTx(async (c) => {
    await c.query(`update licenses set status = 'valid' where id = $1::bigint`, [envN.licencia]);
    await c.query(`update alcohol_licenses set verified_at = now(), verified_by = $2::uuid, verified_how = 'registro_plcb' where license_id = $1::bigint`, [envN.licencia, SOPORTE]);
  }))) === 'alc_verifica_suyo', 'ni por fuera de la app: la base lo rechaza (alc_verifica_suyo)');
  const ciu = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: CIUDAD, tipo: 'R', vence: venceF, permisos: perm }));
  ok(!ciu.ok && /ciudad/.test(ciu.msg.es) && /city/.test(ciu.msg.en), 'el equipo de otra ciudad no la verifica (alc_verifica_ciudad)');
  ok(!(await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, tipo: 'D', vence: venceF, permisos: perm }))).ok, 'con un tipo que no está activo (D): no');
  // Por fuera de la lib, como la app: sin declarar quién pide, o declarando a otra persona, la base no deja poner la verificación.
  const aMano = (declara) => pista(() => enTx(async (c) => {
    await comoApp(c);
    if (declara) await ACC.ponerAcceso(c, { equipo: declara });
    await c.query(`update licenses set status = 'valid' where id = $1::bigint`, [LF]);
    await c.query(`update alcohol_licenses set verified_at = now(), verified_by = $2::uuid, verified_how = 'registro_plcb' where license_id = $1::bigint`, [LF, ADMIN]);
  }));
  ok((await aMano(null)) === '42501', 'un update directo con verified_by sin acceso declarado: la base no deja (42501)');
  ok((await aMano(SOPORTE)) === '42501', '…ni declarando a otra persona del equipo');
  ok((await vigente(FOOD)) === null && (await q1(`select status from licenses where id = $1::bigint`, [LF])).status === 'review', '(nada quedó: sigue en revisión)');
  // La verificación de verdad, como la app (tolatino_app): la lib declara a quien verifica y la base lo deja.
  const ver = await enTx(async (c) => { await comoApp(c); return LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, tipo: 'R', vence: venceF, permisos: perm }); });
  ok(ver.ok, 'el equipo la verifica (con el rol de la app y su acceso declarado)');
  ok((await vigente(FOOD)) === LF, 'verificada: vende');
  ok((await LIC.estadoLicenciaAlcohol(FOOD)).estado === 'verificada', 'estado «verificada»');
  ok((await okDe(FOOD)) === true, 'alcohol_ok (el derivado) en verdadero');
  ok(!(await q1(`select 1 as x from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [LF])), 'su caso de la cola quedó decidido');
  ok(!!(await q1(`select 1 as x from audit_entries where action = 'licencia_alcohol.verificar' and target_id = $1 and actor_id = $2`, [FOOD, ADMIN])), 'auditada con quien la verificó');
  const dos = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, tipo: 'R', vence: venceF, permisos: perm }));
  ok(!dos.ok, 'verificarla otra vez sin renovación: no');

  console.log('4. Lo verificado no cambia; la de otro negocio no sirve');
  ok((await pista(() => q(`update alcohol_licenses set permiso_rtd = true where license_id = $1::bigint`, [LF]))) === 'alc_verificado', 'cambiar un permiso verificado: la base no deja (alc_verificado)');
  ok((await pista(() => q(`update alcohol_licenses set expires_on = '2030-01-01' where license_id = $1::bigint`, [LF]))) === 'alc_verificado', 'alargar la fecha verificada: tampoco');
  ok((await pista(() => q(`update alcohol_licenses set business_id = $2 where license_id = $1::bigint`, [LF, MERC]))) === 'alc_inmutable', 'pasarla a otro negocio: tampoco (alc_inmutable)');
  ok((await pista(() => q(`delete from alcohol_licenses where license_id = $1::bigint`, [LF]))) !== null, 'nada se borra');
  const verN = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envN.licencia, staff: ADMIN, tipo: 'R', vence: '2027-08-01', permisos: perm }));
  ok(verN.ok && (await vigente(NOCHE)) === envN.licencia, 'la de Noche, verificada por otra persona del equipo, vende en Noche');
  ok((await vigente(MERC)) === null, '…y no le sirve a otro negocio');

  console.log('5. El reloj (hora de la ciudad)');
  ok((await vigente(FOOD, '2027-03-14T23:59:00-04:00')) === LF, 'el día en que vence, a las 23:59: vende');
  ok((await vigente(FOOD, '2027-03-15T00:00:00-04:00')) === null, 'a las 00:00 del día siguiente: ya no');
  ok((await vigente(FOOD, '2027-03-15T03:59:00Z')) === LF && (await vigente(FOOD, '2027-03-15T04:00:00Z')) === null, 'en UTC: el corte es a las 04:00 (EDT, el día del cambio de horario)');
  ok((await q1(`select fecha_en_ciudad('hzl', '2027-11-08T04:30:00Z')::text as d`)).d === '2027-11-07', 'en noviembre (EST) 04:30 UTC todavía es el día anterior');
  ok((await q1(`select fecha_en_ciudad('hzl', '2027-11-08T05:00:00Z')::text as d`)).d === '2027-11-08', '…y a las 05:00 UTC ya es el siguiente');

  console.log('6. Renovar');
  ok(!(await enTx((c) => LIC.renovarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, vence: '2027-01-01' }))).ok, 'una renovada que vence antes que la que tiene: no');
  ok(!(await enTx((c) => LIC.renovarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, vence: venceF }))).ok, '…ni el mismo día (renovar la verificada es otra fecha)');
  const ren = await enTx((c) => LIC.renovarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, vence: '2028-03-14', doc: `privado/docs/${crypto.randomUUID()}.jpg` }));
  ok(ren.ok, 'el negocio sube la renovada');
  ok((await vigente(FOOD)) === LF && (await vigente(FOOD, '2027-03-15T12:00:00-04:00')) === null, 'mientras la revisan, vende con la fecha vieja (y solo hasta ella)');
  const rech = await enTx((c) => LIC.rechazarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, motivo: 'La fecha no coincide con el registro' }));
  ok(rech.ok && (await vigente(FOOD)) === LF, 'el equipo rechaza la renovación: sigue con la vieja');
  ok((await q1(`select renew_expires_on from alcohol_licenses where license_id = $1::bigint`, [LF])).renew_expires_on === null, 'la renovación rechazada se descarta');
  ok(!(await enTx((c) => LIC.rechazarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, motivo: 'otra vez' }))).ok, 'rechazar una verificada sin renovación: no (eso es revocar)');
  ok((await enTx((c) => LIC.renovarLicenciaAlcohol(c, { negocio: FOOD, usuario: DUENO, vence: '2028-03-14' }))).ok, 'la sube otra vez');
  const verR = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, tipo: 'R', vence: '2028-03-14', permisos: perm }));
  ok(verR.ok && (await vigente(FOOD, '2027-03-15T12:00:00-04:00')) === LF, 'el equipo la verifica: vende con la fecha nueva');
  const evF = await eventos(LF);
  ok(JSON.stringify(evF) === JSON.stringify(['enviada:negocio', 'verificada:equipo', 'enviada:negocio', 'rechazada:equipo', 'enviada:negocio', 'renovada:equipo']), `el historial completo (${evF.join(', ')})`);
  const hist = await LIC.historialLicenciaAlcohol(db, LF, { limite: 2 });
  ok(hist.length === 2 && hist[0].kind === 'renovada' && (await LIC.historialLicenciaAlcohol(db, LF, { antes: hist[1].id, limite: 10 })).length === 4, 'el historial, por cursor, lo más nuevo primero');

  console.log('7. El barrido');
  const envM = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: MERC, usuario: DUENO, tipo: 'H', numero: 'H-55', vence: '2027-12-31' }));
  const verM = envM.ok ? await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envM.licencia, staff: ADMIN, tipo: 'H', vence: '2027-12-31',
    permisos: { vino: false, rtd: false, domingo: false, transportista: false } })) : envM;
  ok(verM.ok, '(precondición) la de MERC verificada');
  const LM = verM.licencia, ayer = await masDias(-1), en5 = await masDias(5);
  const envS = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: SIN, usuario: DUENO, tipo: 'H', numero: 'H-56', vence: '2027-12-31' }));
  const LS = (await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envS.licencia, staff: ADMIN, tipo: 'H', vence: '2027-12-31', permisos: { vino: false, rtd: false, domingo: false, transportista: false } }))).licencia;
  ok(!!LS, '(precondición) la de SIN (sin dueñas) verificada');
  // Se mueve el reloj de la licencia (no el del sistema): la base no deja escribir una fecha verificada, así que se pone sin los disparadores.
  await enTx(async (c) => {
    await c.query(`set local session_replication_role = replica`);
    await c.query(`update alcohol_licenses set expires_on = $2::date where license_id = $1::bigint`, [LF, ayer]);
    for (const l of [LM, LS]) await c.query(`update alcohol_licenses set expires_on = $2::date where license_id = $1::bigint`, [l, en5]);
  });
  ok((await vigente(FOOD)) === null, 'vencida ayer: ya no vende, ANTES del barrido (la fecha se compara en cada consulta)');
  ok((await okDe(FOOD)) === true, '(el derivado todavía no lo sabe: lo pone el barrido)');
  ok(!('alcohol' in (await BARRIDO.barrerLicencias())), 'el barrido de Licencias ya no lleva el de licor (tiene su propia entrada en lib/barrido.ts)');
  const marcas = async (lic) => Number((await q1(`select count(*) as n from notif_once where key like $1`, [`alc_lic:${lic}:%`])).n);
  // 1ª pasada: el envío falla a las dos dueñas. Los eventos quedan, la tarea sale fallida con cuántos (no se traga) y nada se marca entregado.
  fallarA = [DUENO, DUENO2];
  const p1 = await barrer();
  ok(!!p1.err && /licenciasAlcohol: 3 de 3 fallaron/.test(p1.err), `los tres avisos (vencida a la dueña de FOOD; el de 7 días a las dos de MERC) fallan y la tarea lo dice (${p1.err})`);
  ok((await marcas(LF)) + (await marcas(LM)) === 0, '…y no queda marcado como entregado');
  ok(deLic(LS).length === 0, 'el negocio sin dueñas no se pide (no hay a quién)');
  ok(!avisados.some((a) => a.u == null), 'a la dueña sin cuenta (user_id null) no se le pide');
  // 2ª pasada: solo la socia de MERC sigue fallando.
  fallarA = [DUENO2];
  const p2 = await barrer();
  ok(!!p2.err && /licenciasAlcohol: 1 de 3 fallaron/.test(p2.err), `se reintentan los tres; falla solo el de la socia (${p2.err})`);
  ok((await marcas(LF)) === 1 && (await marcas(LM)) === 1, '…los de la dueña quedan marcados');
  // 3ª pasada: se reintenta SOLO a quien le faltaba.
  fallarA = [];
  const n0 = avisados.length, p3 = await barrer();
  const nuevos = avisados.slice(n0);
  ok(!p3.err && p3.r.vencidas === 0 && p3.r.avisos === 0 && nuevos.length === 1 && nuevos[0].u === DUENO2 && nuevos[0].unaVez === `alc_lic:${LM}:${en5}:7`, `la siguiente corrida reintenta solo el de la socia, sin repetir eventos (${JSON.stringify(p3.r ?? p3.err)})`);
  ok((await marcas(LM)) === 2, '…que ahora queda marcado (uno por dueña)');
  ok(JSON.stringify((await eventos(LF)).slice(-1)) === JSON.stringify(['vencida:sistema']), 'la vencida: evento «vencida» del sistema');
  ok(!!(await q1(`select 1 as x from queue_items where queue = 'lic' and subject_id = $1 and status = 'open' and priority = 'alta'`, [LF])), '…vuelve a la cola con prioridad alta');
  ok((await okDe(FOOD)) === false, '…y alcohol_ok en falso');
  const aF = deLic(LF).filter((a) => !a.fallo), aM = deLic(LM).filter((a) => !a.fallo);
  ok(aF.length === 1 && aF[0].u === DUENO && aF[0].tpl === 'biz_alc_licencia_vencida' && aF[0].unaVez === `alc_lic:${LF}:${ayer}:vencida` && aF[0].vars.fecha.en === fechaLarga(ayer), 'el aviso de vencida, una vez, con su fecha');
  ok(aM.length === 2 && aM.every((a) => a.tpl === 'biz_alc_licencia_7' && a.unaVez === `alc_lic:${LM}:${en5}:7` && a.vars.fecha.en === fechaLarga(en5)), 'la que vence en 5 días: el aviso de 7 a cada dueña, con la fecha escrita');
  ok(!!(await q1(`select 1 as x from alcohol_license_events where license_id = $1::bigint and kind = 'aviso' and dias = 7 and expires_on = $2::date`, [LM, en5])), '…y su evento «aviso» (7 días)');
  ok(!!(await q1(`select 1 as x from alcohol_license_events where license_id = $1::bigint and kind = 'aviso'`, [LS])), '(el de SIN tiene su evento aunque no haya a quién avisar)');
  ok((await vigente(MERC)) === LM, 'la que todavía no vence sigue vendiendo');
  // Las cuatro del vencimiento (9al-7 suma ok, no y revocada: son de la verificación, no de este barrido).
  const plantillas = (await q(`select key from notif_templates where key = any($1::text[]) order by key`, [['biz_alc_licencia_1', 'biz_alc_licencia_30', 'biz_alc_licencia_7', 'biz_alc_licencia_vencida']])).map((t) => t.key).join(',');
  ok(plantillas === 'biz_alc_licencia_1,biz_alc_licencia_30,biz_alc_licencia_7,biz_alc_licencia_vencida', `las cuatro plantillas existen (${plantillas})`);
  const n1 = avisados.length, evAntes = (await q1(`select count(*)::int as n from alcohol_license_events where license_id = any ($1::bigint[])`, [[LF, LM, LS]])).n;
  const p4 = await barrer();
  ok(!p4.err && avisados.length === n1, `una pasada más: verde, sin pedir nada (ni al negocio sin dueñas ni a la dueña sin cuenta) (${JSON.stringify(p4.r ?? p4.err)})`);
  ok((await q1(`select count(*)::int as n from alcohol_license_events where license_id = any ($1::bigint[])`, [[LF, LM, LS]])).n === evAntes, '…ni repite eventos');

  console.log('8. Revocar y retirar');
  const rev = await enTx((c) => LIC.revocarLicenciaAlcohol(c, { licencia: LM, staff: ADMIN, motivo: 'El PLCB la suspendió' }));
  ok(rev.ok && (await vigente(MERC)) === null && (await okDe(MERC)) === false, 'revocada: deja de vender al instante y el derivado lo sabe');
  ok((await eventos(LM)).filter((e) => e === 'revocada:equipo').length === 1, 'un solo evento «revocada» (del equipo)');
  ok(!(await enTx((c) => LIC.revocarLicenciaAlcohol(c, { licencia: LM, staff: ADMIN, motivo: 'otra vez' }))).ok, 'revocarla dos veces: no');
  ok((await q1(`select reason from alcohol_license_events where license_id = $1::bigint and kind = 'revocada'`, [LM])).reason === 'El PLCB la suspendió', '…con el motivo que escribió el equipo');
  ok((await vigente(NOCHE)) === envN.licencia, '(Noche todavía vende)');
  // Lo que hacen la cola general (decidirLicencia) y la ficha del negocio en el Super Admin: el motivo puede ser corto («ok»). No aborta y la venta se apaga.
  const corto = await pista(() => q(`update licenses set status = 'expired', status_reason = 'ok', checked_at = now(), checked_by = $2::uuid where id = $1::bigint`, [envN.licencia, ADMIN]));
  ok(corto === null && (await vigente(NOCHE)) === null, 'marcarla vencida con motivo «ok» no aborta y deja de vender');
  const evN = await q1(`select kind, actor, reason from alcohol_license_events where license_id = $1::bigint order by id desc limit 1`, [envN.licencia]);
  ok(evN.kind === 'vencida' && evN.actor === 'equipo' && evN.reason === null, `…evento «vencida» del equipo, sin el motivo corto (${JSON.stringify(evN)})`);
  const n2 = avisados.length, p5 = await barrer(), hoy = await hoyLocal();
  const aN = avisados.slice(n2).filter((a) => a.unaVez === `alc_lic:${envN.licencia}:2027-08-01:vencida`);
  ok(!p5.err && aN.length === 1 && aN[0].u === SOPORTE && aN[0].vars.fecha.en === fechaLarga(hoy), `el aviso de la que el equipo marcó vencida antes de tiempo dice la fecha de hoy, no la futura (${aN[0]?.vars?.fecha?.en})`);
  // No revive sin un envío nuevo: verificar una vencida, no; el negocio la manda otra vez (vuelve a revisión) y entonces sí.
  ok(!(await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envN.licencia, staff: ADMIN, tipo: 'R', vence: '2027-08-01', permisos: perm }))).ok, 'una vencida no se verifica sin que el negocio la envíe otra vez');
  ok((await enTx((c) => LIC.renovarLicenciaAlcohol(c, { negocio: NOCHE, usuario: SOPORTE, vence: '2027-08-01' }))).ok && (await q1(`select status from licenses where id = $1::bigint`, [envN.licencia])).status === 'review',
    'el negocio la envía otra vez, con la misma fecha (un envío nuevo, no una renovación): vuelve a revisión');
  ok((await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: envN.licencia, staff: ADMIN, tipo: 'R', vence: '2027-08-01', permisos: perm }))).ok && (await vigente(NOCHE)) === envN.licencia, 'verificada otra vez: vende');
  // Un motivo rancio (el de una decisión anterior) no pasa a un evento del sistema.
  await q(`update licenses set status_reason = 'Un motivo de antes que no es de este cambio' where id = $1::bigint`, [envN.licencia]);
  await q(`update licenses set status = 'withdrawn', updated_at = now() where id = $1::bigint`, [envN.licencia]);
  const evR = await q1(`select kind, actor, reason from alcohol_license_events where license_id = $1::bigint order by id desc limit 1`, [envN.licencia]);
  ok((await vigente(NOCHE)) === null && evR.kind === 'retirada' && evR.actor === 'sistema' && evR.reason === null, 'el negocio la retira: deja de vender, evento «retirada» sin el motivo de antes');
  ok((await pista(() => q(`update alcohol_license_events set reason = 'x' where license_id = $1::bigint`, [LF]))) !== null, 'el historial no se edita (solo inserción)');

  console.log('9. Las reglas');
  const R = await REG.reglaAlcohol(db, 'PA', 'R'), E = await REG.reglaAlcohol(db, 'PA', 'E');
  ok(R && R.abogado === false && R.entrega.join() === 'cerveza', 'la regla R: sin confirmar por el abogado, solo se entrega cerveza');
  ok((await REG.limiteMl(db, R.id, 'vino', { vino: true, rtd: false })) === 3000 && (await REG.limiteMl(db, R.id, 'vino', { vino: false, rtd: false })) === 0, 'vino: 3000 ml con permiso, 0 sin él');
  ok((await REG.limiteMl(db, R.id, 'licor', { vino: true, rtd: true })) === 0 && (await REG.limiteMl(db, E.id, 'rtd', { vino: true, rtd: true })) === 0, 'licor 0; la E no vende cocteles listos');
  const h = (iso, dom = false) => REG.enHoras(db, R.id, dom, new Date(iso), 'hzl');
  ok((await h('2027-01-18T10:00:00-05:00')) && !(await h('2027-01-18T08:59:00-05:00')) && !(await h('2027-01-18T23:00:00-05:00')), 'lunes: 9:00 a 23:00 hora local');
  ok(!(await h('2027-01-17T12:00:00-05:00')) && (await h('2027-01-17T12:00:00-05:00', true)) && !(await h('2027-01-17T10:59:00-05:00', true)), 'domingo: solo con permiso, desde las 11:00');
  ok((await h('2027-03-14T11:30:00-04:00', true)) && !(await h('2027-03-14T10:30:00-04:00', true)), 'el domingo del cambio de horario: la hora local manda');
  const base = { tipo: 'R', horas: R.horas, horasDomingo: R.horasDomingo, entrega: R.entrega, transportista: R.transportista, ramp: R.ramp, soloTarjeta: R.soloTarjeta, unPedidoActivo: R.unPedidoActivo, abogado: false };
  ok(!(await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: OTRO, ml: { ...R.ml, cerveza: 3000 }, motivo: 'prueba 9al-1' }))).ok, 'una versión nueva de quien no es del equipo: no');
  ok(!(await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: CIUDAD, ml: { ...R.ml, cerveza: 3000 }, motivo: 'prueba 9al-1' }))).ok, '…ni del equipo de una sola ciudad (la regla es de todo el estado)');
  ok((await pista(() => enTx(async (c) => { await comoApp(c); await c.query(`insert into alcohol_rules (state, type_key, hours, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases, created_by, reason)
      values ('PA', 'R', '{"1":[540,1380]}'::jsonb, 1, 1, 1, 1, '{cerveza}', $1::uuid, 'prueba sin acceso')`, [ADMIN]); }))) === '42501', 'por fuera de la lib, sin acceso declarado: la base no deja (42501)');
  ok(!(await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: ADMIN, horas: { 1: [600, 500] }, ml: R.ml, motivo: 'prueba 9al-1' }))).ok, 'horas al revés: no');
  const v1 = await enTx(async (c) => { await comoApp(c); return REG.nuevaVersionRegla(c, { ...base, staff: ADMIN, ml: { ...R.ml, cerveza: 3000 }, motivo: `prueba 9al-1 ${RUN}` }); });
  ok(v1.ok && (await REG.reglaAlcohol(db, 'PA', 'R')).id === v1.id && (await REG.limiteMl(db, v1.id, 'cerveza', { vino: false, rtd: false })) === 3000, 'la versión nueva rige desde ya');
  const v2 = await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: ADMIN, ml: R.ml, motivo: `prueba 9al-1 ${RUN}: como estaba` }));
  ok(v2.ok && (await REG.reglaAlcohol(db, 'PA', 'R')).ml.cerveza === R.ml.cerveza, 'y otra la deja como estaba (las versiones no se editan)');
  ok((await q1(`select count(*)::int as n from audit_entries where action = 'alcohol.regla_version' and target_id = any ($1)`, [[v1.id, v2.id]])).n === 2, 'las dos auditadas');
  ok((await pista(() => q(`update alcohol_rules set licor_ml_max = 100 where id = $1::bigint`, [v2.id]))) !== null, 'una versión no se edita');

  console.log('10. Las zonas sin entrega');
  const zip = '19' + String(Math.floor(Math.random() * 600) + 100);
  const lat = 40 + Math.random() * 0.5, lng = -76 - Math.random() * 0.5, d = 0.002;
  const poli = JSON.stringify({ type: 'Polygon', coordinates: [[[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]] });
  ok(!(await enTx((c) => REG.agregarZona(c, { staff: OTRO, ciudad: 'hzl', tipo: 'campus', nombre: 'Campus', zips: [zip], motivo: 'prueba 9al-1' }))).ok, 'una zona de quien no es del equipo: no');
  ok(!(await enTx((c) => REG.agregarZona(c, { staff: ADMIN, ciudad: 'hzl', tipo: 'campus', nombre: 'Campus', zips: [], geojson: '{"type":"Polygon","coordinates":[[[0,0],[1,1]]]}', motivo: 'prueba 9al-1' }))).ok, 'un polígono roto: no');
  ok(!(await enTx((c) => REG.agregarZona(c, { staff: CIUDAD, ciudad: 'hzl', tipo: 'campus', nombre: 'Campus', zips: [zip], motivo: 'prueba 9al-1' }))).ok, 'el equipo de otra ciudad no pone una zona en Hazleton');
  ok(!(await enTx((c) => REG.agregarZona(c, { staff: CIUDAD, ciudad: null, tipo: 'campus', nombre: 'Campus', zips: [zip], motivo: 'prueba 9al-1' }))).ok, '…ni una de todo el estado');
  ok((await pista(() => enTx(async (c) => { await comoApp(c); await c.query(`insert into alcohol_zonas_sin_entrega (city_id, kind, name, zips, reason, created_by) values ('hzl', 'campus', 'Campus', array[$2], 'prueba sin acceso', $1::uuid)`, [ADMIN, zip]); }))) === '42501',
    'una zona por fuera de la lib, sin acceso declarado: la base no deja (42501)');
  const z1 = await enTx(async (c) => { await comoApp(c); return REG.agregarZona(c, { staff: ADMIN, ciudad: 'hzl', tipo: 'municipio_seco', nombre: `Seco ${RUN}`, zips: [zip], motivo: 'prueba 9al-1' }); });
  const z2 = await enTx((c) => REG.agregarZona(c, { staff: ADMIN, ciudad: null, tipo: 'campus', nombre: `Campus ${RUN}`, zips: [], geojson: poli, motivo: 'prueba 9al-1' }));
  ok(z1.ok && z2.ok, 'el equipo pone una por código postal y otra por polígono');
  const dir = (o) => REG.direccionProhibida(db, { lat: 41.0, lng: -75.9, zip: '18201', estado: 'PA', calidad: 'numero', ...o });
  ok((await dir({ zip })).motivo === 'zona' && (await dir({ zip })).zona === z1.id, 'por código postal: dentro');
  ok((await dir({ lat, lng, zip: null })).zona === z2.id, 'por polígono: dentro');
  ok((await dir({ lat: lat + 0.01, lng, zip: null })) === null, 'fuera del polígono: se entrega');
  ok((await dir({ estado: 'NJ' })).motivo === 'fuera_de_pa', 'fuera de PA: no');
  ok((await dir({ calidad: 'calle' })).motivo === 'ubicacion' && (await dir({ lat: null, lng: null })).motivo === 'ubicacion', 'sin ubicación exacta: no');
  ok(!!(await q1(`select 1 as x from audit_entries where action = 'alcohol.zona_agregar' and target_id = $1`, [z1.id])), 'la zona, auditada');
  ok((await enTx((c) => REG.retirarZona(c, { staff: ADMIN, id: z1.id, motivo: 'prueba 9al-1' }))).ok && (await dir({ zip })) === null, 'retirada: ya no prohíbe');
  ok(!(await enTx((c) => REG.retirarZona(c, { staff: CIUDAD, id: z2.id, motivo: 'prueba 9al-1' }))).ok, 'el equipo de otra ciudad no la retira');
  ok(!(await enTx((c) => REG.retirarZona(c, { staff: ADMIN, id: z1.id, motivo: 'otra vez' }))).ok, 'retirarla dos veces: no');
  ok((await pista(() => q(`update alcohol_zonas_sin_entrega set name = 'otro' where id = $1::bigint`, [z2.id]))) !== null, 'una zona no se edita (solo se retira)');
  await enTx((c) => REG.retirarZona(c, { staff: ADMIN, id: z2.id, motivo: 'fin de la prueba 9al-1' }));

  // Lo de esta corrida queda apartado: licencias retiradas, negocios cerrados (nada se borra).
  await q(`update licenses set status = 'withdrawn', updated_at = now() where business_id = any ($1) and status <> 'withdrawn'`, [[FOOD, MERC, NOCHE, SIN]]);
  await q(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'fin de la prueba', decided_at = now() where queue = 'lic' and business_id = any ($1) and status = 'open'`, [[FOOD, MERC, NOCHE, SIN]]);
  await q(`update business_members set status = 'removed', removed_reason = 'left' where business_id = any ($1)`, [[FOOD, MERC, NOCHE]]);
  await q(`update businesses set status = 'closed' where id = any ($1)`, [[FOOD, MERC, NOCHE, SIN]]);
  await db.end();
  console.log(`\n${checks - fallas}/${checks} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (fallas) { console.log(`✗ ${fallas} fallas`); process.exit(1); }
  console.log('✓ alc9al1licencia');
})().catch(async (e) => { console.error('✗', e); await db.end().catch(() => {}); process.exit(1); });
