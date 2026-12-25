// 24 dic · Urgencias que se caen: lo que pasa a la vez (Hogar y Auto). Se hace chocar de verdad: otra sesión de la base sostiene el candado mientras llegan los dos toques, y al soltarlo gana
// uno. Siempre: una sola cita viva por solicitud, una salida por caída, un aviso por negocio y salida, y nada de «va en camino» sin quien vaya. Si la app se corta tras guardar, el barrido termina.
const { ENT, sql, ok, TXT, RUBROS, montar, cuantas } = require('../lib/urgencia-base.cjs');
const { spawn } = require('child_process');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Sostiene el candado de un negocio («cita:») o de una persona («em:») hasta que se suelta.
const sostener = async (llave) => { const p = spawn('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const listo = new Promise((r) => p.stdout.on('data', (d) => /tomado/.test(String(d)) && r())); p.stdin.write(`begin; select pg_advisory_xact_lock(hashtext('${llave}')); select 'tomado';\n`); await listo;
  return async () => { p.stdin.write('commit;\n'); p.stdin.end(); await new Promise((r) => p.on('close', r)); }; };
const esperando = () => +sql(`select count(*) from pg_locks where locktype = 'advisory' and not granted`);
// Los toques salen en este orden (cada uno ya esperando el candado cuando sale el siguiente) y se suelta.
const chocar = async (llave, ...f) => { const soltar = await sostener(llave), P = [];
  try { for (const [i, x] of f.entries()) { P.push(x()); for (let k = 0; k < 60 && esperando() < i + 1; k++) await espera(50); if (esperando() < i + 1) throw new Error(`el toque ${i + 1} no llegó a esperar el candado ${llave}`); } } finally { await soltar(); }
  return Promise.all(P); };
(async () => {
  const X = await montar();
  try {
    for (const rubro of ['hogar', 'auto']) {
      const R = RUBROS[rubro], una = (e, m) => ok(X.citasDe(e) <= 1 && (X.citasDe(e) === 1) === (X.st(e) === 'taken'), `${m}: ${X.st(e)}, ${X.citasDe(e)} cita viva`);
      const ronda = (e) => +sql(`select em_round from service_requests where number = '${e}'`);
      const dueños = (b) => +sql(`select count(distinct user_id) from business_members where business_id = '${b}' and kind = 'owner' and status = 'active' and user_id is not null`);
      const suyos = (c) => +sql(`select count(distinct m.user_id) from business_members m join operations o on o.business_id = m.business_id where o.number = '${c}' and m.status = 'active' and m.user_id is not null and (m.kind = 'owner' or m.id = o.member_id)`); // 1381: el dueño y quien la lleva

      console.log(`${rubro} · 1 y 2 · cancelar y aceptar a la vez; dos la toman`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e), antes = X.avisos('biz_em', e);
        const [s, t] = await Promise.all([X.suelta(R.a, c), X.tomar(R.a, e)]); ok(s.ok && !t.ok, 'el que cancela no la vuelve a tomar en el mismo segundo');
        ok(X.st(e) === 'sent' && ronda(e) === 2 && X.avisos('biz_em', e) - antes === X.viva(e).reduce((k, b) => k + dueños(b), 0), 'una salida, un aviso a cada dueño');
        const [x, y] = await Promise.all([X.tomar(R.b, e), X.tomar(R.b, e)]); ok([x, y].filter((z) => z.ok).length === 1 || (x.ok && x.cita === y.cita), 'dos toques a la vez: una sola cita'); una(e, 'después');
        ok(sql(`select status || '|' || (fell_at is not null) from request_targets where business_id = '${R.a}' and request_id = (select id from service_requests where number = '${e}')`) === 'closed|true' && sql(`select count(*) from notifications n where n.tpl = 'em_tomada' and n.ref_id = '${e}' and n.user_id in (select user_id from business_members where business_id = '${R.a}' and kind = 'owner' and status = 'active') and n.user_id <> '${X.EQ}'`) === '0', '«ya la tomó otro» no le llega al que la dejó');
        ok(sql(`select (count(*) > 0 and bool_and(coalesce(href ~ ('^/panel/[^/]+/hoy\\?det=sol:' || ref_id || '$'), false)))::text from notifications where tpl = 'em_tomada' and ref_id = '${e}'`) === 'true', 'HGR-33 · «ya la tomó otro» lleva a esa urgencia en su panel'); X.limpiar(); }

      console.log(`${rubro} · 3 · «Buscar a otro» dos veces y con el barrido`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e); X.prometida(c, 20);
        const [p, q] = await chocar(`cita:${R.a}`, () => X.cita(c, 'nollego'), () => X.cita(c, 'nollego')); await X.barrido();
        ok(p.ok && q.ok && ronda(e) === 2 && X.st(e) === 'sent', 'los dos toques salen bien y la solicitud sale una vez');
        ok(X.avisos('biz_em_cx', c) === suyos(c) && +sql(`select coalesce(max(n), 0) from (select count(*) as n from notifications where tpl = 'biz_em' and ref_id = '${e}' and href like '/panel/${R.b}/%' and user_id in (select user_id from business_members where business_id = '${R.b}' and kind = 'owner') group by user_id) z`) === 2 - (X.viva(e).includes(R.b) ? 0 : 1), '«No vayas» una vez; al segundo, un aviso por salida'); X.limpiar(); }

      console.log(`${rubro} · 4 · la app se corta después de guardar: el barrido termina`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e);
        // Una cancelación que no pasó por aquí (la app anterior, conviviendo): la cita quedó cancelada y la solicitud sigue diciendo que va.
        sql(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'negocio' where number = '${c}'`); await X.barrido();
        ok(X.st(e) === 'sent' && !X.viva(e).includes(R.a) && X.viva(e).includes(R.b) && X.avisosMios('em_otra', e) === 1, 'cita cancelada por otro camino: el barrido la manda sola y avisa');
        const c2 = await X.tomada(R.b, e);
        // Guardado, pero sin haber mandado los avisos: la caída del segundo, escrita como la escribe cayoEm.
        sql(`begin; update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = '${c2}';
             update request_targets set status = 'closed', fell_at = now() - interval '1 minute', fell_why = 'cancelled', fell_op = (select id from operations where number = '${c2}') where business_id = '${R.b}' and request_id = (select id from service_requests where number = '${e}');
             update service_requests set status = 'nobody', accepted_business_id = null, accepted_at = null, operation_id = null, reopened_at = now() - interval '1 minute', em_round = em_round + 1 where number = '${e}'; commit;`);
        await X.barrido(); await X.barrido(); ok(X.avisosMios('em_cayo', e) === 1, 'guardada sin avisar: el barrido avisa, una vez'); X.limpiar(); }

      console.log(`${rubro} · 5 · la cierra mientras se busca y otro la toma`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e); await X.suelta(R.a, c);
        const [t, x] = await Promise.all([X.tomar(R.b, e), X.soli(e, 'cancelar')]); una(e, 'gana uno');
        ok(t.ok !== x.ok && /ya la tomó|ya no la necesita/.test(TXT(t.ok ? x : t)), `y al otro se le dice qué pasó: ${TXT((t.ok ? x : t).mensaje ?? (t.ok ? x : t))}`); X.limpiar(); }

      console.log(`${rubro} · 6 · el negocio y la persona cancelan a la vez`);
      for (const primero of ['negocio', 'persona']) { const e = await X.pedir(rubro), c = await X.tomada(R.a, e), T = [() => X.suelta(R.a, c), () => X.cita(c, 'cancelar')]; if (primero === 'persona') T.reverse();
        const r = await chocar(`cita:${R.a}`, ...T), suyo = r[primero === 'negocio' ? 1 : 0]; await X.barrido();
        ok(suyo.ok === true && X.st(e) === 'cancelled' && X.viva(e).length === 0, `gana ${primero}: ella dijo que no la quiere y no se sigue buscando`); X.limpiar(); }

      console.log(`${rubro} · 7 · «Llegué» y «Buscar a otro» a la vez`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e); X.prometida(c, 20);
        const [l, b] = await chocar(`cita:${R.a}`, () => X.paso(R.a, c, 'llegue'), () => X.cita(c, 'nollego')); ok(l.ok && !b.ok && /dice que ya llegó/.test(TXT(b)) && X.st(e) === 'taken', 'ganó «Llegué»: no se cancela y se le dice');
        X.limpiar(); const e2 = await X.pedir(rubro), d = await X.tomada(R.a, e2); X.prometida(d, 20);
        const [b2, l2] = await chocar(`cita:${R.a}`, () => X.cita(d, 'nollego'), () => X.paso(R.a, d, 'llegue')); ok(b2.ok && !l2.ok && X.st(e2) === 'sent' && X.citasDe(e2) === 0, 'ganó «Buscar a otro»: ya no puede marcar que llegó'); X.limpiar(); }

      console.log(`${rubro} · 8 · se cae mientras pide otra`);
      { const e = await X.pedir(rubro), c = await X.tomada(R.a, e);
        const [s, n] = await chocar(`em:${X.CL}`, () => X.suelta(R.a, c), () => X.pedir(rubro)); ok(s.ok && n === e, 'pedir otra abre la misma, que ya está buscando');
        ok(sql(`select count(*) from service_requests where user_id = '${X.CL}' and mode = 'em' and status in ('sent', 'taken')`) === '1', 'una sola viva'); X.limpiar(); }
    }
    console.log(`urgencia-carreras: ${cuantas()} ✓`);
  } finally { await X.fin(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
