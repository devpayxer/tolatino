import "server-only";
import { AsyncResource } from "node:async_hooks";
import { Client } from "pg";
import { db } from "./db";

/* A-2 · El panel del negocio en vivo (el patrón de lib/puerta-vivo.ts y lib/avisos-vivo.ts): UNA conexión por proceso hace LISTEN 'panel' (los disparadores de
   0568 avisan con lo MÍNIMO, «negocio|parte»: nunca nombres, montos ni números) y reparte a los SSE abiertos de ese negocio (/api/panel/vivo), que vuelven a
   comprobar quién mira antes de mandar nada. Si la conexión se cae se vuelve a conectar sola, y al volver todos se ponen al día (null = pudo cambiar cualquier parte). */

/* Las partes que avisan y el permiso con el que el panel ya las abre (app/panel/[id]/[[...r]]/page.tsx › ord, DET_PARTE y la sección Envíos). Una parte que no está aquí no
   se manda. Las mismas palabras que panel_parte() de 0568. */
export const PERMISO_PARTE = {
  pedidos: "ord", encargos: "ord", mercado: "ord", apartados: "ord", citas: "ord", mesas: "ord", noche: "ord", fiestas: "ord", privados: "ord", viajes: "ord",
  inscripciones: "ord", visitas: "ord", rentas: "ord", solicitudes: "ord", envios: "dlv",
} as const;
export type ParteViva = keyof typeof PERMISO_PARTE;
const esParte = (x: string): x is ParteViva => Object.hasOwn(PERMISO_PARTE, x);

type Cb = (parte: ParteViva | null) => void;
const subs = new Map<string, Set<Cb>>();
let cliente: Client | null = null, conectando: Promise<void> | null = null, espera = 1000, perdidos = false;

async function conectar(): Promise<void> {
  if (cliente || conectando || process.env.NEXT_PHASE === "phase-production-build") return conectando ?? undefined;
  conectando = (async () => {
    const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000, keepAlive: true });
    try {
      c.on("notification", (m) => {
        const [negocio, parte, mas] = m.channel === "panel" ? (m.payload ?? "").split("|") : [];
        // «equipo» (1245): cambió quién está o qué puede hacer; cada panel vuelve a mirar su acceso, y el de quien se fue se cierra.
        if (!negocio || !parte || mas !== undefined || !(esParte(parte) || parte === "equipo")) return;
        for (const f of subs.get(negocio) ?? []) { try { f(esParte(parte) ? parte : null); } catch { /* una pantalla cerrada no rompe a las demás */ } }
      });
      const caer = () => { if (cliente !== c) return; cliente = null; perdidos = true; c.end().catch(() => undefined); if (subs.size) setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000)); };
      c.on("error", caer); c.on("end", caer);
      await c.connect();
      await c.query("listen panel");
      cliente = c; espera = 1000;
      (c as unknown as { connection?: { stream?: { unref?: () => void } } }).connection?.stream?.unref?.();
      if (perdidos) { perdidos = false; for (const s of subs.values()) for (const f of s) { try { f(null); } catch { /* igual */ } } }
    } catch {
      perdidos = true;
      c.end().catch(() => undefined);
      if (subs.size) setTimeout(() => void conectar(), espera = Math.min(espera * 2, 30000));
    } finally { conectando = null; }
  })();
  return conectando;
}

/* Escuchar los cambios de un negocio. «lista» se cumple cuando la base ya está avisando (o el intento falló: al conectar llega un null). Cada aviso corre en el contexto
   de la petición que escucha (AsyncResource.bind): la sesión que se comprueba al mandar es siempre la de esa petición, nunca la de quien abrió la conexión con la base. */
export function escucharPanel(negocio: string, cb: Cb): { lista: Promise<void>; parar: () => void } {
  const f: Cb = AsyncResource.bind(cb);
  let s = subs.get(negocio);
  if (!s) subs.set(negocio, (s = new Set()));
  s.add(f);
  return { lista: conectar(), parar: () => { const x = subs.get(negocio); if (!x) return; x.delete(f); if (!x.size) subs.delete(negocio); } };
}

