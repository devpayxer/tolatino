// 24 dic (1236; docs/diseno/plan/carril-confianza.md §6) · Ninguna licencia «no vence»: el documento que no trae vencimiento lleva la fecha en que se vuelve a comprobar. Con las acciones y
// lecturas REALES del servidor (cargarApp) y el rol de la app en la base. Sin navegador ni servidor.
//   1. El equipo lo elige al verificar, en la cola y en la 360: 12 meses en la ciudad, o antes; nunca más lejos.   2. La base tampoco deja pasarse.
//   3. Desde esa fecha no vale; el panel dice que toca comprobarla y la página pública no dice que venció.   4. Los mismos avisos, con otro texto.   5. USDOT: la nota, sin plazos.
// Uso: node pruebas/e2e/licencia-recomprobar.cjs. Guardián: licenciaSeVuelveAComprobar.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const RUN = require('crypto').randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ' → ' + JSON.stringify(d)}`); };
process.on('beforeExit', () => { console.error('✗ licencia-recomprobar no terminó'); process.exit(1); });
const falla = async (f, re) => { try { await f(); return false; } catch (e) { return re.test(String(e.message)); } };
const avisos = [], aud = [], P = { equipo: null, yo: null, neg: null };
const s0 = () => ({ id: P.equipo, role: 'admin', roleName: 'Admin', nick: 'equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['lic'], puede: () => true });
const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { const n = await q(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${o.unaVez}:${u}`]); if (n.rowCount) avisos.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (b, tpl, v) => { avisos.push({ b, tpl, v }); return true; }, avisarTelefono: async () => true },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => null, yo: async () => ({ id: P.yo }) } };
const ADM = { ...ST, 'apps/web/lib/admin.ts': { staff: async () => s0(), auditar: async (_c, a) => { aud.push(a); }, requerir: async () => s0(), enCiudad: () => true, telefonoBonito: (t) => t } };

(async () => {
  const T = telefonosLibres('570555', 1);
  P.yo = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Otra', $2, 'hzl', 'es', true) returning id::text`, [`+1${T[0]}`, RUN])).id;
  P.equipo = (await q1(`select user_id::text u from staff_members where status = 'active' and role = 'admin' and cardinality(cities) = 0 order by user_id limit 1`)).u;
  const B = P.neg = `licr-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin) select $1, 'hzl', 'NEG-TRANS', $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [B, `Licr ${RUN}`]);
  await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do nothing`, [B]);
  await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Uno')`, [B, P.yo]);
  const F = await q1(`select fecha_en_ciudad('hzl', now())::text hoy, (fecha_en_ciudad('hzl', now()) + interval '12 months')::date::text tope`), TOPE = F.tope;
  const dia = (n) => new Date(Date.parse(`${F.hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10), us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8)}/${iso.slice(0, 4)}`, mas1 = us(new Date(Date.parse(`${TOPE}T12:00:00Z`) + 864e5).toISOString().slice(0, 10));
  const lic = async (kind) => (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number) values ($1, 'hzl', $2, '{"es":"L","en":"L"}', 'review', 'panel', 'X-1') returning id::text`, [B, kind])).id;
  const L = async (id) => q1(`select status, expires_on::text vence, recomprobar otra, next_review::text proxima, licencia_vale(id) vale, licencia_con_fecha(id) con from licenses where id = $1::bigint`, [id]);
  const COMUN = cargarApp('apps/web/lib/licencias-comun.ts', {}), visto = async (id) => (await q1(`select ${COMUN.VISTO_LIC_SQL('l')} v from licenses l where l.id = $1::bigint`, [id])).v;
  const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', ADM), AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', ADM), LI = cargarApp('apps/web/lib/licencias.ts', ST), CQ = cargarApp('apps/web/lib/admin-colas.ts', ST);
  const abre = async (id) => { await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', id::text, business_id, city_id from licenses where id = $1::bigint on conflict do nothing`, [id]); return (await q1(`update queue_items set assigned_to = $2 where queue = 'lic' and subject_id = $1 and status = 'open' returning id::text`, [id, P.equipo])).id; };
  const pasa = (id, d) => dueno(`set session_replication_role = replica; update licenses set expires_on = '${d}' where id = ${id}`); // que pase el tiempo

  console.log('1 · El equipo lo elige al verificar');
  const a = await lic('usdot'); let c = await abre(a), k = (await CQ.caso(s0(), c)).licencia;
  ok(k.tope === TOPE && k.pideFecha && k.recomprobar === false, 'el caso trae la fecha que se pone sola: 12 meses en su ciudad', k);
  let r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a), vence: mas1, sinVence: true }); ok(!r.ok && /12 meses/.test(r.mensaje) && (await L(a)).status === 'review', 'un día después de los 12 meses, no', r);
  r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a), sinVence: 'true' }); ok(!r.ok && /no trae vencimiento/.test(r.mensaje), 'sin elegirlo de verdad sigue pidiendo la fecha, y dice cómo elegirlo', r);
  r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a), sinVence: true }); let x = await L(a);
  ok(r.ok && x.status === 'valid' && x.vence === TOPE && x.otra && x.vale && x.con && x.proxima < TOPE, 'sin escribir fecha: 12 meses en su ciudad, vale y se revisa como las demás', [r, x]);
  ok(aud.at(-1).after.se_vuelve_a_comprobar === TOPE && !('vence' in aud.at(-1).after), 'la auditoría dice que se vuelve a comprobar, no que vence');
  c = await abre(a); r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a) }); x = await L(a); ok(r.ok && x.otra && x.vence === TOPE, 'mirarla otra vez sin fecha nueva no la alarga ni le cambia la marca', x);
  r = await AN.licencia(B, a, 'valid', 'Coincide', await visto(a), mas1, true); ok(!r.ok && /12 meses/.test(r.mensaje), 'en la 360 tampoco pasa de 12 meses', r);
  r = await AN.licencia(B, a, 'valid', 'Coincide', await visto(a), us(dia(100)), true); x = await L(a); ok(r.ok && x.vence === dia(100) && x.otra, 'en la 360, una fecha más cercana sí', [r, x]);
  r = await AN.licencia(B, a, 'valid', 'Coincide', await visto(a), us(dia(700))); x = await L(a); ok(r.ok && x.vence === dia(700) && !x.otra, 'con la fecha del documento deja de ser «volver a comprobar»', [r, x]);
  r = await AN.licencia(B, a, 'valid', 'Coincide', await visto(a), undefined, true); x = await L(a); ok(r.ok && x.vence === TOPE && x.otra, 'y en la 360, sin escribir fecha, 12 meses', [r, x]);

  console.log('2 · La base');
  const sube = (s) => falla(() => q(`update licenses set ${s}, checked_at = now() where id = $1::bigint`, [a]), /12 meses/);
  ok(await sube(`expires_on = '${dia(500)}', recomprobar = true`), 'la app no la pone más lejos de 12 meses');
  await q(`update licenses set expires_on = $2::date, recomprobar = false, checked_at = now() where id = $1::bigint`, [a, dia(500)]);
  ok(await sube(`recomprobar = true`), 'ni le pone la marca a una fecha que ya está más lejos');
  await q(`update licenses set expires_on = $2::date, recomprobar = true, checked_at = now() where id = $1::bigint`, [a, dia(50)]);
  await q(`update licenses set number = 'X-2', status = 'review' where id = $1::bigint`, [a]); x = await L(a); ok(!x.vence && !x.otra, 'al cambiar el número se van la fecha y la marca', x);

  console.log('3 · Pasada la fecha');
  c = await abre(a); await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a), sinVence: true });
  const mia = async (f) => (await LI[f](B)).find((y) => y.id === a);
  x = await mia('licenciasPanel'); ok(x.recomprobar && x.vence === TOPE && x.status === 'valid' && !COMUN.tocaComprobar(x), 'el panel sabe que es la de volver a comprobar', x);
  x = await mia('licenciasTodas'); ok(x.recomprobar && x.tope === TOPE, 'la 360 también, con el tope'); x = await mia('licenciasDe'); ok(!('recomprobar' in x) && x.status === 'valid', 'la página pública no lleva la marca');
  pasa(a, F.hoy); ok((await L(a)).vale, 'ese día entero todavía vale'); pasa(a, dia(-1)); x = await L(a); ok(!x.vale && !x.con, 'al día siguiente no vale, igual que una vencida', x);
  ok(COMUN.tocaComprobar(await mia('licenciasPanel')), 'el panel dice que toca volver a comprobarla'); x = await mia('licenciasDe'); ok(x.status === 'review' && !x.vale, 'la página pública la enseña en revisión: no dice que venció', x);
  c = await abre(a); r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a) }); ok(!r.ok, 'sin fecha nueva no se da por buena', r);
  r = await AC.decidirLicencia(c, 'expired', 'Dice que venció', { visto: await visto(a) }); ok(r.ok && !COMUN.tocaComprobar(await mia('licenciasPanel')) && (await mia('licenciasDe')).status === 'expired', 'si el equipo la marca vencida, sí dice vencida', r);

  { const G = `licn-${RUN}`, NI = cargarApp('apps/web/lib/ninos.ts', ST);
    await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin) select $1, 'hzl', 'NEG-NINOS', $2, address, geo, 'active', origin from businesses where id = $3`, [G, `Licn ${RUN}`, B]);
    const g = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number) values ($1, 'hzl', 'pa_dhs_childcare', '{"es":"L","en":"L"}', 'review', 'panel', 'G-1') returning id::text`, [G])).id;
    for (const [otra, sale] of [[true, 'review'], [false, 'expired']]) {
      await q(`update licenses set status = 'valid', checked_at = now(), expires_on = $2::date, recomprobar = $3 where id = $1::bigint`, [g, dia(50), otra]); const a1 = (await NI.herramientaNinos(G)).lic.estado; pasa(g, dia(-1)); const a2 = (await NI.herramientaNinos(G)).lic.estado;
      ok(a1 === 'valid' && a2 === sale, `una guardería ${otra ? 'que toca volver a comprobar sale en trámite, no vencida' : 'con su fecha pasada sale vencida'}`, [a1, a2]); }
    dueno(`update licenses set status = 'withdrawn' where business_id = '${G}'; update businesses set status = 'closed' where id = '${G}'`); }

  console.log('4 · Los avisos');
  c = await abre(a); await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a), sinVence: true });
  const DE = async () => { const n = avisos.length; await LI.barrerLicenciasFecha(); return avisos.slice(n).filter((y) => y.o?.ref?.[1] === a); };
  for (const [d, tpl] of [[60, null], [30, 'biz_licencia_comprobar_30'], [7, 'biz_licencia_comprobar_7'], [1, 'biz_licencia_comprobar_1'], [-1, 'biz_licencia_comprobar_vencida']]) { pasa(a, dia(d)); const y = await DE(), z = await DE(); ok(!z.length && (tpl ? y.length === 1 && y[0].tpl === tpl : !y.length), `a ${d} días: ${tpl ?? 'nada'}${tpl ? ', una vez' : ''}`, y.map((w) => w.tpl)); }
  const t = (await q(`select title, body from notif_templates where key like 'biz_licencia_comprobar_%'`)).rows;
  ok(t.length === 4 && t.every((y) => !/venc(e|ió)\b/.test(y.title.es + y.body.es) && !/expire[sd]/.test(y.title.en + y.body.en) && y.body.es.includes('{fecha}') && y.body.en.includes('{fecha}')), 'los cuatro textos, ES y EN, sin decir que vence');

  console.log('5 · USDOT');
  ok(['dueno', 'equipo'].every((w) => ['es', 'en'].every((l) => /MCS-150/.test(COMUN.NOTA_USDOT[w][l]) && /FMCSA/.test(COMUN.NOTA_USDOT[w][l]) && !/\d+ (años|year|días|day)|multa|penalt|fine\b|two years|dos años/i.test(COMUN.NOTA_USDOT[w][l]))), 'la nota nombra el registro y no da plazos ni multas');

  dueno(`update queue_items set status = 'decided', decision = 'withdrawn', decided_at = now() where queue = 'lic' and status = 'open' and business_id = '${B}'; update licenses set status = 'withdrawn' where business_id = '${B}'; select licencias_refrescar('${B}'); update businesses set status = 'closed' where id = '${B}'`);
  await db.end(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.stack); process.exit(1); });
