// S-120 · Lo que retiene un caso abierto no lo borra ningún barrido: cada purga de fotos corre de verdad contra la base, con un almacén de mentira que apunta lo que sale. En cada una hay
// dos fotos que ya cumplieron su plazo: la retenida se queda (archivo y fila) y la otra sale. Al cerrarse el caso, sale también. Y las de una ayuda, mientras el banco tenga la disputa abierta.
// Uso: node pruebas/e2e/retenido-no-se-borra.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const uno = (q) => sql(q).split('\n')[0], S = 'centro-medico-quisqueya';
const fuera = new Set();
const FP = { ...cargarApp('apps/web/lib/fotos-privadas.ts', {}), borrarConVariantes: async (k) => { fuera.add(k); } };
const M = { 'apps/web/lib/fotos-privadas.ts': FP, 'apps/web/lib/medios.ts': { mediosListos: () => true }, 'apps/web/lib/fotos-variantes.ts': { anchoDeMaestra: async () => 900 } };
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`, M);
const persona = () => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', now(), 'Rita', 'Prueba', 'hzl', true) returning id`), U = persona();
const foto = (kind, owner, dir) => { const id = uno(`select gen_random_uuid()`); sql(`insert into media (id, owner_kind, owner_id, url, private, uploaded_by, created_at) values ('${id}', '${kind}', '${owner}', 'privado/${dir}/${id}.jpg', true, '${U}', now() - interval '400 days')`); return { id, llave: `privado/${dir}/${id}.jpg` }; };
const legal = (f) => sql(`insert into retencion_legal (media_id, owner_kind, owner_id, quien_subio, city_id, origen) values ('${f.id}', 'user', '${U}', '${U}', 'hzl', 'modelo')`);
const aviso = (f) => { const n = uno(`insert into dmca_notices (city_id, source, lang, work) values ('hzl', 'formulario', 'es', 'Prueba') returning id`); sql(`insert into dmca_items (notice_id, city_id, kind, target_id, path, owner_side, user_id, status, held) values (${n}, 'hzl', 'media', '${f.id}', '/x', 'persona', '${persona()}', 'hidden', true)`); return n; };
const purgada = (f) => uno(`select (purged_at is not null)::text from media where id = '${f.id}'`) === 'true';
const oper = (kind, det = {}, dias = 400) => uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, done_at, updated_at)
  values ('C-' || nextval('operations_appt_seq'), '${kind}', 'hzl', '${S}', '${U}', 'done', now() - interval '${dias} days', 30, '${JSON.stringify(det)}'::jsonb, 0, 0, 0, 'local', gen_random_uuid(), true, now() - interval '${dias} days', now() - interval '${dias} days', now() - interval '${dias} days', now() - interval '${dias} days') returning id`);
const ayuda = (o) => uno(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status, resolved_at) values ('AY-RT' || ${o}, ${o}, '${U}', '${S}', 'hzl', 'cobro', 'avisar', 'x', 'resolved', now() - interval '390 days') returning id`);