/* El interruptor (Sistema › Interruptores). Si la base no contesta, falla: «no pude leerlo» no es «apagado», y con «apagada» el panel deja de escuchar para siempre. */
export async function panelEnVivo(): Promise<boolean> {
  return (await db().query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'panel.en_vivo'`)).rows[0]?.on === true;
}

/* Cuántas cosas esperan la respuesta del negocio, por parte y SOLO de las partes que se piden (las que esa persona puede ver). Una consulta: lo pendiente por
   operations_pend_idx (business_id, respond_by) y lo demás por el índice de su kind. Un encargo cuenta en «encargos» y no en su parte (como pedidosPendientes).
   Lo vencido que el barrido todavía no cerró no cuenta.
   Para el sonido (regla 6), solo cuentas y solo cuando no son cero:
   - «calla»: de las que esperan, las que NO deben sonar: son para otro día (hora de la ciudad) y el negocio está cerrado ahora.
   - «solos»: lo que entró ya aceptado (lo aceptó el sistema) desde que se abrió esta conexión, hace «hace» segundos; sin lo que calla. */
export type CuentasPanel = { esperan: Partial<Record<ParteViva, number>>; calla?: Partial<Record<ParteViva, number>>; solos?: Partial<Record<ParteViva, number>> };
export async function esperanRespuesta(negocio: string, partes: ParteViva[], hace: number): Promise<CuentasPanel> {
  const n: Partial<Record<ParteViva, number>> = Object.fromEntries(partes.map((p) => [p, 0]));
  if (!partes.length) return { esperan: n };
  const r = await db().query<{ parte: string; n: number; calla: number; solos: number }>(
    `with h as (select (now() at time zone c.timezone)::date as hoy, c.timezone as tz, negocio_abierto(b.id, (now() at time zone c.timezone)::timestamp) as abierto
                  from businesses b join cities c on c.id = b.city_id where b.id = $1)
     select x.parte, count(*) filter (where not x.solo)::int as n, count(*) filter (where not x.solo and x.calla)::int as calla, count(*) filter (where x.solo and not x.calla)::int as solos from (
       select case when e.operation_id is not null then 'encargos' else panel_parte(o.kind) end as parte, false as solo,
              coalesce(not h.abierto and coalesce(e.fecha, (o.scheduled_at at time zone h.tz)::date) > h.hoy, false) as calla
         from operations o join h on true left join operation_encargos e on e.operation_id = o.id
        where o.business_id = $1 and o.status = 'pending' and (o.respond_by is null or o.respond_by > now()) and o.kind not in ('tickets', 'plan', 'mandao', 'rental', 'shipment')
       union all -- lo que entró ya aceptado mientras esta pantalla escuchaba
       select case when e.operation_id is not null then 'encargos' else panel_parte(o.kind) end, true,
              coalesce(not h.abierto and coalesce(e.fecha, (o.scheduled_at at time zone h.tz)::date) > h.hoy, false)
         from operations o join h on true left join operation_encargos e on e.operation_id = o.id
        where o.business_id = $1 and o.sent_at > now() - make_interval(secs => $3::float8) and o.status not in ('pending', 'cancelled', 'declined', 'expired')
          and exists (select 1 from operation_events v where v.operation_id = o.id and v.kind = 'accepted' and v.actor = 'system')
       union all -- S-89 · un pedido aceptado que pasó su hora sin estar listo (suena una vez, cuando se le avisa)
       select case when e.operation_id is not null then 'encargos' else 'pedidos' end, true, false
         from operation_delays d join operations o on o.id = d.operation_id left join operation_encargos e on e.operation_id = o.id
        where d.business_id = $1 and d.warned_at > now() - make_interval(secs => $3::float8) and o.status = 'confirmed'
       union all -- el cliente pidió cambiar una mesa o una cita ya confirmada
       select 'mesas', false, coalesce(not h.abierto and (o.scheduled_at at time zone h.tz)::date > h.hoy, false) from operations o join h on true where o.business_id = $1 and o.kind = 'table' and o.status = 'confirmed' and o.scheduled_at > now() - interval '1 day'
          and exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' and (p.respond_by is null or p.respond_by > now()))
       union all
       select 'citas', false, coalesce(not h.abierto and (o.scheduled_at at time zone h.tz)::date > h.hoy, false) from operations o join h on true where o.business_id = $1 and o.kind = 'appointment' and o.status = 'confirmed' and o.scheduled_at > now() - interval '1 day'
          and exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' and (p.respond_by is null or p.respond_by > now()))
       union all -- la contraoferta o el cambio de un evento privado, y la baja que pidió una familia
       select 'privados', false, false from operations o where o.business_id = $1 and o.kind = 'private_event' and o.status in ('change_proposed', 'confirmed') and o.status_detail in ('counter', 'change_req')
       union all
       select 'inscripciones', false, false from operations o where o.business_id = $1 and o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail = 'cancel_req'
       union all
       select 'solicitudes', false, false from request_targets t join service_requests q on q.id = t.request_id
        where t.business_id = $1 and t.status = 'sent' and q.status in ('sent', 'answered') and q.respond_by > now()
     ) x where x.parte = any($2::text[]) group by 1`, [negocio, partes, hace]);
  const calla: Partial<Record<ParteViva, number>> = {}, solos: Partial<Record<ParteViva, number>> = {};
  for (const x of r.rows) if (esParte(x.parte) && x.parte in n) { n[x.parte] = x.n; if (x.calla) calla[x.parte] = x.calla; if (x.solos) solos[x.parte] = x.solos; }
  return { esperan: n, ...(Object.keys(calla).length ? { calla } : {}), ...(Object.keys(solos).length ? { solos } : {}) };
}
