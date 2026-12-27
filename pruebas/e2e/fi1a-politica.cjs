// 23 dic (Fiestas · FI-1a, P1; decisión GO; docs/diseno/plan/fiestas-fi1a.md) · Cancelar una fiesta: la política del negocio con la regla de cada estado, con el servidor real.
//   1. fiesta_plazo: sin regla del estado rige Flexible; con regla, hasta su tope; el estado del lugar también cuenta; un lugar sin estado, Flexible. Las reglas no las escribe la app.
//   2. El dueño elige su política en el panel; otra persona no.   3. Al pedir se guardan los días que rigen; si son peores que los que vio, no se envía ni se retiene nada.
//   4. Cancelar: a tiempo vuelve completo; en el rato para arrepentirse también; tarde se queda; si la pantalla decía «gratis» y ya no lo es, no se cancela; ya es la hora, no se cancela.
//   5. Lo pedido antes de esta política (v1) conserva sus días y no tiene rato para arrepentirse.   6. La pantalla dice lo mismo que hace el servidor.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { sql, ok, bien, malo, msg, accion, idDe, op, pago, salio, configurar, B, ENT } = X;
const CAP = ENT.S + '/cap/';
// Las comprobaciones salen con «✓» (ok, de la base común).

(async () => {
  const br = await chromium.launch(), volver = [], hechas = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Eva = await X.persona(br, 'Eva'), c = Ana.p; const pm = tarjeta(Ana.tel); c.setDefaultTimeout(12000); Dora.p.setDefaultTimeout(12000);
    const n = X.negocio('NEG-FIESTA', 'zfiesta', Dora).id, svc = X.servicio(n, 'fijo', 90000);
    const antes = sql(`select coalesce(json_agg(r), '[]') from fiesta_cancel_rules r`);
    volver.push(() => sql(`delete from fiesta_cancel_rules; insert into fiesta_cancel_rules select * from json_populate_recordset(null::fiesta_cancel_rules, '${antes}')`));
    const regla = (st, d, s = 'on') => sql(`insert into fiesta_cancel_rules (scope, max_days, status, source) values ('${st}', ${d}, '${s}', 'prueba') on conflict (scope) do update set max_days = excluded.max_days, status = excluded.status`);
    const plazo = (lugar) => sql(`select elegida || '|' || dias || '|' || dias_elegida || '|' || limitada from fiesta_plazo('${n}', ${lugar === undefined ? 'null' : `'${lugar}'`})`);
    const PEDIR = idDe('pedirFechaAccion', 'fiesta/acciones'), CX = idDe('fiestaAccion', 'fiesta/[num]/acciones'), RESP = idDe('fiestaResponder', 'acciones-fiesta'), GUARDA = idDe('fiestaGuardar', 'acciones-fiesta');
    await Dora.p.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/'); await Eva.p.goto(B + '/');
    const politica = (p) => accion(Dora.p, GUARDA, [n, { politica: p }]);
    const dia = (d) => sql(`select ((now() at time zone '${X.TZ}')::date + ${d})::text`);
    const pide = (d, visto, o = {}) => accion(c, PEDIR, [n, { svc, day: dia(d), m: 1080, e: 'quince', g: 40, visto: { total: 9999900, deposito: 9999900 }, vistoCancel: visto, pm, clave: require('crypto').randomUUID(), ...o }]);
    const terms = (num, k) => op(num, `details->'terms'->>'${k}'`), estado = (num) => op(num, `status || '|' || coalesce(cancel_reason, '') || '|' || case when (details->>'perdio')::boolean then 'true' else '' end`);
    /* Una fiesta confirmada de verdad: la pide, el negocio la confirma y se cobra. */
    const lista = async (d, visto) => { const r = bien(await pide(d, visto), `pedir a ${d} días`); hechas.push(r.numero); bien(await accion(Dora.p, RESP, [n, r.numero, 'confirmar']), 'confirmar'); ok(await X_espera(() => pago(r.numero) === 'captured|0'), `${r.numero}: confirmada y cobrada`); return r.numero; };
    const X_espera = async (f) => { for (let i = 0; i < 60; i++) { if (f()) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
    const pasaron = (num, h) => sql(`update operations set confirmed_at = now() - interval '${h} hours' where number = '${num}'`), cancela = (num, vioGratis) => accion(c, CX, [num, 'cancelar', vioGratis ? 0 : 20000]);
    const total = async (num, m) => ok(await X_espera(() => pago(num) === 'refunded|20000') && salio(num) === '1|20000', m);
    let r, f;

    console.log('1 · Los días que rigen');
    sql(`delete from fiesta_cancel_rules`); bien(await accion(Dora.p, GUARDA, [n, { dep: 20000 }]), 'depósito de $200');
    ok(plazo() === 'normal|7|30|true', 'sin regla del estado: Normal pide 30, rigen 7');
    regla('PA', 90); ok(plazo() === 'normal|30|30|false', 'con regla de 90: rigen los 30 de Normal');
    ok(plazo('PA') === 'normal|30|30|false' && plazo('NJ') === 'normal|7|30|true' && plazo('') === 'normal|7|30|true', 'el lugar en otro estado sin regla, o sin estado conocido: 7');
    regla('NJ', 14); ok(plazo('NJ') === 'normal|14|30|true', 'con las dos reglas manda la más corta');
    regla('PA', 90, 'off'); ok(plazo() === 'normal|7|30|true', 'una regla apagada no cuenta'); regla('PA', 90);
    ok(sql(`select has_table_privilege('tolatino_app', 'fiesta_cancel_rules', 'select') || '|' || has_table_privilege('tolatino_app', 'fiesta_cancel_rules', 'insert,update,delete')`) === 'true|false', 'la app lee las reglas y no las escribe');

    console.log('2 · El dueño elige');
    bien(await politica('firme'), 'firme'); ok(plazo() === 'firme|60|60|false', 'Firme: 60 días');
    malo(await politica('eterna'), /tres políticas/, 'una política inventada no entra');
    r = await accion(Eva.p, GUARDA, [n, { politica: 'flexible' }]); ok(r?.ok !== true && plazo().startsWith('firme|'), 'otra persona no la cambia');
    bien(await politica('normal'), 'normal');

    console.log('3 · Lo que vio es lo que se guarda');
    r = await pide(40, 7); ok(r?.ok === false && r.regla === true && /30 días/.test(msg(r)), `vio 7 y rigen 30: no se envía («${msg(r)}»)`);
    ok(sql(`select count(*) from operations where user_id = '${Ana.id}' and kind = 'party'`) === '0' && sql(`select count(*) from payments where user_id = '${Ana.id}'`) === '0', 'no quedó solicitud ni retención');
    f = await lista(40, 30); ok(terms(f, 'v') === '2' && terms(f, 'pol') === 'normal' && terms(f, 'cancel') === '30' && terms(f, 'arrH') === '24' && terms(f, 'arrD') === '7', 'los términos: v2, Normal, 30 días, 24 horas, 7 días');
    bien(await politica('firme'), 'firme'); ok(terms(f, 'cancel') === '30', 'cambiar la política no toca lo pedido');
    pasaron(f, 48); await c.goto(B + `/fiesta/${f}`); await c.getByText(/El acuerdo por escrito · versión/).locator('visible=true').first().click(); await c.getByText(/gratis hasta 30 días antes/).locator('visible=true').first().waitFor(); await c.screenshot({ path: CAP + 'fi1a-politica-fiesta-m.png', fullPage: true });

    console.log('4 · Cancelar');
    bien(await cancela(f, true), 'a tiempo'); ok(estado(f) === 'cancelled|a_tiempo|', 'a 40 días: a tiempo'); await total(f, 'vuelve completo, una sola vez');
    bien(await politica('normal'), 'normal');
    f = await lista(20, 30); await c.goto(B + `/fiesta/${f}`); await c.getByRole('button', { name: 'Cancelar la fecha' }).locator('visible=true').first().click(); await c.getByText(/Hace menos de 24 horas que confirmaron: todavía es gratis/).locator('visible=true').first().waitFor(); ok(true, 'a 20 días y recién confirmada: la pantalla dice que es gratis');
    bien(await cancela(f, true), 'arrepentirse'); ok(estado(f) === 'cancelled|arrepentirse|', 'dentro de las 24 horas: se arrepiente'); await total(f, 'vuelve completo');
    f = await lista(21, 30); pasaron(f, 25);
    malo(await cancela(f, true), /Cancelar ahora cuesta \$200\.00/, 'la pantalla decía «gratis» y ya no lo es'); ok(estado(f).startsWith('confirmed|') && pago(f) === 'captured|0', 'sigue confirmada, nada se movió');
    await c.goto(B + `/fiesta/${f}`); await c.getByRole('button', { name: 'Cancelar la fecha' }).locator('visible=true').first().click(); await c.getByText(/Faltan menos de 30 días/).locator('visible=true').first().waitFor();
    bien(await cancela(f, false), 'tarde'); ok(estado(f) === 'cancelled|tarde|true' && pago(f) === 'captured|0' && salio(f) === '0|0', 'tarde y sabiéndolo: el depósito se queda con el negocio');
    bien(await politica('flexible'), 'flexible'); f = await lista(5, 7); malo(await cancela(f, true), /Cancelar ahora cuesta \$200\.00/, 'a 5 días no hay rato para arrepentirse');
    sql(`update operations set scheduled_at = now() - interval '1 minute' where number = '${f}'`); malo(await cancela(f, false), /Ya es la hora/, 'ya es la hora: no se cancela'); ok(estado(f).startsWith('confirmed|') && pago(f) === 'captured|0', 'la fiesta y el depósito siguen igual');
    r = bien(await pide(6, 7), 'solicitud a 6 días'); hechas.push(r.numero); bien(await cancela(r.numero, true), 'sin confirmar'); ok(estado(r.numero) === 'cancelled|solicitud|' && await X_espera(() => pago(r.numero).startsWith('released|')), 'sin confirmar siempre es gratis: la retención se suelta');

    console.log('5 · Lo pedido antes');
    f = await lista(22, 7); sql(`update operations set details = jsonb_set(details, '{terms}', '{"v":1,"cancel":30}') where number = '${f}'`);
    malo(await cancela(f, true), /Cancelar ahora cuesta \$200\.00/, 'v1 a 22 días con 30 pactados: tarde aunque la acaben de confirmar');
    sql(`update operations set details = jsonb_set(details, '{terms}', '{"v":1,"cancel":7}') where number = '${f}'`); bien(await cancela(f, true), 'v1 a tiempo'); ok(estado(f) === 'cancelled|a_tiempo|', 'v1 con 7 pactados: a tiempo'); await total(f, 'vuelve completo');
    volver.push(configurar('fiesta_arrepentirse_h', 0)); f = await lista(23, 7); ok(terms(f, 'arrH') === '0', 'sin rato para arrepentirse si Configuración lo pone en 0');

    console.log('6 · Las pantallas');
    bien(await politica('normal'), 'normal'); volver.pop()();
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await c.setViewportSize(vp); await c.goto(B + `/n/${n}/fiesta?s=${svc}&d=${dia(20)}`); await c.getByText('EVENTO').locator('visible=true').first().waitFor();
      if (nom === 'm') { await c.getByRole('button', { name: 'Quinceañera' }).locator('visible=true').first().click(); await c.getByRole('button', { name: 'Continuar' }).locator('visible=true').first().click(); await c.getByText('HORA DE INICIO').locator('visible=true').first().waitFor(); await c.getByRole('radio', { name: '6:00 PM', exact: true }).locator('visible=true').first().click(); await c.getByRole('button', { name: 'Continuar' }).locator('visible=true').first().click(); }
      const t = await c.locator('body').innerText(); ok(/Te arrepientes en las 24 horas/.test(t) && /Faltan 20 días y su política \(Normal\) pide 30/.test(t) && !/Cancelas hasta el/.test(t), `${nom}: a 20 días con Normal, dice que pasado ese rato no se devuelve`);
      await c.screenshot({ path: CAP + `fi1a-politica-booking-${nom}.png`, fullPage: true });
      await Dora.p.setViewportSize(vp); await Dora.p.goto(B + `/panel/${n}/vendes/herramienta`); await Dora.p.getByText(/SI EL CLIENTE CANCELA/).locator('visible=true').first().waitFor(); await Dora.p.screenshot({ path: CAP + `fi1a-politica-panel-${nom}.png`, fullPage: true });
    }
    console.log('OK fi1a-politica');
  } catch (e) { for (const [i, x] of br.contexts().entries()) for (const p of x.pages()) await p.screenshot({ path: CAP + `fi1a-politica-fallo-${i}.png` }).catch(() => {}); throw e;
  } finally {
    volver.reverse().forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    if (hechas.length) sql(`update party_days set removed_at = now() where removed_at is null and operation_id in (select id from operations where number in (${hechas.map((x) => `'${x}'`).join(',')})); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${hechas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'change_proposed', 'confirmed')`);
    X.limpiar(); await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
