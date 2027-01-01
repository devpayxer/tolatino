// Fotos a la medida · F3 (21 nov) · Las fotos de destino PRIVADO contra la BASE de verdad (la de la corrida: DATABASE_URL de secretos.env), sin el
// servidor y sin almacén: el código REAL de lib/fotos-privadas.ts, lib/fotos-catalogo.ts y lib/ayuda-cita.ts (transpilado: pruebas/lib/ts-servidor.cjs),
// con un almacén de mentira (un Map) y TODO dentro de una transacción que al final se deshace (la base queda como estaba).
//   1. El permiso (permisoFotoPrivada), con una foto adjunta a una cita: quien la subió sí; el cliente de la cita sí; el negocio que la recibe sí
//      (el dueño, y quien es del equipo con «Pedidos»; sin «Pedidos» o con el acceso quitado, no); otro negocio no; otro cliente no; sin sesión no;
//      el equipo de To'Latino solo con un caso abierto de esa operación en una cola que ve y en su ciudad; una foto retenida, purgada o pública no.
//      La de una solicitud (cada negocio al que se mandó) y la del daño de una renta (cliente, negocio y el caso «renta»).
//   2. El catálogo (fotosDeCatalogoOk): rechaza la dirección de una foto privada, una de destino «privado» de antes, la de otra persona y una de afuera;
//      acepta una foto pública suya o de la galería del negocio y deja las que el artículo ya tenía.
//   3. barrerPrivadas: una foto de antes (bajo n/) pasa a privado/o/ con su dirección con permiso, su copia en una visita se reescribe y sale de n/.
//   4. purgarFotosAyuda: borra SOLO la foto privada de la ayuda (privado/a/) de una ayuda cerrada hace más del plazo, con su renglón en la auditoría;
//      sin almacén no hace nada.
//   5. El tope por hora (lib/fotos-revision.ts topeSubidas + topeQueFrena): el de cuenta nueva cuenta y frena SOLO las de destino público; una
//      privada solo responde al general de 60 (que cuenta todas).
//   6. F3b (22 nov): las privadas de las otras rutas (Mensajes, ayuda, entrega, reclamo): variantes al lado de su maestra, lo que entrega su ruta con
//      ?w= (llavesAEntregar), y cada purga o retención (Mensajes sin mandar, entrega, reclamo, ayuda, cuenta) se lleva las variantes con la maestra.
//   7. 22 nov · barrerVariantesDeRuta: las privadas de las otras rutas subidas ANTES de sus variantes las reciben (también una de Mensajes en revisión);
//      sin maestra quedan con '{}'; una purgada, una quitada o una de afuera no se tocan; una que falla en el almacén no detiene a las demás (la
//      tarea sale fallida diciendo cuál); una que se purga mientras se generan no se queda con variantes; otra vuelta no repite nada; su consulta
//      la puede servir el índice parcial de 0210.
// Guardián fotosPrivadasConPermiso. En el CI corre en el carril de punta a punta (hay base); aquí con DATABASE_URL apuntando a una base de pruebas.
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargar, RAIZ } = require('../lib/ts-servidor.cjs');
const REALES = require('../lib/ayuda-reales.cjs');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
const sharp = require(path.join(RAIZ, 'apps/web/node_modules/sharp'));
let n = 0, malas = 0;
const ok = (x, m) => { if (x) { n++; console.log('  ✓', m); } else { malas++; console.log('  ✗', m); } };

