import "server-only";
import { db } from "./db";
import { ISO, autores, sinBloqueos } from "./comunidad";
import type { Anf } from "./comunidad-comun";

/* Inicio › «El barrio está hablando» (variante A del diseño «Comunidad en Inicio»; comparación BU: Nextdoor abre con las conversaciones del barrio,
   Reddit pone lo más votado arriba). Corre SOLO en el servidor y devuelve lo mínimo que cualquiera puede ver, también quien no tiene cuenta:
   - las 3 preguntas de la ciudad con más votos: primero las de hoy y, si faltan, las más votadas de los últimos 7 días, cada una con su respuesta más votada (la primera) y los conteos;
   - de cada autor, solo lo que ya sale en el muro: nombre corto, iniciales y rango. Nunca su id, su foto ni un enlace a su perfil;
   - quiénes están activos hoy: un número y las iniciales de quienes ya publicaron en el muro (sin ids);
   - las monedas de bienvenida y el nombre del primer rango, tal como los tiene el equipo en la base (coin_rules.welcome y ranks nivel 1).
   Misma visibilidad que el muro: publicación visible y ya publicada, autor activo o silenciado (no suspendido ni bloqueado), sin lo que quien mira
   bloqueó o silenció (sinBloqueos; sin cuenta no hay bloqueos) y sin lo que ocultó para sí (com_hidden_for). Una consulta por cosa, con límite, sin N+1. */
type Bi = { es: string; en: string };
/* `foto` es la foto pública que el autor ya tiene en el muro (users.photo_url); sin foto, el avatar usa sus iniciales. */
export type AutorBarrio = { nombre: string; ini: string; foto: string | null; rango: Bi; anf: Anf };
export type RespuestaBarrio = AutorBarrio & { texto: string; votos: number };
export type HiloBarrio = { id: string; at: string; texto: string; autor: AutorBarrio; votos: number; respuestas: number; top: RespuestaBarrio | null };
/* activos y respHoy son los de hoy; si hoy dan 0, los de la semana (activosSemana / respSemana = true). */
export type BarrioHablando = { activos: number; activosSemana: boolean; respHoy: number; respSemana: boolean; caras: { ini: string; foto: string | null }[]; hilos: HiloBarrio[]; monedas: number; rangos: Bi[] };

const ACTIVO = (u: string) => `cuenta_estado(${u}.status, ${u}.status_until) in ('active', 'muted')`;
const corta = (s: string, n: number) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

/* El día de hoy es el de la costa este (como el resto de la Comunidad). */
const HOY = `(select date_trunc('day', now() at time zone z.tz) at time zone z.tz from zona_ciudad($1) z(tz))`; // la medianoche de la ciudad ($1), una vez por consulta
/* Vecinos activos y respuestas de hoy (y, si hoy dan 0, de los últimos 7 días): agregados por ciudad, 60 s en memoria (no cambian por quien mira). */
const DESDE_SEM = `(now() - interval '7 days')`;
/* 16 dic · Vecino activo = el que entró a la app en ese plazo o el que preguntó o respondió en la ciudad (antes solo contaba la entrada: con
   preguntas y respuestas de hoy salía «0 vecinos» si nadie tenía la marca de la última entrada). Solo cuentas activas, cada una una vez. */
const VECINOS = (desde: string) => `select count(*)::int as n from (
    select u.id from users u where u.home_city_id = $1 and u.phone_verified_at is not null and u.last_seen_at >= ${desde}
    union select p.author_user_id from com_posts p where p.city_id = $1 and p.status = 'visible' and p.author_kind = 'user' and p.publish_at >= ${desde} and p.publish_at <= now()
    union select c.author_user_id from com_comments c where c.city_id = $1 and c.status = 'visible' and c.created_at >= ${desde}
  ) z join users u on u.id = z.id and ${ACTIVO("u")}`;
const VECINOS_HOY = VECINOS(HOY);
const VECINOS_SEM = VECINOS(DESDE_SEM);
const RESP_HOY = `select count(*)::int as n from com_comments c where c.city_id = $1 and c.status = 'visible' and c.created_at >= ${HOY}`;
const RESP_SEM = `select count(*)::int as n from com_comments c where c.city_id = $1 and c.status = 'visible' and c.created_at >= ${DESDE_SEM}`;
type Ag = { at: number; n: number; nSem: boolean; r: number; rSem: boolean };
const ACT = new Map<string, Ag>();
async function agregadosHoy(ciudad: string): Promise<Ag> {
  const h = ACT.get(ciudad), ahora = Date.now();
  if (h && ahora - h.at < 60_000) return h;
  const [u, c] = await Promise.all([db().query<{ n: number }>(VECINOS_HOY, [ciudad]), db().query<{ n: number }>(RESP_HOY, [ciudad])]);
  let n = u.rows[0]?.n ?? 0, r = c.rows[0]?.n ?? 0, nSem = false, rSem = false;
  if (n === 0) { n = (await db().query<{ n: number }>(VECINOS_SEM, [ciudad])).rows[0]?.n ?? 0; nSem = true; }
  if (r === 0) { r = (await db().query<{ n: number }>(RESP_SEM, [ciudad])).rows[0]?.n ?? 0; rSem = true; }
  const v = { at: ahora, n, nSem, r, rSem };
  if (ACT.size > 200) ACT.clear();
  ACT.set(ciudad, v);
  return v;
}

