import "server-only";
import type { PoolClient } from "pg";
import { alergiasEnCocina, type AlergiaCocina } from "./alergia-pedido";
import { qAcceso } from "./acceso-db";
import { enteroONulo, uuidONulo } from "./llave-sql";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import type { OpGuardada } from "./linea-pedido";
import { VE_LA_NOTA } from "./lugar-pedido";
import { LISTO_AHORA_SQL } from "./pedido-tarde-comun";
import { recibeDelNegocio } from "./recibe-otra";
import { cargosAppSql, recogerQuitaSql, totalPagaSql } from "./reparto-comun";
import { soloLectura } from "./vista-equipo";

/* C-4b (docs/diseno/plan/comida-parte-4.md, E1 y E2; 1505) · La cocina por estación y el ticket.
   · Cada plato va a su estación; un combo se reparte por partes. Sin estación, a General (null).
   · La cocina ve platos, notas y alergia: nunca nombre, teléfono, dirección ni dinero (guardián cocinaSinDatos).
   · Cada estación dice «hecho»; el pedido está listo cuando lo dice una persona en el tablero, como siempre.
   Comparado (regla 4): Toast (cada plato a su estación y una pantalla final que los junta) y Square KDS. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
export type Estacion = { id: string; nombre: string; platos: number };
export type Pieza = { q: number; nombre: Bi; de: Bi | null /* el combo del que es parte */; opciones: { t: Bi; n: number }[]; nota: string | null; estacion: string | null };
export type PedidoCocina = { numero: string; modo: "pickup" | "delivery"; listo: string /* HH:MM del negocio */; listoIso: string; aceptado: string; nota: string | null; alergia: AlergiaCocina | null; piezas: Pieza[]; estaciones: { id: string | null; hecha: boolean }[]; todas: boolean };
export type Cocina = { on: boolean; pro: boolean; estaciones: Estacion[]; pedidos: PedidoCocina[] };

const PUEDE = `b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.estaciones', b.city_id) as on, coalesce((select s.plan = 'pro' from business_stats_cache s where s.business_id = b.id), false) as pro`;
type Linea = { n: Bi; q: number; o: unknown; i: string | null; it: string | null };
type FilaC = { op: string; numero: string; modo: "pickup" | "delivery"; listo: string; iso: Date; aceptado: Date; nota: string | null; lineas: Linea[]; hechas: (string | null)[] };

/* Una línea, en piezas: el plato entero, o cada parte del combo (con lo elegido dentro de ella). Lo repetido se junta con su cuenta. */
export function piezasDe(L: readonly Linea[], estacionDe: ReadonlyMap<string, string>): Pieza[] {
  const out: Pieza[] = [];
  const junta = (O: readonly OpGuardada[]) => { const m = new Map<string, { t: Bi; n: number }>(); for (const o of O) { const k = `${o.gid}|${o.o.es}`, y = m.get(k); if (y) y.n++; else m.set(k, { t: o.o, n: 1 }); } return [...m.values()]; };
  for (const l of L) {
    const O = (Array.isArray(l.o) ? l.o : []) as OpGuardada[], partes = O.filter((o) => o.p), nota = l.i?.trim() || null;
    if (!partes.length) { out.push({ q: l.q, nombre: l.n, de: null, opciones: junta(O), nota, estacion: (l.it && estacionDe.get(l.it)) || null }); continue; }
    const vistas = new Map<string, Pieza>();
    for (const p of partes) {
      const k = `${p.c ?? p.gid}/${p.ix}`, y = vistas.get(k);
      if (y) { y.q += l.q; continue; }
      const z: Pieza = { q: l.q, nombre: p.o, de: l.n, opciones: junta(O.filter((o) => !o.p && o.c?.startsWith(`${k}/`))), nota, estacion: estacionDe.get(p.p!) || null };
      vistas.set(k, z); out.push(z);
    }
    const sueltas = O.filter((o) => !o.p && ![...vistas.keys()].some((k) => o.c?.startsWith(`${k}/`)));
    if (sueltas.length) out.push({ q: l.q, nombre: l.n, de: null, opciones: junta(sueltas), nota: null, estacion: (l.it && estacionDe.get(l.it)) || null });
  }
  return out;
}
export const estacionesDe = async (negocio: string): Promise<Estacion[]> => (await qAcceso<Estacion>({ negocio },
  `select e.id::text, e.nombre, (select count(*)::int from item_estacion x join items i on i.id = x.item_id and i.removed_at is null where x.estacion_id = e.id) as platos from cocina_estaciones e where e.business_id = $1 and e.removed_at is null order by e.sort, e.id`, [negocio])).rows;
