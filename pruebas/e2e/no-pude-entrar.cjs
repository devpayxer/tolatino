// 24 dic (dinero y datos personales) · «No había nadie» cuando el cliente avisó que no estaría y dejó cómo entrar (lib/no-pude-entrar.ts), con el motor real y sin navegador, en Hogar y en Auto a domicilio.
//   1. Cada cosa que falta: llamar desde la app, el motivo, qué pasó y la foto. Sin todo no se marca, y se dice qué falta.   2. La foto: privada, de quien la manda, y de esta cita.   3. Con todo: el cliente lo sabe con
//   el motivo y hasta cuándo, y el depósito está en revisión.   4. Contestar a tiempo: la Ayuda de siempre, directa al equipo, con y sin depósito.   5. Contestar tarde y no contestar.   6. Sin haber avisado, nada cambia.   7. Quién ve la foto.
//   8. Esa foto ya no se pone en nada más, ni dos citas a la vez toman la misma.   9. El tope de Ayudas del día no impide contestar dentro del plazo.
const L = require('../lib/llegada-base.cjs'), X = require('../lib/citas-negocio-base.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, op, deOp, est, primero, avisos, aviso, eventos, salio, ok, fin, pon, texto } = L;
(async () => {
  try {
    const A = L.app(), st = { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false } }, NE = cargarApp('apps/web/lib/no-pude-entrar.ts', st), AY = cargarApp('apps/web/lib/ayuda-cita.ts', st), FP = cargarApp('apps/web/lib/fotos-privadas.ts', st), PA = cargarApp('apps/web/lib/citas-panel.ts', st);
    const Ana = L.persona('Ana'), Dora = L.persona('Dora'), Otro = L.persona('Otro'), H = X.negocio('NEG-HOGAR', 'nehogar', Dora), T = X.negocio('NEG-AUTO', 'neauto', Dora);
    const foto = (quien, o = {}) => primero(sql(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, created_at) select i, 'user', '${quien.id}', '/api/medios/privada/' || i, '${quien.id}', 'visible', ${o.publica ? 'false' : 'true'}, now() - interval '${o.hace ?? '1 minute'}' from (select gen_random_uuid() as i) x returning id`));
    /* En la puerta: marcó «Llegué» hace 40 minutos y nadie abre. */
    const cita = (k, o = {}) => { const n = X.cita(k === 'hogar' ? H.id : T.id, Ana, k, -40, { paso: 'in', dep: 2000, dom: k === 'auto', dur: 120, ...o, det: { ...(o.solo ? {} : { acceso: 'llave' }), ...(o.det ?? {}) } }); pon(n, -40); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(n)}, 'arrived', 'member', now() - interval '40 minutes')`); return n; };
    const biz = (n) => op(n, 'business_id'), nadie = (n, a) => A.F.citaPaso(biz(n), n, 'nadie', Dora.id, undefined, null, null, a), llama = (n) => NE.llamarAlCliente(biz(n), n, Dora.id);
    const todo = (f) => ({ motivo: 'codigo', nota: 'El código 4411 no abre la puerta de atrás', foto: f }), aus = (n) => op(n, `details ? 'ausencia'`) === 't';

    console.log('1 · Lo que falta');
    for (const k of ['hogar', 'auto']) {
      const n = cita(k); let r = await nadie(n); ok(!r.ok && est(n) === 'confirmed|in|' && !aus(n) && /llamar al cliente desde la app, elegir por qué no pudiste entrar, contar qué pasó y la foto del lugar/.test(texto(r)), `${k}: con el toque solo no se marca («${texto(r)}»)`);
      const f = foto(Dora); r = await nadie(n, todo(f)); ok(!r.ok && /Falta llamar al cliente desde la app\./.test(texto(r)), 'sin llamar, no');
      const p = await A.N.salidasNegocio?.(biz(n), n); ok(!p || p.nadie?.ausente?.llamo === false, 'el panel sabe que falta la llamada');
      sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(n)}, 'called', 'member', now() - interval '2 hours')`); r = await nadie(n, todo(f)); ok(!r.ok && /Falta llamar/.test(texto(r)), 'una llamada de antes de llegar no cuenta');
      r = await llama(n); ok(r.ok && /^\+1\d{10}$/.test(r.tel) && eventos(n, 'called') === 2, 'llama desde la app: queda anotado y sale el número'); await llama(n); ok(eventos(n, 'called') === 2, 'dos toques seguidos son una llamada');
      for (const [falta, re] of [['motivo', /Falta elegir por qué/], ['nota', /Falta contar qué pasó/], ['foto', /Falta la foto del lugar/]]) { r = await nadie(n, { ...todo(f), [falta]: null }); ok(!r.ok && re.test(texto(r)) && !aus(n), `sin ${falta}: «${texto(r)}»`); }
      r = await nadie(n, { ...todo(f), motivo: 'inventado' }); ok(!r.ok, 'un motivo fuera de la lista no vale'); r = await nadie(n, { ...todo(f), nota: 'Llámame al 570 555 0199 y te digo' }); ok(!r.ok && est(n) === 'confirmed|in|', `la nota no lleva teléfonos («${texto(r)}»)`);

      if (k === 'hogar') { console.log('2 · La foto');
        for (const [de, x] of [['de otra persona', foto(Otro)], ['pública', foto(Dora, { publica: true })], ['de hace días', foto(Dora, { hace: '3 days' })], ['que no existe', '00000000-0000-4000-8000-000000000000'], ['sin forma', "x'; --"]]) { r = await nadie(n, todo(x)); ok(!r.ok && est(n) === 'confirmed|in|' && !aus(n), `una foto ${de} no vale`); } }

      console.log('3 · Con todo'); const dos = await Promise.all([nadie(n, todo(f)), nadie(n, todo(f))]); ok(dos.filter((z) => z.ok).length === 1 && est(n) === 'done|noshow|' && eventos(n, 'noshow') === 1, 'se marca, una sola vez con dos toques juntos');
      const t = aviso(n, 'cita_noentro'); ok(avisos(n, 'cita_noentro') === 1 && avisos(n, 'cita_nadie') + avisos(n, 'cita_nadie_auto') === 0 && /el código no funcionó/.test(t) && /4411/.test(t) && /depósito de \$20 está en revisión/.test(t) && /antes del?\b/.test(t), `el cliente lo sabe («${t}»)`);
      ok(salio(n) === '0|0' && op(n, `round(extract(epoch from (details #>> '{ausencia,hasta}')::timestamptz - now()) / 3600)`) === '24', 'el depósito no se mueve y tiene 24 h');
      const v = await A.V.citaVista(Ana.id, n), q = await PA.citaPanel(biz(n), n, Dora.id); ok(v.ausencia?.abierta && !v.ausencia.contesto && v.ausencia.foto === `/api/medios/privada/${f}` && JSON.stringify(v.ausencia) === JSON.stringify(q.ausencia), 'las dos partes leen lo mismo');
      const m = cita(k); await llama(m); r = await nadie(m, todo(f)); ok(!r.ok && est(m) === 'confirmed|in|', 'la foto de una cita no sirve para otra');

      console.log('4 · Contestar a tiempo'); const y = await AY.ayudaDeCita(Ana.id, n); ok(y && !y.motivo && y.estado !== 'aun', 'puede pedir ayuda');
      const pide = await AY.pedirAyudaCita(Ana.id, n, { reason: 'dep', wants: 'devolver', body: 'El código sí abre, lo probó mi vecina' }); ok(pide.ok, `contesta (${pide.ok ? 'ok' : JSON.stringify(pide)})`);
      ok(sql(`select status || '|' || (escalated_at is not null) from help_requests where operation_id = ${deOp(n)}`) === 'escalated|true', 'va directa al equipo'); ok((await A.V.citaVista(Ana.id, n)).ausencia.contesto === true, 'y queda dicho que contestó');
      console.log('7 · Quién ve la foto'); const ve = async (uid, equipo) => { const z = await A.AC.txAcceso({ sistema: 'fotos' }, (c) => FP.permisoFotoPrivada(c, f, { userId: uid, equipo })); return z.ok ? z.por : 'no'; };
      const cola = sql(`select coalesce(string_agg(q.queue, ','), '') from queue_items q where q.status = 'open' and q.subject_kind = 'help_request' and q.subject_id in (select id::text from help_requests where operation_id = ${deOp(n)})`);
      const eq = (colas, ciudades = []) => async () => ({ id: 'e', colas, ciudades, vidrio: async () => true });
      ok(await ve(Ana.id) === 'cliente' && await ve(Dora.id) === 'subio' && await ve(Otro.id) === 'no' && await ve(null) === 'no', 'el cliente y el negocio; nadie más');
      ok(!!cola && await ve(Otro.id, eq([cola])) === 'equipo' && await ve(Otro.id, eq(['sop-otra'])) === 'no' && await ve(Otro.id, eq([cola], ['otra-ciudad'])) === 'no', `el equipo, solo con el caso abierto (${cola}) y en su ciudad`);
    }
    console.log('4b · Sin depósito'); { const n = cita('hogar', { dep: 0 }), f = foto(Dora); await llama(n); const r = await nadie(n, todo(f)); ok(r.ok && !/depósito/.test(aviso(n, 'cita_noentro')), 'sin depósito no se habla de uno'); const p = await AY.pedirAyudaCita(Ana.id, n, { reason: 'dep', body: 'Mi vecina estaba ahí con la llave' }); ok(p.ok, `y también puede contestar (${p.ok ? 'ok' : JSON.stringify(p)})`); }
    console.log('5 · Tarde y nunca'); { const n = cita('hogar'), f = foto(Dora); await llama(n); await nadie(n, todo(f)); sql(`update operations set done_at = done_at - interval '26 hours', scheduled_at = scheduled_at - interval '26 hours', details = jsonb_set(jsonb_set(details, '{ausencia,hasta}', to_jsonb(now() - interval '2 hours')), '{ausencia,desde}', to_jsonb(now() - interval '26 hours')) where number = '${n}'`);
      await A.barre(n); const v = (await A.V.citaVista(Ana.id, n)).ausencia; ok(est(n) === 'done|noshow|' && salio(n) === '0|0' && !v.abierta && !v.contesto, 'no contestó: queda como estaba y el depósito con el negocio'); const p = await AY.pedirAyudaCita(Ana.id, n, { reason: 'dep', wants: 'devolver', body: 'Estuve de viaje, el código sí servía' }); ok(p.ok, `tarde, le queda la Ayuda de siempre (${p.ok ? 'ok' : JSON.stringify(p)})`); }
    console.log('6 · Sin haber avisado'); for (const [de, o] of [['no avisó', { solo: true }], ['dijo que estaría', { solo: true, det: { acceso: 'casa' } }], ['la visita de un plan', { det: { plan: 1 } }]]) { const n = cita('hogar', o), r = await nadie(n); ok(r.ok && est(n) === 'done|noshow|' && avisos(n, 'cita_nadie') === 1 && avisos(n, 'cita_noentro') === 0 && !aus(n), `${de}: como siempre (${r.ok ? 'ok' : texto(r)})`); }
    console.log('8 · La foto ya puesta'); { const FN = cargarApp('apps/web/lib/foto-nueva.ts', st), n = cita('hogar'), f = foto(Dora), libre = foto(Dora), toma = (x) => A.DB.tx((c) => FN.tomarFotoNueva(c, x, Dora.id)); await llama(n); ok((await nadie(n, todo(f))).ok, 'puesta en su cita');
      const mueve = (x) => A.DB.tx((c) => c.query(`update media set owner_kind = 'estimate_line', owner_id = '1' where id = $1::uuid and owner_kind = 'user'`, [x])).then((z) => `cambió ${z.rowCount}`, (e) => e.hint ?? e.message);
      ok(await mueve(f) === 'foto_puesta' && await mueve(libre) === 'cambió 1', 'la base no deja ponerla en un estimado; una libre, sí'); ok(await toma(f) === false && await toma(foto(Dora)) === true, 'ni como la foto de un peso o de un daño');
      const a = cita('hogar'), b = cita('auto'), g = foto(Dora); await llama(a); await llama(b); const dos = await Promise.all([nadie(a, todo(g)), nadie(b, todo(g))]); ok(dos.filter((z) => z.ok).length === 1, `dos citas de dos negocios a la vez: la toma una (${dos.map((z) => z.ok)})`); }
    console.log('9 · El tope del día'); { const p = cita('hogar'), q = cita('hogar'); for (const n of [p, q]) { await llama(n); await nadie(n, todo(foto(Dora))); } sql(`update operations set details = jsonb_set(details, '{ausencia,hasta}', to_jsonb(now() - interval '1 minute')) where number = '${q}'`);
      const vuelve = X.configurar('ayuda_tope_dia', 1); try { let r = await AY.pedirAyudaCita(Ana.id, q, { reason: 'dep', wants: 'devolver', body: 'El código sí abre, lo probé yo' }); ok(!r.ok && /muchas solicitudes/.test(texto(r)), `pasado el plazo, el tope vale («${texto(r)}»)`);
        r = await AY.pedirAyudaCita(Ana.id, p, { reason: 'dep', wants: 'devolver', body: 'El código sí abre, lo probé yo' }); ok(r.ok, `dentro del plazo contesta (${r.ok ? 'ok' : texto(r)})`); } finally { vuelve(); } }
  } catch (e) { ok(false, 'EXCEPCIÓN ' + (e.stack || e)); }
  fin('✓ no pude entrar');
})();