(async () => {
  if (!ENT.DBURL) { console.log('  ✗ falta DATABASE_URL (la base de la corrida)'); process.exit(1); }
  const c = new Client({ connectionString: ENT.DBURL });
  await c.connect();
  // El código abre sus propias transacciones (tx, connect + begin/commit): aquí son puntos de guardado DENTRO de la transacción de la prueba.
  let sp = 0;
  const cliente = { query: (sql, p) => {
    const t = typeof sql === 'string' ? sql.trim().toLowerCase() : '';
    if (t === 'begin') return c.query(`savepoint s${++sp}`);
    if (t === 'commit') return c.query(`release savepoint s${sp--}`);
    if (t === 'rollback') return c.query(`rollback to savepoint s${sp--}`);
    return c.query(sql, p);
  }, release: () => undefined };
  const base = { db: () => ({ ...cliente, connect: async () => cliente }), tx: async (fn) => { await cliente.query('begin'); try { const r = await fn(cliente); await cliente.query('commit'); return r; } catch (e) { await cliente.query('rollback'); throw e; } } };
  const G = new Map(), borradas = [], ROTAS = new Set(), AL_GUARDAR = new Map();
  let listos = true;
  const medios = {
    guardarObjeto: async (k, b) => { G.set(k, b); if (AL_GUARDAR.has(k)) await AL_GUARDAR.get(k)(); }, existeObjeto: async (k) => G.has(k),
    leerObjeto: async (k) => { if (ROTAS.has(k)) throw new Error('almacenamiento 503: no contesta'); if (!G.has(k)) throw new Error('almacenamiento 404: NoSuchKey'); return G.get(k); },
    borrarObjeto: async (k) => { borradas.push(k); G.delete(k); }, mediosListos: () => listos,
    tamanoObjeto: async (k) => (G.has(k) ? G.get(k).length : null),   // 30 nov · HEAD: la copia de revisión mira tamaños antes de borrar
    infoObjeto: async (k) => (G.has(k) ? { bytes: G.get(k).length, etag: require('crypto').createHash('md5').update(G.get(k)).digest('hex') } : null),
  };
  const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': base, './medios': medios });
  const COPIA = {}; // se llaman entre sí: se llena abajo
  const F = cargar('apps/web/lib/fotos-privadas.ts', { './fotos-revision-copia': COPIA, './db': base, './medios': medios, './fotos-variantes': V });
  const CAT = cargar('apps/web/lib/fotos-catalogo.ts', { './derechos-retencion': cargar('apps/web/lib/derechos-retencion.ts', {}) });
  const AY = cargar('apps/web/lib/ayuda-cita.ts', { './visto-colas': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/visto-colas.ts', {}), './ayuda-plan-txt': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan-txt.ts', {}), './ayuda-plan': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan.ts', { 'apps/web/lib/db.ts': base }), './foto-libre': { conFotoLibre: async (_id, f) => { await f(); return true; }, fotoSeQueda: async () => false }, './garantia-reclamo': REALES.garantia(base), './cita-razones': cargar('apps/web/lib/cita-razones.ts', {}), './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './compa/tapar': { tapar: (t) => ({ texto: String(t ?? ''), tapado: false }) }, './vista-equipo': { soloLectura: () => false }, './pro-camino': cargar('apps/web/lib/pro-camino.ts'), './ayuda-acuerdo': REALES.acuerdo(base, {}), './ayuda-etapa': REALES.etapa(), './devolucion-cancelar': REALES.cancelar(), './config': { cfgSql: (k) => `cfg_int('${k}')`, valor: async () => 0 }, './plazo-txt': { horasTxt: () => '' }, './colas': { COLA_AYUDA_SQL: "'sop'" },
    './db': base, './cobros': {}, './ayuda': {}, './ayuda-estafa': {}, './medios': medios, './fotos-privadas': F, './fotos-variantes': V });
  const REV = cargar('apps/web/lib/fotos-revision.ts', { './foto-propia': cargar('apps/web/lib/foto-propia.ts', { './db': base }), './db': base, './medios': medios, './fotos-privadas': F, './fotos-variantes': V, './avisos': {}, './fotos-decision': {}, './motivos-plantilla': {},
    './fotos-segunda-opinion': {}, './moderacion': {}, './moderacion-img': {},
    './fotos-revision-copia': Object.assign(COPIA, cargar('apps/web/lib/fotos-revision-copia.ts', { './derechos-retencion': { retenidoPor: async () => null, noVuelve: async () => null }, './db': base, './medios': medios, './fotos-privadas': F, './fotos-variantes': V })) });
  const q1 = async (sql, p) => (await c.query(sql, p)).rows[0];
  // F3b · Una maestra de verdad (900 px) para las variantes de las privadas de las otras rutas.
  const JPG = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 30, g: 110, b: 150 } } }).jpeg({ quality: 82 }).toBuffer();
  try {
    await c.query('begin');
    const tel = () => `+1570555${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    const usuario = async (nombre) => { for (;;) { const t = tel(); const r = await c.query(`insert into users (phone, first_name) values ($1, $2) on conflict do nothing returning id::text`, [t, nombre]); if (r.rows[0]) return r.rows[0].id; } };
    // La cita (de la semilla) y sus dos lados; otro negocio con su dueño; otra persona.
    const op = await q1(`select o.id::text, o.user_id::text as cliente, o.business_id as negocio, o.city_id as ciudad from operations o
                          where o.kind = 'appointment' and o.user_id is not null
                            and not exists (select 1 from help_requests h where h.operation_id = o.id) and not exists (select 1 from rentals r where r.operation_id = o.id) and not exists (select 1 from operation_encargos e where e.operation_id = o.id) /* un encargo sí promete el plazo: es E1 */ order by o.id limit 1`);
    if (!op) throw new Error('la base no tiene una cita (falta la semilla de pruebas)');
    const subio = await usuario('Subio'), ajeno = await usuario('Ajeno'), empleado = await usuario('Empleado'), equipoU = await usuario('Equipo');
    // El dueño del negocio de la cita (si la semilla no le puso uno con cuenta, uno nuevo) y el de OTRO negocio que no es de este.
    const miembro = async (negocio, kind, u, acceso = '{}') => { await c.query(`insert into business_members (business_id, kind, display_name, user_id, status, panel_access) values ($1, $2, 'Prueba F3', $3::uuid, 'active', $4::text[])`, [negocio, kind, u, acceso]); return u; };
    const dueno = (await q1(`select user_id::text as u from business_members where business_id = $1 and kind = 'owner' and status = 'active' and panel_off_at is null and user_id is not null limit 1`, [op.negocio]))?.u
      ?? await miembro(op.negocio, 'owner', await usuario('Dueno'));
    const b2 = (await q1(`select id from businesses where id <> $1 and status = 'active' order by id limit 1`, [op.negocio])).id;
    const otro = { b: b2, u: await miembro(b2, 'owner', await usuario('OtroDueno')) };
    await miembro(op.negocio, 'staff', empleado, '{cat}');
    // La foto: la subió una persona (el cliente subió la de su cita; aquí, para separar «subió» de «cliente», otra cuenta), adjunta a la cita.
    const foto = async (x) => {
      const id = x.id ?? randomUUID();
      await c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, rev_sin_c2, created_at) values ($1::uuid, $2, $3, $4, $5::uuid, $6, $7, $8, coalesce($9::timestamptz, now()))`,
        [id, x.kind, x.owner, x.url ?? F.urlPrivada(id), x.subio ?? subio, x.status ?? 'visible', x.privada ?? true, x.sinC2 ?? true, x.at ?? null]);
      return id;
    };
    const A = await foto({ kind: 'appointment', owner: op.id });
    const P = (u, id = A, equipo) => F.permisoFotoPrivada(c, id, { userId: u, equipo: equipo ? async () => equipo : undefined });
    const por = async (u, id = A, equipo) => { const r = await P(u, id, equipo); return r.ok ? r.por : 'no'; };
    ok(await por(subio) === 'subio', 'quien la subió → sí');
    ok(await por(op.cliente) === 'cliente', 'el cliente de la cita → sí');
    ok(await por(dueno) === 'negocio', 'el dueño del negocio que la recibe → sí');
    ok(await por(empleado) === 'no', 'del equipo del negocio pero sin «Pedidos» → no');
    await c.query(`update business_members set panel_access = '{ord}' where business_id = $1 and user_id = $2::uuid`, [op.negocio, empleado]);
    ok(await por(empleado) === 'negocio', 'del equipo del negocio con «Pedidos» → sí');
    await c.query(`update business_members set panel_off_at = now(), panel_off_by = $3::uuid, panel_off_reason = 'Prueba F3' where business_id = $1 and user_id = $2::uuid`, [op.negocio, empleado, equipoU]);
    ok(await por(empleado) === 'no', 'con el acceso al panel quitado → no');
    ok(await por(otro.u) === 'no', 'otro negocio → no');
    ok(await por(ajeno) === 'no', 'otro cliente → no');
    ok(await por(null) === 'no', 'sin sesión → no');
    const r1 = await P(subio);
    ok(r1.ok && r1.llave === `privado/o/${A}.jpg`, 'la llave que se lee es la privada (privado/o/<uuid>.jpg)');
    // El equipo: sin caso, con caso abierto en su cola y ciudad, en otra cola, en otra ciudad, con el caso cerrado.
    const eq = (colas, ciudades = []) => ({ id: equipoU, colas, ciudades, vidrio: async () => false });
    ok(await por(equipoU, A, eq(['sop', 'renta'])) === 'no', 'el equipo sin un caso abierto → no');
    const h = await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) values ('H-' || (900000 + floor(random() * 99999))::int, $1::bigint, $2, $3, $4::uuid, 'otro') returning id::text`,
      [op.id, op.negocio, op.ciudad, op.cliente]);
    const qi = await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, $3) returning id::text`, [h.id, op.negocio, op.ciudad]);
    const re = await P(equipoU, A, eq(['sop']));
    ok(re.ok && re.por === 'equipo' && re.caso.cola === 'sop' && re.caso.ref === h.id && re.staff === equipoU, 'el equipo con la ayuda de esa cita abierta en su cola → sí (y dice qué caso, para la auditoría)');
    ok(await por(equipoU, A, eq(['renta'])) === 'no', 'el equipo sin esa cola → no');
    ok(await por(equipoU, A, eq(['sop'], ['otra-ciudad'])) === 'no', 'el equipo de otra ciudad → no');
    ok(await por(equipoU, A, eq(['sop'], [op.ciudad])) === 'equipo', 'el equipo de esa ciudad → sí');
    await c.query(`update queue_items set status = 'decided' where id = $1::bigint`, [qi.id]);
    ok(await por(equipoU, A, eq(['sop'])) === 'no', 'el equipo con el caso ya cerrado → no');
    // La foto de la ayuda misma (owner help): el cliente y el negocio de la ayuda.
    const AH = await foto({ kind: 'help', owner: h.id, subio: op.cliente });
    ok(await por(dueno, AH) === 'negocio' && await por(ajeno, AH) === 'no', 'la foto de una «Ayuda con…»: el negocio de la ayuda sí, otro no');
    // Estados: retenida, purgada, pública, o con otra dirección → nadie (quien subió una retenida la ve por /api/medios/revision).
    const R = await foto({ kind: 'appointment', owner: op.id, status: 'review' });
    const PUB = await foto({ kind: 'user', owner: subio, url: undefined, privada: false, sinC2: false });
    await c.query(`update media set url = '/medios/n/' || id::text || '.jpg' where id = $1::uuid`, [PUB]);
    const OTRA = await foto({ kind: 'appointment', owner: op.id, url: '/medios/n/x.jpg' });
    ok(await por(subio, R) === 'no' && await por(subio, PUB) === 'no' && await por(subio, OTRA) === 'no', 'una retenida, una pública o una con otra dirección no salen por la ruta privada');
    await c.query(`update media set purged_at = now(), status = 'removed' where id = $1::uuid`, [A]);
    ok(await por(subio) === 'no' && await por(dueno) === 'no', 'una foto purgada → nadie');
    // La solicitud: cada negocio con su destino vivo (aquí, el elegido), y quien la pidió. Las demás vigencias: pruebas/e2e/c2a-cotizar.cjs.
    const s = await q1(`select id::text, user_id::text as u from service_requests where user_id <> $1::uuid order by service_requests.id limit 1`, [ajeno]);
    if (s) {
      await c.query(`insert into request_targets (request_id, business_id) values ($1::bigint, $2) on conflict do nothing`, [s.id, op.negocio]);
      await c.query(`update request_targets set status = 'used' where request_id = $1::bigint and business_id = $2`, [s.id, op.negocio]);
      const S = await foto({ kind: 'request', owner: s.id, subio: s.u });
      ok(await por(s.u, S) === 'subio' && await por(dueno, S) === 'negocio' && await por(otro.u, S) === 'no' && await por(ajeno, S) === 'no',
        'la foto de una solicitud: quien la pidió y el negocio al que se mandó sí; otro negocio y otra persona no');
    } else ok(false, 'la base no tiene una solicitud (semilla)');
    // El daño de una renta: la foto sigue «de quien la subió» (owner user) y el permiso sale de rentals.damage_photo.
    const it = await q1(`select id::text from items where business_id = $1 limit 1`, [op.negocio]);
    const op2 = await q1(`select o.id::text, o.user_id::text as cliente from operations o where o.business_id = $1 and o.id <> $2::bigint and o.user_id is not null
                            and not exists (select 1 from rentals r where r.operation_id = o.id) and not exists (select 1 from help_requests h where h.operation_id = o.id) limit 1`, [op.negocio, op.id]);
    if (it && op2) {
      const D = await foto({ kind: 'user', owner: dueno, subio: dueno });
      const rr = await q1(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, status, payment_method, damage_cents, damage_photo)
                            values ($1::bigint, $2, $3::uuid, $4, $5::bigint, '{"es":"Escalera","en":"Ladder"}', 1000, 5000, 1, 1000, current_date, current_date + 1, now() + interval '2 days', 'back', 'pm_prueba_f3', 2500, $6::uuid) returning id::text`,
        [op2.id, op.negocio, op2.cliente, op.ciudad, it.id, D]);
      ok(await por(op2.cliente, D) === 'cliente' && await por(dueno, D) === 'subio' && await por(ajeno, D) === 'no', 'el daño de una renta: el cliente de la renta y el negocio sí; otro no');
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('renta', 'rental', $1, $2, $3)`, [rr.id, op.negocio, op.ciudad]);
      ok(await por(equipoU, D, eq(['renta'])) === 'equipo' && await por(equipoU, D, eq(['sop'])) === 'no', 'el equipo con el daño en la cola «renta» → sí; sin esa cola → no');
    } else ok(false, 'la base no tiene un artículo y otra operación del negocio (semilla)');
    ok(F.anchoServido([320, 640, 1080], 640, true) === 640 && F.anchoServido([320, 640], 1080, true) === 640 && F.anchoServido([320, 640], 640, false) === null && F.anchoServido([320], 500, true) === null && F.anchoServido([], 640, true) === null,
      '?w=: la variante que alcanza (o la más grande); sin WebP, un ancho que no es de los fijos o sin variantes, la maestra');
    ok(F.llaveDeUrl(F.urlPrivada(A)) === `privado/o/${A}.jpg` && F.llaveDeUrl(`/medios/n/${A}.jpg`) === `n/${A}.jpg` && F.llaveDeUrl('privado/a/x.jpg') === 'privado/a/x.jpg' && F.llaveDeUrl('https://images.pexels.com/x.jpg') === null && F.llaveDeUrl('privado/borrada') === null,
      'llaveDeUrl: la ruta con permiso → privado/o/, /medios/<llave> → la llave, privado/… tal cual, lo de afuera y lo borrado → nada');
    ok(V.clavesVariantes(`privado/o/${A}.jpg`, 500, [320, 500]).join() === [320, 500, 640, 1080, 1600].map((w) => `privado/o/${A}.w${w}.webp`).join(), 'la purga de una cuenta conoce las variantes privadas (clavesVariantes de privado/o/)');

    // ── 2. El catálogo ──
    const urlDe = (id) => `/medios/n/${id}.jpg`;
    const pubMia = await foto({ kind: 'user', owner: dueno, subio: dueno, privada: false, sinC2: false }); await c.query(`update media set url = $2 where id = $1::uuid`, [pubMia, urlDe(pubMia)]);
    const galeria = await foto({ kind: 'business', owner: op.negocio, subio: dueno, privada: false, sinC2: false }); await c.query(`update media set url = $2 where id = $1::uuid`, [galeria, urlDe(galeria)]);
    const privMia = await foto({ kind: 'user', owner: dueno, subio: dueno });
    const viejaPriv = await foto({ kind: 'user', owner: dueno, subio: dueno, privada: false, sinC2: true }); await c.query(`update media set url = $2 where id = $1::uuid`, [viejaPriv, urlDe(viejaPriv)]);
    const deOtro = await foto({ kind: 'user', owner: ajeno, subio: ajeno, privada: false, sinC2: false }); await c.query(`update media set url = $2 where id = $1::uuid`, [deOtro, urlDe(deOtro)]);
    const cat = (fotos, itemId = null) => CAT.fotosDeCatalogoOk(c, { negocio: op.negocio, userId: dueno, itemId, fotos });
    ok(await cat([urlDe(pubMia)]) && await cat([urlDe(galeria)]) && await cat([]), 'el catálogo acepta una foto pública suya o de la galería del negocio');
    ok(!(await cat([F.urlPrivada(privMia)])) && !(await cat([urlDe(privMia)])), 'un catálogo rechaza la dirección de una foto privada');
    ok(!(await cat([urlDe(viejaPriv)])), 'y la de una foto de destino «privado» de antes (aunque esté bajo n/)');
    ok(!(await cat([urlDe(deOtro)])) && !(await cat(['https://images.pexels.com/photos/1/x.jpg'])) && !(await cat([`/medios/n/${randomUUID()}.jpg`])), 'y la de otra persona, una de afuera o una que no existe');
    const item = await q1(`insert into items (business_id, module, name, price_cents, photos) values ($1, 'svc', '{"es":"Prueba F3","en":"F3 test"}', 1000, array['https://images.pexels.com/photos/1/x.jpg']) returning id::text`, [op.negocio]).catch(() => null);
    if (item) ok(await cat(['https://images.pexels.com/photos/1/x.jpg', urlDe(pubMia)], item.id) && !(await cat(['https://images.pexels.com/photos/2/y.jpg'], item.id)), 'las fotos que el artículo ya tenía siguen; una nueva de afuera no');
    else ok(false, 'no pude crear un artículo de prueba');

    // ── 3. barrerPrivadas: una foto de antes bajo n/ ──
    const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 120, g: 90, b: 60 } } }).jpeg().toBuffer();
    const s2 = await q1(`select id::text, user_id::text as u from service_requests order by service_requests.id limit 1`);
    const VIEJA = randomUUID();
    await foto({ id: VIEJA, kind: 'request', owner: s2.id, subio: s2.u, url: urlDe(VIEJA), privada: false, sinC2: true, at: '2000-01-01' });
    await c.query(`update media set w = 800 where id = $1::uuid`, [VIEJA]);
    await c.query(`update service_requests set operation_id = $2::bigint where id = $1::bigint`, [s2.id, op.id]);
    await c.query(`update operations set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('preFotos', jsonb_build_array($2::text, 'https://otra/foto.jpg')) where id = $1::bigint`, [op.id, urlDe(VIEJA)]);
    G.set(`n/${VIEJA}.jpg`, jpg); G.set(`n/${VIEJA}.w320.webp`, Buffer.from('w320'));
    const b = await F.barrerPrivadas();
    const fv = await q1(`select url, private from media where id = $1::uuid`, [VIEJA]);
    const det = await q1(`select details->'preFotos' as p from operations where id = $1::bigint`, [op.id]);
    ok(b.movidas >= 1 && fv.private && fv.url === F.urlPrivada(VIEJA), 'barrerPrivadas: la foto de antes queda privada con su dirección con permiso');
    ok(G.has(`privado/o/${VIEJA}.jpg`) && !G.has(`n/${VIEJA}.jpg`) && !G.has(`n/${VIEJA}.w320.webp`) && G.has(`privado/o/${VIEJA}.w320.webp`), 'su archivo pasó a privado/o/ (con variantes privadas) y salió de n/ (maestra y variantes)');
    ok(JSON.stringify(det.p) === JSON.stringify([F.urlPrivada(VIEJA), 'https://otra/foto.jpg']), 'su copia como texto en la visita (preFotos) se reescribió');
    ok((await P(s2.u, VIEJA)).ok, 'y quien la subió la sigue viendo, ahora por la ruta con permiso');
    await F.barrerPrivadas();
    const fv2 = await q1(`select url, private from media where id = $1::uuid`, [VIEJA]);
    ok(fv2.private && fv2.url === F.urlPrivada(VIEJA) && G.has(`privado/o/${VIEJA}.jpg`), 'otra vuelta no la vuelve a tocar (idempotente)');

    // ── 4. purgarFotosAyuda ──
    const ayuda = async (status, dias) => (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, resolved_at)
        select 'H-' || (800000 + floor(random() * 99999))::int, o.id, o.business_id, o.city_id, o.user_id, 'otro', $1, case when $1 = 'resolved' then now() - make_interval(days => $2) end
          from operations o where o.user_id is not null and not exists (select 1 from help_requests h where h.operation_id = o.id) and not exists (select 1 from rentals r where r.operation_id = o.id) and not exists (select 1 from operation_encargos e where e.operation_id = o.id) /* un encargo sí promete el plazo: es E1 */ order by o.id desc limit 1 returning id::text`, [status, dias])).id;
    const hVieja = await ayuda('resolved', 120), hReciente = await ayuda('resolved', 10), hAbierta = await ayuda('answered', 0);
    const fa = async (hid, url) => { const id = randomUUID(); await foto({ id, kind: 'help', owner: hid, url: url(id), privada: true, sinC2: false }); G.set(url(id), Buffer.from('x')); return id; };
    const enA = (id) => `privado/a/${id}.jpg`;
    const P1 = await fa(hVieja, enA), P2 = await fa(hReciente, enA), P3 = await fa(hAbierta, enA), P4 = await fa(hVieja, (id) => F.urlPrivada(id));
    // P-2b · La ayuda de un encargo une una foto con ruta de permiso (su archivo en privado/o/). E1: sale en el plazo; E2: otra foto viva apunta a la misma
    // dirección; E3: el pedido tiene una disputa del banco abierta. P4 (arriba): la misma ruta en una ayuda que no es de un encargo.
    const encargo = async () => { const b = await q1(`select id, city_id from businesses where status = 'active' order by id limit 1`), u = await q1(`select u.id::text from users u where u.purged_at is null order by u.created_at, u.id limit 1`);
      const o = (await q1(`insert into operations (number, kind, mode, city_id, business_id, user_id, status, pay_mode, client_key, subtotal_cents, total_cents, details, scheduled_at)
        values ('9' || (1000000 + floor(random() * 8999999))::int, 'order', 'pickup', $1, $2, $3::uuid, 'done', 'local', gen_random_uuid(), 1000, 1000, '{}'::jsonb, now() - interval '130 days') returning id::text`, [b.city_id, b.id, u.id])).id;
      await c.query(`set local session_replication_role = replica`);
      await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until) values ($1::bigint, $2, $3, current_date - 130, now() - interval '132 days', now() - interval '133 days')`, [o, b.id, b.city_id]);
      await c.query(`set local session_replication_role = origin`);
      return { o, h: (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, resolved_at)
        values ('H-' || (900000 + floor(random() * 99999))::int, $1::bigint, $2, $3, $4::uuid, 'otro', 'resolved', now() - interval '120 days') returning id::text`, [o, b.id, b.city_id, u.id])).id }; };
    const e1 = await encargo(), e3 = await encargo(), E1 = await fa(e1.h, (id) => F.urlPrivada(id)), E2 = await fa(e1.h, (id) => F.urlPrivada(id)), E3 = await fa(e3.h, (id) => F.urlPrivada(id));
    for (const id of [P4, E1, E2, E3]) { G.delete(F.urlPrivada(id)); G.set(F.llaveDeUrl(F.urlPrivada(id)), JPG); }
    await foto({ id: randomUUID(), kind: 'help', owner: hAbierta, url: F.urlPrivada(E2), privada: true, sinC2: false });
    await c.query(`insert into disputes (stripe_dispute_id, operation_id, amount_cents, status, simulated) values ('dp_' || gen_random_uuid(), $1::bigint, 1000, 'under_review', true)`, [e3.o]);
    // F3b · La de la ayuda vieja con sus variantes (como las sube /api/ayuda/foto): la purga se las lleva con ella.
    G.set(enA(P1), JPG);
    ok(await F.guardarVariantesEn(enA(P1), JPG) === 'ok' && G.has(`privado/a/${P1}.w640.webp`), 'F3b: la foto privada de la ayuda tiene sus variantes al lado (privado/a/<id>.w<ancho>.webp)');
    listos = false;
    ok(await AY.purgarFotosAyuda() === 0 && (await q1(`select purged_at from media where id = $1::uuid`, [P1])).purged_at === null, 'purgarFotosAyuda sin almacén no hace nada (no marca borrado lo que sigue ahí)');
    listos = true;
    const nP = await AY.purgarFotosAyuda();
    const st = async (id) => (await q1(`select status || ':' || (purged_at is not null) || ':' || url as x from media where id = $1::uuid`, [id])).x;
    ok(nP >= 1 && await st(P1) === 'removed:true:privado/borrada' && !G.has(enA(P1)) && borradas.includes(enA(P1)), 'purgarFotosAyuda borra la foto privada de una ayuda cerrada hace más de 90 días (el archivo sale; la fila queda «borrada»)');
    ok(!!(await q1(`select 1 as x from audit_entries where action = 'ayuda.fotos.purga' and target_kind = 'media' and target_id = $1 and actor_kind = 'system'`, [P1])), 'y deja su renglón en la auditoría');
    ok(![320, 640, 900].some((w) => G.has(`privado/a/${P1}.w${w}.webp`)), 'F3b: purgarFotosAyuda se lleva también sus variantes');
    ok(await st(P2) === `visible:false:${enA(P2)}` && G.has(enA(P2)), 'purgarFotosAyuda no toca una ayuda cerrada hace poco');
    ok(await st(P3) === `visible:false:${enA(P3)}`, 'ni una ayuda que no está cerrada');
    const vive = async (id) => await st(id) === `visible:false:${F.urlPrivada(id)}` && G.has(F.llaveDeUrl(F.urlPrivada(id)));
    ok(await vive(P4), 'ni una foto con ruta de permiso de una ayuda que no es de un encargo (ahí no se promete ese plazo)');
    ok(await st(E1) === 'removed:true:privado/borrada' && !G.has(F.llaveDeUrl(F.urlPrivada(E1))), 'P-2b: la de un encargo que llegó mal sale en el plazo, con su archivo');
    ok(await vive(E2), 'P-2b: si otra cosa viva usa esa misma foto, no se toca');
    ok(await vive(E3), 'P-2b: con una disputa del banco abierta, se queda');
    await c.query(`update disputes set status = 'won', closed_at = now() where operation_id = $1::bigint`, [e3.o]); await AY.purgarFotosAyuda();
    ok(await st(E3) === 'removed:true:privado/borrada', 'P-2b: cerrada la disputa, sale en la vuelta siguiente');

    // ── 5. El tope por hora ──
    const R4 = { c4: { nuevaDias: 7, nuevaHora: 10 } };
    const nuevaU = await usuario('Nueva'), viejaU = await usuario('Vieja');
    await c.query(`update users set created_at = now() - interval '30 days' where id = $1::uuid`, [viejaU]);
    const subidas = (u, k, privada) => c.query(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private, rev_sin_c2) select 'user', $1::text, '/x/' || g, $1::uuid, 'visible', $3::boolean, $3::boolean from generate_series(1, $2::int) g`, [u, k, privada]);
    await subidas(nuevaU, 10, false);
    let t = await REV.topeSubidas(nuevaU, R4);
    ok(t.nueva && t.n === 10 && t.publicas === 10 && REV.topeQueFrena(t, false) === 'nueva', 'cuenta nueva con 10 públicas en la hora: la pública 11 → tope de cuenta nueva (429)');
    ok(REV.topeQueFrena(t, true) === null, 'cuenta nueva con el tope público agotado: una privada (de una operación) sigue subiendo');
    await subidas(nuevaU, 39, true);
    t = await REV.topeSubidas(nuevaU, R4);
    ok(t.n === 49 && t.publicas === 10 && REV.topeQueFrena(t, true) === null, 'las privadas no cuentan para el tope de cuenta nueva (49 en la hora, 10 públicas)');
    await subidas(nuevaU, 11, true);
    t = await REV.topeSubidas(nuevaU, R4);
    ok(t.n === 60 && REV.topeQueFrena(t, true) === 'general' && REV.topeQueFrena(t, false) === 'general', 'el tope general de 60 por hora frena también las privadas (cuenta todas)');
    await subidas(viejaU, 10, false);
    t = await REV.topeSubidas(viejaU, R4);
    ok(!t.nueva && REV.topeQueFrena(t, false) === null, 'una cuenta vieja con 10 públicas sigue subiendo');
    await c.query(`update media set created_at = now() - interval '2 hours' where uploaded_by = $1::uuid`, [nuevaU]);
    ok(REV.topeQueFrena(await REV.topeSubidas(nuevaU, R4), false) === null, 'las de hace más de una hora no cuentan');

    // ── 6. F3b (22 nov) · Las privadas de las OTRAS rutas (Mensajes privado/m/, ayuda privado/a/, entrega privado/e/, reclamo privado/r/) ──
    // Sus variantes al lado de su maestra (nunca bajo n/), lo que entrega la ruta con ?w= (llavesAEntregar: solo elige la llave; el permiso ya lo
    // decidió la ruta) y que cada purga o retención se lleve las variantes con la maestra (mensajes-purga, repartidor-barrido, retener).
    const FAM = { m: 'chat', a: 'user', e: 'delivery', r: 'claim' }, ANCH = [320, 640, 900];
    const priv = {};
    for (const [f, kind] of Object.entries(FAM)) {
      const id = randomUUID(), llave = `privado/${f}/${id}.jpg`;
      await foto({ id, kind, owner: 'pendiente', url: llave, privada: true, sinC2: false });
      G.set(llave, JPG);
      const r = await F.guardarVariantesEn(llave, JPG);
      const fila = await q1(`select array_to_string(var_widths, ',') as w, w as ancho, var_at is not null as at, bytes from media where id = $1::uuid`, [id]);
      ok(r === 'ok' && ANCH.every((w) => G.has(`privado/${f}/${id}.w${w}.webp`)) && ![...G.keys()].some((k) => k.startsWith('n/') && k.includes(id)) && fila.w === '320,640,900' && fila.ancho === 900 && fila.at && Number(fila.bytes) === JPG.length,
        `F3b: privado/${f}/: sus variantes (320, 640 y la de su ancho, 900) al lado de la maestra, ninguna bajo n/, anotadas en su fila`);
      priv[f] = { id, llave };
    }
    {
      const { llave } = priv.m, WEBP = 'image/avif,image/webp,*/*';
      const pide = (q, accept) => F.llavesAEntregar(new Request(`http://x/api/mensajes/foto/${priv.m.id}${q}`, { headers: { accept } }), llave, [320, 640, 900]).map((k) => k.clave).join(' ');
      ok(pide('?w=640', WEBP) === `privado/m/${priv.m.id}.w640.webp ${llave}`, 'F3b: llavesAEntregar con ?w=640 y WebP: la variante de 640 y, detrás, la maestra');
      ok(pide('?w=1600', WEBP) === `privado/m/${priv.m.id}.w900.webp ${llave}` && pide('?w=320', WEBP).startsWith(`privado/m/${priv.m.id}.w320.webp`), 'F3b: un ancho más grande que la foto da la más grande que hay; 320 da la de 320');
      ok(pide('?w=640', 'image/png,*/*') === llave && pide('', WEBP) === llave && pide('?w=700', WEBP) === llave && pide('?w=640&w=320', WEBP).startsWith(`privado/m/${priv.m.id}.w640`), 'F3b: sin WebP, sin ?w= o con un ancho que no es de los cuatro: solo la maestra');
      ok(F.llavesAEntregar(new Request('http://x/?w=640', { headers: { accept: WEBP } }), llave, null).length === 1 && F.llavesAEntregar(new Request('http://x/?w=640', { headers: { accept: WEBP } }), 'privado/borrada', [640]).length === 1, 'F3b: sin variantes anotadas o con una llave que no es de foto: solo la maestra');
    }
    // Una purga en medio: si la maestra ya no está cuando terminan de guardarse, las variantes recién guardadas también salen.
    {
      const id = randomUUID(), llave = `privado/m/${id}.jpg`;
      await foto({ id, kind: 'chat', owner: 'pendiente', url: llave, privada: true, sinC2: false });
      ok(await F.guardarVariantesEn(llave, JPG) === 'sin_maestra' && !ANCH.some((w) => G.has(`privado/m/${id}.w${w}.webp`)), 'F3b: si la maestra ya no está (purgada mientras tanto), no queda ninguna variante');
    }
    // Mensajes: la foto subida y nunca mandada (24 h): sale del almacén con sus variantes.
    const MP = cargar('apps/web/lib/mensajes-purga.ts', { './foto-libre': { conFotoLibre: async (_id, f) => { await f(); return true; }, fotoSeQueda: async () => false }, './db': base, './medios': medios, './fotos-privadas': F });
    await c.query(`update media set created_at = now() - interval '25 hours' where id = $1::uuid`, [priv.m.id]);
    await MP.purgarFotosSinEnviar();
    ok((await q1(`select purged_at is not null as p from media where id = $1::uuid`, [priv.m.id])).p && !G.has(priv.m.llave) && !ANCH.some((w) => G.has(`privado/m/${priv.m.id}.w${w}.webp`)), 'F3b: Mensajes: la purga de la foto sin mandar se lleva la maestra y sus variantes');
    // Entrega: a los entrega_foto_dias (sin disputa abierta) sale con sus variantes.
    const RB = cargar('apps/web/lib/repartidor-barrido.ts', { './foto-libre': { conFotoLibre: async (_id, f) => { await f(); return true; }, fotoSeQueda: async () => false }, './config': { cfgSql: (k) => `cfg_int('${k}')` }, './db': base, './medios': medios, './fotos-privadas': F });
    const opE = await q1(`select o.id::text from operations o where not exists (select 1 from disputes d where d.operation_id = o.id) order by o.id limit 1`);
    await c.query(`update media set owner_id = $2, created_at = now() - interval '400 days' where id = $1::uuid`, [priv.e.id, opE.id]);
    await RB.purgarFotosEntrega();
    ok((await q1(`select purged_at is not null as p from media where id = $1::uuid`, [priv.e.id])).p && !G.has(priv.e.llave) && !ANCH.some((w) => G.has(`privado/e/${priv.e.id}.w${w}.webp`)), 'F3b: entrega: la retención de la foto de la entrega se lleva la maestra y sus variantes');
    // Reclamo: a los retener_doc_reclamo_dias de decidido, el documento sale con sus variantes.
    const RT = cargar('apps/web/lib/datos/retener.ts', { '../foto-libre': { conFotoLibre: async (_id, f) => { await f(); return true; } }, '../db': base, '../medios': medios, '../fotos-privadas': F });
    const bz = await q1(`select id, city_id from businesses order by id limit 1`);
    await c.query(`insert into claims (business_id, user_id, role, method, doc_kind, doc_media, status, decided_at, city_id) values ($1, $2::uuid, 'dueno', 'document', 'licencia', $3::uuid, 'rejected', now() - interval '400 days', $4)`, [bz.id, subio, priv.r.id, bz.city_id]);
    await RT.retenerDocReclamo();
    ok((await q1(`select url from media where id = $1::uuid`, [priv.r.id])).url === 'privado/borrada' && !G.has(priv.r.llave) && !ANCH.some((w) => G.has(`privado/r/${priv.r.id}.w${w}.webp`)), 'F3b: reclamo: la retención del documento se lleva la maestra y sus variantes');
    // La purga de una cuenta (lib/datos/purgar.ts) saca cada foto por clavesVariantes: conoce las variantes de las cuatro familias.
    ok(['m', 'a', 'e', 'r'].every((f) => { const id = randomUUID(), k = V.clavesVariantes(`privado/${f}/${id}.jpg`, 900, [320, 640, 900]); return ANCH.every((w) => k.includes(`privado/${f}/${id}.w${w}.webp`)) && k.every((x) => x.startsWith(`privado/${f}/${id}.w`)); }),
      'F3b: clavesVariantes (la purga de una cuenta) lista las variantes de Mensajes, ayuda, entrega y reclamo, al lado de su maestra');
    { // 23 nov · La carrera de la purga de una cuenta con el barrido: la fila no sabe el ancho de la maestra (w nulo) y el barrido ya guardó sus
      // variantes (y ya miró que la maestra sigue) pero todavía no anotó var_widths. La de 900 (el ancho de la maestra, anchosDe) no estaba entre las
      // que la purga conocía y quedaba huérfana: ahora fotosFuera lee el ancho de la maestra antes de borrarla (guardián almacenPrivadoSinQuinientos).
      const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': base, './mapa': {}, '../mensajes-vecinos': {}, '../medios': medios, '../fotos-variantes': V, '../fotos-privadas': F });
      const quien = await usuario('Purga'), id = randomUUID(), llave = `privado/m/${id}.jpg`, anchos = V.anchosDe(900);
      await foto({ id, kind: 'chat', owner: 'pendiente', url: llave, privada: true, sinC2: false, subio: quien });
      G.set(llave, JPG);
      for (const w of anchos) G.set(`privado/m/${id}.w${w}.webp`, Buffer.from('variante'));
      const w0 = (await q1(`select w from media where id = $1::uuid`, [id])).w, n = await PG.fotosFuera(await PG.fotosDe(base.db(), quien, null)), quedan = anchos.filter((w) => G.has(`privado/m/${id}.w${w}.webp`));
      ok(w0 === null && anchos.includes(900) && n === 1 && !G.has(llave) && !quedan.length,
        `la purga de una cuenta con el ancho nulo no deja huérfana la variante que el barrido estaba guardando (anchos ${anchos.join(', ')}; quedan: ${quedan.join(', ') || 'ninguna'})`);
    }
    await F.borrarConVariantes(priv.a.llave, 900, [320, 640, 900]);
    ok(!G.has(priv.a.llave) && !ANCH.some((w) => G.has(`privado/a/${priv.a.id}.w${w}.webp`)) && borradas.indexOf(priv.a.llave) < borradas.indexOf(`privado/a/${priv.a.id}.w320.webp`), 'F3b: borrarConVariantes saca la maestra primero y después sus variantes');

    // ── 7. barrerVariantesDeRuta (22 nov): las privadas de las otras rutas de antes ──
    {
      const viejas = {}, nueva = async (nom, f, kind, x = {}) => {
        const id = randomUUID(), llave = `privado/${f}/${id}.jpg`;
        await foto({ id, kind, owner: 'pendiente', url: x.url ?? llave, privada: true, sinC2: false, status: x.status, at: x.at ?? '2000-01-01' });
        if (x.purgada) await c.query(`update media set purged_at = now() where id = $1::uuid`, [id]);
        if (x.maestra !== false) G.set(llave, JPG);
        viejas[nom] = { id, llave };
      };
      await nueva('rota', 'e', 'delivery', { at: '1999-12-31' });        // la más vieja: el almacén no contesta (va primero en la tanda)
      await nueva('m', 'm', 'chat', { status: 'review' });               // Mensajes en revisión: es la misma foto, también
      await nueva('a', 'a', 'user');
      await nueva('r', 'r', 'claim');
      await nueva('sin', 'e', 'delivery', { maestra: false });           // sin maestra en el almacén → '{}'
      await nueva('purgada', 'r', 'claim', { status: 'removed', purgada: true });
      await nueva('quitada', 'a', 'user', { status: 'removed' });
      await nueva('enMedio', 'a', 'user');                               // se purga mientras se generan sus variantes
      ROTAS.add(viejas.rota.llave);
      AL_GUARDAR.set(`privado/a/${viejas.enMedio.id}.w320.webp`, () => c.query(`update media set purged_at = now(), status = 'removed' where id = $1::uuid`, [viejas.enMedio.id]));
      const varDe = (v) => [...G.keys()].filter((k) => k.startsWith(v.llave.replace(/\.jpg$/, '.w')));
      const fila = async (v) => q1(`select array_to_string(var_widths, ',') as w, var_at is not null as at from media where id = $1::uuid`, [v.id]);
      let err = '';
      try { await F.barrerVariantesDeRuta(); } catch (e) { err = String(e.message); }
      ok(err.startsWith('fotosVariantesRuta: 1 de ') && err.includes(viejas.rota.id), `una que falla en el almacén no detiene a las demás y la tarea sale fallida diciendo cuál (${err.slice(0, 90)})`);
      const fm = await fila(viejas.m), fa = await fila(viejas.a), fr = await fila(viejas.r);
      ok(fm.w === '320,640,900' && fa.w === '320,640,900' && fr.w === '320,640,900' && ['m', 'a', 'r'].every((k) => varDe(viejas[k]).length === 3),
        'barrerVariantesDeRuta: Mensajes (en revisión), ayuda y reclamo de antes reciben sus variantes al lado de su maestra, anotadas en su fila');
      const fs0 = await fila(viejas.sin), frota = await fila(viejas.rota);
      ok(fs0.at && fs0.w === '' && !frota.at && varDe(viejas.rota).length === 0, "sin maestra queda con '{}' (no se reintenta cada minuto); la que falló queda pendiente para la próxima vuelta");
      const fp = await fila(viejas.purgada), fq = await fila(viejas.quitada);
      ok(!fp.at && !fq.at && varDe(viejas.purgada).length === 0 && varDe(viejas.quitada).length === 0, 'una purgada o una quitada nunca reciben variantes');
      ok(varDe(viejas.enMedio).length === 0, 'una que se purga mientras se generan sus variantes no se queda con ninguna');
      const antes = G.size; ROTAS.clear(); err = '';
      try { await F.barrerVariantesDeRuta(); } catch (e) { err = String(e.message); }
      ok(!err && G.size === antes + 3 && (await fila(viejas.rota)).w === '320,640,900' && varDe(viejas.m).length === 3, 'otra vuelta solo hace la que había fallado (idempotente)');
      await c.query('set local enable_seqscan = off');
      const plan = (await c.query(`explain select id::text, url, w from media where private and var_at is null and status in ('visible', 'review') and purged_at is null and url ~ '^privado/[amer]/'
        and created_at < now() - interval '2 minutes' and not (id = any($1::uuid[])) order by created_at limit 20`, [[]])).rows.map((r) => r['QUERY PLAN']).join(' ');
      await c.query('set local enable_seqscan = on');
      ok(/media_privadas_ruta_sin_variantes_idx/.test(plan), 'la tanda la sirve el índice parcial de 0210 (el mismo predicado)');
    }
    // 8 · 22 nov · entregarPrivado (lib/entrega-privada.ts, lo que hay detrás de las cinco rutas de fotos privadas): un archivo que falta en el almacén con la
    // fila viva contesta lo que diga la ruta (siFalta: su 404), nunca 500; el renglón de «vio la foto» (alEntregar) sale SOLO con el objeto abierto.
    {
      const cancelados = [];
      const EP = cargar('apps/web/lib/entrega-privada.ts', { './medios': { abrirObjeto: async (k, inm) => {
        if (!G.has(k)) return null;
        if (inm === 'W/"e"') return { estado: 304, etag: 'W/"e"' };
        return { estado: 200, cuerpo: new ReadableStream({ start(ct) { ct.enqueue(G.get(k)); ct.close(); }, cancel() { cancelados.push(k); } }), etag: '"e"', largo: G.get(k).length };
      } } });
      const req = (inm) => ({ headers: { get: (h) => (h.toLowerCase() === 'if-none-match' ? inm ?? null : null) } });
      const cab = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
      const id8 = randomUUID(), m8 = `privado/m/${id8}.jpg`, v8 = `privado/m/${id8}.w320.webp`;
      const no404 = () => new Response(null, { status: 404 });
      let vistas = 0; const ver = async () => { vistas++; };
      G.set(m8, JPG);
      const llaves = [{ clave: v8, tipo: 'image/webp' }, { clave: m8, tipo: 'image/jpeg' }];
      let r = await EP.entregarPrivado(req(), llaves, cab, no404, ver);
      ok(r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && vistas === 1, 'entregarPrivado: la variante falta y la maestra está → la maestra, y el renglón de «vio la foto» sale una vez');
      G.set(v8, JPG); vistas = 0;
      r = await EP.entregarPrivado(req(), llaves, cab, no404, ver);
      ok(r.status === 200 && r.headers.get('content-type') === 'image/webp' && vistas === 1, 'entregarPrivado: con la variante, la variante, y el renglón una vez');
      r = await EP.entregarPrivado(req('W/"e"'), llaves, cab, no404, ver);
      ok(r.status === 304 && vistas === 2, 'entregarPrivado: un 304 también pasa por el permiso y deja su renglón (como antes)');
      G.delete(m8); G.delete(v8); vistas = 0;
      r = await EP.entregarPrivado(req(), llaves, cab, no404, ver);
      ok(r.status === 404 && vistas === 0, 'entregarPrivado: ni la variante ni la maestra están (la fila vive): contesta el 404 de la ruta, SIN el renglón de «vio la foto»');
      let lanzo = '';
      try { await EP.entregarPrivado(req(), llaves, cab, undefined, ver); } catch (e) { lanzo = String(e.message); }
      ok(/almacenamiento 404/.test(lanzo) && vistas === 0, 'entregarPrivado: sin siFalta sigue lanzando (ninguna ruta de fotos privadas lo usa así: guardián fotosPrivadasConPermiso)');
      G.set(m8, JPG); let lanzo2 = '';
      try { await EP.entregarPrivado(req(), llaves, cab, no404, async () => { throw new Error('auditoría caída'); }); } catch (e) { lanzo2 = String(e.message); }
      ok(lanzo2 === 'auditoría caída' && cancelados.includes(m8), 'entregarPrivado: si el renglón no se puede dejar, la foto NO sale (se lanza) y el cuerpo ya abierto se suelta');
      G.delete(m8);
    }
  } catch (e) { console.error(e); malas++; } finally {
    await c.query('rollback').catch(() => undefined);
    await c.end();
  }
  console.log(`\n${malas ? 'FALLA' : 'OK'} (${n} comprobaciones${malas ? `, ${malas} mal` : ''})`);
  process.exit(malas ? 1 : 0);
})();