export const mapa = async (negocio: string): Promise<Map<string, string>> => new Map((await qAcceso<{ i: string; e: string }>({ negocio },
  `select x.item_id::text as i, x.estacion_id::text as e from item_estacion x join cocina_estaciones e on e.id = x.estacion_id and e.removed_at is null where x.business_id = $1`, [negocio])).rows.map((y) => [y.i, y.e]));

/* Lo que está en la cocina ahora, en el orden en que tiene que salir. La pantalla de una estación enseña las piezas de la suya; la final, todas. Solo para quien atiende pedidos ahí. */
export async function cocinaDe(negocio: string, persona: string): Promise<Cocina | null> {
  if (!uuidONulo(persona)) return null;
  const b = (await qAcceso<{ on: boolean; pro: boolean }>({ negocio }, `select ${PUEDE} from businesses b where b.id = $1 and atiende_pedidos(b.id, $2::uuid)`, [negocio, persona])).rows[0];
  if (!b) return null;
  if (!b.on || !b.pro) return { ...b, estaciones: [], pedidos: [] };
  const E = await estacionesDe(negocio), M = await mapa(negocio), viva = new Set(E.map((e) => e.id));
  const F = (await qAcceso<FilaC>({ negocio },
    `select o.id::text as op, o.number as numero, coalesce(o.mode, 'pickup') as modo, to_char(${LISTO_AHORA_SQL} at time zone c.timezone, 'HH24:MI') as listo, ${LISTO_AHORA_SQL} as iso, coalesce(o.confirmed_at, o.sent_at) as aceptado,
            case when ${VE_LA_NOTA("o")} then nullif(btrim(o.customer_note), '') end as nota,
            (select coalesce(json_agg(json_build_object('n', l.name, 'q', l.qty, 'o', l.options, 'i', case when ${VE_LA_NOTA("o")} then l.instructions end, 'it', l.item_id::text) order by l.id), '[]') from operation_lines l where l.operation_id = o.id) as lineas,
            (select coalesce(json_agg(h.estacion_id::text), '[]') from operation_estaciones h where h.operation_id = o.id and h.hecha_at is not null) as hechas
       from operations o join cities c on c.id = o.city_id where o.business_id = $1 and o.kind = 'order' and o.status = 'confirmed' and o.stage is distinct from 'ready' and o.stage is distinct from 'on_the_way'
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id and e.prep_from > now()) order by iso, o.id limit 200`, [negocio])).rows;
  const mira = soloLectura(), A = await alergiasEnCocina(negocio, persona, F.map((f) => f.numero));
  return { ...b, estaciones: E, pedidos: F.map((f) => {
    const piezas = piezasDe(mira ? f.lineas.map((l) => ({ ...l, i: null })) : f.lineas, M), hechas = new Set(f.hechas.map((h) => (h && viva.has(h) ? h : h ? "-" : "")));
    const estaciones = [...new Set(piezas.map((p) => p.estacion))].map((id) => ({ id, hecha: hechas.has(id ?? "") }));
    return { numero: f.numero, modo: f.modo, listo: f.listo, listoIso: f.iso.toISOString(), aceptado: f.aceptado.toISOString(), nota: mira ? null : f.nota, alergia: A.get(f.numero) ?? null, piezas, estaciones, todas: estaciones.every((e) => e.hecha) };
  }) };
}

