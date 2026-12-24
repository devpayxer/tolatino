import "server-only";
import type { PoolClient } from "pg";
import { avisar, avisarMuchos } from "./avisos";
import { avisarCom } from "./avisos-comunidad";
import { db, tx } from "./db";
import { unoPorUno } from "./uno-por-uno";
import { cfgSql, valor } from "./config";
import { revisarComentario } from "./comunidad-filtro";
import { nombreConMarca, porcentajes, type Anf, type Pub } from "./comunidad-comun";
import { ID, ISO, autores, corto, encuesta, esSuNegocio, no, quien, sinBloqueos, type Res } from "./comunidad";
import { efectoSancion, limiteDia, noPuede, revisarAlEscribir } from "./moderacion";
import { detectarIdioma, idiomaTexto } from "./traductor";
import { candadoEncuesta, DE_SU_APARATO_SQL, YA_VOTO_APARATO } from "./voto-aparato";
import { puntosDelVoto, puntosMejorRespuesta, recalcularRango } from "./puntos";

/* Comunidad · el hilo (APP-COM-POST; fase5-comunidad.md §4 5b): comentar, responder, recomendar un negocio en el comentario,
   votos ± en publicaciones y comentarios, «Me sirvió» (mejor respuesta), encuestas, guardar y el barrido que cierra encuestas.
   - hilo(): las raíces de 20 en 20 por votos (o recientes) con cursor, la mejor respuesta o la más votada destacada, los negocios
     recomendados en el hilo (com_thread_recs, derivado) con su % calculado aquí, y los votos propios en una consulta. Las
     respuestas llegan a pedido (respuestas()). Todo pasa por sinBloqueos() (bloqueoMutuo).
   - Escribir: el filtro (comunidad-filtro.ts, único lugar) antes de tocar la base; sanción, límites, comentarios cerrados,
     negocio activo y no propio. Nadie toca lo de alguien con quien hay un bloqueo (tocable() / comentarioTocable()).
   - Votar: com_votar() en la base (el mismo toque quita, el otro signo cambia; contadores, score y hot por triggers en la misma
     transacción). Ningún contador se escribe aquí (guardián saldoDerivado).
   - Avisos: a quien publicó, a quien contestas y a quien mencionas con «@Nombre», nunca a alguien con bloqueo de por medio. */
type Bi = { es: string; en: string };
export type OrdenHilo = "top" | "new";
export const POR_PAGINA_HILO = 20, POR_PAGINA_RESP = 50, DESTACAR_DESDE = 5, UMBRAL_VOTOS = 10;

export type AutorCm = { id: string; nombre: string; ini: string; foto: string | null; rango: number; anfitrion: Anf }; // AO · la marca de una voz de la casa
export type NegocioCm = { id: string; nombre: string; meta: Bi; foto: string | null; verificado: boolean };
export type Cm = {
  id: string; autor: AutorCm; body: string; lang: "es" | "en"; at: string; up: number; dn: number; score: number; miVoto: number; mia: boolean;
  estado: "visible" | "hidden" | "deleted"; negocio: NegocioCm | null; mejor: boolean;
  respuestas: number; caras: { ini: string; foto: string | null }[]; replyTo: { id: string; nombre: string; anfitrion: Anf } | null;
  editado?: boolean; // 16 dic · «Editado · Ver ediciones» (como Facebook: el historial lo ve cualquiera que vea el comentario; ediciones())
  editarHasta?: string | null; // 17 dic · hasta cuándo puede editarlo su autor (com_editar_min, como las publicaciones); null si no es suyo o ya pasó
};
/* 17 dic · Minutos para editar un comentario: el MISMO valor de Configuración que las publicaciones (com_editar_min), leído por la base. */
const EDITAR = cfgSql("com_editar_min");
export type Rec = { negocio: NegocioCm; votos: number; recomiendan: number; pct: number; comentario: string; quien: string; quienAnf: Anf; miVoto: number; mia: boolean };
export type Hilo = {
  raices: Cm[]; mas: string | null; destacada: Cm | null; kicker: "mejor" | "top" | null; recs: Rec[]; recsTodos: Rec[];
  puedeMarcar: boolean; resuelta: boolean; cerrados: boolean;
};

/* Columnas de un comentario (una fila; negocio recomendado con su meta y foto en la misma consulta). */
const CCOLS = `
  c.id::text as id, c.author_user_id::text as autor, c.body, c.lang, ${ISO("c.created_at")} as at, c.up_n as up, c.down_n as dn, c.score, c.status, c.edited_at is not null as editado,
  case when c.created_at > now() - make_interval(mins => ${EDITAR}) then ${ISO(`c.created_at + make_interval(mins => ${EDITAR})`)} end as editar_hasta,
  c.parent_id::text as parent, c.reply_to_id::text as reply_to, c.score::text || '|' || c.id as cur_top, c.id::text as cur_new,
  b.id as biz_id, b.name as biz_name, coalesce(bs.verified, false) as biz_ver, bs.rating_avg::float8 as biz_rating, bs.review_count as biz_reviews, sc.name as biz_sub,
  coalesce(b.logo_url, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1)) as biz_foto`;
const CJOINS = `left join businesses b on b.id = c.business_id left join business_stats_cache bs on bs.business_id = b.id left join subcategorias_vivas sc on sc.id = b.subcategory_ids[1]`;
type FilaCm = {
  id: string; autor: string; body: string; lang: Cm["lang"]; at: string; up: number; dn: number; score: number; status: Cm["estado"]; parent: string | null; reply_to: string | null;
  cur_top: string; cur_new: string; biz_id: string | null; biz_name: string | null; biz_ver: boolean; biz_rating: number | null; biz_reviews: number | null; biz_sub: Bi | null; biz_foto: string | null;
  vivas?: number; caras?: string[] | null; editado?: boolean; editar_hasta?: string | null;
};
const metaNeg = (f: { biz_sub: Bi | null; biz_rating: number | null; biz_reviews: number | null }): Bi => {
  const m = (l: "es" | "en") => [f.biz_sub ? f.biz_sub[l].toUpperCase() : null, f.biz_rating && f.biz_reviews ? `★ ${f.biz_rating.toFixed(1)} (${f.biz_reviews})` : null].filter(Boolean).join(" · ");
  return { es: m("es"), en: m("en") };
};
const negocioDe = (f: FilaCm): NegocioCm | null => f.biz_id ? { id: f.biz_id, nombre: f.biz_name!, meta: metaNeg(f), foto: f.biz_foto, verificado: f.biz_ver } : null;

