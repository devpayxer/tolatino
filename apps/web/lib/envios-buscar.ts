import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { db } from "./db";
import { moverTramo, type EnvioVisto } from "./reparto-envios";

/* 9w-con (parte 2) · Envíos del panel: lo que el panel pide al servidor además de lo que ya hay en reparto-envios.ts (listaEnvios, envioDelNegocio,
   envioListo, nuevoLink, revocarLink, moverTramo). Todo detrás de «reparto.envios» de la ciudad del negocio (apagado de fábrica; la base decide con
   flag_en_ciudad). Sin dinero nuevo: «Volver a buscar» solo vuelve a poner el viaje en búsqueda y el despacho que ya existe lo ofrece con SU regla; no
   cobra ni devuelve nada (nadie lo tomó = no se cobró; si alguien lo toma, cobra lo que ya cobra). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const NUM_ENVIO = /^E-\d{1,12}$/;
/* Cuántas veces por envío se puede «volver a buscar» (lo pone el servidor; la persona no lo manda). Después, intentar otra cosa: cancelar o pedir de nuevo. */
export const BUSCAR_DE_NUEVO_MAX = 2;

/* ¿Está encendido «reparto.envios» en la ciudad de este negocio? (la nav y las rutas del panel preguntan; apagado, nada de Envíos se ve ni se acepta) */
export async function enviosEncendido(ciudadId: string): Promise<boolean> {
  return (await db().query<{ on: boolean }>(`select flag_en_ciudad('reparto.envios', $1) as on`, [ciudadId])).rows[0]?.on === true;
}

/* Lo que la pantalla de UN envío necesita además del envío: si hay un link vigente de la otra persona y cuántas veces se puede volver a buscar. */
export async function extrasDelEnvio(negocio: string, numero: string): Promise<{ linkVigente: boolean; buscarRestan: number; listo: boolean; cobrado: boolean } | null> {
  if (!NUM_ENVIO.test(String(numero))) return null;
  const r = (await db().query<{ link: boolean; usados: number; listo: boolean; cobrado: boolean }>(
    `select exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now()) as link,
            (select count(*)::int from delivery_leg_events e join delivery_legs dl on dl.id = e.leg_id where dl.operation_id = s.operation_id and e.from_status = 'no_driver' and e.to_status = 'searching') as usados,
            s.ready_at is not null as listo,
            exists (select 1 from leg_charges k join delivery_legs dl on dl.id = k.leg_id where dl.operation_id = s.operation_id and k.kind in ('leg', 'tip') and k.status in ('captured', 'partially_refunded')) as cobrado
       from shipments s join operations o on o.id = s.operation_id where o.number = $1 and s.business_id = $2`, [numero, negocio])).rows[0];
  return r ? { linkVigente: r.link, buscarRestan: Math.max(0, BUSCAR_DE_NUEVO_MAX - r.usados), listo: r.listo, cobrado: r.cobrado } : null;
}

/* «Volver a buscar»: el tramo que quedó «nadie lo tomó» de un envío DE ESTE negocio vuelve a «buscando» (la base permite no_driver → searching), con tope por
   envío y solo con el interruptor encendido. Lo mueve el sistema (el negocio no tiene ese paso en PUEDE): la dueña del envío se comprueba aquí, con la
   consulta, nunca por lo que mande el teléfono. */
export async function volverABuscar(quien: { userId: string; negocio: string }, numero: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const l = (await db().query<{ leg: string; en: boolean; usados: number }>(
    `select l.id::text as leg, flag_en_ciudad('reparto.envios', s.city_id) as en,
            (select count(*)::int from delivery_leg_events e join delivery_legs dl on dl.id = e.leg_id where dl.operation_id = s.operation_id and e.from_status = 'no_driver' and e.to_status = 'searching') as usados
       from shipments s join operations o on o.id = s.operation_id join delivery_legs l on l.operation_id = s.operation_id
      where o.number = $1 and s.business_id = $2 and l.status = 'no_driver' and o.status = 'confirmed' order by l.seq limit 1`, [numero, quien.negocio])).rows[0];
  if (!l) return no("Ese envío ya no está sin repartidor.", "That delivery no longer has no driver.");
  if (!l.en) return no("Esto todavía no está disponible en tu ciudad.", "This is not available in your city yet.");
  if (l.usados >= BUSCAR_DE_NUEVO_MAX) return no(`Ya buscamos ${BUSCAR_DE_NUEVO_MAX} veces más. Cancela el envío o pídelo de nuevo.`, `We already searched ${BUSCAR_DE_NUEVO_MAX} more times. Cancel the delivery or request it again.`);
  const r = await moverTramo({ userId: null, papel: "system" }, l.leg, "searching", { nota: "Volver a buscar" });
  return r.ok ? { ok: true } : r;
}

