// 24 dic · Urgencias que se caen, segunda vuelta (Hogar y Auto): lo que pasa cuando el negocio marca «Llegué» o «No había nadie» y no es así; las dos salidas de la persona desde la pantalla;
// quién desmiente la dirección si hubo otra caída después; lo que lee el negocio de una que ya no es suya; y qué se dice cuando no se buscó a nadie. Con la base y las pantallas servidas.
const { B, sql, ok, llamar, RUBROS, TXT, montar, cuantas } = require('../lib/urgencia-base.cjs');
(async () => {
  const X = await montar(), errores = [];
  const c = await X.br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-US', storageState: await X.cl.context().storageState() }), m = await c.newPage();
  m.on('pageerror', (e) => errores.push(e.message));
  const texto = async (p, u) => { await p.goto(B + u, { waitUntil: 'load' }); await p.waitForTimeout(400); return p.evaluate(() => document.body.innerText); };
  const toca = async (n) => { await m.getByRole('button', { name: n, exact: true }).first().click({ timeout: 8000 }); await m.waitForTimeout(1500); };
  const rid = (e) => `(select id from service_requests where number = '${e}')`;
  // «Llegué» hace `min` minutos. Los sucesos y las marcas de avisos no se editan (disparador): aquí se corre el reloj de uno de prueba.
  const llegoHace = (o, min) => sql(`set session_replication_role = replica; update operation_events set at = now() - interval '${min} minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${o}')`);
  // «No había nadie» como queda en la base: cuándo se puede marcar es otra regla, con su prueba.
  const nadie = (o, hace = 0) => sql(`update operations set status = 'done', status_detail = 'noshow', done_at = now() - interval '${hace} minutes' where number = '${o}'`);
  const roto = []; const parte = async (n, f) => { console.log(n); try { await f(); } catch (e) { roto.push(`${n} · ${e.message.split('\n')[0]}`); console.log('  ✗', e.message.split('\n')[0]); } finally { X.limpiar(); } };
  try {
    for (const rubro of ['hogar', 'auto']) {
      const R = RUBROS[rubro];
      for (const donde of ['pre', 'cita']) await parte(`${rubro} · «Llegué» y la persona toca «Ya no la necesito» en /${donde}`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); ok((await X.paso(R.a, o, 'llegue')).ok === true, 'marcó «Llegué»');
        ok(/¿No hay nadie\?/.test(await texto(m, donde === 'pre' ? `/pre/${e}` : `/cita/${o}`)), 'la pantalla lo dice');
        await toca('Ya no la necesito'); ok(X.st(e) === 'cancelled' && X.viva(e).length === 0 && X.citasDe(e) === 0, 'queda cancelada y no se manda a nadie');
      });
      await parte(`${rubro} · «Llegué»: se le avisa a la persona, y se le recuerda una vez`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); await X.paso(R.a, o, 'llegue');
        ok(X.avisosMios('em_dice', o) === 1 && /Si no hay nadie/.test(sql(`select body from notifications where tpl = 'em_dice' and ref_id = '${o}'`)), 'al marcarlo le llega un aviso'); ok(X.avisosMios('cita_llego', o) === 0, 'uno solo: el de una visita normal no sale');
        await X.barrido(); X.prometida(o, 20); await X.barrido(); ok(X.avisosMios('em_dice', o) === 1, 'el plazo cuenta desde lo último: llegó recién, todavía no se repite');
        llegoHace(o, 16); X.prometida(o, 14); await X.barrido(); ok(X.avisosMios('em_dice', o) === 1, 'ni a los 14 minutos de la hora prometida');
        X.prometida(o, 16); await X.barrido(); await X.barrido(); ok(X.avisosMios('em_dice', o) === 2 && X.avisosMios('em_llego', o) === 0, 'a los 15 de lo último se le recuerda, una sola vez');
        // Si el aviso no quedó al marcarlo, lo manda el barrido.
        X.limpiar(); const e2 = await X.pedir(rubro), p = await X.tomada(R.a, e2); await X.paso(R.a, p, 'llegue');
        sql(`set session_replication_role = replica; delete from notif_once where key in ('em_dice:${p}', 'em_dice:${p}:${X.CL}')`); X.prometida(p, 1); await X.barrido(); ok(X.avisosMios('em_dice', p) === 2, 'si no quedó, sale en el barrido');
      });
      await parte(`${rubro} · «No había nadie»: llegar y esperar, también en una urgencia`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e), r1 = await X.paso(R.a, o, 'nadie'); ok(r1.ok === false && /Primero marca «Llegué»/.test(TXT(r1)), 'recién tomada, no');
        await X.paso(R.a, o, 'llegue'); X.prometida(o, -20); const r2 = await X.paso(R.a, o, 'nadie'); ok(r2.ok === false && /Espera hasta/.test(TXT(r2)) && X.st(e) === 'taken', 'antes de la hora que prometió, tampoco');
        sql(`update operations set scheduled_at = scheduled_at - interval '40 minutes' where number = '${o}'`); X.prometida(o, 11); llegoHace(o, 9); ok((await X.paso(R.a, o, 'nadie')).ok === false, 'a los 9 minutos de llegar, no');
        llegoHace(o, 11); ok((await X.paso(R.a, o, 'nadie')).ok === true && X.avisosMios(rubro === 'auto' ? 'cita_nadie_auto' : 'cita_nadie', o) === 1, 'a los 10 de lo último, sí, y se le dice a la persona');
        ok((await X.cita(o, 'nollego')).ok === true && X.viva(e).includes(R.b), 'y ella todavía puede buscar a otro');
      });
      for (const [d, m2] of [['in', 'ya en el lugar'], ['est', 'con el estimado sin contestar']]) await parte(`${rubro} · el negocio cancela ${m2}: sale a los demás`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); await X.paso(R.a, o, 'llegue'); if (d === 'est') sql(`update operations set status_detail = 'est' where number = '${o}'`);
        ok((await X.suelta(R.a, o)).ok === true && X.st(e) === 'sent' && X.viva(e).includes(R.b) && !X.viva(e).includes(R.a), 'en el momento, sin él'); ok(X.avisosMios('em_otra', e) === 1 && X.avisosMios('cita_biz_cx', o) === 0, 'con un solo aviso a la persona');
      });
      await parte(`${rubro} · «No había nadie» y sí estaba: lo dice, y puede buscar a otro`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); nadie(o);
        for (const u of [`/pre/${e}`, `/cita/${o}`]) { const t = await texto(m, u); ok(/dice que no había nadie/i.test(t) && !/La visita ya terminó|va en camino|Cita terminada/i.test(t) && /911/.test(t) && !/devolv/i.test(t), `${u} no dice que la visita terminó`); }
        const ajena = await llamar(X.eq, `/cita/${o}`, 'cita/[num]/acciones.ts', 'citaAccion', [o, 'nollego']); ok(ajena.ok === false && X.st(e) === 'taken', 'otra persona no la mueve');
        await texto(m, `/pre/${e}`); await toca('Buscar a otro');
        ok(X.st(e) === 'sent' && X.viva(e).includes(R.b) && !X.viva(e).includes(R.a), 'sale a los demás, sin el que la marcó');
        ok(sql(`select status || '|' || status_detail from operations where number = '${o}'`) === 'done|noshow' && sql(`select fell_why from request_targets where business_id = '${R.a}' and request_id = ${rid(e)}`) === 'not_there', 'la visita queda como estaba y se anota lo que dijo la persona');
        ok(X.avisosMios('em_otra', e) === 0 && X.avisos('biz_em_cx', o) >= 1, 'al negocio, «No vayas»');
        const otra = await X.cita(o, 'nollego'); ok(otra.ok === true && sql(`select em_round from service_requests where number = '${e}'`) === '2', 'dos toques: una sola salida');
        const h = await X.ver(X.eq, `/panel/${R.a}/hoy?det=cita:${o}`), tel = sql(`select right(phone, 10) from users where id = '${X.CL}'`);
        // 26 dic · Las 4 últimas cifras a secas salían por azar en cualquier número del HTML (lleva unas 180 combinaciones): se busca el teléfono entero, el final como se escribe (555-1048) y las 4 solas, sin otra letra o cifra pegada.
        const fono = [tel, tel.slice(3), `${tel.slice(3, 6)}-${tel.slice(6)}`, `${tel.slice(3, 6)} ${tel.slice(6)}`].some((t) => h.includes(t)) || new RegExp(`(?<![\\w.:/#%&=-])${tel.slice(6)}(?![\\w.:/%=-])`).test(h);
        ok(h.includes(o.split('-')[1]) && !fono && ![R.calle, R.secreto, ...(R.dest ? [R.dest] : [])].some((t) => h.includes(t)), 'el negocio ya no ve su teléfono ni su dirección');
        const o2 = await X.tomada(R.b, e); ok(X.citasDe(e) === 1 && o2 !== o, 'otro la toma');
      });
      await parte(`${rubro} · «No había nadie» de hace más de seis horas: se pide otra`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); nadie(o, 361); const t = await texto(m, `/pre/${e}`);
        ok(/dice que no había nadie/i.test(t) && !/Buscar a otro/.test(t) && /Pedir otra urgencia/.test(t), 'no la vuelve a mandar: ofrece pedir otra');
        const r = await X.cita(o, 'nollego'); ok(r.ok === false && X.st(e) === 'taken', 'y el servidor tampoco'); await toca('Pedir otra urgencia'); ok(/\/emergencia/.test(m.url()), 'abre pedir ayuda');
      });
      await parte(`${rubro} · «La dirección está mal» y luego cae otro: se puede desmentir`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); ok((await llamar(X.eq, `/panel/${R.a}/hoy`, 'panel/acciones-urgencias.ts', 'urgenciaSoltarDireccion', [R.a, o, true])).ok === true, 'el primero la deja por la dirección');
        const o2 = await X.tomada(R.b, e); ok((await X.suelta(R.b, o2)).ok === true, 'el segundo cancela');
        const na = sql(`select name from businesses where id = '${R.a}'`), nb = sql(`select name from businesses where id = '${R.b}'`), t = await texto(m, `/pre/${e}`);
        ok(t.includes(`${na} dijo que la dirección está mal`) && !t.includes(`${nb} dijo que la dirección`), 'dice quién lo dijo'); await toca('La dirección está bien');
        ok(sql(`select fell_why || '|' || (denied_at is not null) from request_targets where business_id = '${R.a}' and request_id = ${rid(e)}`) === 'cancelled|true', 'y ahora sí cuenta');
        ok(!/dirección está bien$/m.test(await texto(m, `/pre/${e}`)), 'el botón ya no sale');
      });
      await parte(`${rubro} · lo que lee el negocio de una que ya no es suya`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); await X.cita(o, 'cancelar'); let t = await texto(X.eq, `/panel/${R.a}/hoy?det=sol:${e}`);
        ok(/ya no la necesita\. No vayas/.test(t) && !/sin que nadie la tomara/.test(t), 'la canceló la persona'); X.limpiar();
        const e2 = await X.pedir(rubro), o2 = await X.tomada(R.a, e2); await X.paso(R.a, o2, 'llegue'); ok((await X.cita(o2, 'nollego', 1)).ok === true, '«Llegué» y no había nadie');
        t = await texto(X.eq, `/panel/${R.a}/hoy?det=sol:${e2}`); ok(/dijo que no había llegado nadie/.test(t) && !/No llegaste a la hora/.test(t), 'no se le afirma que no llegó');
      });
      await parte(`${rubro} · el negocio cancela pasadas las seis horas: no se buscó, y se dice así`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); sql(`update service_requests set accepted_at = now() - interval '7 hours' where number = '${e}'`); await X.suelta(R.a, o);
        let t = await texto(m, `/pre/${e}`); ok(X.st(e) === 'nobody' && !/Nadie más puede ir|No tenemos otro negocio|Nadie aceptó/.test(t) && /Mándala otra vez/.test(t) && /ya no va/.test(t), 'no dice que nadie puede'); ok(/911/.test(t), 'el 911 a la vista');
        await toca('Mandarla otra vez'); ok(X.st(e) === 'sent' && X.viva(e).includes(R.b), 'al tocarlo sale');
        sql(`update service_requests set respond_by = now() - interval '1 second' where number = '${e}'`); await X.barrido(); t = await texto(m, `/pre/${e}`); ok(/Nadie más puede ir ahora/.test(t), 'y si ahí nadie la toma, entonces sí');
      });
      await parte(`${rubro} · «No llegó» marcado con la versión anterior de la app`, async () => {
        const e = await X.pedir(rubro), o = await X.tomada(R.a, e); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'no_llego' where number = '${o}'`);
        await X.barrido(); ok(X.st(e) === 'sent' && X.viva(e).includes(R.b) && !X.viva(e).includes(R.a), 'el barrido la manda a los demás');
      });
    }
    if (errores.length) roto.push('error de página: ' + errores[0]);
    if (roto.length) throw new Error(`${roto.length} en rojo:\n` + roto.join('\n'));
    console.log(`urgencia-llego: ${cuantas()} ✓`);
  } finally { await X.fin(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