/* Votos de quien mira en una lista de comentarios (una consulta). */
async function misVotosCm(ids: string[], viewer: string) {
  if (!ids.length) return new Map<string, number>();
  const r = await db().query<{ id: string; v: number }>(`select target_id::text as id, v from com_votes where target_kind = 'comment' and target_id = any($1::bigint[]) and user_id = $2`, [ids, viewer]);
  return new Map(r.rows.map((x) => [x.id, x.v]));
}

async function armarCm(filas: FilaCm[], viewer: string, mejor: string | null): Promise<Cm[]> {
  const ids = filas.map((f) => f.id), quienes = filas.flatMap((f) => [f.autor, ...(f.caras ?? [])]);
  const [V, A] = await Promise.all([misVotosCm(ids, viewer), autores(quienes)]);
  // A quién contesta cada respuesta (el nombre sale de la caché de autores; la fila de la respuesta ya pasó por sinBloqueos).
  const rt = filas.filter((f) => f.reply_to && f.reply_to !== f.parent).map((f) => f.reply_to!);
  const RT = rt.length ? new Map((await db().query<{ id: string; autor: string }>(
    `select x.id::text, x.author_user_id::text as autor from com_comments x where x.id = any($1::bigint[]) and ${sinBloqueos("x.author_user_id", "$2")}`, [rt, viewer])).rows.map((x) => [x.id, x.autor])) : new Map<string, string>();
  const A2 = RT.size ? await autores([...RT.values()]) : A;
  return filas.map((f) => {
    const a = A(f.autor), vivo = f.status === "visible";
    return {
      id: f.id, autor: { id: a.id!, nombre: a.nombre, ini: a.ini, foto: a.foto, rango: a.rango, anfitrion: a.anfitrion ?? null }, body: vivo ? f.body : "", lang: f.lang, at: f.at,
      up: f.up, dn: f.dn, score: f.score, miVoto: V.get(f.id) ?? 0, mia: f.autor === viewer, estado: f.status, negocio: vivo ? negocioDe(f) : null, mejor: !!mejor && f.id === mejor,
      respuestas: f.vivas ?? 0, caras: (f.caras ?? []).map((u) => { const x = A(u); return { ini: x.ini, foto: x.foto }; }),
      replyTo: f.reply_to && f.reply_to !== f.parent && RT.get(f.reply_to) ? { id: f.reply_to, nombre: A2(RT.get(f.reply_to)!).nombre, anfitrion: A2(RT.get(f.reply_to)!).anfitrion ?? null } : null,
      editado: vivo && !!f.editado,
      editarHasta: vivo && f.autor === viewer ? f.editar_hasta ?? null : null,
    };
  });
}

/* La publicación tal como la puede ver quien mira (para el hilo y para escribir en él). */
type PostH = { id: string; autor: string | null; kind: string; city_id: string; best: string | null; cerrados: boolean; status: string; opts: number; abierta: boolean; body: string };
async function postPara(c: Pick<PoolClient, "query">, viewer: string, id: string, soloVisible: boolean) {
  return (await c.query<PostH>(
    `select p.id::text, p.author_user_id::text as autor, p.kind, p.city_id, p.best_comment_id::text as best, p.comments_locked_at is not null as cerrados, p.status,
            coalesce(cardinality(p.poll_options), 0) as opts, coalesce(p.poll_ends_at > now(), false) as abierta, p.body
       from com_posts p
      where p.id = $2::bigint and p.publish_at <= now() and ${sinBloqueos("p.author_user_id", "$1")}
        and ${soloVisible ? "p.status = 'visible'" : "(p.status = 'visible' or (p.status = 'hidden' and p.author_user_id = $1))"}
        and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' and h.target_id = p.id)`, [viewer, id])).rows[0] ?? null;
}
/* 11 dic (OP1 · D) · Comentar y votar (publicación, comentario, encuesta), solo en la Comunidad de su ciudad: la de su perfil o la que está viendo
   (ahí sale como «Invitado · de …»; flujos-transversales §1). Una publicación de otra ciudad abierta por su enlace se LEE, nada más. `donde` = la
   ciudad que está viendo, de la cookie del servidor (lib/ubicacion.ts), nunca del cliente; la voz de la casa pasa su ciudad. Guardián comunidadSoloSuCiudad. */
export const SOLO_SU_CIUDAD = { es: "Solo comentas y votas en la Comunidad de tu ciudad.", en: "You only comment and vote in your own city's Community." } as const;
async function fueraDeSuCiudad(c: Pick<PoolClient, "query">, userId: string, ciudadPost: string, donde: string | null) {
  const r = (await c.query<{ ok: boolean; nombre: string | null }>(
    `select coalesce(u.home_city_id = $2 or $3::text = $2, false) as ok, (select ci.name || ', ' || ci.state from cities ci where ci.id = $2) as nombre from users u where u.id = $1`,
    [userId, ciudadPost, donde])).rows[0];
  if (r?.ok) return null;
  const n = r?.nombre ?? ciudadPost;
  return no(`${SOLO_SU_CIUDAD.es} Esta publicación es de ${n}: la puedes leer y compartir.`, `${SOLO_SU_CIUDAD.en} This post is from ${n}: you can read and share it.`);
}
/* Lo que se puede tocar (votar, comentar, encuesta, guardar): visible y sin bloqueos entre los dos. */
const tocable = (c: PoolClient, viewer: string, id: string) => postPara(c, viewer, id, true);
/* Un comentario que se puede tocar: visible, en una publicación visible, sin bloqueo con su autor ni con quien publicó. */
async function comentarioTocable(c: PoolClient, viewer: string, id: string) {
  return (await c.query<{ id: string; autor: string; post: string; parent: string | null; body: string; city_id: string }>(
    `select cm.id::text, cm.author_user_id::text as autor, cm.post_id::text as post, cm.parent_id::text as parent, cm.body, p.city_id
       from com_comments cm join com_posts p on p.id = cm.post_id
      where cm.id = $2::bigint and cm.status = 'visible' and p.status = 'visible' and p.publish_at <= now()
        and ${sinBloqueos("cm.author_user_id", "$1")} and ${sinBloqueos("p.author_user_id", "$1")}
        and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'comment' and h.target_id = cm.id)`, [viewer, id])).rows[0] ?? null;
}

