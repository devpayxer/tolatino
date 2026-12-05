import "server-only";
import { auditar, type Staff } from "./admin";
import { tx } from "./db";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-12h3 · Super Admin › el detalle de un envío › «Revocar el link» (plan repartidor-envios-mandao.md §5.3). El equipo con «Transacciones › aprobar», en
   las ciudades de su rol, revoca un link VIVO del envío (el de la otra persona, el de quien envía o el de «Compartir»): deja de abrir y la persona lo
   dice como cualquier link vencido («Este link ya no abre»). Con su motivo (3 a 200 letras) y su auditoría, en la misma transacción. Lo suyo (su persona,
   o un negocio suyo) lo decide otra persona del equipo. Quien pide, y su negocio, revocan por revocarLink (lib/reparto-envios.ts); esto es solo del equipo. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/;

export async function revocarLinkEquipo(s: Staff, linkId: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no revoca links.", "Your role doesn't revoke links.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se revoca el link (de 3 a 200 letras).", "Write why the link is revoked (3 to 200 characters).");
  if (!ID.test(String(linkId ?? ""))) return no("Ese link ya no está.", "That link is no longer there.");
  return tx(async (c) => {
    const k = (await c.query<{ id: string; rol: string; numero: string; ciudad: string; pide: string; negocio: string | null; usuarios: string[] | null; vivo: boolean }>(
      `select k.id::text, k.role as rol, o.number as numero, k.city_id as ciudad, sh.requested_by::text as pide, sh.business_id as negocio,
              array(select d.user_id::text from delivery_legs l join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where l.operation_id = k.operation_id) as usuarios,
              (k.revoked_at is null and k.expires_at > now()) as vivo
         from shipment_links k join shipments sh on sh.operation_id = k.operation_id join operations o on o.id = k.operation_id
        where k.id = $1::bigint and ($2::text[] is null or k.city_id = any($2::text[])) for update of k`, [linkId, s.cities.length ? s.cities : null])).rows[0];
    if (!k || !k.vivo) return no("Ese link ya no está o ya no abre.", "That link is gone or no longer opens.");
    if (await esSuPersona(c, s.id, k.pide, ...(k.usuarios ?? []))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
    if (await esSuNegocio(c, s.id, k.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
    await c.query(`update shipment_links set revoked_at = now(), revoked_by = $2::uuid where id = $1::bigint and revoked_at is null`, [k.id, s.id]);
    await auditar(c, { actor: s.id, action: "reparto.link.revocar", targetKind: "shipment_link", targetId: k.id, city: k.ciudad, before: { rol: k.rol, envio: k.numero }, after: { revocado: true }, reason: m });
    return { ok: true as const };
  });
}
