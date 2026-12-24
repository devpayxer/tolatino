// 23 dic (decisión ED; docs/diseno/plan/permisos-de-comida.md: una comprobación por regla de su tabla; permisos) · Los permisos de comida que dan las autoridades locales (0690):
//   A. con el SERVIDOR real y todo en una transacción que se deshace: las cuatro clases en PA y en un estado sin regla propia; el número y quién la dio, exigidos en el servidor; un estado
//      con su regla propia, encendida y apagada; en revisión, no encontrada, vencida, de otro negocio y de otro estado; la guía sin confirmar; lo publicado antes; el aviso de encender;
//   B. la PANTALLA, teléfono y computadora, con un negocio propio en Scranton (su guía está por confirmar): se manda desde el panel, el equipo ve quién la dio y la guía por confirmar, la verifica, y el panel lo dice;
//      nada de la guía sin confirmar llega a /panel; el Catálogo nombra las clases sin regla antes de encender.
// Todo lo que crea es suyo y lo quita; Comida queda como estaba. Guardián: permisosDeComida.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/permisos-comida.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { randomUUID } = require('crypto');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const CLASES = [['alimentos', 'comida_preparada', 'NEG-FOOD-05'], ['licencia_alimentos_casa', 'comida_casera', 'NEG-FOOD-01'], ['licencia_alimentos_movil', 'comida_movil', 'NEG-FOOD-06'], ['licencia_venta_ambulante', 'comida_ambulante', 'NEG-FOOD-07']];
const DIO = 'Oficina de salud de prueba', RUN = randomUUID().slice(0, 8);

