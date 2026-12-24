import "server-only";
/* 23 dic (Hogar H-3 · docs/diseno/plan/hogar-3.md) · La confianza de un negocio de Hogar en el servidor: lo que ve el público (sin números, montos ni fechas), lo que ve el
   negocio en su panel y lo que escribe. Reglas:
   · «Verificada» la decide la base (confianza_de → permiso_vigente, 0532): aquí nadie la calcula ni la escribe. Declarar nunca verifica ni abre un servicio con permiso.
   · Lo declarado con fecha pasada deja de contar en la consulta misma, sin esperar a ninguna tarea.
   · Lo que el equipo retiró no lo vuelve a declarar el negocio.
   · La garantía que vale para una cita es la copia de operation_warranties (la pone la base al reservar), nunca la de hoy. */
import type { PoolClient } from "pg";
import { db } from "./db";
import { CUBRE, MESES_GARANTIA, NO_CUBRE, type Bi, type ConfPublica, type Garantia, type TipoConf } from "./confianza-comun";

type Q = Pick<PoolClient, "query">;
const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const NUMERO = /^[A-Za-z0-9 #./-]{1,40}$/;

/* ── Lo que ve el público ── */
export async function confianzaDe(negocios: string[], sub: string | null = null, c: Q = db()): Promise<Map<string, ConfPublica[]>> {
  const m = new Map<string, ConfPublica[]>();
  if (!negocios.length) return m;
  const r = await c.query<{ b: string; clase: string; tipo: TipoConf; t: Bi; estado: ConfPublica["estado"] }>(
    `select business_id as b, class as clase, tipo, name as t, estado from confianza_de($1::text[], $2)`, [negocios, sub]);
  for (const { b, ...x } of r.rows) m.set(b, [...(m.get(b) ?? []), x]);
  return m;
}
/* ¿Cuáles de estos negocios declaran hoy esa clase? Una sola consulta para toda la lista. Es una declaración: quien la enseñe dice «declarado por el negocio». */
export async function declaran(c: Q, negocios: string[], clase: string, estado: string | null = null): Promise<Set<string>> {
  if (!negocios.length) return new Set();
  const r = await c.query<{ id: string }>(`select negocios_que_declaran($1::text[], $2, $3) as id`, [negocios, clase, estado]);
  return new Set(r.rows.map((x) => x.id));
}
const G = `subcategory_id as sub, months as meses, covers as cubre, excludes as "noCubre"`;
/* La garantía que da HOY por un trabajo de esa subcategoría (la suya o la general). Nulo = el negocio no ha dicho nada, que no es lo mismo que «sin garantía» (0 meses). */
export async function garantiaHoy(negocio: string, sub: string | null, c: Q = db()): Promise<Garantia | null> {
  return (await c.query<Garantia>(`select ${G} from garantia_del_trabajo($1, $2) g where g.id is not null`, [negocio, sub])).rows[0] ?? null;
}
/* La garantía de UNA cita: la que se veía al reservar. Quien la pide ya comprobó que la cita es suya. */
export async function garantiaDeCita(operacion: string, c: Q = db()): Promise<Garantia | null> {
  return (await c.query<Garantia>(`select ${G} from operation_warranties where operation_id = $1::bigint`, [operacion])).rows[0] ?? null;
}

/* ── El panel ── */
export type Declarada = { id: string; clase: string; estado: string; numero: string | null; monto: number | null; vence: string | null; status: "on" | "removed"; vencida: boolean; motivo: string | null };
export type ConfPanel = { estadoNegocio: string; hoy: string; clases: { clase: string; tipo: TipoConf; t: Bi; verificada: boolean; d: Declarada | null }[]; garantias: Garantia[]; subs: { id: string; t: Bi }[] };
export async function confianzaPanel(negocio: string): Promise<ConfPanel | null> {
  const b = (await db().query<{ st: string; hoy: string }>(
    `select c.state as st, fecha_en_ciudad(b.city_id, now())::text as hoy from businesses b join cities c on c.id = b.city_id where b.id = $1 and b.category_id = 'NEG-HOGAR'`, [negocio])).rows[0];
  if (!b) return null;
  const [P, D, W, S] = await Promise.all([
    confianzaDe([negocio]),
    db().query<Declarada>(
      `select id::text, class as clase, state as estado, number as numero, amount_cents::int8::float8 as monto, expires_on::text as vence, status, coalesce(expires_on < $2::date, false) as vencida, removed_reason as motivo
         from business_declarations d where d.business_id = $1 and d.status <> 'withdrawn' and d.state in ('US', $3) order by d.id`, [negocio, b.hoy, b.st]),
    db().query<Garantia>(`select ${G} from work_warranties where business_id = $1 and status = 'on' order by subcategory_id nulls first`, [negocio]),
    db().query<{ id: string; t: Bi }>(`select s.id, s.name as t from businesses b join subcategorias_vivas s on s.id = any (b.subcategory_ids) where b.id = $1 order by array_position(b.subcategory_ids, s.id)`, [negocio]),
  ]);
  return { estadoNegocio: b.st, hoy: b.hoy, garantias: W.rows, subs: S.rows,
    clases: (P.get(negocio) ?? []).map((x) => ({ clase: x.clase, tipo: x.tipo, t: x.t, verificada: x.estado === "verificada", d: D.rows.find((d) => d.clase === x.clase) ?? null })) };
}

export type Fallo = "clase" | "numero" | "monto" | "fecha" | "retirada" | "garantia" | "sub";
export type DeclararIn = { clase: string; numero?: string | null; monto?: number | null; vence?: string | null };
/* Declara o corrige. El estado sale de la ciudad del negocio: nunca lo manda la pantalla. */
export async function declarar(c: Q, negocio: string, quien: string, p: DeclararIn): Promise<{ antes: unknown; despues: unknown } | { no: Fallo }> {
  const numero = typeof p.numero === "string" && p.numero.trim() ? p.numero.trim() : null, monto = p.monto ?? null, vence = p.vence || null;
  if (numero && !NUMERO.test(numero)) return { no: "numero" };
  if (monto != null && !(Number.isSafeInteger(monto) && monto >= 100 && monto <= 10_000_000_000)) return { no: "monto" };
  if (vence && (!FECHA.test(vence) || new Date(`${vence}T12:00:00Z`).toISOString().slice(0, 10) !== vence)) return { no: "fecha" };
  const b = (await c.query<{ st: string; city: string; hoy: string }>(
    `select c.state as st, b.city_id as city, fecha_en_ciudad(b.city_id, now())::text as hoy from businesses b join cities c on c.id = b.city_id
      where b.id = $1 and b.category_id = 'NEG-HOGAR' and exists (select 1 from trust_class_subs s where s.class = $2 and s.subcategory_id = any (b.subcategory_ids)) for update of b`, [negocio, String(p.clase)])).rows[0];
  if (!b) return { no: "clase" };
  if (vence && vence < b.hoy) return { no: "fecha" };
  const a = (await c.query<{ id: string; status: string; number: string | null; amount_cents: string | null; expires_on: string | null }>(
    `select id::text, status, number, amount_cents::text, expires_on::text from business_declarations where business_id = $1 and class = $2 and state = $3 and status <> 'withdrawn' for update`, [negocio, p.clase, b.st])).rows[0];
  if (a?.status === "removed") return { no: "retirada" };
  const despues = { clase: p.clase, estado: b.st, numero, monto, vence };
  if (a) await c.query(`update business_declarations set number = $2, amount_cents = $3, expires_on = $4::date, declared_by = $5::uuid, updated_at = now() where id = $1::bigint`, [a.id, numero, monto, vence, quien]);
  else await c.query(`insert into business_declarations (business_id, city_id, class, state, number, amount_cents, expires_on, declared_by) values ($1, $2, $3, $4, $5, $6, $7::date, $8::uuid)`,
    [negocio, b.city, p.clase, b.st, numero, monto, vence, quien]);
  return { antes: a ? { numero: a.number, monto: a.amount_cents, vence: a.expires_on } : null, despues };
}
export async function dejarDeDeclarar(c: Q, negocio: string, clase: string): Promise<boolean> {
  return !!(await c.query(`update business_declarations set status = 'withdrawn', updated_at = now() where business_id = $1 and class = $2 and status = 'on'`, [negocio, String(clase)])).rowCount;
}
/* La garantía general (sub nula) o la de una subcategoría del negocio. meses nulo = quitarla: vuelve a valer la general o «no la ha dicho». La fila anterior se retira, no se borra. */
export async function ponerGarantia(c: Q, negocio: string, quien: string, p: { sub: string | null; meses: number | null; cubre: string[]; noCubre: string[] }): Promise<{ antes: Garantia | null } | { no: Fallo }> {
  const de = (L: unknown, D: Record<string, Bi>) => (Array.isArray(L) ? Object.keys(D).filter((k) => L.includes(k)) : []);
  const cubre = p.meses ? de(p.cubre, CUBRE) : [], noCubre = p.meses ? de(p.noCubre, NO_CUBRE) : [];
  if (p.meses != null && (!(MESES_GARANTIA as readonly number[]).includes(p.meses) || (p.meses > 0 && !cubre.length))) return { no: "garantia" };
  const b = (await c.query<{ city: string; ok: boolean }>(`select city_id as city, ($2::text is null or $2 = any (subcategory_ids)) as ok from businesses where id = $1 and category_id = 'NEG-HOGAR' for update`, [negocio, p.sub])).rows[0];
  if (!b?.ok) return { no: "sub" };
  const antes = (await c.query<Garantia>(
    `update work_warranties set status = 'withdrawn', updated_by = $3::uuid, updated_at = now() where business_id = $1 and status = 'on' and subcategory_id is not distinct from $2 returning ${G}`, [negocio, p.sub, quien])).rows[0] ?? null;
  if (p.meses != null) await c.query(`insert into work_warranties (business_id, city_id, subcategory_id, months, covers, excludes, updated_by) values ($1, $2, $3, $4, $5::text[], $6::text[], $7::uuid)`,
    [negocio, b.city, p.sub, p.meses, cubre, noCubre, quien]);
  return { antes };
}

/* El alta (Publica tu negocio): lo que marcó nace declarado, sin número ni fecha, y su garantía general. Nada de esto queda verificado. Va en la transacción que crea el negocio. */
export async function confianzaDelAlta(c: Q, negocio: string, quien: string, cx: Record<string, unknown> | undefined): Promise<void> {
  // Queda en la auditoría como cuando lo hace en su panel: quién lo declaró y cuándo.
  const apunta = (accion: string, despues: unknown) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) select 'user', $1, $2, 'business', b.id, b.city_id, null, $4::jsonb from businesses b where b.id = $3`,
    [quien, accion, negocio, JSON.stringify(despues)]);
  if (cx?.seguro && !("no" in (await declarar(c, negocio, quien, { clase: "seguro_responsabilidad" })))) await apunta("confianza.declarar", { clase: "seguro_responsabilidad", desde: "alta" });
  if (typeof cx?.garantia === "number" && !("no" in (await ponerGarantia(c, negocio, quien, { sub: null, meses: cx.garantia, cubre: ["mano_obra"], noCubre: [] })))) await apunta("confianza.garantia", { sub: null, meses: cx.garantia, desde: "alta" });
}

/* ── El barrido ── lo que venció no escribe nada: los filtros que ya no dicen lo cierto se repasan por tandas. */
export async function refrescarFiltrosHogar(): Promise<number> {
  return (await db().query<{ n: number }>(`select refrescar_filtros_hogar() as n`)).rows[0]?.n ?? 0;
}
