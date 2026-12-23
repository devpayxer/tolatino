import "server-only";
import { AsyncResource } from "node:async_hooks";
import { Client } from "pg";
import { db } from "./db";
import { ID, sinBloqueos } from "./comunidad";

/* 16 dic (mandato «Comunidad») · Comunidad en vivo con SSE propio, el MISMO patrón que lib/mensajes-vivo.ts (guardianes mensajesEnVivo y
   comunidadEnVivo): UNA conexión por proceso hace LISTEN 'comunidad' (los disparadores de 0476 avisan con lo mínimo: ids, el tipo de publicación,
   qué pasó y las cifras de votos que ya son públicas en el hilo; nunca el texto) y reparte a los SSE abiertos (/api/comunidad/vivo) por clave
   acotada: «c:<ciudad>» para el muro y «p:<publicación>» para su hilo. El autor viaja SOLO entre la base y este proceso para no repartir a quien
   tiene un bloqueo o silencio con esa persona (las mismas reglas que sinBloqueos); la ruta nunca lo manda al navegador. */
/* 17 dic (0481) · El muro también se pone al día: cm trae la ciudad de la publicación (ci, null si no está visible y publicada), su cantidad de
   comentarios (n) y quién la publicó (pa, solo para filtrar); voto de la publicación trae su ciudad. De un cm se saca para el muro SOLO la cifra
   («n»: publicación y cantidad), nunca el comentario. */
export type AvisoCom =
  | { k: "pub"; ci: string; p: string; t: string; a: string }
  | { k: "cm"; ci: string | null; p: string; c: string; r: string | null; e: "n" | "e" | "b"; n: number | null; a: string; pa: string }
  | { k: "voto"; ci: string | null; p: string; c: string | null; u: number; d: number; s: number; a: string }
  | { k: "n"; ci: string; p: string; n: number; a: string; pa: string };
type Cb = (x: AvisoCom) => void;
const subs = new Map<string, Set<Cb>>();
let cliente: Client | null = null, conectando: Promise<void> | null = null, espera = 1000;
const CIUDAD = /^[a-z0-9-]{1,40}$/, AUTOR = /^([0-9a-f-]{36})?$/, TIPO = /^[a-z]{1,20}$/;
const num = (x: unknown) => (Number.isSafeInteger(x) ? (x as number) : null);

function leer(pl: string | undefined): AvisoCom | null {
  try {
    const x = JSON.parse(pl ?? "") as Record<string, unknown>;
    const p = String(x.p), a = String(x.a ?? ""), pa = String(x.pa ?? "");
    if (!ID.test(p) || !AUTOR.test(a) || !AUTOR.test(pa)) return null;
    // La ciudad, si viene, tiene que ser válida; si no viene (o es null), el aviso no va a ningún muro.
    if (x.ci != null && !CIUDAD.test(String(x.ci))) return null;
    const ci = x.ci == null ? null : String(x.ci);
    if (x.k === "pub" && CIUDAD.test(String(x.ci)) && TIPO.test(String(x.t))) return { k: "pub", ci: String(x.ci), p, t: String(x.t), a };
    if (x.k === "cm" && ID.test(String(x.c)) && (x.r == null || ID.test(String(x.r))) && (x.e === "n" || x.e === "e" || x.e === "b"))
      return { k: "cm", ci, p, c: String(x.c), r: x.r == null ? null : String(x.r), e: x.e, n: num(x.n), a, pa };
    if (x.k === "voto" && (x.c == null || ID.test(String(x.c)))) {
      const u = num(x.u), d = num(x.d), s = num(x.s);
      // El voto de un comentario nunca va al muro: sin ciudad.
      if (u != null && d != null && s != null) return { k: "voto", ci: x.c == null ? ci : null, p, c: x.c == null ? null : String(x.c), u, d, s, a };
    }
  } catch { /* un aviso roto no se reparte */ }
  return null;
}
/* 16 dic · Si la escucha de la base se cae y vuelve, las pantallas abiertas se perdieron lo de en medio: cada una recibe «listo» para traerlo. */
let huboCaida = false;
const alVolver = new Set<() => void>();
export function alReconectarComunidad(cb: () => void): () => void { alVolver.add(cb); return () => { alVolver.delete(cb); }; }
function repartir(clave: string, x: AvisoCom) { for (const f of subs.get(clave) ?? []) { try { f(x); } catch { /* una pantalla cerrada no rompe a las demás */ } } }