/* «Cancelar»: el tramo vivo del envío, como el negocio (la base dice si se puede y si cobra algo: lo que ya hace hoy). */
export async function cancelarEnvio(quien: { userId: string; negocio: string }, numero: string, envio: EnvioVisto | null): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero)) || !envio) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const vivo = envio.tramos.find((t) => !["delivered", "returned", "cancelled", "no_driver"].includes(t.estado)) ?? envio.tramos.find((t) => t.estado === "no_driver");
  if (!vivo) return no("Ese envío ya terminó.", "That delivery already ended.");
  const r = await moverTramo({ userId: quien.userId, papel: "business", negocio: quien.negocio }, vivo.id, "cancelled");
  return r.ok ? { ok: true } : r;
}

/* La lista del panel: cada envío del negocio con el estado de SU tramo (el que sigue vivo, o el último) y a quién va. Con cursor (como listaEnvios). */
export type FilaPanel = { numero: string; tipo: "deliver" | "collect" | "round"; que: string; para: string; estado: string; creado: string };
export async function enviosPanel(negocio: string, antes: string | null = null): Promise<{ filas: FilaPanel[]; siguiente: string | null }> {
  const [t = "", id = ""] = String(antes ?? "").split("|");
  const cur = antes && !Number.isNaN(new Date(t).getTime()) && /^\d{1,18}$/.test(id) ? [new Date(t).toISOString(), id] : [null, null];
  const r = (await db().query<FilaPanel & { k: string }>(
    `select o.number as numero, s.type as tipo, s.what as que, s.created_at at time zone 'UTC' as _c,
            coalesce((select p.name from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart' limit 1), '') as para,
            coalesce((select l.status from delivery_legs l where l.operation_id = s.operation_id
                       order by (l.status in ('delivered','returned','cancelled','no_driver')), l.seq desc limit 1), 'cancelled') as estado,
            to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado,
            to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || s.operation_id as k
       from shipments s join operations o on o.id = s.operation_id
      where s.business_id = $1 and s.service = 'envio' and not ${YA_ERA_DE_OTRO()} and ($2::timestamptz is null or (s.created_at, s.operation_id) < ($2::timestamptz, $3::bigint))
      order by s.created_at desc, s.operation_id desc limit 21`, [negocio, cur[0], cur[1]])).rows;
  return { filas: r.slice(0, 20).map(({ k: _k, ...f }) => { const { _c: _x, ...g } = f as FilaPanel & { _c?: unknown }; return g; }), siguiente: r.length > 20 ? r[19]!.k : null };
}

/* Cobros › Repartidores independientes, SOLO LECTURA de lo que ya hay: los viajes de envíos de este negocio, los últimos 30 días. «Cobrado» = el tramo se
   entregó (con el precio que ya tiene su cotización); «No se cobró» = nadie lo tomó. Lo demás (cancelados, en curso) no se suma: no se inventa dinero. */
export type CobroIndep = { periodo: string; entregas: number; totalCents: number; filas: { numero: string; cuando: string; tipo: string; cents: number; estado: "cobrado" | "liberado" | "devuelto" }[] };
export async function cobrosIndependientes(negocio: string): Promise<CobroIndep> {
  const r = (await db().query<{ numero: string; cuando: string; estado: string; cents: number | null }>(
    `select o.number as numero, to_char(l.status_at at time zone 'UTC', 'MM/DD') as cuando, l.status as estado, q.customer_price_cents as cents
       from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = l.operation_id left join delivery_quotes q on q.id = l.quote_id
      where s.business_id = $1 and s.service = 'envio' and (l.status = 'no_driver' or exists (select 1 from delivery_drivers dd where dd.id = l.driver_id and dd.kind = 'independent')) and l.status in ('delivered','returned','no_driver') and l.status_at > now() - interval '30 days'
      order by l.status_at desc limit 100`, [negocio])).rows;
  const filas = r.map((x) => ({ numero: x.numero, cuando: x.cuando, tipo: "envio", cents: x.estado === "no_driver" ? 0 : (x.cents ?? 0), estado: (x.estado === "no_driver" ? "liberado" : "cobrado") as "cobrado" | "liberado" }));
  const cob = filas.filter((f) => f.estado === "cobrado");
  return { periodo: "30 días", entregas: cob.length, totalCents: cob.reduce((a, f) => a + f.cents, 0), filas };
}
