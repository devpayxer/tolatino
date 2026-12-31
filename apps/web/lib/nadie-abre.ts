import "server-only";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { contarLlamadas, ESPERA_NADIE_MIN, faltaNadie, LLAMADA_NO_CUENTA_L, LLAMADAS_NADIE, type LlamadaNoCuenta, type PruebaNadie } from "./encargo-no-entregado-comun";
import { NUM_REPARTO, repartoSql } from "./reparto-comun";

/* A-1, pieza 4 (docs/diseno/plan/a1-pedidos-sin-callejon.md, regla 5) · «Nadie abre»: las tres pruebas, comprobadas aquí y solo del repartidor que lleva
   el pedido AHORA (después de la última vez que se asignó: lo que hizo otro no cuenta).
   - Esperó ESPERA_NADIE_MIN minutos desde su «Llegué».
   - Después de llegar llamó al cliente LLAMADAS_NADIE veces desde la app (masked_calls): cuentan las que contestaron o timbraron lo suficiente
     (llamada_sono, 0565), con un rato entre una y otra (contarLlamadas); de la última que no contó se le dice por qué.
   - Una foto suya de este pedido, tomada después de llegar. Queda en la nota de su evento («driver_nobody»), nunca en delivery_proofs: no prueba una
     entrega. Es privada: la abre /api/entrega/foto/{id} con sus permisos de siempre (el cliente del pedido, el negocio y el equipo).
   Avisar no cierra nada: cierra el negocio (lib/encargo-no-entregado.ts), que vuelve a comprobarlas. */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type PruebasNadie = {
  faltan: PruebaNadie[]; llego: string | null; esperaHasta: string | null; llamadas: number; noConto: LlamadaNoCuenta | null; // noConto: por qué no contó la última
  foto: string | null; // la que ya quedó en su aviso
  aviso: { rep: string; hora: string } | null;
};
/* foto: la que manda el repartidor al avisar (todavía sin su evento); sin ella cuenta la de su aviso. La que se borró a su plazo sigue siendo su prueba. */
export async function pruebasNadie(c: Pick<PoolClient, "query">, op: string, foto?: string | null): Promise<PruebasNadie> {
  const r = (await c.query<{ llego: string | null; hasta: string | null; espera: boolean; llamadas: { sono: string; ini: number; fin: number | null }[]; separa: number; foto: string | null; nueva: boolean; rep: string; hora: string | null }>(
    `with r as (select o.id, o.city_id, d.user_id as uid, d.display_name as rep, coalesce((select max(a.at) from operation_events a where a.operation_id = o.id and a.kind = 'driver_assigned'), '-infinity') as desde
                  from operations o join delivery_drivers d on d.id = o.driver_id where o.id = $1::bigint and d.user_id is not null),
          l as (select r.*, (select min(e.at) from operation_events e where e.operation_id = r.id and e.kind = 'driver_arrived' and e.actor_id = r.uid::text and e.at >= r.desde) as at from r),
          n as (select e.at, m.id::text as foto from l join operation_events e on e.operation_id = l.id and e.kind = 'driver_nobody' and e.actor_id = l.uid::text and e.at >= l.at
                  join media m on m.id = uuid_o_nulo(e.note->>'foto') and m.owner_kind = 'delivery' and m.owner_id = l.id::text and m.uploaded_by = l.uid and m.private and m.created_at >= l.at
                   and (m.status = 'visible' or m.removed_reason = 'retencion') order by e.at desc, e.id desc limit 1)
     select to_char(l.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as llego, to_char((l.at + make_interval(mins => $2::int)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta,
            coalesce(clock_timestamp() >= l.at + make_interval(mins => $2::int), false) as espera, l.rep,
            (select coalesce(jsonb_agg(jsonb_build_object('sono', llamada_sono(k), 'ini', extract(epoch from coalesce(k.rang_at, k.claimed_at))::float8, 'fin', extract(epoch from k.ended_at)::float8) order by k.id), '[]')
               from masked_calls k where k.order_id = l.id and k.caller_role = 'driver' and k.callee_role = 'customer' and k.caller_user = l.uid and k.created_at >= l.at
                and llamada_sono(k) is not null) as llamadas, cfg_int('nadie_llamada_separa_seg') as separa,
            (select n.foto from n) as foto, (select to_char(n.at at time zone ci.timezone, 'HH24:MI') from n join cities ci on ci.id = l.city_id) as hora,
            exists (select 1 from media m where m.id = $3::uuid and m.owner_kind = 'delivery' and m.owner_id = l.id::text and m.uploaded_by = l.uid and m.private and m.status = 'visible' and m.created_at >= l.at) as nueva
       from l`, [op, ESPERA_NADIE_MIN, foto && UUID.test(foto) ? foto : null])).rows[0];
  const faltan: PruebaNadie[] = [], ll = contarLlamadas(r?.llamadas ?? [], r?.separa ?? 60);
  if (!r?.espera) faltan.push("espera");
  if (!r || ll.cuentan < LLAMADAS_NADIE) faltan.push("llamadas");
  if (!(r?.foto || r?.nueva)) faltan.push("foto");
  return { faltan, llego: r?.llego ?? null, esperaHasta: r?.hasta ?? null, llamadas: ll.cuentan, noConto: ll.ultima, foto: r?.foto ?? null, aviso: r?.foto && r.hora ? { rep: r.rep, hora: r.hora } : null };
}