/* «Hecho» de una estación (y deshacerlo). Nunca mueve el pedido: `todas` le dice a la pantalla que ya puede ofrecer «Listo». */
export async function estacionHecha(c: PoolClient, negocio: string, persona: string, x: { numero: string; estacion: string | null; hecha: boolean }): Promise<{ ok: true } | No> {
  const ya = no("Ese pedido ya no está en la cocina.", "That order is no longer in the kitchen.");
  if (!/^\d{1,12}$/.test(String(x?.numero ?? "")) || (x.estacion !== null && !enteroONulo(x.estacion))) return ya;
  const r = await c.query(`insert into operation_estaciones (operation_id, estacion_id, hecha_at, hecha_por)
      select o.id, $4::bigint, case when $5::boolean then now() end, case when $5::boolean then $3::uuid end from operations o join businesses b on b.id = o.business_id
       where o.business_id = $1 and o.number = $2 and o.kind = 'order' and o.status = 'confirmed' and o.stage is distinct from 'ready' and o.stage is distinct from 'on_the_way' and atiende_pedidos(o.business_id, $3::uuid)
         and flag_en_ciudad('comida.estaciones', b.city_id) and ($4::bigint is null or exists (select 1 from cocina_estaciones e where e.id = $4::bigint and e.business_id = $1 and e.removed_at is null))
      on conflict (operation_id, coalesce(estacion_id, 0)) do update set hecha_at = excluded.hecha_at, hecha_por = excluded.hecha_por`, [negocio, x.numero, persona, x.estacion, x.hecha === true]);
  return r.rowCount ? { ok: true } : ya;
}

