import "server-only";
import { avisar } from "./avisos";
import { db } from "./db";

/* S-71 · Cuando el negocio cambia de dueño, la base vacía el panel de los demás (1246, equipo_cambio_de_dueno) y aquí se le dice a cada persona, una vez. Lo corre el barrido:
   así avisa igual la transferencia, el reclamo y la unión. Si el dueño nuevo ya le dijo qué puede hacer, ese aviso le llega aparte y este ya no hace falta. */
export async function avisarCambioDeDueno(): Promise<number> {
  const L = (await db().query<{ id: string; uid: string; bid: string; negocio: string; n: string }>(
    `select m.id::text, m.user_id::text as uid, m.business_id as bid, b.name as negocio, extract(epoch from m.partes_antes_at)::bigint::text as n from equipo_hoy e join business_members m on m.id = e.member_id join businesses b on b.id = m.business_id
      where m.partes_antes_at > now() - interval '1 day' and m.panel_said_at is null
        and not exists (select 1 from notif_once k where k.key = 'dueno_nuevo:' || m.id::text || ':' || extract(epoch from m.partes_antes_at)::bigint::text || ':' || m.user_id::text) limit 200`)).rows;
  for (const m of L) await avisar(m.uid, "equipo_dueno_nuevo", { negocio: m.negocio }, { href: `/n/${m.bid}`, ref: ["business", m.bid], unaVez: `dueno_nuevo:${m.id}:${m.n}` });
  return L.length + (await avisarPorteros());
}

/* KG · Y a cada portero (1248): si termina el evento de esa noche o si por ahora ya no escanea. Quien ya recibió su puerta de vuelta no lo necesita. */
async function avisarPorteros(): Promise<number> {
  const L = (await db().query<{ id: string; uid: string; bid: string; negocio: string; n: string; evento: { es: string; en: string } | null }>(
    `select f.id::text, f.user_id::text as uid, f.business_id as bid, b.name as negocio, extract(epoch from f.owner_change_at)::bigint::text as n,
            (select e.title from events e join event_dates d on d.event_id = e.id where e.business_id = f.business_id and e.status in ('live', 'paused') and d.status = 'scheduled' and (f.scope = 'all' or e.id = any(f.event_ids))
                and now() < portero_hasta(f.owner_change_at, d.id) order by d.starts_at limit 1) as evento
       from door_staff f join businesses b on b.id = f.business_id
      where f.status = 'active' and f.owner_change_at > now() - interval '1 day' and f.user_id is distinct from b.owner_user_id
        and not exists (select 1 from notif_once k where k.key = 'puerta_dueno:' || f.id::text || ':' || extract(epoch from f.owner_change_at)::bigint::text || ':' || f.user_id::text) limit 200`)).rows;
  for (const f of L) await avisar(f.uid, f.evento ? "puerta_dueno_nuevo_hoy" : "puerta_dueno_nuevo", { negocio: f.negocio, ...(f.evento ? { evento: f.evento } : {}) }, { href: "/puerta", ref: ["door_staff", f.id], unaVez: `puerta_dueno:${f.id}:${f.n}` });
  return L.length;
}