/* El repartidor avisa «Nadie abre». Informa al negocio, no cierra ni mueve dinero. Un segundo toque no repite nada. */
export type ResNadie = { ok: true; ya?: true; pruebas: PruebasNadie; aviso?: { negocio: string; vars: import("./aviso-dinero").VarsNegocio } } | { ok: false; msg: Bi; pruebas?: PruebasNadie };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
type Suyo = { id: string; negocio: string; rep: string; stage: string | null; alcohol: boolean };
async function suyo(c: Pick<PoolClient, "query">, userId: string, numero: string, candado: boolean): Promise<Suyo | undefined> {
  return (await c.query<Suyo>(
    `select o.id::text, o.business_id as negocio, d.display_name as rep, o.stage, o.alcohol from operations o join delivery_drivers d on d.id = o.driver_id
      where o.number = $2 and d.user_id = $1 and d.status = 'active' and o.status = 'confirmed' and ${repartoSql("o")}${candado ? " for update of o" : ""}`, [userId, numero])).rows[0];
}
export async function nadieAbre(userId: string, numero: string, foto: string): Promise<ResNadie> {
  if (!NUM_REPARTO.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  return tx(async (c): Promise<ResNadie> => {
    const o = await suyo(c, userId, numero, true);
    if (!o) return no("Este pedido ya no es tuyo.", "This order is no longer yours.");
    if (o.stage !== "on_the_way") return no("Primero toca «Recogí, voy en camino».", "First tap “Picked up, on my way”.");
    if (o.alcohol) return no("Este pedido lleva alcohol: usa «No se puede entregar», con la revisión de la identificación.", "This order has alcohol: use “Can’t deliver”, with the ID check.");
    const p = await pruebasNadie(c, o.id, foto);
    if (p.faltan.length) { const f = faltaNadie(p.faltan), q = p.faltan.includes("llamadas") && p.noConto ? LLAMADA_NO_CUENTA_L[p.noConto] : null;
      return { ...no(`Todavía falta: ${f.es}.${q ? ` ${q.es}.` : ""}`, `Still missing: ${f.en}.${q ? ` ${q.en}.` : ""}`), pruebas: p }; }
    if (p.foto) return { ok: true, ya: true, pruebas: p };
    const n = { es: `Nadie abre: esperó ${ESPERA_NADIE_MIN} minutos, llamó ${p.llamadas} veces y dejó una foto`, en: `Nobody answers: waited ${ESPERA_NADIE_MIN} minutes, called ${p.llamadas} times and left a photo` };
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_nobody', 'member', $2, $3::jsonb)`, [o.id, userId, JSON.stringify({ ...n, foto })]);
    return { ok: true, pruebas: await pruebasNadie(c, o.id), aviso: { negocio: o.negocio, vars: { repartidor: o.rep, num: numero, motivo: { es: "nadie abre; esperó, llamó y dejó una foto", en: "nobody answers; they waited, called and left a photo" } } } };
  });
}
/* Lo que le falta, para enseñárselo mientras espera. null = ese pedido no es suyo. */
export async function pruebasDelRepartidor(userId: string, numero: string): Promise<PruebasNadie | null> {
  if (!NUM_REPARTO.test(numero)) return null;
  return tx(async (c) => { const o = await suyo(c, userId, numero, false); return o ? pruebasNadie(c, o.id) : null; });
}