export async function barrioHablando(ciudad: string, viewer: string | null): Promise<BarrioHablando> {
  const [H, F, R, M, ag] = await Promise.all([
    db().query<{ id: string; at: string; body: string; autor: string; votos: number; resp: number; t_autor: string | null; t_body: string | null; t_votos: number | null }>(
      // 16 dic · Siempre que haya, 3 preguntas: primero las de la semana (las de hoy arriba, luego las más votadas) y, si faltan (una ciudad que
      // empieza o una semana tranquila), las más destacadas de antes, con su «hace N días». Dos tramos, cada uno por su índice (recientes y hot).
      `with base as not materialized (select p.id, p.publish_at, p.score, p.hot from com_posts p join users u on u.id = p.author_user_id and ${ACTIVO("u")}
          where p.city_id = $1 and p.kind = 'pregunta' and p.author_kind = 'user' and p.status = 'visible' and p.publish_at <= now()
            and ${sinBloqueos("p.author_user_id", "$2::uuid")}
            and not exists (select 1 from com_hidden_for h where h.user_id = $2::uuid and h.target_kind = 'post' and h.target_id = p.id)),
        c as ((select id, 0 as t, (publish_at >= ${HOY}) as hoy, score, publish_at from base where publish_at > ${DESDE_SEM}
                order by (publish_at >= ${HOY}) desc, score desc, publish_at desc, id desc limit 3)
              union all
              (select id, 1, false, score, publish_at from base where publish_at <= ${DESDE_SEM} order by hot desc, id desc limit 3))
       select p.id::text, ${ISO("p.publish_at")} as at, p.body, p.author_user_id::text as autor, p.score as votos, p.comments_n as resp,
              t.author_user_id::text as t_autor, t.body as t_body, t.score as t_votos
         from c join com_posts p on p.id = c.id
         left join lateral (select x.author_user_id, x.body, x.score from com_comments x join users cu on cu.id = x.author_user_id and ${ACTIVO("cu")}
                             where x.post_id = p.id and x.parent_id is null and x.status = 'visible' and ${sinBloqueos("x.author_user_id", "$2::uuid")}
                               and not exists (select 1 from com_hidden_for h where h.user_id = $2::uuid and h.target_kind = 'comment' and h.target_id = x.id)
                             order by x.score desc, x.id limit 1) t on true
        order by c.t, c.hoy desc, c.score desc, c.publish_at desc, p.id desc limit 3`, [ciudad, viewer]),
    db().query<{ autor: string }>(
      `select a.autor::text from (select p.author_user_id as autor, max(p.publish_at) as at
          from (select * from (select author_user_id, publish_at from com_posts where city_id = $1 and status = 'visible' and author_kind = 'user' and publish_at <= now() and publish_at > ${DESDE_SEM}
                                order by publish_at desc, id desc limit 12) a
                  union all select * from (select author_user_id, created_at from com_comments where city_id = $1 and status = 'visible' and created_at > ${DESDE_SEM}
                                order by created_at desc, id desc limit 12) b) p
         group by p.author_user_id) a join users u on u.id = a.autor and ${ACTIVO("u")} where ${sinBloqueos("a.autor", "$2::uuid")} order by a.at desc limit 5`, [ciudad, viewer]),
    db().query<{ level: number; name: Bi }>(`select level, name from ranks where level between 1 and 10`),
    db().query<{ n: number }>(`select case when enabled then coins else 0 end as n from coin_rules where key = 'welcome'`),
    agregadosHoy(ciudad),
  ]);
  const nombres = new Map(R.rows.map((r) => [r.level, r.name] as const));
  const rangoDe = (n: number): Bi => nombres.get(Math.min(10, Math.max(1, n))) ?? nombres.get(1) ?? { es: "Recluta", en: "Recruit" };
  const A = await autores([...H.rows.flatMap((x) => [x.autor, x.t_autor]), ...F.rows.map((x) => x.autor)].filter((x): x is string => !!x));
  return {
    activos: ag.n, activosSemana: ag.nSem, respHoy: ag.r, respSemana: ag.rSem, caras: F.rows.slice(0, ag.n).map((x) => { const a = A(x.autor); return { ini: a.ini, foto: a.foto }; }), monedas: M.rows[0]?.n ?? 0, rangos: Array.from({ length: 10 }, (_, i) => rangoDe(i + 1)),
    hilos: H.rows.map((x) => { const a = A(x.autor), t = x.t_autor && x.t_body ? A(x.t_autor) : null;
      return { id: x.id, at: x.at, texto: corta(x.body, 240), autor: { nombre: a.nombre, ini: a.ini, foto: a.foto, rango: rangoDe(a.rango), anf: a.anfitrion ?? null }, votos: x.votos, respuestas: x.resp,
        top: t && x.t_body ? { nombre: t.nombre, ini: t.ini, foto: t.foto, rango: rangoDe(t.rango), anf: t.anfitrion ?? null, texto: corta(x.t_body, 300), votos: x.t_votos ?? 0 } : null }; }),
  };
}
