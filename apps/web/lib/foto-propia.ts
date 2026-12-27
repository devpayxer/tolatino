import "server-only";
import { db } from "./db";

/* Seguridad · S-47 · Lo que ve de su foto quien la subió cuando no se publicó. Una rechazada no enseña su imagen a quien la subió, en ningún lado: en su lugar
   va cuándo la subió, dónde y cuál era de las que iban juntas (dondeSubio). El equipo la ve con su caso abierto, como siempre.
   La que sigue en revisión sí la enseña (seVe), mientras la última decisión de su contenido no sea un rechazo (ultimaDecision). La misma condición decide la dirección
   (app/api/medios/revision/[id]) y la pantalla (lib/apelaciones.ts). Guardián retenidoSeConserva. */
export const ultimaDecision = (sha: string, col: "decision" | "motivo") => `select pr.${col} from photo_reviews pr where pr.sha256 >= ${sha} and pr.sha256 <= ${sha} and pr.decision in ('publicar', 'rechazar') order by pr.sha256, pr.id desc limit 1`;
export const seVe = (m: "m" | "media") => `(${m}.status = 'review' and not retencion_viva(${m}.id) and (${ultimaDecision(`${m}.sha256`, "decision")}) is distinct from 'rechazar')`;

type Bi = { es: string; en: string };
export type DondeSubio = { subida: string; lugar: Bi; n: number; de: number };
const LUGAR: Record<string, (n: string | null) => Bi> = {
  business: (n) => (n ? { es: `Las fotos de ${n}`, en: `Photos of ${n}` } : { es: "Las fotos de tu negocio", en: "Your business photos" }),
  logo: (n) => (n ? { es: `El logo de ${n}`, en: `Logo of ${n}` } : { es: "El logo de tu negocio", en: "Your business logo" }),
  item: () => ({ es: "Un producto o servicio de tu negocio", en: "An item or service of your business" }),
  event: (n) => (n ? { es: `Un evento de ${n}`, en: `An event of ${n}` } : { es: "Un evento", en: "An event" }),
  review: (n) => (n ? { es: `Tu reseña de ${n}`, en: `Your review of ${n}` } : { es: "Tu reseña", en: "Your review" }),
  com_post: () => ({ es: "Tu publicación de la Comunidad", en: "Your Community post" }),
  post: () => ({ es: "Una novedad de tu negocio", en: "An update from your business" }),
  member: () => ({ es: "Tu foto en el equipo", en: "Your team photo" }),
  chat: () => ({ es: "Un mensaje", en: "A message" }),
  dm: () => ({ es: "Un mensaje", en: "A message" }),
  help: () => ({ es: "Una ayuda", en: "A help request" }),
  support: () => ({ es: "Un caso de Soporte", en: "A Support case" }),
  claim: () => ({ es: "Un reclamo de negocio", en: "A business claim" }),
  request: () => ({ es: "Una solicitud", en: "A request" }),
  appointment: () => ({ es: "Una cita", en: "An appointment" }),
  trip: () => ({ es: "Un viaje", en: "A trip" }),
  delivery: () => ({ es: "Una entrega", en: "A delivery" }),
  profile: () => ({ es: "Tu foto de perfil", en: "Your profile photo" }),
};
/* De dónde es una foto desde que se sube (columnas de media, 1126): el lugar que se eligió, las que se eligieron juntas, cuál era y cuántas. Lo manda la
   pantalla (lib/subir-foto.ts fotoDe/juntas) y es solo para decirle a quien la subió qué foto es: no da permiso a nada. Un valor que no es de la lista se ignora. */
export type DeDonde = { destino: string | null; envio: string | null; orden: number | null; total: number | null };
export const CAMPOS_DE = ["foto_destino", "foto_envio", "foto_orden", "foto_total"];
export const COL_DE = "foto_destino, foto_envio, foto_orden, foto_total";
export const valoresDe = (d: DeDonde) => [d.destino, d.envio, d.orden, d.total];
export function deDonde(t: Record<string, string>, fijo: string | null = null): DeDonde {
  const k = t.foto_destino ?? "", num = (x: string | undefined) => (x && /^[1-9]\d?$/.test(x) ? Number(x) : null);
  const destino = Object.hasOwn(LUGAR, k) ? k : fijo, o = num(t.foto_orden), n = num(t.foto_total);
  const envio = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(t.foto_envio ?? "") ? t.foto_envio! : null;
  return envio && o && n && o <= n ? { destino, envio, orden: o, total: n } : { destino, envio: null, orden: null, total: null };
}
/* La que no dice de dónde es (las de antes): su cuenta. */
const CUENTA: Bi = { es: "Subida desde tu cuenta", en: "Uploaded from your account" };

/* Cuándo y dónde subió cada foto suya, y cuál era de las que puso juntas en esa publicación, reseña, evento o pedido (las que ella misma quitó no cuentan).
   La que no llegó a ponerse en ningún lado, con lo que se guardó al subirla (deDonde). Solo las de quien pregunta. */
export async function dondeSubio(userId: string, ids: string[]): Promise<Map<string, DondeSubio>> {
  if (!ids.length) return new Map();
  const R = (await db().query<{ id: string; k: string; d: string | null; at: string; nombre: string | null; n: number; de: number }>(
    `select m.id::text, m.owner_kind as k, m.foto_destino as d, m.created_at as at, b.name as nombre, coalesce(j.n, m.foto_orden, 1)::int as n, coalesce(j.de, m.foto_total, 1)::int as de
       from media m
       left join businesses b on b.id = case m.owner_kind when 'business' then m.owner_id when 'logo' then m.owner_id
              when 'review' then (select r.business_id from reviews r where r.id = entero_o_nulo(m.owner_id))
              when 'event' then (select e.business_id from events e where e.id = entero_o_nulo(m.owner_id))
              end
       left join lateral (
         select s.n, s.de from (select x.id, row_number() over (order by x.sort, x.created_at, x.id) as n, count(*) over () as de from media x
                                 where x.owner_kind = m.owner_kind and x.owner_id = m.owner_id and x.uploaded_by = m.uploaded_by
                                   and (x.id = m.id or x.status in ('visible', 'review') or x.removed_reason in ('admin', 'revision'))) s
          where s.id = m.id) j on m.owner_kind in ('com_post', 'review', 'post', 'event', 'request', 'appointment', 'help', 'trip')
      where m.id = any ($2::uuid[]) and m.uploaded_by = $1::uuid`, [userId, ids])).rows;
  return new Map(R.map((x) => [x.id, { subida: new Date(x.at).toISOString(), lugar: LUGAR[x.k]?.(x.nombre) ?? LUGAR[x.d ?? ""]?.(null) ?? CUENTA, n: x.n, de: x.de }]));
}