const BARRIDOS = {
  'Mensajes (sin enviar)': [() => foto('chat', 'pendiente', 'm'), () => app('mensajes-purga').purgarFotosSinEnviar()],
  'Mandao (sin pedir)': [() => foto('delivery', 'mandao', 'e'), () => app('mandao-barrido').purgarFotosSinMandao()],
  'la entrega': [() => foto('delivery', oper('order'), 'e'), () => app('repartidor-barrido').purgarFotosEntrega()],
  'una ayuda': [() => foto('help', ayuda(oper('appointment', { rubro: 'salud' })), 'a'), () => app('ayuda-cita').purgarFotosAyuda()],
  'un caso de Soporte': [() => foto('support', uno(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at, origin, purged_at) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, '${U}', 'hzl', 'cuenta', 'new', now(), 'form', now() - interval '5 days') returning id`), 'a'), () => app('compa/purga').barrerRetencion(1)],
  'un viaje': [() => foto('trip', oper('trip', { pickup: null, k: 'priv' }), 'a'), () => app('viaje-purga').purgarViajes()],
};

(async () => {
  for (const [k, [nueva, corre]] of Object.entries(BARRIDOS)) {
    console.log(k);
    const libre = nueva(), a = nueva(), b = nueva(); legal(a); const n = aviso(b);
    let e = null; await corre().catch((x) => { e = x; });
    ok(!e, `el barrido termina sin fallar${e ? ` (${String(e.message).slice(0, 160)})` : ''}`);
    ok(fuera.has(libre.llave) && purgada(libre), 'la que nadie retiene sale: archivo y fila');
    ok(!fuera.has(a.llave) && !purgada(a), 'la que espera su copia aparte se queda entera');
    ok(!fuera.has(b.llave) && !purgada(b), 'la de un aviso de derechos con el caso abierto se queda entera');
    sql(`update retencion_legal set sin_archivo_at = now() where media_id = '${a.id}'`); sql(`update dmca_notices set status = 'rejected', closed_at = now(), decided_at = now(), decided_by = '${U}', reason = 'Prueba' where id = ${n}`);
    await corre().catch((x) => { e = x; });
    ok(!e && fuera.has(a.llave) && purgada(a) && fuera.has(b.llave) && purgada(b), 'cerrado el caso, salen en la vuelta siguiente');
  }
  console.log('Una ayuda con la disputa del banco abierta');
  const o = oper('appointment', { rubro: 'salud' }), f = foto('help', ayuda(o), 'a'), d = uno(`insert into disputes (stripe_dispute_id, operation_id, business_id, city_id, amount_cents) values ('dp_rt_${o}', ${o}, '${S}', 'hzl', 100) returning id`);
  await app('ayuda-cita').purgarFotosAyuda(); ok(!fuera.has(f.llave) && !purgada(f), 'su foto espera');
  sql(`update disputes set status = 'won', closed_at = now() where id = ${d}`);
  await app('ayuda-cita').purgarFotosAyuda(); ok(fuera.has(f.llave) && purgada(f), 'cerrada la disputa, sale');

  console.log('El que retiene mientras se borra');
  const g = foto('chat', 'pendiente', 'm'), FL = app('foto-libre');
  const abre = cargarApp('apps/web/lib/db.ts', {}).tx(async (c) => { await c.query(`select retencion_candado($1::uuid)`, [g.id]); await new Promise((r) => setTimeout(r, 900)); await c.query(`insert into retencion_legal (media_id, owner_kind, owner_id, quien_subio, city_id, origen) values ($1::uuid, 'user', $2::text, $2::uuid, 'hzl', 'modelo')`, [g.id, U]); });
  await new Promise((r) => setTimeout(r, 250));
  let borro = false; const r = await FL.conFotoLibre(g.id, async () => { borro = true; }); await abre;
  ok(r === false && !borro, 'el borrado espera a quien retiene, y entonces ya no borra');

  console.log('Los casos de Soporte de una cuenta que un caso vivo retiene');
  const caso = (u) => uno(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at, origin, summary) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, '${u}', 'hzl', 'cuenta', 'new', now(), 'form', '{"es":"x","en":"x"}') returning id`);
  const X = persona(), Y = persona(), cx = caso(X), cy = caso(Y), mx = foto('user', X, 'a'), nx = aviso(mx); sql(`update dmca_items set user_id = '${X}' where notice_id = ${nx}`); sql(`update users set delete_at = now() - interval '1 hour' where id in ('${X}', '${Y}')`);
  const vacio = (c) => uno(`select (purged_at is not null)::text from support_cases where id = ${c}`) === 'true';
  await app('compa/purga').barrerRetencion(500); ok(!vacio(cx) && vacio(cy), 'el de la retenida espera; el de la otra se vacía');
  sql(`update dmca_notices set status = 'rejected', closed_at = now(), decided_at = now(), decided_by = '${U}', reason = 'Prueba' where id = ${nx}`); await app('compa/purga').barrerRetencion(500); ok(vacio(cx), 'cerrado el caso, se vacía');
  sql(`update users set delete_at = null where id in ('${X}', '${Y}')`);

  console.log(malos ? `\n✗ retenido-no-se-borra: ${malos} rojas` : '\n✓ retenido-no-se-borra'); process.exit(malos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