/* ── Leer ── */

/* El hilo de una publicación para quien mira. `cursor` = el de la página anterior (la destacada y los recomendados, solo en la primera). */
export async function hilo(postId: string, viewer: string, cursor: string | null, orden: OrdenHilo = "top"): Promise<Hilo | null> {
  if (!ID.test(postId)) return null;
  const p = await postPara(db(), viewer, postId, false);
  if (!p) return null;
  const top = orden === "top", v: unknown[] = [viewer, postId];
  const w: string[] = ["c.post_id = $2::bigint", "c.parent_id is null", "(c.status = 'visible' or c.replies_n > 0)", sinBloqueos("c.author_user_id", "$1"),
    "not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'comment' and h.target_id = c.id)"];
  if (p.best) { v.push(p.best); w.push(`c.id <> $${v.length}::bigint`); }
  if (cursor && (top ? /^-?\d{1,9}\|\d{1,18}$/ : /^\d{1,18}$/).test(cursor)) {
    if (top) { const [s, i] = cursor.split("|"); v.push(s, i); w.push(`(c.score < $${v.length - 1}::int or (c.score = $${v.length - 1}::int and c.id > $${v.length}::bigint))`); }
    else { v.push(cursor); w.push(`c.id < $${v.length}::bigint`); }
  }
  const VIVAS = `(select count(*)::int from com_comments r where r.parent_id = c.id and r.status = 'visible' and ${sinBloqueos("r.author_user_id", "$1")}) as vivas,
    (select array_agg(x.a) from (select r.author_user_id::text as a from com_comments r where r.parent_id = c.id and r.status = 'visible' and ${sinBloqueos("r.author_user_id", "$1")} order by r.id limit 3) x) as caras`;
  const primera = !cursor;
  const [L, M, R] = await Promise.all([
    db().query<FilaCm>(`select ${CCOLS}, ${VIVAS} from com_comments c ${CJOINS} where ${w.join(" and ")} order by ${top ? "c.score desc, c.id" : "c.id desc"} limit ${POR_PAGINA_HILO + 1}`, v),
    primera && p.best
      ? db().query<FilaCm>(`select ${CCOLS}, ${VIVAS} from com_comments c ${CJOINS} where c.id = $2::bigint and c.status = 'visible' and ${sinBloqueos("c.author_user_id", "$1")}
          and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'comment' and h.target_id = c.id)`, [viewer, p.best])
      : Promise.resolve({ rows: [] as FilaCm[] }),
    primera
      ? db().query<FilaCm & { votos: number; recomiendan: number; mi: number | null }>(
          `select r.votes_n as votos, r.recs_n as recomiendan, mv.v as mi, ${CCOLS}
             from com_thread_recs r join com_comments c on c.id = r.top_comment_id ${CJOINS}
             left join com_votes mv on mv.target_kind = 'comment' and mv.target_id = r.top_comment_id and mv.user_id = $1
            where r.post_id = $2::bigint and r.recs_n > 0 and c.status = 'visible' and ${sinBloqueos("c.author_user_id", "$1")}
            order by r.votes_n desc, r.business_id limit 12`, [viewer, postId])
      : Promise.resolve({ rows: [] as (FilaCm & { votos: number; recomiendan: number; mi: number | null })[] }),
  ]);
  const filas = L.rows.slice(0, POR_PAGINA_HILO), mas = L.rows.length > POR_PAGINA_HILO ? (top ? filas.at(-1)!.cur_top : filas.at(-1)!.cur_new) : null;
  const todos = await armarCm([...M.rows, ...filas], viewer, p.best);
  const mejor = M.rows.length ? todos[0]! : null;
  let raices = mejor ? todos.slice(1) : todos;
  // La destacada (17d): la que le sirvió a quien preguntó; si no hay, la más votada con 5 votos o más (solo «Más votados», primera página).
  let destacada: Cm | null = mejor, kicker: Hilo["kicker"] = mejor ? "mejor" : null;
  if (!destacada && primera && top && raices.length > 1 && raices[0]!.estado === "visible" && raices[0]!.up >= DESTACAR_DESDE) { destacada = raices[0]!; kicker = "top"; raices = raices.slice(1); }
  // Recomendados en este hilo (17c): el negocio de la destacada no se repite; el % sale de los votos de los que quedan.
  const AR = await autores(R.rows.map((x) => x.autor));
  const recsTodos: Rec[] = R.rows.map((x) => ({ negocio: negocioDe(x)!, votos: x.votos, recomiendan: x.recomiendan, pct: 0, comentario: x.id, quien: AR(x.autor).nombre, quienAnf: AR(x.autor).anfitrion ?? null, miVoto: x.mi ?? 0, mia: x.autor === viewer }));
  const recs = recsTodos.filter((x) => !(destacada?.negocio && destacada.negocio.id === x.negocio.id));
  const pc = porcentajes(recs.map((x) => x.votos));
  recs.forEach((x, i) => { x.pct = pc[i]!; });
  return { raices, mas, destacada, kicker, recs, recsTodos, puedeMarcar: p.kind === "pregunta" && p.autor === viewer && p.status === "visible", resuelta: !!p.best, cerrados: p.cerrados };
}

