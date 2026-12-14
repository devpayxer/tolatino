// 14 dic (Seguridad · S-11; LAUNCH › 9w-12, antes de encender Telnyx real) · La llamada con número oculto de punta a punta con su presupuesto de toda la
// plataforma, con los archivos REALES (lib/llamada.ts, voz-proveedor.ts, llamada-puente.ts y destino-eeuu.ts; pruebas/lib/llamada-prueba.cjs) y el
// SIMULADOR de Telnyx (eventos firmados por el mismo camino que el webhook de verdad). Todo en UNA transacción que se deshace al final.
//   1. Por hora: con un presupuesto de 2, dos teléfonos distintos sin «Llamar» reciben el mensaje corto; el tercero (otro teléfono) ya no se contesta
//      («presupuesto»: se rechaza y no gasta). «Llamar» sigue vivo: el repartidor llama y se puentea.
//   2. Por día: pasada la hora, con un presupuesto del día de 2, sigue sin contestarse; con lugar en el día, se contesta otra vez.
//   3. Su parte del tope del mes: con 0 %, no se contesta; el tope del mes queda entero para las llamadas.
//   4. El barrido y lo reservado: una puenteada de la que el proveedor no volvió a avisar en 10 minutos queda hecha con los minutos del tope
//      («sin_aviso»), su costo pasa al mes y ya nada queda reservado.
//   5. La lista blanca: 621 (TX), 729 (TN) y 465 (NY) son de EE. UU.; 257, 387 y 460 (Canadá) no; la orden de puentear no sale a un número fuera de la
//      lista aunque se la pidan directo (ni queda en el simulador).
//   6. Dos procesos a la vez (dos conexiones, presupuesto de 1): dos llamadas sin «Llamar» de teléfonos distintos que entran al mismo tiempo dan una
//      «contestada» y una «presupuesto» (el candado del tope las pone en fila). Esta parte confirma de verdad (la segunda espera a que la primera
//      confirme): el interruptor y el presupuesto se ponen y se devuelven como estaban; quedan sus dos filas (solo inserción) y un centavo del mes.
// Uso: DATABASE_URL=… node pruebas/e2e/lla-s11.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { randomBytes } = require('crypto');
const { preparar } = require('../lib/llamada-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// 6. Dos conexiones a la vez, cada una en su transacción, como dos procesos del servidor.
async function dosALaVez() {
  console.log('\n6. Dos procesos a la vez con presupuesto de 1');
  const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const pool = new Pool({ connectionString: ENT.DBURL, max: 3 });
  const h = () => randomBytes(32).toString('hex');   // dos huellas de teléfonos distintos (64 hex, como las de lib/cifrado)
  const q1 = async (q, p = []) => (await pool.query(q, p)).rows[0];
  const antesFlag = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.llamada_oculta'`);
  const antesCfg = await q1(`select value from platform_config where key = 'llamada_sin_intento_hora_total'`);
  const [a, b] = [await pool.connect(), await pool.connect()];
  try {
    const n = (await q1(`select count(*)::int as n from masked_call_unknowns where outcome = 'contestada' and created_at > now() - interval '1 hour'`)).n;
    await pool.query(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    await pool.query(`insert into platform_config (key, value) values ('llamada_sin_intento_hora_total', to_jsonb($1::int)) on conflict (key) do update set value = excluded.value`, [n + 1]);
    await a.query('begin'); await b.query('begin');
    const pa = a.query(`select llamada_sin_intento($1) as r`, [h()]).then((r) => ({ c: a, r: r.rows[0].r }));
    const pb = b.query(`select llamada_sin_intento($1) as r`, [h()]).then((r) => ({ c: b, r: r.rows[0].r }));
    const primera = await Promise.race([pa, pb]);
    await primera.c.query('commit');
    const segunda = await (primera.c === a ? pb : pa);
    await segunda.c.query('commit');
    ok(primera.r === 'contestada' && segunda.r === 'presupuesto', `la primera que toma el candado se contesta y la otra queda fuera del presupuesto (${primera.r}, ${segunda.r})`);
  } finally {
    for (const c of [a, b]) { try { await c.query('rollback'); } catch { /* ya confirmada */ } c.release(); }
    await pool.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.llamada_oculta'`, [antesFlag.enabled, antesFlag.scope, antesFlag.cities]);
    if (antesCfg) await pool.query(`update platform_config set value = $1 where key = 'llamada_sin_intento_hora_total'`, [antesCfg.value]);
    else await pool.query(`delete from platform_config where key = 'llamada_sin_intento_hora_total'`);
    await pool.end();
  }
}

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { L, V, telLibreNuevo, v1, atrasar, config, telDe, mandaoAceptado, costoMes, ordenes, uIndep } = X;
    const telInes = await telDe(uIndep);
    const motivos = async () => (await v1(`select string_agg(outcome, ',' order by masked_call_unknowns.id) as m from masked_call_unknowns where created_at > now() - interval '1 minute'`)).m ?? '';
    // Sin lo de otras pruebas: el presupuesto cuenta solo lo de esta transacción (lo anterior se corre dos días atrás).
    await atrasar(`update masked_call_unknowns set created_at = now() - interval '2 days' where created_at > now() - interval '2 days'`);
    await config('llamada_sin_intento_dia', 10);
    await config('llamada_sin_intento_parte_mes', 50);
    await config('llamada_tope_mes_cents', 1000000);

    console.log('\n1. El presupuesto por hora de toda la plataforma');
    await config('llamada_sin_intento_hora_total', 2);
    await config('llamada_sin_intento_dia_total', 100);
    const c0 = await costoMes();
    const r1 = await L.simularLlamada(await telLibreNuevo()), r2 = await L.simularLlamada(await telLibreNuevo());
    ok(r1?.resultado === 'sin_intento' && r2?.resultado === 'sin_intento', `dos teléfonos distintos sin «Llamar»: el mensaje corto (${r1?.resultado}, ${r2?.resultado})`);
    let antes = V.ordenesSimulador().length;
    const r3 = await L.simularLlamada(await telLibreNuevo());
    const c1 = await costoMes();
    ok(r3?.resultado === 'rechazada' && ordenes(antes).map((x) => x.accion).join() === 'reject', `un tercer teléfono, con el presupuesto de la hora lleno: se rechaza sin contestar (${r3?.resultado})`);
    ok(c1.sin_intento === c0.sin_intento + 2 && /contestada,contestada,presupuesto$/.test(await motivos()), `solo las dos contestadas cuentan en el mes (${c1.sin_intento - c0.sin_intento}) y la tercera queda «presupuesto»`);
    const m = await mandaoAceptado();
    const i1 = await L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart');
    antes = V.ordenesSimulador().length;
    const s1 = i1.ok ? await L.simularLlamada(telInes, { contesta: true, segundos: 30 }) : null;
    ok(i1.ok && s1?.resultado === 'puenteada' && ordenes(antes).some((x) => x.accion === 'transfer'), `«Llamar» sigue vivo: el repartidor llama y se puentea (${i1.ok ? s1?.resultado : i1.msg.es})`);

    console.log('\n2. El presupuesto del día');
    await atrasar(`update masked_call_unknowns set created_at = now() - interval '2 hours' where created_at > now() - interval '1 minute'`);
    await config('llamada_sin_intento_dia_total', 2);
    const r4 = await L.simularLlamada(await telLibreNuevo());
    ok(r4?.resultado === 'rechazada', `pasada la hora, con el día lleno (2): no se contesta (${r4?.resultado})`);
    await config('llamada_sin_intento_dia_total', 100);
    const r5 = await L.simularLlamada(await telLibreNuevo());
    ok(r5?.resultado === 'sin_intento', `con lugar en el día y en la hora: el mensaje corto otra vez (${r5?.resultado})`);

    console.log('\n3. Su parte del tope del mes');
    await config('llamada_sin_intento_hora_total', 100);
    await config('llamada_sin_intento_parte_mes', 0);
    const r6 = await L.simularLlamada(await telLibreNuevo());
    ok(r6?.resultado === 'rechazada' && /presupuesto$/.test(await motivos()), `con 0 % del tope para el mensaje corto: no se contesta (${r6?.resultado})`);
    ok((await v1(`select llamada_bajo_tope() as b`)).b === true, 'el tope del mes sigue con lugar para las llamadas');

    console.log('\n4. El barrido suelta lo reservado sin dejarlo en costo 0');
    const m2 = m;   // el mismo viaje (Inés lo lleva): otra llamada a la persona que entrega
    const i2 = await L.pedirLlamada({ userId: uIndep }, m2.leg, 'counterpart');
    const ev = V.eventoSimulado('call.initiated', { call_control_id: `v3:sim-s11-${Date.now()}`, direction: 'incoming', from: telInes, to: V.numeroVoz(), state: 'parked', shaken_stir_attestation: 'A', shaken_stir_validated: true });
    const e1 = i2.ok && ev ? await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora) : null;
    const k = await v1(`select id::text, status from masked_calls where leg_id = $1::bigint order by masked_calls.id desc limit 1`, [m2.leg]);
    const reservadas = async () => (await v1(`select count(*)::int as n from masked_calls where status in ('bridging', 'connected')`)).n;
    ok(e1 === 'ok' && k?.status === 'bridging' && await reservadas() >= 1, `entra la llamada, Telnyx toma el puente y no vuelve a avisar: queda puenteando (reservada)`);
    const max = (await v1(`select llamada_costo(coalesce(cfg_int('llamada_max_min'), 10) * 60) as c`)).c;
    const cm0 = await costoMes();
    await atrasar(`update masked_calls set claimed_at = now() - interval '11 minutes' where id = $1::bigint`, [k.id]);
    await L.barrerLlamadas();
    const f = await v1(`select status, end_reason as motivo, duration_sec as d, cost_cents as c from masked_calls where id = $1::bigint`, [k.id]);
    const cm1 = await costoMes();
    ok(f.status === 'completed' && f.motivo === 'sin_aviso' && f.c === max && f.c > 0, `el barrido la cierra hecha con los minutos del tope (${f.status}, ${f.motivo}, ${f.d} s, ${f.c} centavos)`);
    ok(cm1.costo === cm0.costo + max && cm1.llamadas === cm0.llamadas + 1, 'su costo pasa al mes');
    ok(await reservadas() === 0, 'ya nada queda reservado en el tope');

    console.log('\n5. La lista blanca de EE. UU.');
    const DE = cargar('apps/web/lib/destino-eeuu.ts');
    ok(['+16215550123', '+17295550123', '+14655550123', '+15705550123'].every((t) => DE.destinoEEUU(t)), 'las superposiciones nuevas (621 TX, 729 TN, 465 NY) y las de las ciudades, sí');
    ok(['+12575550123', '+13875550123', '+14605550123', '+18095550123'].every((t) => !DE.destinoEEUU(t)), 'Canadá (257, 387, 460) y el Caribe, no');
    antes = V.ordenesSimulador().length;
    const fuera = await V.comando('v3:sim-s11-fuera', { accion: 'transfer', a: '+12575550123', limiteSeg: 60, estado: V.estadoCliente({ k: '1' }) }, 'tl-s11-fuera');
    const dentro = await V.comando('v3:sim-s11-dentro', { accion: 'transfer', a: '+17295550123', limiteSeg: 60, estado: V.estadoCliente({ k: '1' }) }, 'tl-s11-dentro');
    ok(fuera === false && dentro === true && ordenes(antes).length === 1 && ordenes(antes)[0].llamada === 'v3:sim-s11-dentro', 'la orden de puentear no sale a un número fuera de la lista (control: a uno de la lista, sí)');
  } catch (e) {
    fallas++;
    console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 400)}`);
  } finally {
    if (X) await X.cerrar();
  }
  try { await dosALaVez(); } catch (e) { fallas++; console.log(`  ✗ la parte 6 se cayó: ${String(e?.stack ?? e).slice(0, 400)}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
