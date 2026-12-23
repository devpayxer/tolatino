import "server-only";
import { db } from "./db";

/* Seguridad · S-47 · Lo que ve de su foto quien la subió cuando no se publicó. Una rechazada no enseña su imagen a quien la subió, en ningún lado: en su lugar
   va cuándo la subió, dónde y cuál era de las que iban juntas (dondeSubio). El equipo la ve con su caso abierto, como siempre.
   La que sigue en revisión sí la enseña (seVe), mientras su contenido no se haya rechazado. La misma condición decide la dirección
   (app/api/medios/revision/[id]) y la pantalla (lib/apelaciones.ts). Guardián retenidoSeConserva. */
export const seVe = (m: "m" | "media") => `(${m}.status = 'review' and not retencion_viva(${m}.id) and not exists (select 1 from photo_reviews pr where pr.sha256 = ${m}.sha256 and pr.decision = 'rechazar'))`;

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
};
/* La que todavía no estaba en ningún lugar (se decide al subirla, antes de ponerla): su cuenta. */
const CUENTA: Bi = { es: "Subida desde tu cuenta", en: "Uploaded from your account" };

/* Cuándo y dónde subió cada foto suya, y cuál era de las que puso juntas en esa publicación, reseña, evento o pedido (las que ella misma quitó no cuentan;
   las fotos de un negocio no van «juntas»: 1 de 1). Solo las de quien pregunta. */
export async function dondeSubio(userId: string, ids: string[]): Promise<Map<string, DondeSubio>> {
  if (!ids.length) return new Map();
  const R = (await db().query<{ id: string; k: string; at: string; nombre: string | null; n: number; de: number }>(
    `select m.id::text, m.owner_kind as k, m.created_at as at, b.name as nombre, coalesce(j.n, 1)::int as n, coalesce(j.de, 1)::int as de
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
  return new Map(R.map((x) => [x.id, { subida: new Date(x.at).toISOString(), lugar: LUGAR[x.k]?.(x.nombre) ?? CUENTA, n: x.n, de: x.de }]));
}