/* Las respuestas de un comentario raíz, a pedido (en orden; de 50 en 50 con cursor). */
export async function respuestas(rootId: string, viewer: string, cursor: string | null) {
  if (!ID.test(rootId)) return null;
  const root = await db().query<{ post: string }>(
    `select c.post_id::text as post from com_comments c join com_posts p on p.id = c.post_id
      where c.id = $2::bigint and c.parent_id is null and p.status = 'visible' and ${sinBloqueos("c.author_user_id", "$1")} and ${sinBloqueos("p.author_user_id", "$1")}`, [viewer, rootId]);
  if (!root.rows[0]) return null;
  const v: unknown[] = [viewer, rootId], w: string[] = ["c.parent_id = $2::bigint", "c.status = 'visible'", sinBloqueos("c.author_user_id", "$1"),
    "not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'comment' and h.target_id = c.id)"];
  if (cursor && ID.test(cursor)) { v.push(cursor); w.push(`c.id > $${v.length}::bigint`); }
  const L = (await db().query<FilaCm>(`select ${CCOLS} from com_comments c ${CJOINS} where ${w.join(" and ")} order by c.id limit ${POR_PAGINA_RESP + 1}`, v)).rows;
  const filas = L.slice(0, POR_PAGINA_RESP);
  return { items: await armarCm(filas, viewer, null), mas: L.length > POR_PAGINA_RESP ? filas.at(-1)!.id : null };
}

/* ── Escribir ── */
export type EntradaCm = { body: string; business?: string | null; parent?: string | null; replyTo?: string | null };
type Aviso = { id: string; tpl: "com_comment" | "com_reply" | "com_mention" };

/* A quién se avisa de un comentario nuevo: quien publicó, el autor de la raíz si respondes, a quien contestas y los «@Nombre» del
   hilo. Nunca a uno mismo ni a alguien con bloqueo o silencio de por medio, en cualquiera de los dos sentidos. Uno por persona. */
