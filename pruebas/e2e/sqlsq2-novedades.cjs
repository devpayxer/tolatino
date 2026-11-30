// 2.ª tanda de «Consultas que ninguna prueba ejecuta» (30 nov, Sonnet) · lib/novedades.ts (Novedades de la página del negocio): las 10 consultas que ninguna prueba
// ejecutaba (la medida de pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción (panel: acciones-novedades.ts con accesoPanel(«page») y la ficha pública:
// n/[id]/acciones-novedades.ts con la sesión de la persona, yo() de verdad; sin servidor) y su EFECTO en la base:
//   1. La persona (ficha): votar (el mismo voto otra vez lo QUITA; el contrario lo cambia), guardar (guardar y quitar de guardados) y el «Útil» de un comentario (dar y quitar):
//      lo que queda en post_votes / post_saves / post_comment_votes; una publicación que ya no está, una de «solo seguidores» sin seguir o sin sesión se rechazan.
//   2. El panel: publicar con el botón «Ver evento» (solo un evento VIVO de este negocio) y EDITAR una publicación (título, cupón con el mismo código y descuento): una sola fila cambia,
//      sigue «en vivo», no cuenta como otra del día; editar la de otro negocio o la que ya se quitó se rechaza.
//   3. Permisos: sin sesión, de otro sitio, sin la parte «Tu página», el dueño de otro negocio y el plan Free: nada cambia.
// Precondiciones propias (corre dos veces seguidas): su dueño, su negocio Pro, sus personas y sus publicaciones nuevos en cada corrida.
// Uso: node pruebas/e2e/sqlsq2-novedades.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const { arnes } = require('../lib/sq2-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1 } = H;
  const Pz = P.accion('app/panel/acciones-novedades'), Fi = P.accion('app/(app)/n/[id]/acciones-novedades');
  const ev = [];
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinPage = await H.persona('SinPage'), c1 = await H.persona('Cliente1'), c2 = await H.persona('Cliente2'), c3 = await H.persona('Cliente3');
    const N = await H.negocio('NEG-FOOD', dueno, null, 'pro'), B = N.id, N2 = await H.negocio('NEG-FOOD', otro, null, 'pro'), B2 = N2.id, N3 = await H.negocio('NEG-FOOD', dueno, null, 'free');
    await P.equipoCon(B, sinPage, ['evt'], 'Sin página');
    const E1 = await H.evento(B, dueno, 'Noche de novedad'), E2 = await H.evento(B2, otro, 'Noche ajena');
    ev.push(E1.id, E2.id);
    const post = async (id) => q1(`select id::text, kind, title, status, link_kind, event_id::text as ev, coupon_code, coupon_off_cents as off, coupon_min_cents as min, coupon_uses as uses, ends_at is not null as vence, pinned, updated_at > now() - interval '1 minute' as fresco from business_posts where id = $1::bigint`, [id]);
    const votos = async (id) => (await db.query(`select user_id::text as u, v from post_votes where post_id = $1::bigint order by created_at, user_id`, [id])).rows;

    console.log('1 · Publicar, y la persona vota, guarda y marca «Útil»');
    await P.sesion(dueno);
    const p1 = await Pz.novGuardar(B, { kind: 'novedad', title: 'Abrimos más temprano', body: 'Desde el lunes', link: 'none' });
    ok(p1.ok && p1.nid, 'el dueño publica una novedad');
    igual((await post(p1.nid)).status, 'live', 'queda en vivo');
    const pSeg = await Pz.novGuardar(B, { kind: 'novedad', title: 'Solo para seguidores', link: 'none', audience: 'fol' });
    ok(pSeg.ok, 'y otra «solo seguidores»');
    await P.sinSesion(); await P.sesion(c1);
    // Voto: poner, quitar (el mismo otra vez), cambiar.
    ok((await Fi.novVoto(p1.nid, 1)).ok, 'la persona vota a favor');
    igual(await votos(p1.nid), [{ u: c1, v: 1 }], 'queda su voto +1');
    ok((await Fi.novVoto(p1.nid, 1)).ok, 'el mismo voto otra vez lo quita');
    igual(await votos(p1.nid), [], 'no queda ningún voto (se borró su fila)');
    ok((await Fi.novVoto(p1.nid, -1)).ok && (await Fi.novVoto(p1.nid, 1)).ok, 'vota en contra y luego a favor');
    igual(await votos(p1.nid), [{ u: c1, v: 1 }], 'queda una sola fila, +1 (cambió el voto)');
    noMsg(await Fi.novVoto(p1.nid, 5), 'un voto que no es +1 ni −1');
    noMsg(await Fi.novVoto('999999999', 1), 'votar una publicación que no existe');
    noMsg(await Fi.novVoto(pSeg.nid, 1), 'votar una «solo seguidores» sin seguir al negocio');
    igual(await n1(`select count(*)::int as n from post_votes where post_id = $1::bigint`, [pSeg.nid]), 0, 'sin voto en ella');
    // Guardar: guardar y quitar de guardados.
    ok((await Fi.novGuardar(p1.nid)).ok, 'la persona guarda la publicación');
    igual(await n1(`select count(*)::int as n from post_saves where post_id = $1::bigint and user_id = $2::uuid`, [p1.nid, c1]), 1, 'queda en sus guardados');
    ok((await Fi.novGuardar(p1.nid)).ok, 'tocar guardar otra vez la quita');
    igual(await n1(`select count(*)::int as n from post_saves where post_id = $1::bigint and user_id = $2::uuid`, [p1.nid, c1]), 0, 'ya no está guardada');
    ok((await Fi.novGuardar(p1.nid)).ok && await n1(`select count(*)::int as n from post_saves where post_id = $1::bigint`, [p1.nid]) === 1, 'y se puede guardar de nuevo (una sola fila)');
    noMsg(await Fi.novGuardar('999999999'), 'guardar una publicación que no existe');
    // Seguir al negocio abre lo de «solo seguidores».
    ok((await Fi.seguir(B)).ok, 'la persona sigue al negocio');
    ok((await Fi.novVoto(pSeg.nid, 1)).ok, 'ahora sí vota la de «solo seguidores»');
    // «Útil» de un comentario: dar y quitar.
    await P.sinSesion(); await P.sesion(c2);
    ok((await Fi.novComentar(p1.nid, 'Qué bueno, gracias')).ok, 'otra persona comenta');
    const cm = (await q1(`select id::text from post_comments where post_id = $1::bigint and user_id = $2::uuid`, [p1.nid, c2])).id;
    await P.sinSesion(); await P.sesion(c1);
    const ut = async () => n1(`select count(*)::int as n from post_comment_votes where comment_id = $1::bigint and user_id = $2::uuid`, [cm, c1]);
    ok((await Fi.novLikeComentario(cm)).ok && await ut() === 1, 'marca «Útil» el comentario (queda su fila)');
    ok((await Fi.novLikeComentario(cm)).ok && await ut() === 0, 'tocar «Útil» otra vez lo quita');
    ok((await Fi.novLikeComentario(cm)).ok && await ut() === 1, 'y se puede dar de nuevo');
    noMsg(await Fi.novLikeComentario('999999999'), 'un comentario que no existe');
    // Un comentario de una publicación que ya no se ve (la quitan) no se puede marcar.
    await P.sinSesion(); await P.sesion(dueno);
    ok((await Pz.novPaso(B, p1.nid, 'quitar')).ok, 'el dueño quita la publicación');
    await P.sinSesion(); await P.sesion(c1);
    noMsg(await Fi.novLikeComentario(cm), 'ya no se marca «Útil» en un comentario de una publicación quitada');
    noMsg(await Fi.novGuardar(p1.nid), 'ni se guarda');
    igual(await ut(), 1, 'el «Útil» de antes no se tocó');
    await P.sinSesion();
    noMsg(await Fi.novVoto(pSeg.nid, 1), 'sin sesión no se vota');
    noMsg(await Fi.novGuardar(pSeg.nid), 'sin sesión no se guarda');
    noMsg(await Fi.novLikeComentario(cm), 'sin sesión no se marca «Útil»');
    P.otroOrigen(true);
    await P.sesion(c3);
    noMsg(await Fi.novVoto(pSeg.nid, 1), 'una petición de otro sitio no vota');
    P.otroOrigen(false);
    igual(await n1(`select count(*)::int as n from post_votes where post_id = $1::bigint and user_id = $2::uuid`, [pSeg.nid, c3]), 0, 'y no dejó voto');

    console.log('2 · El panel: «Ver evento» y editar una publicación');
    await P.sinSesion(); await P.sesion(dueno);
    const pe = await Pz.novGuardar(B, { kind: 'novedad', title: 'Ven a la noche', link: 'event', evento: E1.id });
    ok(pe.ok, 'publicar con el botón «Ver evento» de un evento vivo del negocio');
    igual(await q1(`select link_kind, event_id::text as ev from business_posts where id = $1::bigint`, [pe.nid]), { link_kind: 'event', ev: E1.id }, 'la publicación guarda el evento');
    noOk(await Pz.novGuardar(B, { kind: 'novedad', title: 'Con un evento ajeno', link: 'event', evento: E2.id }), 'el evento de otro negocio no vale («elige el evento del botón»)');
    await db.query(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba sq2' where id = $1::bigint`, [E1.id]);
    noOk(await Pz.novGuardar(B, { kind: 'novedad', title: 'Con un evento cancelado', link: 'event', evento: E1.id }), 'un evento cancelado tampoco');
    noOk(await Pz.novGuardar(B, { kind: 'novedad', title: 'Sin evento', link: 'event', evento: 'abc' }), 'un evento con un número que no es');
    igual(await n1(`select count(*)::int as n from business_posts where business_id = $1 and title like '%evento%'`, [B]), 0, 'ninguna de esas se publicó');
    // Editar una novedad: el título cambia, es la misma fila.
    const antes = await n1(`select count(*)::int as n from business_posts where business_id = $1`, [B]);
    const ed = await Pz.novGuardar(B, { id: pSeg.nid, kind: 'novedad', title: 'Solo seguidores, con cambios', link: 'none', audience: 'fol' });
    ok(ed.ok && ed.nid === pSeg.nid, 'editar la novedad «solo seguidores»');
    igual(await q1(`select title, status from business_posts where id = $1::bigint`, [pSeg.nid]), { title: 'Solo seguidores, con cambios', status: 'live' }, 'cambia el título y sigue en vivo');
    igual(await n1(`select count(*)::int as n from business_posts where business_id = $1`, [B]), antes, 'editar no crea otra publicación');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'novedad.editar'`, [B]) === 1, 'la auditoría anota «editar»');
    noOk(await Pz.novGuardar(B, { id: '999999999', kind: 'novedad', title: 'No existe', link: 'none' }), 'editar una que no existe');
    noOk(await Pz.novGuardar(B, { id: p1.nid, kind: 'novedad', title: 'Ya quitada', link: 'none' }), 'editar la que ya se quitó');
    igual((await post(p1.nid)).status, 'removed', 'la quitada sigue quitada');
    // Un cupón: se edita con el mismo código y descuento (nada de lo cobrado cambia).
    const cp = await Pz.novGuardar(B, { kind: 'cupon', title: 'Cupón de seguidores', link: 'none', ends: 'semana', cupon: { code: 'SQ2OFERTA', off: 5, min: 20, uses: 10 } });
    ok(cp.ok, 'publicar un cupón para seguidores');
    igual(await q1(`select coupon_code, coupon_off_cents as off, coupon_min_cents as min, coupon_uses as uses from business_posts where id = $1::bigint`, [cp.nid]), { coupon_code: 'SQ2OFERTA', off: 500, min: 2000, uses: 10 }, 'guarda el código, $5 de descuento, mínimo $20 y 10 usos');
    ok((await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'Cupón de seguidores (más usos)', link: 'none', ends: 'semana', cupon: { code: 'SQ2OFERTA', off: 5, min: 20, uses: 25 } })).ok, 'editar el cupón sin usar: más usos');
    igual((await post(cp.nid)).uses, 25, 'ahora son 25 usos');
    ok((await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'Cupón nuevo', link: 'none', ends: 'semana', cupon: { code: 'SQ2OTRO', off: 6, min: 30, uses: 25 } })).ok, 'y, sin usarse todavía, también cambia su código y descuento');
    igual(await q1(`select coupon_code, coupon_off_cents as off from business_posts where id = $1::bigint`, [cp.nid]), { coupon_code: 'SQ2OTRO', off: 600 }, 'quedan el código y el descuento nuevos');
    // Otro negocio no edita la publicación de este (por su id): ni aparece.
    await P.sinSesion(); await P.sesion(otro);
    sinAcceso(await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'Ajeno', link: 'none', ends: 'semana', cupon: { code: 'SQ2AJENO', off: 5, min: 20, uses: 5 } }), 'el dueño de otro negocio no edita aquí');
    noOk(await Pz.novGuardar(B2, { id: cp.nid, kind: 'cupon', title: 'Ajeno', link: 'none', ends: 'semana', cupon: { code: 'SQ2AJENO', off: 5, min: 20, uses: 5 } }), 'ni entrando por su propio negocio con la publicación ajena («ya no se puede editar»)');
    igual((await post(cp.nid)).coupon_code, 'SQ2OTRO', 'el cupón sigue como lo dejó su dueño');

    await P.sinSesion(); await P.sesion(dueno);
    // Apagar y encender Novedades en la página (las publicaciones se quedan guardadas).
    const nov = async () => (await q1(`select 'nov' = any(modules_on) as on from businesses where id = $1`, [B])).on;
    igual(await nov(), true, 'publicar la primera novedad encendió Novedades en la página');
    ok((await Pz.novModulo(B, false)).ok, 'el dueño apaga Novedades');
    igual([await nov(), (await post(cp.nid)).status], [false, 'live'], 'la página ya no lo muestra, pero la publicación sigue guardada');
    ok((await Pz.novModulo(B, true)).ok && await nov() === true, 'lo vuelve a encender');
    ok((await Pz.novModulo(B, true)).ok && (await q1(`select cardinality(array(select x from unnest(modules_on) x where x = 'nov')) as n from businesses where id = $1`, [B])).n === 1, 'encenderlo dos veces no lo repite');
    await P.sinSesion(); await P.sesion(otro);
    sinAcceso(await Pz.novModulo(B, false), 'el dueño de otro negocio no lo apaga');
    igual(await nov(), true, 'sigue encendido');
    await P.sinSesion(); await P.sesion(dueno);

    console.log('3 · Permisos');
    await P.sinSesion();
    sinAcceso(await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'Sin sesión', link: 'none', ends: 'semana', cupon: { code: 'SQ2OTRO', off: 6, min: 30, uses: 25 } }), 'sin sesión no se edita');
    await P.sesion(sinPage);
    sinAcceso(await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'Sin la parte', link: 'none', ends: 'semana', cupon: { code: 'SQ2OTRO', off: 6, min: 30, uses: 25 } }), 'el equipo sin «Tu página» no edita');
    await P.sinSesion(); await P.sesion(dueno);
    noOk(await Pz.novGuardar(N3.id, { kind: 'novedad', title: 'Con Free', link: 'none' }), 'con el plan Free no se publica (Novedades es de Pro)');
    P.otroOrigen(true);
    sinAcceso(await Pz.novGuardar(B, { id: cp.nid, kind: 'cupon', title: 'De otro sitio', link: 'none', ends: 'semana', cupon: { code: 'SQ2OTRO', off: 6, min: 30, uses: 25 } }), 'una petición de otro sitio no edita');
    P.otroOrigen(false);
    igual((await post(cp.nid)).coupon_code, 'SQ2OTRO', 'el cupón no cambió');
    igual((await q1(`select title from business_posts where id = $1::bigint`, [cp.nid])).title, 'Cupón nuevo', 'ni su título');
  } catch (e) { H.cae(e); }
  finally {
    // Lo que queda a la vista: las publicaciones de prueba se detienen (nada se borra) y los eventos se cancelan; idempotente.
    try {
      await db.query(`update business_posts set status = 'stopped', stopped_at = now(), pinned = false where business_id like 'sq2-%' and status = 'live'`);
      if (ev.length) await db.query(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba sq2' where id = any($1::bigint[]) and status <> 'cancelled'`, [ev]);
    } catch (e) { console.log('  (limpieza)', String(e.message).slice(0, 200)); }
    await H.fin();
  }
})();
