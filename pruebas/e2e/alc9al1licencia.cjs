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
const ADMIN = 'dda7e89b-203f-42d8-a406-260675eda98d', SOPORTE = 'e8c9e957-ae74-4b44-8f42-f0850f58428d';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

const comun = cargar('apps/web/lib/alcohol-comun.ts');
const LIC = cargar('apps/web/lib/alcohol-licencia.ts', { './db': D, './alcohol-comun': comun });
const REG = cargar('apps/web/lib/alcohol-reglas.ts', { './db': D, './alcohol-comun': comun });
const avisados = [];
const avisos = { avisarNegocio: async (negocio, tpl, vars, o) => { avisados.push({ negocio, tpl, vars, unaVez: o?.unaVez }); return true; } };
const BARRIDO = cargar('apps/web/lib/licencias.ts', { './db': D, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './avisos': avisos });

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
  const FOOD = await negocio('antojitos-la-guera', 'f'), MERC = await negocio('bodega-don-pepe', 'm'), NOCHE = await negocio('la-terraza-night', 'n');
  const DUENO = (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, 'Dueña', 'Alcohol', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre()])).id;
  const OTRO = (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, 'Vecino', 'Alcohol', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre()])).id;
  // La persona de soporte es dueña de NOCHE (su negocio: no la puede verificar ella).
  await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Soporte dueña', $2::uuid, 'active')`, [NOCHE, SOPORTE]);
  const BARMAN = (await q1(`insert into business_members (business_id, kind, display_name, status) values ($1, 'staff', 'Barman', 'active') returning id::text`, [NOCHE])).id;

  console.log('1. El catálogo y las reglas de fábrica');
  const claves = (await q(`select key, category_id from license_kinds where alcohol order by key`)).map((k) => `${k.key}:${k.category_id}`);
  ok(JSON.stringify(claves) === JSON.stringify(['pa_plcb:NEG-NOCHE', 'pa_plcb_food:NEG-FOOD', 'pa_plcb_merc:NEG-MERC']), `las claves de licor son las tres del plan (${claves.join(', ')})`);
  ok(comun.CLAVE_LICENCIA_ALCOHOL['NEG-FOOD'] === 'pa_plcb_food' && comun.CLAVE_LICENCIA_ALCOHOL['NEG-MERC'] === 'pa_plcb_merc' && comun.CLAVE_LICENCIA_ALCOHOL['NEG-NOCHE'] === 'pa_plcb', 'el mapa de la app dice lo mismo que la base');
  const tipos = (await q(`select key from alcohol_license_types where status = 'active' order by key`)).map((t) => t.key).join(',');
  ok(tipos === 'E,H,R', `los tipos sembrados son R, H y E (${tipos})`);
  const fab = await q(`select type_key, verificado_por_abogado, licor_ml_max, cerveza_ml_max from alcohol_rules where fabrica order by type_key`);
  ok(fab.length === 3 && fab.every((r) => r.verificado_por_abogado === false && r.licor_ml_max === 0 && r.cerveza_ml_max === 5678), 'las reglas de fábrica R, H y E: sin confirmar por el abogado, licor 0, cerveza 5678 ml');
  ok(await pista(() => q(`insert into alcohol_rules (state, type_key, hours, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases, reason) values ('PA', 'R', '{}'::jsonb, 1, 1, 1, 1, '{cerveza}', 'prueba')`)) !== null,
    'una regla «de fábrica» no se mete por fuera de una migración');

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
  const ver = await enTx((c) => LIC.verificarLicenciaAlcohol(c, { licencia: LF, staff: ADMIN, tipo: 'R', vence: venceF, permisos: perm }));
  ok(ver.ok, 'el equipo la verifica');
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
  // Se mueve el reloj de la licencia (no el del sistema): la base no deja escribir una fecha verificada, así que se pone sin los disparadores.
  await enTx(async (c) => {
    await c.query(`set local session_replication_role = replica`);
    await c.query(`update alcohol_licenses set expires_on = $2::date where license_id = $1::bigint`, [LF, ayer]);
    await c.query(`update alcohol_licenses set expires_on = $2::date where license_id = $1::bigint`, [LM, en5]);
  });
  ok((await vigente(FOOD)) === null, 'vencida ayer: ya no vende, ANTES del barrido (la fecha se compara en cada consulta)');
  ok((await okDe(FOOD)) === true, '(el derivado todavía no lo sabe: lo pone el barrido)');
  const r1 = await BARRIDO.barrerLicencias();
  ok(r1.alcohol.vencidas >= 1 && r1.alcohol.avisos >= 1, `el barrido cuenta lo suyo (${JSON.stringify(r1.alcohol)})`);
  ok(JSON.stringify((await eventos(LF)).slice(-1)) === JSON.stringify(['vencida:sistema']), 'la vencida: evento «vencida» del sistema');
  ok(!!(await q1(`select 1 as x from queue_items where queue = 'lic' and subject_id = $1 and status = 'open' and priority = 'alta'`, [LF])), '…vuelve a la cola con prioridad alta');
  ok((await okDe(FOOD)) === false, '…y alcohol_ok en falso');
  const aF = avisados.filter((a) => a.negocio === FOOD), aM = avisados.filter((a) => a.negocio === MERC);
  ok(aF.length === 1 && aF[0].tpl === 'biz_alc_licencia_vencida' && aF[0].unaVez === `alc_lic:${LF}:${ayer}:vencida`, 'el aviso de vencida, una vez');
  ok(aM.length === 1 && aM[0].tpl === 'biz_alc_licencia_7' && aM[0].unaVez === `alc_lic:${LM}:${en5}:7` && /\d{4}/.test(aM[0].vars.fecha.es) && /\d{4}/.test(aM[0].vars.fecha.en), 'la que vence en 5 días: el aviso de 7, con la fecha escrita');
  ok(!!(await q1(`select 1 as x from alcohol_license_events where license_id = $1::bigint and kind = 'aviso' and dias = 7 and expires_on = $2::date`, [LM, en5])), '…y su evento «aviso» (7 días)');
  ok((await vigente(MERC)) === LM, 'la que todavía no vence sigue vendiendo');
  const plantillas = (await q(`select key from notif_templates where key like 'biz_alc_licencia_%' order by key`)).map((t) => t.key).join(',');
  ok(plantillas === 'biz_alc_licencia_1,biz_alc_licencia_30,biz_alc_licencia_7,biz_alc_licencia_vencida', `las cuatro plantillas existen (${plantillas})`);
  const antes = avisados.length, evAntes = (await q1(`select count(*)::int as n from alcohol_license_events where license_id = any ($1::bigint[])`, [[LF, LM]])).n;
  await BARRIDO.barrerLicencias();
  ok(avisados.filter((a) => a.negocio === FOOD || a.negocio === MERC).length === aF.length + aM.length && avisados.length >= antes, 'una segunda pasada no avisa otra vez');
  ok((await q1(`select count(*)::int as n from alcohol_license_events where license_id = any ($1::bigint[])`, [[LF, LM]])).n === evAntes, '…ni repite eventos');

  console.log('8. Revocar y retirar');
  const rev = await enTx((c) => LIC.revocarLicenciaAlcohol(c, { licencia: LM, staff: ADMIN, motivo: 'El PLCB la suspendió' }));
  ok(rev.ok && (await vigente(MERC)) === null && (await okDe(MERC)) === false, 'revocada: deja de vender al instante y el derivado lo sabe');
  ok((await eventos(LM)).filter((e) => e === 'revocada:equipo').length === 1, 'un solo evento «revocada» (del equipo)');
  ok(!(await enTx((c) => LIC.revocarLicenciaAlcohol(c, { licencia: LM, staff: ADMIN, motivo: 'otra vez' }))).ok, 'revocarla dos veces: no');
  ok((await vigente(NOCHE)) === envN.licencia, '(Noche todavía vende)');
  await q(`update licenses set status = 'withdrawn', updated_at = now() where id = $1::bigint`, [envN.licencia]);
  ok((await vigente(NOCHE)) === null && (await eventos(envN.licencia)).slice(-1)[0] === 'retirada:sistema', 'el negocio la retira: deja de vender, evento «retirada»');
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
  ok(!(await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: ADMIN, horas: { 1: [600, 500] }, ml: R.ml, motivo: 'prueba 9al-1' }))).ok, 'horas al revés: no');
  const v1 = await enTx((c) => REG.nuevaVersionRegla(c, { ...base, staff: ADMIN, ml: { ...R.ml, cerveza: 3000 }, motivo: `prueba 9al-1 ${RUN}` }));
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
  const z1 = await enTx((c) => REG.agregarZona(c, { staff: ADMIN, ciudad: 'hzl', tipo: 'municipio_seco', nombre: `Seco ${RUN}`, zips: [zip], motivo: 'prueba 9al-1' }));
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
  ok(!(await enTx((c) => REG.retirarZona(c, { staff: ADMIN, id: z1.id, motivo: 'otra vez' }))).ok, 'retirarla dos veces: no');
  ok((await pista(() => q(`update alcohol_zonas_sin_entrega set name = 'otro' where id = $1::bigint`, [z2.id]))) !== null, 'una zona no se edita (solo se retira)');
  await enTx((c) => REG.retirarZona(c, { staff: ADMIN, id: z2.id, motivo: 'fin de la prueba 9al-1' }));

  // Lo de esta corrida queda apartado: licencias retiradas, negocios cerrados (nada se borra).
  await q(`update licenses set status = 'withdrawn', updated_at = now() where business_id = any ($1) and status <> 'withdrawn'`, [[FOOD, MERC, NOCHE]]);
  await q(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'fin de la prueba', decided_at = now() where queue = 'lic' and business_id = any ($1) and status = 'open'`, [[FOOD, MERC, NOCHE]]);
  await q(`update business_members set status = 'removed', removed_reason = 'left' where business_id = $1`, [NOCHE]);
  await q(`update businesses set status = 'closed' where id = any ($1)`, [[FOOD, MERC, NOCHE]]);
  await db.end();
  console.log(`\n${checks - fallas}/${checks} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (fallas) { console.log(`✗ ${fallas} fallas`); process.exit(1); }
  console.log('✓ alc9al1licencia');
})().catch(async (e) => { console.error('✗', e); await db.end().catch(() => {}); process.exit(1); });
