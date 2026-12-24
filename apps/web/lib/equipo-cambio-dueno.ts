import "server-only";
import { avisar } from "./avisos";
import { db } from "./db";

/* S-71 · Cuando el negocio cambia de dueño, la base vacía el panel de los demás (1246, equipo_cambio_de_dueno) y aquí se le dice a cada persona, una vez. Lo corre el barrido:
   así avisa igual la transferencia, el reclamo y la unión. Si el dueño nuevo ya le dijo qué puede hacer, ese aviso le llega aparte y este ya no hace falta. */
export async function avisarCambioDeDueno(): Promise<number> {
  const L = (await db().query<{ id: string; uid: string; bid: string; negocio: string; n: string }>(
    `select m.id::text, m.user_id::text as uid, m.business_id as bid, b.name as negocio, extract(epoch from m.partes_antes_at)::bigint::text as n from business_members m join businesses b on b.id = m.business_id
      where m.partes_antes_at > now() - interval '1 day' and m.status = 'active' and m.user_id is not null and m.panel_said_at is null and m.panel_off_at is null
        and not exists (select 1 from notif_once k where k.key = 'dueno_nuevo:' || m.id::text || ':' || extract(epoch from m.partes_antes_at)::bigint::text || ':' || m.user_id::text) limit 200`)).rows;
  for (const m of L) await avisar(m.uid, "equipo_dueno_nuevo", { negocio: m.negocio }, { href: `/n/${m.bid}`, ref: ["business", m.bid], unaVez: `dueno_nuevo:${m.id}:${m.n}` });
  return L.length;
}