async function conectar(): Promise<void> {
  if (cliente || conectando || process.env.NEXT_PHASE === "phase-production-build") return conectando ?? undefined;
  conectando = (async () => {
    try {
      const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000, keepAlive: true });
      c.on("notification", (m) => {
        if (m.channel !== "comunidad") return;
        const x = leer(m.payload);
        if (!x) return;
        // A quién le toca: la publicación nueva, al muro de su ciudad; lo del hilo (comentarios y votos), a quien mira esa publicación; y al muro de
        // su ciudad (17 dic), los votos de la publicación y la cantidad de comentarios (sin el comentario: un aviso «n» aparte).
        if (x.k === "pub") return repartir(`c:${x.ci}`, x);
        repartir(`p:${x.p}`, x);
        if (x.k === "voto" && x.ci && x.c === null) repartir(`c:${x.ci}`, x);
        if (x.k === "cm" && x.ci && x.n != null && x.e !== "e") repartir(`c:${x.ci}`, { k: "n", ci: x.ci, p: x.p, n: x.n, a: x.a, pa: x.pa });
      });
      const caer = () => { if (cliente !== c) return; cliente = null; huboCaida = true; c.end().catch(() => undefined); if (subs.size) setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000)); };
      c.on("error", caer); c.on("end", caer);
      await c.connect();
      await c.query("listen comunidad");
      cliente = c; espera = 1000;
      if (huboCaida) { huboCaida = false; for (const f of alVolver) { try { f(); } catch { /* una pantalla cerrada no rompe a las demás */ } } }
      (c as unknown as { connection?: { stream?: { unref?: () => void } } }).connection?.stream?.unref?.();
    } catch {
      setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000));
    } finally { conectando = null; }
  })();
  return conectando;
}

/* Escuchar el muro de una ciudad (c:<id>) o el hilo de una publicación (p:<id>); devuelve cómo dejar de escuchar. */
export function escucharComunidad(clave: string, cb: Cb): () => void {
  const f: Cb = AsyncResource.bind(cb); // S-28 · en el contexto de la petición que escucha
  let s = subs.get(clave);
  if (!s) subs.set(clave, (s = new Set()));
  s.add(f);
  void conectar();
  return () => { const x = subs.get(clave); if (!x) return; x.delete(f); if (!x.size) subs.delete(clave); };
}
export const escuchandoComunidad = () => cliente != null;

/* El acceso de quien abre el canal, UNA vez al conectarse (dos consultas por conexión, ninguna por aviso):
   - con publicación: la misma regla que el hilo (postPara en comunidad-hilo.ts): publicada, visible (u oculta, solo su autor), sin bloqueo ni
     silencio con quien publicó y sin «ya no lo ves»; si no, null (la ruta responde 404).
   - ocultos: las personas que el hilo y el muro le esconden (sinBloqueos: a quien bloqueó o silenció, y quien la bloqueó); sus avisos no le llegan.
   - ocultosCm: los comentarios de esa publicación que marcó «ya no lo ves» (com_hidden_for).
   - ocultosPub: las publicaciones que marcó «ya no lo ves» (para el muro: ni sus votos ni su cuenta de comentarios).
   Si alguien bloquea durante la conexión, la pantalla igual trae todo por su camino de siempre, que vuelve a revisar el acceso. */
export const TOPE_OCULTOS = 5000;
export async function accesoVivo(viewer: string, post: string | null): Promise<{ ocultos: Set<string>; ocultosCm: Set<string>; ocultosPub: Set<string> } | null> {
  if (post != null && !ID.test(post)) return null;
  const [P, O, H, HP] = await Promise.all([
    post == null ? Promise.resolve(true) : db().query(
      `select 1 from com_posts p
        where p.id = $2::bigint and p.publish_at <= now() and ${sinBloqueos("p.author_user_id", "$1")}
          and (p.status = 'visible' or (p.status = 'hidden' and p.author_user_id = $1))
          and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' and h.target_id = p.id)`, [viewer, post]).then((r) => !!r.rowCount),
    db().query<{ id: string }>(
      `select ub.target_user_id::text as id from user_blocks ub where ub.removed_at is null and ub.user_id = $1
        union select ub.user_id::text from user_blocks ub where ub.removed_at is null and ub.kind = 'block' and ub.target_user_id = $1 limit ${TOPE_OCULTOS}`, [viewer]),
    post == null ? Promise.resolve({ rows: [] as { id: string }[] }) : db().query<{ id: string }>(
      `select h.target_id::text as id from com_hidden_for h join com_comments c on c.id = h.target_id
        where h.user_id = $1 and h.target_kind = 'comment' and c.post_id = $2::bigint`, [viewer, post]),
    // 17 dic · Las publicaciones que marcó «ya no lo ves»: sus votos y su cuenta de comentarios no le llegan al muro.
    db().query<{ id: string }>(`select h.target_id::text as id from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' limit ${TOPE_OCULTOS}`, [viewer]),
  ]);
  if (!P) return null;
  return { ocultos: new Set(O.rows.map((x) => x.id)), ocultosCm: new Set(H.rows.map((x) => x.id)), ocultosPub: new Set(HP.rows.map((x) => x.id)) };
}
