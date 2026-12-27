// 9b (30 nov, LAUNCH «Consultas que ninguna prueba ejecuta», panel del negocio) · app/panel/acciones.ts (Tu página), acciones-servicios.ts (Servicios y reglas de
// citas) y acciones-equipo.ts (Equipo): las consultas que ninguna prueba ejecutaba (la medida de pruebas/lib/consultas-medir.cjs), por el camino REAL de cada
// acción (pruebas/lib/panel-acciones.cjs: entrar() → mismoOrigen() → accesoPanel() → yo() sobre una sesión real y los permisos de business_members; sin
// servidor), y su EFECTO en la base:
//   1. Tu página: fotos (agregar, quitar: la cuenta de fotos del negocio), logo (quitar), feriados (cierro / abro), días especiales (el tope y una sola
//      temporada), sello de verificación (volver a revisión lo que To'Latino pidió; cancelar la solicitud) y licencias (quitar: al menos una queda).
//   2. Servicios: la entrada de «Esta noche» sigue al cover, quitar y ordenar servicios, cómo trabaja el negocio (sillas rentadas) y las citas encendidas/apagadas.
//   3. Equipo: reenviar una invitación, no aceptar a quien pide unirse, mostrar/ocultar a alguien en la página y guardar el perfil propio con foto (nueva o la de ahora).
//   4. Permisos: sin sesión, de otro sitio, o sin esa parte del panel, nada cambia.
// Precondiciones propias (corre dos veces seguidas): su dueña, sus negocios y su equipo nuevos en cada corrida.
// Uso: node pruebas/e2e/sqlpanel9b-panel.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS)
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` (salió ${JSON.stringify(a)}, debía ser ${JSON.stringify(b)})`}`);
const noOk = (r, m) => ok(r && r.ok === false && r.mensaje && r.mensaje.es && r.mensaje.en, m);

(async () => {
  const P = panelAcciones(), A = P.acciones, S = P.servicios, E = P.equipo, q1 = P.q1, db = P.db;
  const n1 = async (s, v = []) => Number((await q1(s, v)).n);
  const filas = async (s, v = []) => (await db.query(s, v)).rows;
  const dia = async (b, mas) => (await q1(`select ((now() at time zone ci.timezone)::date + $2::int)::text as d from businesses x join cities ci on ci.id = x.city_id where x.id = $1`, [b, mas])).d;
  let BS = null; const saludes = [];
  try {
    const dueno = await P.persona('Duena'), otra = await P.persona('Otra');
    const N = await P.negocio('NEG-BELL', dueno), B = N.id;
    await P.sesion(dueno);
    const media = async (owner_kind, owner_id, url) => (await q1(`insert into media (owner_kind, owner_id, url, status) values ($1, $2, $3, 'visible') returning id::text`, [owner_kind, owner_id, url])).id;
    const fotos = async () => n1(`select count(*)::int as n from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [B]);
    await q1(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing returning 1`, [B]);

    // ── 1 · Tu página ──
    console.log('1 · Tu página: fotos y logo');
    const f1 = await media('user', dueno, `/medios/n/sql9b-a-${B}.jpg`), f2 = await media('user', dueno, `/medios/n/sql9b-b-${B}.jpg`);
    ok((await A.fotosAgregar(B, [f1, f2])).ok, 'agregar dos fotos a la galería');
    igual(await fotos(), 2, 'la galería tiene 2 fotos');
    igual((await q1(`select photo_count from business_stats_cache where business_id = $1`, [B])).photo_count, 2, 'la cuenta de fotos del negocio (la que ven los demás) dice 2');
    ok((await A.fotoQuitar(B, f2)).ok, 'quitar una foto');
    igual(await q1(`select status, removed_reason from media where id = $1::uuid`, [f2]), { status: 'removed', removed_reason: 'owner' }, 'la foto queda «removed» por el dueño (nada se borra)');
    igual((await q1(`select photo_count from business_stats_cache where business_id = $1`, [B])).photo_count, 1, 'la cuenta de fotos baja a 1');
    noOk(await A.fotoQuitar(B, f1), 'quitar la última foto: la página necesita al menos una');
    noOk(await A.fotoQuitar(B, f2), 'quitar una que ya se quitó');
    igual(await fotos(), 1, 'la galería sigue con 1');
    const lg = await media('user', dueno, `/medios/n/sql9b-logo-${B}.jpg`);
    ok((await A.logoPoner(B, lg)).ok, 'poner el logo');
    igual((await q1(`select logo_url from businesses where id = $1`, [B])).logo_url, `/medios/n/sql9b-logo-${B}.jpg`, 'el negocio muestra ese logo');
    ok((await A.logoPoner(B, null)).ok, 'quitar el logo');
    igual((await q1(`select logo_url from businesses where id = $1`, [B])).logo_url, null, 'el negocio ya no tiene logo');
    igual((await q1(`select status from media where id = $1::uuid`, [lg])).status, 'removed', 'la foto del logo queda quitada, no borrada');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'panel.logo_quitar'`, [B]) === 1, 'la auditoría anota «logo_quitar»');

    console.log('   · Feriados y días especiales');
    const fer = await q1(`select key, day::text as d from holiday_catalog order by day limit 1`);
    ok((await A.feriadoMarcar(B, fer.key, fer.d, true)).ok, `cerrar por el feriado «${fer.key}»`);
    igual(await n1(`select count(*)::int as n from special_hours where business_id = $1 and holiday_key = $2 and date_from = $3::date and status = 'active' and closed`, [B, fer.key, fer.d]), 1, 'queda un día cerrado activo');
    ok((await A.feriadoMarcar(B, fer.key, fer.d, true)).ok, 'cerrar el mismo feriado otra vez no lo duplica');
    igual(await n1(`select count(*)::int as n from special_hours where business_id = $1 and holiday_key = $2 and status = 'active'`, [B, fer.key]), 1, 'sigue uno solo');
    ok((await A.feriadoMarcar(B, fer.key, fer.d, false)).ok, 'volver a abrir ese día');
    igual(await q1(`select status from special_hours where business_id = $1 and holiday_key = $2`, [B, fer.key]), { status: 'removed' }, 'el día queda «removed» (nada se borra)');
    noOk(await A.feriadoMarcar(B, 'no_existe', fer.d, true), 'un feriado que no está en el calendario');
    const d1 = await dia(B, 3), d2 = await dia(B, 5);
    ok((await A.especialAgregar(B, { kind: 'vacation', desde: d1, hasta: d2, cerrado: true })).ok, 'agregar vacaciones');
    igual(await q1(`select closed, date_from::text as d, date_to::text as h, status from special_hours where business_id = $1 and kind = 'vacation'`, [B]), { closed: true, d: d1, h: d2, status: 'active' }, 'las vacaciones quedan cerradas, con sus fechas, activas');
    const t1 = await dia(B, 30), t2 = await dia(B, 90);
    ok((await A.especialAgregar(B, { kind: 'season', desde: t1, hasta: t2, cerrado: false })).ok, 'poner una temporada');
    igual(await q1(`select closed, date_from::text as d, date_to::text as h from special_hours where business_id = $1 and kind = 'season' and status = 'active'`, [B]), { closed: false, d: t1, h: t2 }, 'la temporada es el rango en que SÍ abre');
    noOk(await A.especialAgregar(B, { kind: 'season', desde: await dia(B, 100), hasta: await dia(B, 120), cerrado: false }), 'una segunda temporada se rechaza («ya tienes una»)');
    igual(await n1(`select count(*)::int as n from special_hours where business_id = $1 and kind = 'season' and status = 'active'`, [B]), 1, 'solo hay una temporada');
    noOk(await A.especialAgregar(B, { kind: 'vacation', desde: await dia(B, -10), hasta: await dia(B, -8), cerrado: true }), 'unas vacaciones que ya pasaron');
    noOk(await A.especialAgregar(B, { kind: 'own', desde: d1, hasta: d1, cerrado: false, a: '09:00', b: '09:00' }), 'un día propio con la misma hora de abrir y cerrar');
    ok((await A.especialAgregar(B, { kind: 'own', desde: d1, hasta: d1, cerrado: false, a: '09:00', b: '15:00', nombre: 'Corto' })).ok, 'un día propio con otras horas');
    const sp = await q1(`select id::text as id, ranges from special_hours where business_id = $1 and kind = 'own' and status = 'active'`, [B]);
    igual(sp.ranges, [['09:00', '15:00']], 'guarda las horas 09:00–15:00');
    ok((await A.especialQuitar(B, sp.id)).ok, 'quitar ese día');
    noOk(await A.especialQuitar(B, sp.id), 'quitarlo otra vez');
    // El tope: 50 días especiales por delante. Se llenan por SQL y la acción 51 se rechaza.
    await db.query(`insert into special_hours (business_id, kind, date_from, date_to, closed) select $1, 'own', ($2::date + g), ($2::date + g), true from generate_series(200, 260) g`, [B, await dia(B, 0)]);
    noOk(await A.especialAgregar(B, { kind: 'vacation', desde: await dia(B, 6), hasta: await dia(B, 7), cerrado: true }), 'con 50 días por delante ya no entran más');

    console.log('   · Sello de verificación');
    const sello = async () => filas(`select id::text, status from verification_requests where business_id = $1 order by verification_requests.id`, [B]);
    ok((await A.selloPedir(B)).ok, 'pedir el sello');
    let v = await sello();
    igual(v.map((x) => x.status), ['review'], 'queda una solicitud en revisión');
    igual(await n1(`select count(*)::int as n from queue_items where queue = 'sello' and subject_id = $1 and status = 'open'`, [v[0].id]), 1, 'y un caso abierto en la cola «sello» del Super Admin');
    noOk(await A.selloPedir(B), 'pedirlo otra vez estando en revisión');
    // To'Latino pide un dato (la cola lo deja en «info») y el negocio responde con «Ya lo mandé».
    await db.query(`update verification_requests set status = 'info' where id = $1::bigint`, [v[0].id]);
    await db.query(`update queue_items set status = 'decided', decision = 'info', decided_at = now() where queue = 'sello' and subject_id = $1`, [v[0].id]);
    ok((await A.selloPedir(B)).ok, '«Ya lo mandé»: vuelve a revisión');
    v = await sello();
    igual(v.map((x) => x.status), ['review'], 'es la MISMA solicitud, otra vez en revisión (no se crea otra)');
    igual(await n1(`select count(*)::int as n from queue_items where queue = 'sello' and subject_id = $1`, [v[0].id]), 2, 'y su caso vuelve a la cola (uno nuevo abierto)');
    ok((await A.selloCancelar(B)).ok, 'cancelar la solicitud');
    igual((await sello()).map((x) => x.status), ['canceled'], 'la solicitud queda cancelada');
    igual(await n1(`select count(*)::int as n from queue_items where queue = 'sello' and subject_id = $1 and status = 'open'`, [v[0].id]), 0, 'su caso sale de la cola (decidido: «canceled»)');
    igual((await q1(`select decision from queue_items where queue = 'sello' and subject_id = $1 and decided_at is not null order by id desc limit 1`, [v[0].id])).decision, 'canceled', 'con la decisión «canceled»');

    console.log('   · Licencias');
    const S9 = await P.negocio('NEG-SALUD', dueno); BS = S9.id; saludes.push(BS);
    noOk(await A.licenciaAgregar(BS, 'md'), 'la de médico es de la persona: a nombre del consultorio no entra (1073)');
    ok((await A.licenciaAgregar(BS, 'rph')).ok && (await A.licenciaAgregar(BS, 'pa_doh_laboratorio')).ok, 'agregar dos licencias del negocio del catálogo (farmacia y laboratorio)');
    const lic = await filas(`select id::text, kind, status from licenses where business_id = $1 order by licenses.id`, [BS]);
    igual(lic.map((x) => `${x.kind}/${x.status}`), ['rph/review', 'pa_doh_laboratorio/review'], 'quedan en revisión');
    ok((await A.licenciaQuitar(BS, lic[0].id)).ok, 'quitar una (queda otra)');
    igual((await q1(`select status from licenses where id = $1::bigint`, [lic[0].id])).status, 'withdrawn', 'queda «withdrawn» (nada se borra)');
    igual(await n1(`select count(*)::int as n from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [lic[0].id]), 0, 'su caso en la cola «lic» ya no está abierto');
    igual((await q1(`select decision from queue_items where queue = 'lic' and subject_id = $1`, [lic[0].id])).decision, 'withdrawn', 'decidido como «withdrawn»');
    noOk(await A.licenciaQuitar(BS, lic[1].id), 'quitar la última: la página necesita al menos una');
    igual((await q1(`select status from licenses where id = $1::bigint`, [lic[1].id])).status, 'review', 'la última sigue ahí');
    noOk(await A.licenciaQuitar(BS, lic[0].id), 'quitar la que ya se quitó');
    noOk(await A.licenciaQuitar(BS, '999999999'), 'quitar una que no existe');

    // ── 2 · Servicios ──
    console.log('2 · Servicios y reglas de citas');
    const svc = (o) => ({ name: 'Corte', en: 'Haircut', desc: '', descEn: '', sec: '', newSec: 'Cabello', price: 25, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], ...o });
    const s1 = await S.servicioGuardar(B, 'new', svc({})), s2 = await S.servicioGuardar(B, 'new', svc({ name: 'Barba', en: 'Beard', newSec: '', sec: '' }));
    ok(s1.ok && s1.id, 'crear un servicio con su categoría nueva');
    const sv1 = await q1(`select name->>'es' as n, price_cents, duration_min, sell, module from items where id = $1::bigint`, [s1.id]);
    igual(sv1, { n: 'Corte', price_cents: 2500, duration_min: 30, sell: true, module: 'svc' }, 'guarda nombre, precio ($25), duración (30 min) y que se ofrece');
    const secId = (await q1(`select section_id::text as s from items where id = $1::bigint`, [s1.id])).s;
    const s2b = await S.servicioGuardar(B, 'new', svc({ name: 'Barba', en: 'Beard', sec: secId, newSec: '' }));
    const s3 = await S.servicioGuardar(B, 'new', svc({ name: 'Tinte', en: 'Color', sec: secId, newSec: '', price: 60 }));
    noOk(s2, 'sin categoría (ni elegida ni nueva) se rechaza');
    ok(s2b.ok && s3.ok, 'otros dos servicios en la misma categoría');
    const orden = async () => (await filas(`select id::text from items where business_id = $1 and module = 'svc' and removed_at is null order by sort, items.id`, [B])).map((x) => x.id);
    igual(await orden(), [s1.id, s2b.id, s3.id], 'orden: Corte, Barba, Tinte');
    ok((await S.servicioMover(B, s3.id, -1)).ok, 'ordenar: «Tinte» sube');
    igual(await orden(), [s1.id, s3.id, s2b.id], 'ahora: Corte, Tinte, Barba');
    ok((await S.servicioMover(B, s1.id, -1)).ok, 'el primero no sube más (sin error)');
    igual(await orden(), [s1.id, s3.id, s2b.id], 'no cambió');
    noOk(await S.servicioMover(B, '999999999', 1), 'ordenar uno que no existe');
    ok((await S.servicioQuitar(B, s2b.id)).ok, 'quitar «Barba»');
    ok((await q1(`select removed_at from items where id = $1::bigint`, [s2b.id])).removed_at !== null, 'queda con removed_at (nada se borra)');
    igual(await orden(), [s1.id, s3.id], 'ya no sale en la lista');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'servicio.quitar'`, [B]) === 1, 'la auditoría anota «servicio.quitar»');
    ok((await S.servicioQuitar(B, s2b.id)).ok && await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'servicio.quitar'`, [B]) === 1, 'quitar el ya quitado no repite la línea de auditoría');
    // Cómo trabaja el negocio
    const equipoB = await P.persona('Silla');
    const mSilla = await P.equipoCon(B, equipoB, ['page'], 'Silla uno');
    ok((await S.modeloGuardar(B, 'chair', 450, null)).ok, 'elegir «rentan silla» a $450');
    igual(await q1(`select svc_model, svc_rent_cents from businesses where id = $1`, [B]), { svc_model: 'chair', svc_rent_cents: 45000 }, 'el negocio guarda el modelo y la renta');
    igual((await filas(`select chair_seat from business_members where business_id = $1 and status = 'active' order by chair_seat`, [B])).map((x) => x.chair_seat), [1, 2], 'cada persona activa recibe su número de silla (1 y 2)');
    ok((await S.modeloGuardar(B, 'chair', 450, null)).ok && (await filas(`select chair_seat from business_members where business_id = $1 order by chair_seat`, [B])).map((x) => x.chair_seat).join() === '1,2', 'repetirlo no cambia los números');
    noOk(await S.modeloGuardar(B, 'otro', null, null), 'un modelo que no existe');
    ok((await S.modeloGuardar(B, 'comm', null, 55)).ok, 'cambiar a «a comisión» 55 %');
    igual(await q1(`select svc_model, svc_rent_cents, svc_comm_pct from businesses where id = $1`, [B]), { svc_model: 'comm', svc_rent_cents: null, svc_comm_pct: 55 }, 'sin renta y con su comisión');
    // Las citas
    ok((await S.citasModulo(B, true)).ok, 'encender las citas');
    ok((await q1(`select 'citas' = any(modules_on) as c from businesses where id = $1`, [B])).c === true, 'el módulo «citas» queda encendido');
    await S.citasModulo(B, true);
    igual((await q1(`select count(*) filter (where m = 'citas')::int as n from businesses, unnest(modules_on) m where id = $1`, [B])).n, 1, 'encenderlas dos veces no lo repite');
    ok((await S.citasModulo(B, false)).ok, 'apagar las citas');
    ok((await q1(`select 'citas' = any(modules_on) as c from businesses where id = $1`, [B])).c === false, 'el módulo «citas» queda apagado');
    // Noche especial: la entrada sigue al cover de «Esta noche»
    const NO = await P.negocio('NEG-NOCHE', dueno), BN = NO.id;
    await db.query(`insert into noche_settings (business_id, city_id, cover_cents) values ($1, 'hzl', 1500)`, [BN]);
    const nc = await S.servicioGuardar(BN, 'new', svc({ name: 'Entrada', en: 'Cover', k: 'cover', a: {}, price: 99, newSec: 'Entradas' }));
    ok(nc.ok && nc.id, 'noche: crear la «entrada» (cover)');
    igual((await q1(`select price_cents, svc_kind from items where id = $1::bigint`, [nc.id])).price_cents, 1500, 'su precio es el cover de «Esta noche» ($15), no el $99 que se mandó');
    await db.query(`update noche_settings set cover_cents = 2000 where business_id = $1`, [BN]);
    const nc2 = await S.servicioGuardar(BN, nc.id, svc({ name: 'Entrada', en: 'Cover', k: 'cover', a: {}, price: 5, sec: (await q1(`select section_id::text as s from items where id = $1::bigint`, [nc.id])).s, newSec: '' }));
    ok(nc2.ok && (await q1(`select price_cents from items where id = $1::bigint`, [nc.id])).price_cents === 2000, 'al guardarla otra vez sigue al cover nuevo ($20)');

    // ── 3 · Equipo ──
    console.log('3 · Equipo');
    const invitar = async (nombre) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); const r = await E.equipoInvitar(B, { kind: 'staff', name: nombre, phone: tel.replace('+1', ''), role: 'Barbera' }); const m = await q1(`select id::text, invite_code, invite_sends from business_members where business_id = $1 and display_name = $2`, [B, nombre]); return { r, ...m }; };
    const i1 = await invitar('Invitada uno');
    ok(i1.r.ok && i1.id && i1.invite_sends === 1, 'invitar a alguien (queda «invited», 1 envío)');
    const r2 = await E.equipoReenviar(B, i1.id);
    ok(r2.ok, 'reenviar la invitación');
    const i1b = await q1(`select invite_code, invite_sends, invite_expires_at > now() + interval '6 days' as vence from business_members where id = $1::uuid`, [i1.id]);
    ok(i1b.invite_sends === 2 && i1b.invite_code !== i1.invite_code && i1b.vence === true, 'un código nuevo, 2 envíos y otros 7 días de vigencia');
    ok(await n1(`select count(*)::int as n from phone_messages where tpl = 'equipo_invitado' and created_at > now() - interval '5 minutes'`) >= 1 || await n1(`select count(*)::int as n from notifications where tpl = 'equipo_invitado' and created_at > now() - interval '5 minutes'`) >= 1, 'el SMS de la invitación salió por el único camino de los avisos (queda su mensaje en la base)');
    for (let i = 0; i < 3; i++) await E.equipoReenviar(B, i1.id);
    noOk(await E.equipoReenviar(B, i1.id), 'al quinto envío ya no se reenvía más');
    igual((await q1(`select invite_sends from business_members where id = $1::uuid`, [i1.id])).invite_sends, 5, 'se quedó en 5');
    noOk(await E.equipoReenviar(B, '00000000-0000-0000-0000-000000000000'), 'reenviar a quien no existe');
    // Alguien pide unirse (status requested): el dueño no lo acepta
    const pide = await P.persona('Pide unirse');
    const mPide = (await q1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'Pide unirse', 'requested') returning id::text`, [B, pide])).id;
    ok((await E.equipoResponder(B, mPide, false)).ok, 'no aceptar a quien pide unirse');
    igual(await q1(`select status, removed_reason from business_members where id = $1::uuid`, [mPide]), { status: 'removed', removed_reason: 'declined' }, 'queda «removed» con el motivo «declined»');
    igual(await n1(`select count(*)::int as n from notifications where user_id = $1 and tpl = 'equipo_unirse_no'`, [pide]), 1, 'la persona se entera de que no la aceptaron (su aviso queda en la base)');
    noOk(await E.equipoResponder(B, mPide, false), 'responder otra vez a la misma solicitud');
    // Mostrar / ocultar en la página
    ok((await E.equipoMostrar(B, mSilla, false)).ok, 'ocultar a alguien en la página');
    igual((await q1(`select show_on_page from business_members where id = $1::uuid`, [mSilla])).show_on_page, false, 'ya no sale en la página');
    ok((await E.equipoMostrar(B, mSilla, true)).ok && (await q1(`select show_on_page from business_members where id = $1::uuid`, [mSilla])).show_on_page === true, 'mostrarla de nuevo');
    noOk(await E.equipoMostrar(B, N.miembro, false), 'el perfil del dueño no se oculta por aquí');
    noOk(await E.equipoMostrar(B, i1.id, false), 'a alguien que solo está invitado tampoco');
    // El perfil propio del dueño, con foto
    const ph = await media('user', dueno, `/medios/n/sql9b-yo-${B}.jpg`), ph2 = await media('user', dueno, `/medios/n/sql9b-yo2-${B}.jpg`);
    const perfil = (o) => ({ role: ['Dueña', 'Owner'], y: 2015, sp: [['Corte', 'Cut']], same: true, wk: null, bio: ['Hola', 'Hi'], langs: ['es', 'en'], ...o });
    ok((await E.equipoGuardar(B, N.miembro, perfil({ photo: ph }))).ok, 'guardar el perfil propio con una foto nueva');
    igual(await q1(`select photo_url, bio->>'es' as bio, languages from business_members where id = $1::uuid`, [N.miembro]), { photo_url: `/medios/n/sql9b-yo-${B}.jpg`, bio: 'Hola', languages: ['es', 'en'] }, 'su perfil tiene la foto, la bio y los idiomas');
    ok((await E.equipoGuardar(B, N.miembro, perfil({ photo: ph2 }))).ok, 'cambiarla por otra foto');
    igual((await q1(`select photo_url from business_members where id = $1::uuid`, [N.miembro])).photo_url, `/medios/n/sql9b-yo2-${B}.jpg`, 'el perfil tiene la foto nueva');
    igual(await q1(`select status, removed_reason from media where id = $1::uuid`, [ph]), { status: 'removed', removed_reason: 'replaced' }, 'la foto anterior queda «replaced» (nada se borra)');
    ok((await E.equipoGuardar(B, N.miembro, perfil({ photo: `/medios/n/sql9b-yo2-${B}.jpg`, bio: ['Hola de nuevo', 'Hi again'] }))).ok, 'guardar de nuevo dejando la foto que tiene (la dirección, no un archivo nuevo)');
    igual(await q1(`select photo_url, bio->>'es' as bio from business_members where id = $1::uuid`, [N.miembro]), { photo_url: `/medios/n/sql9b-yo2-${B}.jpg`, bio: 'Hola de nuevo' }, 'la foto sigue y la bio cambió');
    noOk(await E.equipoGuardar(B, N.miembro, perfil({ photo: await media('user', await P.persona('Ajena'), `/medios/n/sql9b-aj-${B}.jpg`) })), 'una foto de otra persona se rechaza');
    igual((await q1(`select photo_url from business_members where id = $1::uuid`, [N.miembro])).photo_url, `/medios/n/sql9b-yo2-${B}.jpg`, '…y el perfil conserva la foto de ahora');

    // ── 4 · Permisos ──
    console.log('4 · Permisos');
    const intruso = await P.persona('Intruso');
    await P.sesion(intruso);
    noOk(await S.servicioQuitar(B, s3.id), 'una persona sin lugar en el negocio no quita servicios');
    noOk(await E.equipoMostrar(B, mSilla, false), '…ni oculta gente del equipo');
    noOk(await A.logoPoner(B, null), '…ni toca el logo');
    P.sinSesion();
    noOk(await A.selloCancelar(B), 'sin sesión: sin acceso');
    const soloOrd = await P.persona('Solo pedidos');
    await P.equipoCon(B, soloOrd, ['ord']);
    await P.sesion(soloOrd);
    noOk(await S.citasModulo(B, true), 'con acceso solo a «Pedidos» no se cambian los servicios');
    noOk(await E.equipoQuitar(B, mSilla), '…ni el equipo');
    // Lo de OTRA persona, pedido con MI negocio (ids ajenos): no se toca nada ajeno.
    console.log('   · Ids de otro negocio y partes del panel que no tocan');
    const O = await P.negocio('NEG-BELL', otra), B2 = O.id, OS = await P.negocio('NEG-SALUD', otra); saludes.push(OS.id);
    await P.sesion(otra);
    await A.licenciaAgregar(OS.id, 'rph');
    await P.sesion(dueno);
    const licB2 = (await q1(`select id::text from licenses where business_id = $1`, [OS.id])).id;
    const fotoB2 = await media('business', B2, `/medios/n/sql9b-b2-${B2}.jpg`);
    const itemB2 = (await q1(`insert into items (business_id, module, name, price_cents) values ($1, 'svc', '{"es":"Ajeno","en":"Other"}', 1000) returning id::text`, [B2])).id;
    const diaB2 = (await q1(`insert into special_hours (business_id, kind, date_from, date_to, closed) values ($1, 'own', current_date + 300, current_date + 300, true) returning id::text`, [B2])).id;
    const f3 = await media('user', dueno, `/medios/n/sql9b-c-${B}.jpg`);
    ok((await A.fotosAgregar(B, [f3])).ok, 'una segunda foto propia (para que quitar una no choque con «al menos una»)');
    noOk(await A.fotoQuitar(B, fotoB2), 'quitar la foto de otro negocio con mi negocio: «no existe»');
    igual((await q1(`select status from media where id = $1::uuid`, [fotoB2])).status, 'visible', '…y su foto sigue visible');
    await S.servicioQuitar(B, itemB2); await S.servicioVisible(B, itemB2, false);
    igual(await q1(`select removed_at is null as vivo, sell from items where id = $1::bigint`, [itemB2]), { vivo: true, sell: true }, 'quitar u ocultar el servicio de otro negocio no lo cambia');
    noOk(await E.equipoMostrar(B, O.miembro, false), 'ocultar a alguien del equipo de otro negocio');
    igual((await q1(`select show_on_page, status from business_members where id = $1::uuid`, [O.miembro])), { show_on_page: true, status: 'active' }, '…y esa persona sigue igual');
    noOk(await E.equipoQuitar(B, O.miembro), 'quitar a alguien de otro negocio');
    noOk(await A.licenciaQuitar(BS, licB2), 'quitar la licencia de otro negocio con mi negocio');
    igual((await q1(`select status from licenses where id = $1::bigint`, [licB2])).status, 'review', '…y su licencia sigue en revisión');
    noOk(await A.especialQuitar(B, diaB2), 'quitar el día especial de otro negocio');
    igual((await q1(`select status from special_hours where id = $1::bigint`, [diaB2])).status, 'active', '…y ese día sigue activo');
    // Alguien del equipo con SOLO «Tu página» (page): no pide el sello (parte «set») ni toca licencias (parte «cat»).
    const soloPage = await P.persona('Solo pagina');
    await P.equipoCon(B, soloPage, ['page']);
    await P.equipoCon(BS, soloPage, ['page']);
    await P.sesion(soloPage);
    noOk(await A.selloPedir(B), 'con solo «Tu página» no se pide el sello');
    igual(await n1(`select count(*)::int as n from verification_requests where business_id = $1 and status = 'review'`, [B]), 0, '…y no se abrió ninguna solicitud');
    const licBS = (await q1(`select id::text from licenses where business_id = $1 and status = 'review'`, [BS])).id;
    noOk(await A.licenciaQuitar(BS, licBS), 'con solo «Tu página» no se quitan licencias');
    igual((await q1(`select status from licenses where id = $1::bigint`, [licBS])).status, 'review', '…y la licencia sigue');
    // Lo que solo rechaza el código real: sesión cerrada, acceso apagado por To'Latino, cuenta suspendida.
    const p1 = await P.persona('Sesion cerrada');
    await P.equipoCon(B, p1, ['all']);
    await P.sesion(p1);
    ok((await A.cerrarPorHoy(B, true)).ok, 'alguien del equipo con todo el panel cierra por hoy');
    await A.cerrarPorHoy(B, false);
    await db.query(`update sessions set signed_out_at = now() where user_id = $1`, [p1]);
    noOk(await A.cerrarPorHoy(B, true), 'la sesión que se cerró («Salir») ya no pasa');
    const p2 = await P.persona('Acceso apagado');
    const m2 = await P.equipoCon(B, p2, ['all']);
    await P.sesion(p2);
    await db.query(`update business_members set panel_off_at = now(), panel_off_by = user_id, panel_off_reason = 'prueba sql9b' where id = $1::uuid`, [m2]);
    noOk(await A.cerrarPorHoy(B, true), 'el miembro con el acceso al panel apagado por To’Latino (panel_off_at) no pasa');
    const p3 = await P.persona('Suspendida');
    await P.equipoCon(B, p3, ['all']);
    await P.sesion(p3);
    await db.query(`update users set status = 'suspended', status_until = now() + interval '1 day' where id = $1`, [p3]);
    noOk(await A.cerrarPorHoy(B, true), 'la cuenta suspendida no pasa');
    igual((await q1(`select closed_on from businesses where id = $1`, [B])).closed_on, null, '…y el negocio no cerró por hoy en ninguno de los tres intentos');
    await P.sesion(dueno);
    P.otroOrigen(true);
    noOk(await S.citasModulo(B, true), 'una petición de otro sitio no pasa');
    P.otroOrigen(false);
    ok((await q1(`select 'citas' = any(modules_on) as c from businesses where id = $1`, [B])).c === false, '…y las citas siguen apagadas');
    igual(await n1(`select count(*)::int as n from items where id = $1::bigint and removed_at is null`, [s3.id]), 1, 'el servicio del intruso-intento sigue ahí');
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e}`); }
  finally {
    // Lo que deja esta corrida abierto: la licencia que queda en revisión se retira y su caso en la cola «lic» se decide (como al quitarla), y las sesiones se cierran.
    if (saludes.length) {
      await db.query(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'prueba sql9b', decided_at = now() where queue = 'lic' and status = 'open' and business_id = any($1::text[])`, [saludes]).catch(() => undefined);
      await db.query(`update licenses set status = 'withdrawn', updated_at = now() where business_id = any($1::text[]) and status <> 'withdrawn'`, [saludes]).catch(() => undefined);
    }
    await P.cerrarSesiones();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