async function servidor() {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `pc_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const deshecho = async (f) => { const s = `pd_${++n}`; await C.query(`savepoint ${s}`); try { return await f(); } finally { await C.query(`rollback to savepoint ${s}`); } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0], cod = async (t, p) => { try { await q(t, p); return 'pasó'; } catch (e) { return e.code; } };
  const DB = { db: () => ({ query: (t, p) => C.query(t, p) }), tx: (f) => conSp(() => f(C)) }, avisos = [];
  const st = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/avisos.ts': { avisar: async () => true, avisarNegocio: async (b, tpl, v) => { avisos.push({ b, tpl, v }); return true; } } };
  const YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await C.query('begin');
    const yo = (await v1(`select id::text from users order by users.created_at, users.id limit 1`)).id, equipo = (await v1(`select user_id::text as id from staff_members where status = 'active' and role = 'admin' order by user_id limit 1`)).id;
    const comun = { ...st, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } }, aud = [];
    await q(`insert into cities select (jsonb_populate_record(c, '{"id":"oh-comida","state":"OH","status":"on"}')).* from cities c where c.id = 'hzl'`);
    await q(`update categories set catalog_on = true where id = 'NEG-FOOD'`);
    const negocio = async (id, ciudad, subs) => { await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id) values ($1, $2, 'NEG-FOOD', $1, 'active', '{menu}', $3, $4)`, [id, ciudad, subs, yo]);
      return id; };
    const plato = async (neg, sub, cuando = 'now()') => (await v1(`insert into items (business_id, module, name, price_cents, sell, status, subcategory_id, created_at) values ($1, 'menu', '{"es":"Plato de prueba","en":"Test dish"}', 1200, true, 'live', $2, ${cuando}) returning id::text`, [neg, sub])).id;
    const V = L('visible-publico'), sale = async (id) => (await q(`select 1 from items i where i.id = $1 and ${V.PLATO_VIVO('i')}`, [id])).rowCount === 1;
    const PN = L('permisos-negocio'), permiso = async (neg, clase) => (await PN.permisosDe(neg)).permisos.find((x) => x.clase === clase);
    let neg = '', cat = 'NEG-FOOD';
    const AP = cargarApp('apps/web/app/panel/acciones.ts', { ...comun, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: yo }) },
      'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: neg, city_id: (await v1(`select city_id from businesses where id = $1`, [neg])).city_id, category_id: cat }, yo: { id: yo }, partes: ['all'], kind: 'owner' }) } });
    const lic = async (k) => v1(`select id::text, status, number, issued_by as dio, expires_on::text as vence from licenses where business_id = $1 and kind = $2 and status <> 'withdrawn'`, [neg, k]);
    const verifica = (id, dias = null) => q(`update licenses set status = 'valid', checked_at = coalesce(checked_at, now()) + interval '1 second', expires_on = case when $2::int is null then null else fecha_en_ciudad(city_id, now()) + $2::int end where id = $1`, [id, dias]);

    console.log('A1 · Una licencia por clase, con regla US: vale en todo estado que no tenga la suya');
    for (const [clase, kind, sub] of CLASES) await deshecho(async () => {
      for (const ciudad of ['alw', 'oh-comida']) {
        neg = await negocio(`pc-${RUN}-${ciudad}`, ciudad, [sub]); const it = await plato(neg, sub);
        let p = await permiso(neg, clase); ok(!(await sale(it)) && p.estado === 'falta' && p.opciones.map((o) => o.kind).join() === kind && p.opciones[0].local, `${clase} en ${ciudad}: no sale, dice qué falta y con qué se cumple`);
        ok((await AP.licenciaAgregar(neg, kind, null, 'A-1', DIO)).ok && !(await sale(it)) && (await permiso(neg, clase)).estado === 'revision', 'mandada: en revisión, y mandarla no vende nada (regla 4)');
        await verifica((await lic(kind)).id, 200); ok(await sale(it) && (await permiso(neg, clase)).estado === 'verificada', 'verificada, sale');
      }
    });
    ok((await v1(`select count(*)::int as n from license_kind_categories where kind = any($1)`, [CLASES.map((x) => x[1])])).n === 0, 'no quedan en ninguna categoría');
    await deshecho(async () => { neg = await negocio(`pc-${RUN}-sin`, 'alw', ['NEG-FOOD-10']); for (const [, k] of CLASES) ok(!(await AP.licenciaAgregar(neg, k, null, 'A-1', DIO)).ok, `${k}: quien no vende nada que la pida no la agrega`); });

    console.log('A2 · El número y quién la dio, en el servidor');
    await deshecho(async () => {
      neg = await negocio(`pc-${RUN}-q`, 'alw', ['NEG-FOOD-05']); const it = await plato(neg, 'NEG-FOOD-05'), K = 'comida_preparada', manda = (num, quien) => AP.licenciaAgregar(neg, K, null, num, quien);
      for (const [num, quien, que] of [['A-1', undefined, 'sin decir quién la dio'], ['A-1', '   ', 'con espacios'], ['A-1', '\u200b\u0007\u202e', 'con caracteres que no se ven'], ['A-1', 'x'.repeat(81), 'con más de 80 letras'], ['A-1', { es: DIO }, 'con algo que no es texto'], ['', DIO, 'sin número']]) { const r = await manda(num, quien); ok(!r.ok && !(await lic(K)), `${que}: no se manda (${r.mensaje.es})`); }
      ok((await manda('A-1', `  Oficina\u0000 de\n salud de\u202e prueba `)).ok, 'con los dos, sí'); let x = await lic(K);
      ok(x.dio === DIO && x.status === 'review' && (await v1(`select count(*)::int as n from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [x.id])).n === 1, 'queda limpio, en revisión y con su caso en la cola', x);
      ok(await cod(`update licenses set issued_by = $2 where id = $1`, [x.id, 'x'.repeat(81)]) === '23514' && await cod(`update licenses set issued_by = E'a\\nb' where id = $1`, [x.id]) === '23514', 'y la base tampoco acepta más de 80 ni caracteres de control');
      await verifica(x.id, 100); ok(await sale(it), 'verificada, sale');
      ok((await AP.licenciaNumero(neg, x.id, 'A-1', DIO)).ok && (await lic(K)).status === 'valid', 'guardar lo mismo no la mueve');
      ok(!(await AP.licenciaNumero(neg, x.id, 'A-1', ' ')).ok && (await lic(K)).status === 'valid', 'vaciar quién la dio se rechaza');
      ok((await AP.licenciaNumero(neg, x.id, 'A-1', 'Otra oficina')).ok, 'cambiar quién la dio se acepta…'); x = await lic(K); ok(x.status === 'review' && x.dio === 'Otra oficina' && x.vence === null && !(await sale(it)), '…y vuelve a revisión, sin su fecha: deja de salir');
      const LI = L('licencias'); ok((await LI.licenciasPanel(neg))[0].quien === 'Otra oficina' && !JSON.stringify(await LI.licenciasDe(neg)).includes('Otra oficina') && !JSON.stringify(await LI.licenciaPagina(neg, 'es')).includes('Otra oficina'), 'su panel lo enseña; la página pública, no');
      // La cola: el equipo lo ve con la guía del lugar, y su decisión no habla de un registro que no existe.
      const s0 = { id: equipo, role: 'admin', roleName: 'Admin', nick: 'equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['lic'], puede: () => true };
      const caso = (await v1(`update queue_items set assigned_to = $2 where queue = 'lic' and subject_id = $1 and status = 'open' returning id::text`, [x.id, equipo])).id, D = (await L('admin-colas').caso(s0, caso)).licencia;
      ok(D.dio === 'Otra oficina' && D.local && D.guia.map((g) => `${g.ciudad} ${g.confirmada}`).join() === 'Allentown true,null true' && !D.chef && D.guia.every((g) => g.url.startsWith('https://')), 'el equipo ve quién la dio y la guía de su ciudad y su estado, y si está confirmada', D);
      await q(`update businesses set subcategory_ids = '{NEG-FOOD-04,NEG-FOOD-05}' where id = $1`, [neg]); ok((await L('admin-colas').caso(s0, caso)).licencia.chef && !/chef/i.test(JSON.stringify((await PN.permisosDe(neg)).permisos.map((p) => [p.guia, p.opciones]))), 'si es chef privado, el equipo ve que está por confirmar si aplica; al dueño no se le dice');
      const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...comun, 'apps/web/lib/admin.ts': { ...L('admin'), staff: async () => s0, auditar: async (_c, e) => { aud.push(e); } } });
      await q(`update licenses set checked_at = now() - interval '1 day' where id = $1`, [x.id]);
      // Se verifica lo que se miró: si el negocio cambia el número o quién la dio con el caso abierto, no se da por buena (ni en la cola ni en la ficha 360).
      const est = async () => (await v1(`select status from licenses where id = $1`, [x.id])).status, AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', { ...comun, 'apps/web/lib/admin.ts': { ...L('admin'), staff: async () => s0, auditar: async (_c, e) => { aud.push(e); } } });
      const ve = async () => (await L('admin-colas').caso(s0, caso)).licencia, abre = async (st = 'review') => { await q(`update licenses set status = $2 where id = $1`, [x.id, st]); await q(`update queue_items set status = 'decided' where queue = 'lic' and subject_id = $1 and id <> $2`, [x.id, caso]); await q(`update queue_items set status = 'open', assigned_to = $2 where id = $1`, [caso, equipo]); };
      const us = async (dias) => (await v1(`select to_char(fecha_en_ciudad(city_id, now()) + $2::int, 'MM/DD/YYYY') as f from businesses where id = $1`, [neg, dias])).f;
      const CAMPOS = [['el número', 'licenses', 'number'], ['quién la dio', 'licenses', 'issued_by'], ['el nombre del negocio', 'businesses', 'name'], ['su dirección', 'businesses', 'address']];
      for (const [que, tabla, campo] of CAMPOS) await deshecho(async () => {
        const viejo = (await ve()).visto; await q(`update ${tabla} set ${campo} = 'Otro valor' where id = $1`, [tabla === 'licenses' ? x.id : neg]);
        const r = [await AC.decidirLicencia(caso, 'valid', '', { visto: viejo, vence: await us(90) }), await AC.decidirLicencia(caso, 'expired', 'Dicen que venció', { visto: viejo }), await AC.decidirLicencia(caso, 'not_found', 'No la tienen', { visto: viejo }), await AN.licencia(neg, x.id, 'not_found', 'No la tienen', viejo)];
        ok(r.every((y) => !y.ok && /cambió/.test(y.mensaje)) && (await est()) === 'review', `si cambia ${que} mientras se mira, no se decide nada (cola y ficha 360)`, r);
      });
      await deshecho(async () => { const y = [await AC.decidirLicencia(caso, 'valid', '', { vence: await us(90) }), await AC.decidirLicencia(caso, 'expired', 'Dicen que venció'), await AN.licencia(neg, x.id, 'not_found', 'No la tienen')]; ok(y.every((z) => !z.ok) && (await est()) === 'review', 'sin decir qué se miró tampoco', y); });

      console.log('A2b · Sin hasta cuándo vale no se da por buena (regla 11), y se verifica solo en la cola (regla 12)');
      let r = await AC.decidirLicencia(caso, 'valid', '', { visto: (await ve()).visto }); ok((await ve()).pideFecha && !r.ok && /un año desde hoy/.test(r.mensaje) && (await est()) === 'review', `sin fecha se rechaza y dice qué hacer (${r.mensaje})`);
      r = await AN.licencia(neg, x.id, 'valid', 'Comprobada', (await ve()).visto); const t360 = (await LI.licenciasTodas(neg)).find((l) => l.id === String(x.id));
      ok(!r.ok && /Colas › Licencias/.test(r.mensaje) && (await est()) === 'review' && t360.caso === caso && t360.visto === (await ve()).visto, `la ficha 360 no la verifica y lleva a su caso (${r.mensaje})`);
      const nA = avisos.length; r = await AC.decidirLicencia(caso, 'valid', '', { visto: (await ve()).visto, vence: await us(90) });
      ok(r.ok && (await est()) === 'valid' && (await sale(it)) && avisos.length === nA + 1 && avisos.at(-1).tpl === 'biz_licencia_ok_local', 'con la fecha del documento, sí; con su propio aviso', r);
      const tp = await v1(`select title, body from notif_templates where key = 'biz_licencia_ok_local'`); ok(tp && tp.body.es && tp.body.en && !/registro|registry/i.test(JSON.stringify(tp)), 'que no habla de un registro oficial, ES y EN', tp);
      await abre('valid'); await q(`update licenses set checked_at = now() + interval '5 seconds' where id = $1`, [x.id]); r = await AC.decidirLicencia(caso, 'valid', '', { visto: (await ve()).visto }); ok(r.ok && !(await ve()).pideFecha, 'si ya tenía una que no ha pasado, se revisa sin escribirla otra vez', r);
      // La vencida: cambiar una letra borra la fecha, y sin una nueva no vuelve a valer.
      await q(`update licenses set status = 'valid', checked_at = now() + interval '10 seconds', expires_on = fecha_en_ciudad(city_id, now()) - 1 where id = $1`, [x.id]); ok((await AP.licenciaNumero(neg, x.id, 'A-1b', 'Otra oficina')).ok, 'vencida, el dueño cambia una letra…');
      await abre(); x = await lic(K); r = await AC.decidirLicencia(caso, 'valid', '', { visto: (await ve()).visto }); ok(x.vence === null && !r.ok && /un año desde hoy/.test(r.mensaje) && !(await sale(it)), '…y sin fecha nueva no se da por buena', [x, r]);
      for (const [d, de] of [['expired', 'valid'], ['revoked', 'valid'], ['not_found', 'review']]) await deshecho(async () => { await abre(de); ok((await AN.licencia(neg, x.id, d, 'Quien la dio lo dice', (await ve()).visto)).ok && (await est()) === d && !(await sale(it)), `la ficha 360 sí la marca ${d}`); });
      await abre(); ok((await AC.decidirLicencia(caso, 'not_found', 'Llamé y no la tienen', { razon: 'no_aparece', visto: (await ve()).visto })).ok && aud.at(-1).after.quien_la_dio === 'Otra oficina' && !/registro/.test(avisos.at(-1).v.motivo.es) && !(await sale(it)), 'no encontrada: el aviso no nombra un registro oficial, queda en la auditoría y no sale (regla 4)', avisos.at(-1));
    });

    console.log('A3 · Un estado con su propia regla');
    await deshecho(async () => {
      neg = await negocio(`pc-${RUN}-oh`, 'oh-comida', ['NEG-FOOD-05']); const it = await plato(neg, 'NEG-FOOD-05');
      await AP.licenciaAgregar(neg, 'comida_preparada', null, 'A-1', DIO); await verifica((await lic('comida_preparada')).id, 200); ok(await sale(it), 'sin regla propia, vale la US');
      await q(`insert into license_kinds select (jsonb_populate_record(k, '{"key":"oh_prueba_comida"}')).* from license_kinds k where k.key = 'comida_preparada'`); await q(`insert into license_rules (license_class, scope, kind) values ('alimentos', 'OH', 'oh_prueba_comida')`);
      let p = await permiso(neg, 'alimentos'); ok(!(await sale(it)) && p.estado === 'falta' && p.opciones.map((o) => o.kind).join() === 'oh_prueba_comida', 'con la suya, manda la del estado: la general ya no basta');
      ok((await AP.licenciaAgregar(neg, 'oh_prueba_comida', null, 'B-1', DIO)).ok, 'se manda la suya'); await verifica((await lic('oh_prueba_comida')).id, 200); ok(await sale(it), 'y con ella verificada sale');
      await q(`update license_rules set status = 'off' where license_class = 'alimentos' and scope = 'OH'`); p = await permiso(neg, 'alimentos');
      ok(!(await sale(it)) && p.estado === 'sin_regla' && !p.opciones.length, 'con la propia apagada, la US no la sustituye');
    });

    console.log('A4 · Solo vale verificada, sin vencer, suya y del estado que la dio');
    await deshecho(async () => {
      const otro = await negocio(`pc-${RUN}-otro`, 'alw', ['NEG-FOOD-04']); neg = otro; await AP.licenciaAgregar(neg, 'comida_preparada', null, 'A-1', DIO); await verifica((await lic('comida_preparada')).id, 200);
      neg = await negocio(`pc-${RUN}-mio`, 'alw', ['NEG-FOOD-04']); const it = await plato(neg, 'NEG-FOOD-04'); ok(!(await sale(it)), 'la de otro negocio no sirve');
      await AP.licenciaAgregar(neg, 'comida_preparada', null, 'A-2', DIO); const id = (await lic('comida_preparada')).id; ok(!(await sale(it)), 'en revisión, no');
      for (const s of ['not_found', 'revoked', 'expired']) { await q(`update licenses set status = $2 where id = $1`, [id, s]); ok(!(await sale(it)), `${s}: no`); }
      await verifica(id, 0); ok(await sale(it), 'el último día todavía vale'); await verifica(id, -1); ok(!(await sale(it)) && (await permiso(neg, 'alimentos')).estado === 'vencida', 'pasada su fecha, no, aunque la fila siga «valid»');
      await verifica(id, 200); const en = async (e) => (await v1(`select articulo_en_estado($1, $2) as v`, [it, e])).v;
      ok(await en('PA') && !(await en('OH')), 'un chef de PA cocina en PA; en la casa de un cliente de OH su permiso local no cuenta');
      await q(`update businesses set city_id = 'oh-comida' where id = $1`, [neg]); ok(!(await sale(it)) && (await permiso(neg, 'alimentos')).estado === 'falta', 'y si el negocio se muda de estado, la de antes no lo sigue');
    });

    console.log('A5 · La guía sin confirmar no llega al negocio');
    // Lo que trae la 0690: confirmada solo la que se comprobó en su documento (docs/diseno/plan/permisos-de-comida.md › Fuentes).
    const SI = (await q(`select license_class || ' ' || coalesce(city_id, 'PA') as g from license_guides where confirmed and state = 'PA' order by license_class || ' ' || coalesce(city_id, 'PA') collate "C"`)).rows.map((x) => x.g).join();
    ok(SI === 'alimentos PA,alimentos alw,alimentos rdg,alimentos wbr,licencia_alimentos_casa PA,licencia_alimentos_movil PA,licencia_alimentos_movil alw,licencia_alimentos_movil rdg,licencia_alimentos_movil wbr,licencia_venta_ambulante alw', `confirmadas, solo las comprobadas (${SI})`);
    await deshecho(async () => {
      for (const [ciudad, sale] of [['alw', /Health Bureau/], ['hzl', null], ['scr', null], ['rdg', /Health Office/]]) { neg = await negocio(`pc-${RUN}-g-${ciudad}`, ciudad, ['NEG-FOOD-05']); const g = (await permiso(neg, 'alimentos')).guia; ok(sale ? sale.test(g?.quien.es) : g === null, `${ciudad}: ${sale ? 'su dueño ve quién lo da' : 'por confirmar, y no le sale la del estado en su lugar'}`); }
    });
    await deshecho(async () => {
      neg = await negocio(`pc-${RUN}-g`, 'alw', ['NEG-FOOD-05']); await q(`update license_guides set confirmed = false`); const guia = async () => (await permiso(neg, 'alimentos')).guia, todo = async () => JSON.stringify(await PN.permisosDe(neg));
      ok(await guia() === null && !/allentownpa|Health Bureau|Agricultur/.test(await todo()), 'sin confirmar: nada en lo que recibe el panel');
      await q(`update license_guides set confirmed = true where license_class = 'alimentos' and city_id is null`); ok(await guia() === null, 'la del estado confirmada no tapa que la de su ciudad está por confirmar');
      await q(`update license_guides set confirmed = true where license_class = 'alimentos' and city_id = 'alw'`); ok(/Allentown/.test((await guia()).quien.es) && !('confirmada' in (await guia())), 'confirmada la de su ciudad, esa');
      await q(`delete from license_guides where city_id = 'hzl'`); await q(`update businesses set city_id = 'hzl' where id = $1`, [neg]); ok(/Pennsylvania/.test((await guia()).quien.es), 'en una ciudad sin la suya, la del estado');
      ok((await v1(`select has_table_privilege('tolatino_app', 'license_guides', 'insert') or has_table_privilege('tolatino_app', 'license_guides', 'update') or has_table_privilege('tolatino_app', 'license_guides', 'delete') as v`)).v === false, 'y la app no puede escribirla');
    });

    console.log('A6 · Lo publicado antes sigue, y nadie pierde su control');
    await deshecho(async () => { neg = await negocio(`pc-${RUN}-a`, 'alw', ['NEG-FOOD-05']); const viejo = await plato(neg, 'NEG-FOOD-05', `'2020-01-01'`), nuevo = await plato(neg, 'NEG-FOOD-05'); ok(await sale(viejo) && !(await sale(nuevo)), 'lo de antes sale sin permiso; lo nuevo lo pide'); });
    ok((await v1(`select count(*)::int as n from subcategorias_piden_permiso p join subcategories s on s.id = p.subcategory_id where s.category_id = 'NEG-FOOD' and p.license_need = any($1)`, [CLASES.map((x) => x[0])])).n === 10, 'las diez especialidades siguen pidiendo su permiso');

    console.log('A7 · Antes de encender, las clases sin regla');
    await deshecho(async () => {
      const AD = cargarApp('apps/web/app/admin/acciones-catalogo.ts', { ...comun, 'apps/web/lib/admin.ts': { staff: async () => ({ id: yo, puede: () => true }), auditar: async (_c, e) => { aud.push(e); } } }), SR = L('admin-catalogo').SIN_REGLA, sin = async () => (await q(SR, ['NEG-FOOD'])).rows;
      ok(!(await sin()).some((x) => CLASES.some(([c]) => c === x.clase)), 'con sus reglas, Comida no deja sin salida a ninguna de las cuatro');
      await q(`update license_rules set status = 'off' where license_class in ('alimentos', 'licencia_alimentos_movil')`); const S = await sin(), a = S.find((x) => x.clase === 'alimentos');
      const real = await v1(`select count(distinct k.subcategory_id)::int as subs, count(t.id)::int as sug from subcategory_controls k join subcategories s on s.id = k.subcategory_id and s.category_id = 'NEG-FOOD' and s.status = 'on' left join service_templates t on t.subcategory_id = s.id and t.status = 'on' where k.license_need = 'alimentos'`);
      ok(a && a.subs === real.subs && a.sugeridos === real.sug && a.subs === 4 && S.some((x) => x.clase === 'licencia_alimentos_movil'), `con la regla apagada las cuenta: ${a?.subs} especialidades y ${a?.sugeridos} sugeridos`, S);
      await q(`update categories set catalog_on = false where id = 'NEG-FOOD'`); const r = await AD.catExperiencia('NEG-FOOD', true, 'Prueba'); ok(r.ok && aud.at(-1).after.permisos_sin_regla.includes(`Licencia de alimentos (4 especialidades, ${a.sugeridos} sugeridos)`) && aud.at(-1).after.permisos_sin_regla.includes('Licencia de alimentos móvil (1 especialidad'), 'y encender lo deja dicho en la auditoría', aud.at(-1)?.after);
    });
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
}

async function pantalla() {
  const db = new Client({ connectionString: ENT.DBURL }); await db.connect(); const q1 = async (t, p) => (await db.query(t, p)).rows[0];
  const B = ENT.B, NEG = `pcomida-${RUN}`, ADM = '5705550199', CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
  const { telNuevo } = require('../lib/telefono-libre.cjs'), tel = await telNuevo(q1), antes = (await q1(`select catalog_on as v from categories where id = 'NEG-FOOD'`)).v;
  const desde = (await db.query(`select subcategory_id as s, control_at as at from subcategory_controls where subcategory_id like 'NEG-FOOD-%'`)).rows;
  const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (p, t) => { await p.goto(B + '/entrar'); await db.query(`delete from otp_codes where phone = $1`, ['+1' + t]); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
  const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
  const texto = async (p) => (await p.innerText('body')).replace(/\u00ad/g, '').replace(/\s+/g, ' '), contiene = (p, t) => espera(async () => (await texto(p)).includes(t)), v = (l) => l.filter({ visible: true }).first();
  const foto = async (p, nombre, ancla) => { if (ancla) await v(p.getByText(ancla)).evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); else await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(450); await p.screenshot({ path: path.join(CAP, `permisos-comida-${nombre}.png`) }); };
  const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
  const DISP = [['tel', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }]], P = {}, err = [];
  const solo = tel.replace(/^\+1/, ''); let yo = null;
  const br = await chromium.launch(), nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    yo = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Dora', 'Comida', 'scr', 'es', true) returning id::text`, ['+1' + solo])).id;
    await db.query(`update categories set catalog_on = true where id = 'NEG-FOOD'`);
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, owner_user_id, geo, address, phone) select $1, id, 'NEG-FOOD', $2, 'active', '{menu}', '{NEG-FOOD-05,NEG-FOOD-04}', $3, center, '1 Lackawanna Ave, Scranton, PA 18503', '+15705550142' from cities where id = 'scr'`, [NEG, `Catering ${RUN}`, yo]);
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Dora', '{all}', 'active')`, [NEG, yo]);
    await db.query(`insert into items (business_id, module, name, price_cents, sell, status, subcategory_id) values ($1, 'menu', '{"es":"Bandeja para eventos","en":"Event tray"}', 9000, true, 'live', 'NEG-FOOD-05')`, [NEG]);
    for (const [d, o] of DISP) { P[d] = await nueva(o); await entrar(P[d], solo); P[d + 'A'] = await nueva(o); await entrar(P[d + 'A'], ADM); }
    const SEC = /Local%20Health|Ciudad de Scranton|City of Scranton|Departamento de Agricultura|license_guides|POR CONFIRMAR/, lic = () => q1(`select id::text, status, number, issued_by as dio, expires_on::text as vence from licenses where business_id = $1 and status <> 'withdrawn'`, [NEG]);
    const sinGuia = async (p, d) => { const r = await p.context().request.get(`${B}/panel/${NEG}/pagina/lic`), h = await r.text(); ok(r.status() === 200 && h.includes('Permiso para preparar y vender comida') && !SEC.test(h) && !SEC.test(await p.content()), `${d}: /panel no lleva la guía sin confirmar, ni en sus datos`); };

    console.log('B1 · El panel: falta, y se manda con quién la dio');
    for (const [d] of DISP) { const p = P[d]; await p.goto(`${B}/panel/${NEG}/pagina/lic`);
      ok(await contiene(p, 'Con él verificado, lo que lo pide sale en tu página') && await contiene(p, 'QUIÉN TE LA DIO') && !/registro oficial|Lo pide tu estado/.test(await texto(p)), `${d}: pide el número y quién la dio, sin prometer un registro ni decir que lo exige la ley`); await cabe(p, d); await foto(p, `${d}-1-falta`); await sinGuia(p, d); }
    let p = P.tel; const boton = () => v(p.getByRole('button', { name: 'Mandar a verificar' })); await v(p.getByPlaceholder('Como sale en tu licencia')).fill('CAT-2026-7'); ok(await boton().isDisabled(), 'con solo el número no se puede mandar');
    await v(p.getByPlaceholder('Ej.: la ciudad o el departamento de salud de tu condado')).fill(DIO); await boton().click();
    ok(await espera(async () => (await lic())?.status === 'review') && (await lic()).dio === DIO && await contiene(p, 'EN REVISIÓN'), 'mandada con los dos: en revisión');
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], `LA DIO: ${DIO}`), `${d}: se ve quién la dio`); await cabe(P[d], d); await foto(P[d], `${d}-2-en-revision`, 'TUS LICENCIAS'); }
    p = await nueva(DISP[0][1], 'en'); await entrar(p, solo); await p.goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(p, `ISSUED BY: ${DIO}`) && await contiene(p, 'WHO ISSUED IT') && !(await texto(p)).includes('QUIÉN'), 'en inglés, igual');

    console.log('B2 · La cola del equipo');
    const caso = async () => (await q1(`select id::text from queue_items where queue = 'lic' and status = 'open' and subject_id = $1`, [(await lic()).id])).id;
    for (const [d] of DISP) { const a = P[d + 'A']; await a.goto(`${B}/admin/colas?cola=lic&caso=${await caso()}`); ok(await contiene(a, 'QUIÉN LA DIO') && await contiene(a, DIO) && await contiene(a, 'QUIÉN DA ESTE PERMISO AHÍ') && await contiene(a, 'Ciudad de Scranton') && await contiene(a, 'POR CONFIRMAR') && await contiene(a, 'CONFIRMADA') && await contiene(a, 'compara también el nombre y la dirección del negocio') && await contiene(a, '1 Lackawanna Ave') && await contiene(a, 'POR CONFIRMAR SI APLICA'), `${d}: quién la dio, la guía de su ciudad por confirmar, la del estado confirmada, y su dirección para compararla`); await cabe(a, d); await foto(a, `sa-${d}-1-caso`); await foto(a, `sa-${d}-2-guia`, 'QUIÉN DA ESTE PERMISO AHÍ'); }
    await P.escA.context().route('https://www.pa.gov/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' })); // nada sale a la red
    const a = P.escA, [pop] = await Promise.all([a.context().waitForEvent('page'), v(a.getByText('Ciudad de Scranton', { exact: true })).click()]); ok(await espera(async () => /^https:\/\/www\.pa\.gov\/.*Local%20Health%20Departments\.pdf$/.test(pop.url())), 'la guía abre su enlace'); await pop.close();
    ok(!(await a.getByRole('button', { name: 'Verificada', exact: true }).filter({ visible: true }).count()), 'sin fecha, la cola solo ofrece «Verificada con vencimiento»');
    for (const [d] of DISP) { const s = P[d + 'A']; const vuelve = s.url(); await s.goto(`${B}/admin/negocios/${NEG}?tab=vende`); ok(await contiene(s, 'Permiso para preparar y vender comida') && await s.getByRole('button', { name: 'Ver en Colas' }).filter({ visible: true }).count() === 1 && !(await s.getByRole('button', { name: 'Verificar', exact: true }).filter({ visible: true }).count()), `${d}: la ficha del negocio no la verifica: lleva a Colas`); await cabe(s, d); await foto(s, `sa-${d}-5-ficha`, 'PERMISOS · 1'); if (d === 'tel') { await v(s.getByRole('button', { name: 'Ver en Colas' })).click(); ok(await contiene(s, 'QUIÉN DA ESTE PERMISO AHÍ'), 'y abre su caso'); } await s.goto(vuelve); }
    await v(a.getByRole('button', { name: 'Verificada con vencimiento' })).click(); ok(await contiene(a, 'no la calcules, no siempre vale un año'), 'al verificar pide la fecha del documento');
    await v(a.getByPlaceholder('MM/DD/AAAA')).pressSequentially((await q1(`select to_char(now() + interval '40 days', 'MMDDYYYY') as f`)).f); await v(a.getByRole('button', { name: 'Verificar', exact: true }).last()).click();
    ok(await espera(async () => (await lic()).status === 'valid') && (await lic()).vence, 'verificada con su fecha');
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], 'Verificada · vence el') && await contiene(P[d], 'Ya la renové') && await contiene(P[d], DIO), `${d}: el panel dice hasta cuándo y, al renovar, quién la dio`); await foto(P[d], `${d}-3-verificada`); await sinGuia(P[d], d); }
    await db.query(`update businesses set city_id = 'alw' where id = $1`, [NEG]); await db.query(`update licenses set status = 'not_found' where business_id = $1`, [NEG]);
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], 'Donde estás lo da: Oficina de Salud de Allentown (Health Bureau).'), `${d}: en Allentown, donde está confirmada, el dueño ve quién lo da`); await cabe(P[d], d); await foto(P[d], `${d}-4-guia-confirmada`); }
    const pub = await nueva(DISP[0][1]); await pub.goto(`${B}/n/${NEG}/licencia`); ok(await contiene(pub, 'Busca la autoridad de tu estado') && !(await pub.content()).includes(DIO), 'la página pública no promete un registro ni enseña lo que escribió el negocio');

    console.log('B3 · Antes de encender una categoría');
    for (const [d] of DISP) { const s = P[d + 'A']; await s.goto(`${B}/admin/catalogo?c=NEG-FIESTA`); ok(await contiene(s, 'Permisos sin regla en ningún estado: ') && await contiene(s, 'Inspección de inflables (1 especialidad'), `${d}: Fiestas nombra las clases sin regla y lo que dejan sin salida`); await cabe(s, d); await foto(s, `sa-${d}-3-sin-regla`, 'Permisos sin regla en ningún estado'); }
    if (!(await q1(`select catalog_on as v from categories where id = 'NEG-FIESTA'`)).v) { const s = P.escA; await v(s.getByText('Experiencia por subcategoría', { exact: true })).locator('xpath=ancestor::*[.//*[@role="switch"]][1]').getByRole('switch').first().click(); ok(await contiene(s, 'Encender la experiencia por subcategoría de') && await contiene(s, 'Inspección de inflables (1 especialidad'), 'y la hoja de encender lo repite'); await foto(s, 'sa-esc-4-encender'); }
    ok(!err.length, `sin errores de página (${err.slice(0, 2).join(' | ')})`);
  } catch (e) { for (const [k, p] of Object.entries(P)) await p.screenshot({ path: path.join(CAP, `permisos-comida-fallo-${k}.png`) }).catch(() => {}); throw e; } finally {
    await br.close().catch(() => {});
    await db.query(`delete from queue_items where business_id = $1`, [NEG]); await db.query(`delete from licenses where business_id = $1`, [NEG]); await db.query(`delete from items where business_id = $1`, [NEG]);
    await db.query(`update businesses set status = 'closed' where id = $1`, [NEG]).catch(() => {}); await db.query(`update categories set catalog_on = $1 where id = 'NEG-FOOD'`, [antes]);
    // La fecha en que empezó cada control la pone la base al encender y no se mueve: si esta prueba la puso, se quita (se vuelve a poner su fila tal cual).
    if (!antes) for (const x of desde.filter((y) => !y.at)) { const f = await q1(`delete from subcategory_controls where subcategory_id = $1 and control_at is not null returning *`, [x.s]); if (f) await db.query(`insert into subcategory_controls (subcategory_id, control, license_need, reason, control_grace_until) values ($1, $2, $3, $4::jsonb, $5)`, [f.subcategory_id, f.control, f.license_need, f.reason && JSON.stringify(f.reason), f.control_grace_until]); }
    await db.end();
  }
}
(async () => { await servidor(); if (!process.env.SOLO_BASE) await pantalla(); console.log('PERMISOS-COMIDA en verde'); })().catch((e) => { console.error(e); process.exit(1); });