async function aQuienAvisar(c: PoolClient, yo: string, p: PostH, parentAutor: string | null, replyAutor: string | null, body: string): Promise<Aviso[]> {
  const fichas = [...body.matchAll(/(?:^|[\s(])@([A-Za-zÁÉÍÓÚÑÜáéíóúñü]{2,30})(?:\s([A-ZÁÉÍÓÚÑ])\.)?/g)].slice(0, 5).map((m) => ({ n: m[1]!.toLowerCase(), i: m[2]?.toLowerCase() ?? null }));
  const cand = (await c.query<{ id: string; first_name: string | null; last_name: string | null }>(
    `select u.id::text, u.first_name, u.last_name from users u
      where u.id <> $1 and u.id in (select $2::uuid union select $3::uuid union select $4::uuid
              union select x.author_user_id from com_comments x where x.post_id = $5::bigint and x.status = 'visible' and cardinality($6::text[]) > 0)
        and ${sinBloqueos("u.id", "$1")} and ${sinBloqueos("$1", "u.id")}`,
    [yo, p.autor, parentAutor, replyAutor, p.id, fichas.map((f) => f.n)])).rows;
  const out = new Map<string, Aviso["tpl"]>();
  const poner = (id: string | null, tpl: Aviso["tpl"]) => { if (id && cand.some((x) => x.id === id) && !out.has(id)) out.set(id, tpl); };
  poner(replyAutor, "com_mention");
  for (const f of fichas) {
    const m = cand.filter((x) => (x.first_name ?? "").trim().toLowerCase().split(/\s+/)[0] === f.n && (!f.i || (x.last_name ?? "").trim().toLowerCase().startsWith(f.i)));
    if (m.length === 1) poner(m[0]!.id, "com_mention");
  }
  poner(parentAutor, "com_reply");
  poner(p.autor, "com_comment");
  return [...out].map(([id, tpl]) => ({ id, tpl }));
}

/* Comentar o responder (un nivel: la respuesta va bajo la raíz; si contestas a una respuesta, «@Nombre» y reply_to). */
export async function comentar(userId: string, postId: string, e: EntradaCm, donde: string | null): Promise<Res<{ id: string; crisis: boolean }>> {
  const f = revisarComentario({ body: e.body, business: e.business });
  if (f) return { ok: false, msg: f.msg, campo: f.campo };
  if (!ID.test(postId) || (e.parent && !ID.test(e.parent)) || (e.replyTo && !ID.test(e.replyTo))) return no("Esa publicación ya no está.", "That post is gone.");
  const det = await detectarIdioma(e.body.replace(/^@\S+\s*/, "")); // 5h: antes de abrir la transacción; si no se sabe, el de la app
  const r = await tx(async (c) => {
    const p = await tocable(c, userId, postId);
    if (!p) return no("Esa publicación ya no está.", "That post is gone.");
    if (p.cerrados) return no("Los comentarios de esta publicación están cerrados.", "Comments on this post are closed.");
    const fuera = await fueraDeSuCiudad(c, userId, p.city_id, donde);
    if (fuera) return fuera;
    const u = await quien(c, userId, p.city_id);
    if (!u) return no("Entra para comentar.", "Sign in to comment.");
    // 5d · La sanción viva decide (silencio: no comenta; «bloquear publicación»: sí comenta) y el límite del día (los borrados cuentan).
    const ef = await efectoSancion(c, userId);
    if (!ef.comentar) return noPuede(ef, { es: "comentar", en: "comment" });
    // Seguridad · S-65
    await unoPorUno(c, "comentar", userId);
    const igual = (await c.query<{ id: string }>(
      `select id::text from com_comments where author_user_id = $1::uuid and created_at > now() - interval '10 minutes' and post_id = $2::bigint and parent_id is not distinct from $3::bigint and reply_to_id is not distinct from $4::bigint
          and body = $5 and business_id is not distinct from $6::text and status = 'visible' order by com_comments.id desc limit 1`,
      [userId, p.id, e.parent ?? null, e.replyTo && e.replyTo !== e.parent ? e.replyTo : null, e.body.trim(), e.business ? String(e.business) : null])).rows[0];
    if (igual) return { ok: true as const, id: igual.id, crisis: false };
    const lim = await limiteDia(c, userId, "comentarios");
    if (!lim.ok) return lim;
    let parentAutor: string | null = null, replyAutor: string | null = null, replyTo: string | null = null;
    if (e.parent) {
      const pa = await comentarioTocable(c, userId, e.parent);
      if (!pa || pa.post !== p.id || pa.parent) return no("Ese comentario ya no está.", "That comment is gone.");
      parentAutor = pa.autor;
      if (e.replyTo && e.replyTo !== e.parent) {
        const rt = await comentarioTocable(c, userId, e.replyTo);
        if (!rt || rt.parent !== e.parent) return no("Esa respuesta ya no está.", "That reply is gone.");
        replyAutor = rt.autor; replyTo = rt.id;
      }
    }
    let negocio: string | null = null;
    if (e.business) {
      const b = (await c.query<{ id: string }>(`select id from businesses where id = $1 and city_id = $2 and status = 'active'`, [String(e.business), p.city_id])).rows[0];
      if (!b) return no("Ese negocio no está activo en esta ciudad.", "That business is not active in this city.", "negocio");
      if (await esSuNegocio(c, userId, b.id)) return no("No puedes recomendar tu propio negocio. Tu negocio publica en sus Novedades.", "You can't recommend your own business. Your business posts in its Updates.", "negocio");
      negocio = b.id;
    }
    const body = e.body.trim();
    const id = (await c.query<{ id: string }>(
      `insert into com_comments (post_id, parent_id, reply_to_id, author_user_id, body, lang, business_id) values ($1::bigint, $2::bigint, $3::bigint, $4, $5, $6, $7) returning id::text`,
      [p.id, e.parent ?? null, replyTo, userId, body, idiomaTexto(det, u.lang), negocio])).rows[0]!.id;
    const avisos = await aQuienAvisar(c, userId, p, parentAutor, replyAutor, body);
    const menciones = avisos.filter((a) => a.tpl === "com_mention").map((a) => a.id);
    if (menciones.length) await c.query(`insert into com_mentions (comment_id, user_id) select $1::bigint, x from unnest($2::uuid[]) x on conflict do nothing`, [id, menciones]);
    const rv = body ? await revisarAlEscribir(c, { kind: "com_comment", id, autor: userId, ciudad: p.city_id, texto: body }) : { crisis: false };
    return { ok: true as const, id, avisos, post: p.id, crisis: rv.crisis };
  }).catch((err) => {
    if (String(err?.constraint ?? "").endsWith("_datos")) return no("No publiques teléfonos ni datos de nadie.", "Don't post phone numbers or anyone's details.", "texto");
    throw err;
  });
  if (!r.ok || !("avisos" in r) || !r.avisos) return r;
  // Después de guardar (los avisos nunca rompen el comentario). 18 dic · Agrupados como Facebook (lib/avisos-comunidad.ts): los comentarios por
  // publicación, las respuestas por comentario; las menciones, una por una. Llevan justo al comentario (#c<id>).
  const yo = (await autores([userId]))(userId), texto = (e.body.trim() || "").slice(0, 80) || "—";
  for (const a of r.avisos) await avisarCom(a.id, a.tpl, userId, { nombre: nombreConMarca(yo.nombre, yo.anfitrion), texto, grupo: a.tpl === "com_comment" ? `c:${r.post}` : a.tpl === "com_reply" && e.parent ? `r:${e.parent}` : null,
    href: `/comunidad/p/${r.post}${e.parent ? `?r=${e.parent}` : ""}#c${r.id}`, ref: ["com_comment", r.id] });
  return { ok: true, id: r.id, crisis: r.crisis };
}

/* Borrar un comentario propio = estado «deleted» (nada se borra; si tiene respuestas queda «Comentario eliminado»). */
export async function borrarComentario(userId: string, id: string): Promise<Res> {
  if (!ID.test(id)) return no("Ese comentario ya no está.", "That comment is gone.");
  const r = await db().query(`update com_comments set status = 'deleted', deleted_at = now() where id = $1::bigint and author_user_id = $2 and status = 'visible'`, [id, userId]);
  return r.rowCount ? { ok: true } : no("Ese comentario ya no está.", "That comment is gone.");
}

/* 16 dic (mandato «Comunidad») · Editar un comentario propio, como Facebook: sin plazo y con el historial a la vista de todos. Solo su autor, el
   comentario visible en una publicación visible y con los comentarios abiertos; la MISMA revisión que un comentario nuevo (revisarComentario, la
   sanción viva con la cuenta de cuenta_estado, revisarAlEscribir para Confianza; la base rechaza los datos con com_comments_datos). Nada se borra:
   la versión anterior queda en com_edits (solo inserción, 0097) y edited_at marca «Editado». El negocio recomendado no cambia (se borra y se
   recomienda otra vez). No vuelve a avisar a nadie (las menciones nuevas no notifican: una edición no es un comentario nuevo). */
export const MAX_EDICIONES = 20;
export async function editarComentario(userId: string, id: string, texto: string): Promise<Res<{ id: string; crisis: boolean }>> {
  if (!ID.test(id)) return no("Ese comentario ya no está.", "That comment is gone.");
  const body = String(texto ?? "").trim();
  const det = await detectarIdioma(body.replace(/^@\S+\s*/, "")); // 5h: antes de abrir la transacción (como comentar)
  return tx(async (c) => {
    const x = (await c.query<{ body: string; business_id: string | null; city_id: string; cerrados: boolean; a_tiempo: boolean }>(
      `select cm.body, cm.business_id, p.city_id, p.comments_locked_at is not null as cerrados, cm.created_at > now() - make_interval(mins => ${EDITAR}) as a_tiempo
         from com_comments cm join com_posts p on p.id = cm.post_id
        where cm.id = $1::bigint and cm.author_user_id = $2 and cm.status = 'visible' and p.status = 'visible' for update of cm`, [id, userId])).rows[0];
    if (!x) return no("Ese comentario ya no está.", "That comment is gone.");
    // 17 dic · Un plazo para editar (com_editar_min, el de las publicaciones): la base lo decide con la fila bloqueada.
    if (!x.a_tiempo) { const m = await valor("com_editar_min"); return no(`Ya no se puede editar: pasaron ${m} minutos. Puedes borrarlo y comentar otra vez.`, `It can no longer be edited: ${m} minutes have passed. You can delete it and comment again.`); }
    if (x.cerrados) return no("Los comentarios de esta publicación están cerrados.", "Comments on this post are closed.");
    const f = revisarComentario({ body, business: x.business_id });
    if (f) return { ok: false as const, msg: f.msg, campo: f.campo };
    const u = await quien(c, userId, x.city_id);
    if (!u) return no("Entra para comentar.", "Sign in to comment.");
    const ef = await efectoSancion(c, userId);
    if (!ef.comentar) return noPuede(ef, { es: "comentar", en: "comment" });
    if (body === x.body) return { ok: true as const, id, crisis: false };
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from com_edits where target_kind = 'comment' and target_id = $1::bigint`, [id])).rows[0]!.n;
    if (n >= MAX_EDICIONES) return no(`Este comentario ya se editó ${MAX_EDICIONES} veces. Puedes borrarlo y comentar otra vez.`, `This comment was already edited ${MAX_EDICIONES} times. You can delete it and comment again.`);
    await c.query(`insert into com_edits (target_kind, target_id, old_body) values ('comment', $1::bigint, $2)`, [id, x.body]);
    await c.query(`update com_comments set body = $2, edited_at = now(), lang = $3 where id = $1::bigint`, [id, body, idiomaTexto(det, u.lang)]);
    const rv = await revisarAlEscribir(c, { kind: "com_comment", id, autor: userId, ciudad: x.city_id, texto: body });
    return { ok: true as const, id, crisis: rv.crisis };
  }).catch((err) => {
    if (String(err?.constraint ?? "").endsWith("_datos")) return no("No publiques teléfonos ni datos de nadie.", "Don't post phone numbers or anyone's details.", "texto");
    throw err;
  });
}

/* «Ver ediciones»: las versiones de un comentario (la de ahora primero), cada una con cuándo se escribió. La ve quien puede ver ese comentario en
   el hilo: el comentario visible, la publicación visible (u oculta, solo su autor), sin bloqueos ni silencios con quien comentó ni con quien
   publicó, y sin «ya no lo ves» (com_hidden_for) del comentario ni de la publicación. Solo el texto y la hora: nada de la persona. */
export type Version = { body: string; at: string; actual: boolean };
export async function ediciones(cmId: string, viewer: string): Promise<Version[] | null> {
  if (!ID.test(cmId)) return null;
  const x = (await db().query<{ body: string; creado: string; editado: string | null }>(
    `select c.body, ${ISO("c.created_at")} as creado, ${ISO("c.edited_at")} as editado
       from com_comments c join com_posts p on p.id = c.post_id
      where c.id = $2::bigint and c.status = 'visible' and p.publish_at <= now()
        and (p.status = 'visible' or (p.status = 'hidden' and p.author_user_id = $1))
        and ${sinBloqueos("c.author_user_id", "$1")} and ${sinBloqueos("p.author_user_id", "$1")}
        and not exists (select 1 from com_hidden_for h where h.user_id = $1
                          and ((h.target_kind = 'comment' and h.target_id = c.id) or (h.target_kind = 'post' and h.target_id = p.id)))`, [viewer, cmId])).rows[0];
  if (!x) return null;
  // Las anteriores, de la primera a la última; cada una se escribió cuando se reemplazó la que iba antes (la primera, al comentar).
  const ant = (await db().query<{ body: string; at: string }>(
    `select old_body as body, ${ISO("at")} as at from com_edits where target_kind = 'comment' and target_id = $1::bigint order by at, id limit ${MAX_EDICIONES + 5}`, [cmId])).rows;
  const out: Version[] = ant.map((v, i) => ({ body: v.body, at: i === 0 ? x.creado : ant[i - 1]!.at, actual: false }));
  out.push({ body: x.body, at: ant.length ? ant.at(-1)!.at : x.creado, actual: true });
  return out.reverse();
}

/* Voto + / − en una publicación (en un comentario, solo +): uno por persona; el mismo toque lo quita; el otro signo lo cambia; lo propio no
   se vota; si otra cuenta del mismo dispositivo ya votó, el voto queda callado (no mueve nada). Lo decide la base (com_votar). */
export async function votar(userId: string, kind: "post" | "comment", id: string, v: 1 | -1, device: string | null, donde: string | null): Promise<Res<{ score: number; up: number; miVoto: number }>> {
  if (!ID.test(id) || (v !== 1 && v !== -1) || (kind !== "post" && kind !== "comment")) return no("Eso ya no está.", "That is gone.");
  if (kind === "comment" && v !== 1) return no("En los comentarios solo hay «Me gusta».", "Comments only have “Like”.");
  const r = await tx(async (c) => {
    const t = kind === "post" ? await tocable(c, userId, id) : await comentarioTocable(c, userId, id);
    if (!t) return kind === "post" ? no("Esa publicación ya no está.", "That post is gone.") : no("Ese comentario ya no está.", "That comment is gone.");
    const fuera = await fueraDeSuCiudad(c, userId, t.city_id, donde);
    if (fuera) return fuera;
    if (t.autor === userId) return no("Lo tuyo lo votan los demás.", "Others vote on your posts.");
    // 29 nov (0254) · Lo de su otra cuenta (la que To'Latino juntó con esta, en cadena) también es suyo: un voto NUEVO no entra (la base tampoco lo deja:
    // com_votes_antes compara la cuenta en que terminó cada una). Quitar o cambiar el que ya tenía, sí: la fusión lo dejó sin contar y así sigue (cambiar
    // de signo no cambia si cuenta); antes, quitarlo y volver a ponerlo lo hacía contar otra vez.
    const ya = (await c.query<{ ya: boolean; suyo: boolean | null }>(`select exists (select 1 from com_votes where target_kind = $1 and target_id = $2::bigint and user_id = $3) as ya,
        cuenta_que_queda($4::uuid) = cuenta_que_queda($3::uuid) as suyo`, [kind, id, userId, t.autor])).rows[0]!;
    if (!ya.ya && ya.suyo) return no("Eso es de tu otra cuenta, la que To'Latino juntó con esta: lo votan los demás.", "That's from your other account, the one To'Latino merged into this one: others vote on it.");
    // 5d · Sanción y límite del día: solo un voto nuevo cuenta para el límite (quitar o cambiar el tuyo siempre se puede).
    const ef = await efectoSancion(c, userId);
    if (!ef.votar) return noPuede(ef, { es: "votar", en: "vote" });
    if (!ya.ya) {
      const lim = await limiteDia(c, userId, "votos");
      if (!lim.ok) return lim;
    }
    const mio = (await c.query<{ v: number }>(`select com_votar($1, $2::bigint, $3, $4::smallint, $5) as v`, [kind, id, userId, v, device])).rows[0]!.v;
    const s = (await c.query<{ score: number; up: number }>(`select score, up_n as up from ${kind === "post" ? "com_posts" : "com_comments"} where id = $1::bigint`, [id])).rows[0]!;
    // 5f · Puntos de quien recibe el voto (lib/puntos.ts): solo si es + y cuenta, y nunca entre cuentas del mismo dispositivo.
    const subir = await puntosDelVoto(c, { kind, id, voter: userId, device, mio });
    return { ok: true as const, score: s.score, up: s.up, miVoto: mio, autor: t.autor, body: t.body, subir };
  });
  if (!r.ok) return r;
  if (r.subir) await recalcularRango(r.subir).catch(() => undefined);
  // Llegó a 10 votos a favor: un aviso, una vez (si baja y vuelve a 10, no se repite).
  if (r.miVoto === 1 && r.up === UMBRAL_VOTOS && r.autor) {
    const ref = `${kind}:${id}`;
    const ya = (await db().query(`select 1 from notifications where user_id = $1 and tpl = 'com_votes_10' and ref_kind = 'com_votos' and ref_id = $2`, [r.autor, ref])).rowCount;
    if (!ya) {
      await avisar(r.autor, "com_votes_10", { que: { es: kind === "post" ? "publicación" : "comentario", en: kind === "post" ? "post" : "comment" }, texto: (r.body || "").slice(0, 60) },
        { href: `/comunidad/p/${kind === "post" ? id : (await db().query<{ p: string }>(`select post_id::text as p from com_comments where id = $1::bigint`, [id])).rows[0]?.p ?? ""}`, ref: ["com_votos", ref] });
    }
  }
  // 18 dic · Me gusta (un voto a favor) a lo tuyo: un aviso agrupado por publicación o comentario («A Ana y 3 más les gustó tu publicación»), sin un push
  // por cada uno (lib/avisos-comunidad.ts). Quitar el voto no avisa.
  if (r.miVoto === 1 && r.autor) {
    const cm = kind === "post" ? null : (await db().query<{ p: string; r: string | null }>(`select post_id::text as p, parent_id::text as r from com_comments where id = $1::bigint`, [id])).rows[0];
    const yo = (await autores([userId]))(userId);
    await avisarCom(r.autor, "com_react", userId, { nombre: nombreConMarca(yo.nombre, yo.anfitrion), grupo: `v:${kind}:${id}`, texto: (r.body || "").slice(0, 60), que: kind === "post" ? { es: "publicación", en: "post" } : { es: "comentario", en: "comment" },
      href: kind === "post" ? `/comunidad/p/${id}` : `/comunidad/p/${cm?.p ?? ""}${cm?.r ? `?r=${cm.r}` : ""}#c${id}`, ref: [kind === "post" ? "com_post" : "com_comment", id] });
  }
  return { ok: true, score: r.score, up: r.up, miVoto: r.miVoto };
}

/* «Me sirvió»: solo quien preguntó, sobre un comentario raíz de otra persona. Marca RESUELTA y la mejor respuesta (una; se puede cambiar). */
export async function meSirvio(userId: string, postId: string, commentId: string): Promise<Res<{ mejor: string }>> {
  if (!ID.test(postId) || !ID.test(commentId)) return no("Esa publicación ya no está.", "That post is gone.");
  const r = await tx(async (c) => {
    const p = await tocable(c, userId, postId);
    if (!p) return no("Esa publicación ya no está.", "That post is gone.");
    if (p.autor !== userId || p.kind !== "pregunta") return no("Solo quien preguntó marca la respuesta que le sirvió.", "Only the person who asked can mark the answer that helped.");
    await c.query(`select 1 from com_posts where id = $1::bigint for update`, [p.id]);
    const cm = await comentarioTocable(c, userId, commentId);
    if (!cm || cm.post !== p.id || cm.parent) return no("Ese comentario ya no está.", "That comment is gone.");
    if (cm.autor === userId) return no("Marca la respuesta de un vecino, no la tuya.", "Mark a neighbor's answer, not yours.");
    // 29 nov (0256 · LAUNCH 9b «Fusión 0254: lo que queda», (1)) · Ni la de su otra cuenta (la que To'Latino juntó con esta, en cadena: cuenta_que_queda
    // de las dos es la misma): sería su propia respuesta, con sus +10. La base tampoco la deja (com_posts_mejor).
    if ((await c.query<{ s: boolean | null }>(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s`, [cm.autor, userId])).rows[0]?.s)
      return no("Esa respuesta es de tu otra cuenta, la que To'Latino juntó con esta: marca la de un vecino.", "That answer is from your other account, the one To'Latino merged into this one: mark a neighbor's answer.");
    const antes = (await c.query<{ b: string | null }>(`select best_comment_id::text as b from com_posts where id = $1::bigint`, [p.id])).rows[0]!.b;
    if (antes === cm.id) return { ok: true as const, mejor: cm.id, nuevo: false, autor: cm.autor, body: p.body };
    await c.query(`update com_posts set best_comment_id = $2::bigint where id = $1::bigint`, [p.id, cm.id]);
    // 5f · +10 a quien respondió («Me sirvió»); al cambiarla, el asiento inverso a la anterior (lib/puntos.ts).
    const subir = await puntosMejorRespuesta(c, { post: p.id, asker: userId, antes, ahora: cm.id, autor: cm.autor });
    return { ok: true as const, mejor: cm.id, nuevo: true, autor: cm.autor, body: p.body, subir };
  });
  if (!r.ok) return r;
  if ("subir" in r && r.subir) await recalcularRango(r.subir).catch(() => undefined);
  if (r.nuevo) {
    const ya = (await db().query(`select 1 from notifications where user_id = $1 and tpl = 'com_best' and ref_kind = 'com_comment' and ref_id = $2`, [r.autor, r.mejor])).rowCount;
    if (!ya) {
      const yo = (await autores([userId]))(userId);
      await avisarCom(r.autor, "com_best", userId, { nombre: nombreConMarca(yo.nombre, yo.anfitrion), grupo: null, texto: r.body.slice(0, 60), href: `/comunidad/p/${postId}#c${r.mejor}`, ref: ["com_comment", r.mejor] });
    }
  }
  return { ok: true, mejor: r.mejor };
}

/* Encuesta: un voto por persona y por aparato, no se cambia; abierta hasta su cierre (la base también lo impone). Devuelve los % del servidor. A quien ya no puede votar porque se votó desde su
   aparato (lib/voto-aparato.ts), no: los ve al cerrar, porque con pocos votos dirían qué votó la otra persona. */
type VotoEnc = { ok: true; encuesta: NonNullable<Pub["encuesta"]> } | (Extract<Res, { ok: false }> & { encuesta?: NonNullable<Pub["encuesta"]> });
export async function votarEncuesta(userId: string, id: string, opt: number, device: string | null, donde: string | null): Promise<VotoEnc> {
  if (!ID.test(id) || !Number.isInteger(opt) || opt < 0 || opt > 3) return no("Esa encuesta ya no está.", "That poll is gone.");
  return tx(async (c) => {
    const p = await tocable(c, userId, id);
    if (!p || p.kind !== "encuesta" || opt >= p.opts) return no("Esa encuesta ya no está.", "That poll is gone.");
    const fuera = await fueraDeSuCiudad(c, userId, p.city_id, donde);
    if (fuera) return fuera;
    if (!p.abierta) return no("Esta encuesta ya cerró.", "This poll is closed.");
    await candadoEncuesta(c, "comunidad", id);
    const v = (await c.query<{ mio: boolean; aparato: boolean }>(
      `select exists (select 1 from com_poll_votes m where m.post_id = $1::bigint and m.user_id = $2::uuid) as mio,
              exists (select 1 from com_poll_votes va where va.post_id = $1::bigint and ${DE_SU_APARATO_SQL("va.user_id", "$2::uuid", "$3::uuid")}) as aparato`, [id, userId, device])).rows[0]!;
    if (v.mio) return no("Ya votaste: tu voto no se cambia.", "You already voted: your vote is final.");
    if (!v.aparato) {
      const r = await c.query(`insert into com_poll_votes (post_id, user_id, opt) values ($1::bigint, $2, $3) on conflict do nothing`, [id, userId, opt]);
      if (!r.rowCount) return no("Ya votaste: tu voto no se cambia.", "You already voted: your vote is final.");
    }
    const x = (await c.query<{ opts: string[]; conteo: number[]; cierra: string; cerrada: boolean }>(
      `select poll_options as opts, poll_counts as conteo, ${ISO("poll_ends_at")} as cierra, poll_ends_at <= now() as cerrada from com_posts where id = $1::bigint`, [id])).rows[0]!;
    if (v.aparato) return { ...no(YA_VOTO_APARATO.es, YA_VOTO_APARATO.en), encuesta: encuesta(x.opts, x.conteo, null, x.cierra, x.cerrada, true) };
    return { ok: true as const, encuesta: encuesta(x.opts, x.conteo, opt, x.cierra, x.cerrada) };
  }).catch((e) => {
    if (/ya cerró/.test(String(e?.message))) return no("Esta encuesta ya cerró.", "This poll is closed.");
    throw e;
  });
}

/* Guardar / quitar de guardados (USR-FAVORITOS › publicaciones). */
export async function guardar(userId: string, id: string): Promise<Res<{ guardada: boolean }>> {
  if (!ID.test(id)) return no("Esa publicación ya no está.", "That post is gone.");
  return tx(async (c) => {
    if (!(await tocable(c, userId, id))) return no("Esa publicación ya no está.", "That post is gone.");
    const d = await c.query(`delete from com_saves where post_id = $1::bigint and user_id = $2`, [id, userId]);
    if (d.rowCount) return { ok: true as const, guardada: false };
    await c.query(`insert into com_saves (post_id, user_id) values ($1::bigint, $2) on conflict do nothing`, [id, userId]);
    return { ok: true as const, guardada: true };
  });
}

/* ── Barrido (lib/barrido.ts «cerrarEncuestas») ── Las encuestas que vencieron se cierran y el resultado se avisa una vez a quien la
   publicó y a quienes votaron. poll_closed_at se marca en la misma sentencia que las elige: dos barridos a la vez no avisan dos veces. */
export async function barrerEncuestas() {
  const L = (await db().query<{ id: string; body: string; opts: string[]; conteo: number[]; autor: string | null; status: string }>(
    `update com_posts p set poll_closed_at = now()
      where p.id in (select x.id from com_posts x where x.kind = 'encuesta' and x.poll_closed_at is null and x.poll_ends_at <= now() order by x.poll_ends_at limit 200 for update skip locked)
      returning p.id::text, p.body, p.poll_options as opts, p.poll_counts as conteo, p.author_user_id::text as autor, p.status`)).rows;
  for (const p of L) {
    if (p.status !== "visible") continue;
    const total = p.conteo.reduce((a, x) => a + x, 0), pc = porcentajes(p.conteo), max = Math.max(0, ...p.conteo);
    const gana = p.opts.filter((_, i) => total && p.conteo[i] === max);
    const res = (es: boolean) => !total ? (es ? "Nadie votó." : "Nobody voted.")
      : gana.length > 1 ? (es ? `Empate entre ${gana.map((g) => `«${g}»`).join(" y ")}, de ${total} ${total === 1 ? "voto" : "votos"}.` : `Tie between ${gana.map((g) => `«${g}»`).join(" and ")}, of ${total} ${total === 1 ? "vote" : "votes"}.`)
      : (es ? `Ganó «${gana[0]}» con ${pc[p.conteo.indexOf(max)]}% de ${total} ${total === 1 ? "voto" : "votos"}.` : `«${gana[0]}» won with ${pc[p.conteo.indexOf(max)]}% of ${total} ${total === 1 ? "vote" : "votes"}.`);
    // Quienes votaron (sin quien tenga un bloqueo con quien la publicó: el aviso trae su texto).
    const quienes = (await db().query<{ u: string }>(`select v.user_id::text as u from com_poll_votes v where v.post_id = $1::bigint and ${sinBloqueos("$2::uuid", "v.user_id")}`, [p.id, p.autor])).rows.map((x) => x.u);
    const texto = p.body.slice(0, 60);
    await avisarMuchos([...(p.autor ? [p.autor] : []), ...quienes], "com_poll_closed", { es: { texto, resultado: res(true) }, en: { texto, resultado: res(false) } }, { href: `/comunidad/p/${p.id}`, ref: ["com_post", p.id], actor: p.autor });
  }
  return { cerradas: L.length };
}