/* ── Preparar las estaciones (Panel › Lo que vendes). Quien llama ya comprobó el permiso; aquí, Pro y la ciudad. ── */
async function abre(c: PoolClient, negocio: string): Promise<No | null> {
  const b = (await c.query<{ on: boolean; pro: boolean }>(`select ${PUEDE} from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b?.on) return no("Las estaciones todavía no están en tu ciudad.", "Stations aren’t available in your city yet.");
  return b.pro ? null : no("La pantalla por estación no está en tu plan.", "Station screens aren’t in your plan.");
}
const deLaBase = (e: unknown): No | null => {
  const y = e as { hint?: string; constraint?: string } | null;
  return y?.hint === "estacion_tope" ? no("Hasta 8 estaciones.", "Up to 8 stations.") : y?.constraint === "cocina_estaciones_una" ? no("Ya tienes una estación con ese nombre.", "You already have a station with that name.") : y?.hint === "estacion_ajena" ? no("Ese plato o esa estación ya no está.", "That item or station is no longer there.") : null;
};
export async function guardarEstacion(c: PoolClient, negocio: string, x: { id: string | null; nombre: string }): Promise<{ ok: true; id: string; nombre: string; antes: string | null } | No> {
  const f = await abre(c, negocio); if (f) return f;
  const nombre = String(x?.nombre ?? "").replace(/\s+/g, " ").trim();
  if ([...nombre].length < 2 || [...nombre].length > 24) return no("El nombre va de 2 a 24 letras.", "The name goes from 2 to 24 characters.");
  try {
    if (x.id !== null) {
      const a = (await c.query<{ n: string }>(`select nombre as n from cocina_estaciones where id = $2::bigint and business_id = $1 and removed_at is null for update`, [negocio, enteroONulo(x.id)])).rows[0];
      if (!a) return no("Esa estación ya no está.", "That station is no longer there.");
      await c.query(`update cocina_estaciones set nombre = $3 where id = $2::bigint and business_id = $1`, [negocio, enteroONulo(x.id), nombre]);
      return { ok: true, id: x.id, nombre, antes: a.n };
    }
    return { ok: true, nombre, antes: null, id: (await c.query<{ id: string }>(`insert into cocina_estaciones (business_id, city_id, nombre, sort) select b.id, b.city_id, $2, (select coalesce(max(e.sort), 0) + 1 from cocina_estaciones e where e.business_id = b.id) from businesses b where b.id = $1 returning id::text`, [negocio, nombre])).rows[0]!.id };
  } catch (e) { const m = deLaBase(e); if (m) return m; throw e; }
}
export async function quitarEstacion(c: PoolClient, negocio: string, id: string): Promise<{ ok: true; nombre: string } | No> {
  const r = (await c.query<{ n: string }>(`update cocina_estaciones set removed_at = now() where id = $2::bigint and business_id = $1 and removed_at is null returning nombre as n`, [negocio, enteroONulo(id)])).rows[0];
  return r ? { ok: true, nombre: r.n } : no("Esa estación ya no está.", "That station is no longer there.");
}
/* Los platos de una estación (null = General). */
export async function platosAEstacion(c: PoolClient, negocio: string, items: unknown, estacion: string | null): Promise<{ ok: true; n: number } | No> {
  const f = await abre(c, negocio); if (f) return f;
  const I = [...new Set((Array.isArray(items) ? items : []).map(String))].filter((i) => enteroONulo(i)).slice(0, 500);
  if (!I.length) return no("Elige al menos un plato.", "Pick at least one item.");
  if (estacion !== null && !enteroONulo(estacion)) return no("Esa estación no existe.", "That station does not exist.");
  try {
    const r = await c.query(`insert into item_estacion (item_id, business_id, estacion_id) select i.id, i.business_id, $3::bigint from items i where i.business_id = $1 and i.id = any($2::bigint[]) and i.module = 'menu' and i.removed_at is null
      on conflict (item_id) do update set estacion_id = excluded.estacion_id`, [negocio, I, estacion]);
    return { ok: true, n: r.rowCount ?? 0 };
  } catch (e) { const m = deLaBase(e); if (m) return m; throw e; }
}

/* ── El ticket (comida.ticket; en todos los planes) ── Dos hojas: la de cocina (sin dinero ni datos) y la que va con la bolsa (nombre de pila o quién recibe, y el total). Nunca teléfono ni dirección. */
export type Ticket = { numero: string; negocio: string; modo: "pickup" | "delivery"; fecha: string; listo: string; nombre: string | null; nota: string | null; alergia: AlergiaCocina | null; piezas: Pieza[]; lineas: { q: number; nombre: Bi; opciones: { t: Bi; n: number }[]; nota: string | null; cents: number }[];
  sub: number; descuento: number; impuesto: number; envio: number; propina: number; cargos: number; total: number; pagado: boolean };
export async function ticketDe(negocio: string, persona: string, numero: string): Promise<Ticket | null> {
  if (soloLectura() || !uuidONulo(persona) || !/^\d{1,12}$/.test(numero)) return null;
  const f = (await qAcceso<Omit<Ticket, "piezas" | "lineas" | "alergia" | "nombre"> & { nombre: string | null; ls: (Linea & { c: number })[] }>({ negocio },
    `select o.number as numero, b.name as negocio, coalesce(o.mode, 'pickup') as modo, to_char(o.sent_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as fecha, to_char(${LISTO_AHORA_SQL} at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as listo,
            nullif(btrim(u.first_name), '') as nombre, case when ${VE_LA_NOTA("o")} then nullif(btrim(o.customer_note), '') end as nota,
            o.subtotal_cents as sub, o.discount_cents as descuento, o.tax_cents as impuesto, o.delivery_cents - ${recogerQuitaSql("o", "envio")} as envio, o.tip_cents - ${recogerQuitaSql("o", "propina")} as propina, ${cargosAppSql("o")} as cargos, ${totalPagaSql("o")} as total, o.pay_mode = 'app' as pagado,
            (select coalesce(json_agg(json_build_object('n', l.name, 'q', l.qty, 'o', l.options, 'i', case when ${VE_LA_NOTA("o")} then l.instructions end, 'it', l.item_id::text, 'c', l.line_total_cents) order by l.id), '[]') from operation_lines l where l.operation_id = o.id) as ls
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
      where o.business_id = $1 and o.number = $2 and o.kind = 'order' and o.status in ('confirmed', 'done') and atiende_pedidos(o.business_id, $3::uuid) and flag_en_ciudad('comida.ticket', b.city_id) and not ${YA_ERA_DE_OTRO()}`, [negocio, numero, persona])).rows[0];
  if (!f) return null;
  const { ls, ...r } = f, [M, A, R] = [await mapa(negocio), await alergiasEnCocina(negocio, persona, [numero]), await recibeDelNegocio(negocio, persona, [numero])];
  return { ...r, nombre: R.get(numero)?.nombre || r.nombre, alergia: A.get(numero) ?? null, piezas: piezasDe(ls, M),
    lineas: ls.map((l) => ({ q: l.q, nombre: l.n, opciones: piezasDe([{ ...l, o: ((Array.isArray(l.o) ? l.o : []) as OpGuardada[]).map(({ p: _p, ...o }) => o) }], new Map())[0]!.opciones, nota: l.i, cents: l.c })) };
}
