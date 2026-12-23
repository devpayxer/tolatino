import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { usd, pideConfirmar, type CambioPrecio } from "./dinero-comun";
import { costoSim } from "./pagos/pasarela";
import { cargosDe, type ReglaCargos } from "./margenes-calculo";

/* BO (11 dic) · Márgenes por ciudad (Super Admin › Planes › Márgenes; migración 0415): la comisión al negocio de los pedidos (comida y mercado), el cargo de
   servicio al cliente (%, mínimo, máximo), el pedido pequeño (umbral y monto).
   9dd-10 (regla 8, decisión BO) · El «tope de DoorDash que cubre el negocio» NO es de aquí: lo elige cada negocio (Panel › Entrega › DoorDash,
   business_drive_rules.business_cap_cents) dentro del máximo de su ciudad (Super Admin › Repartidores › DoorDash, drive_city_rules), y eso es lo que lee
   el despacho. margin_rules.drive_cap_cents (0415) queda en la base SIN USO (nada se borra): la pantalla no lo muestra ni lo cambia y cada regla nueva
   copia el de la anterior (guardián controlAdminConLector).
   - Versionado y SOLO DE INSERCIÓN (margin_rules): cada cambio es una fila nueva con quién, motivo y desde cuándo rige; nada se edita. Lo que ya se pidió
     conserva lo suyo (operations.service_fee_cents / small_order_fee_cents / margin_rule_id, congelados al pedir y comprobados por la base).
   - Un cambio de la COMISIÓN rige a 30 días (como Planes › Comisiones; hoy nadie avisa a los negocios: ver el reporte); el resto rige desde ahora. Con un cambio programado,
     no entra otro hasta anularlo (lo exige la base: margin_rules_antes).
   - Permiso: el de dinero del Super Admin («Planes › aprobar» y «Transacciones › aprobar»), la ciudad del rol, motivo de 3 a 200 letras y su AuditEntry en la
     misma transacción (guardianes adminDineroConMotivo y cargoServicioDelServidor). No hay segunda firma para cambios de reglas (existe solo para devoluciones
     grandes, 0310): queda anotado para el fundador.
   - Límites duros (aquí y en la base): comisión 0–30 %, cargo 0–15 %, mínimo ≤ máximo, todo en centésimas enteras (dos decimales como mucho). */
type Bi = { es: string; en: string };
type Q = PoolClient | ReturnType<typeof db>;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/;
// Sin caracteres de control ni invisibles de dirección; espacios juntos (la misma regla que motivoDinero de QA6, que llega al unir).
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u2069\\uFEFF]", "g");
const limpiarMotivo = (t: unknown) => (typeof t === "string" ? t : "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();

export type ValoresMargen = { comisionBp: number; servicioBp: number; servicioMin: number; servicioMax: number; pequenoBajo: number; pequenoCargo: number };
// driveTope: el límite de la columna sin uso (margin_rules.drive_cap_cents), que el guardián compara con la base; no es un valor que se edite.
export const LIMITES_MARGEN: Record<keyof ValoresMargen | "driveTope", { min: number; max: number }> = {
  comisionBp: { min: 0, max: 3000 }, servicioBp: { min: 0, max: 1500 }, servicioMin: { min: 0, max: 2000 }, servicioMax: { min: 0, max: 5000 },
  pequenoBajo: { min: 0, max: 10000 }, pequenoCargo: { min: 0, max: 1000 }, driveTope: { min: 0, max: 1500 },
};

type Vig = { regla_id: string | null; comision_bp: number | null; servicio_bp: number; servicio_min: number; servicio_max: number; pequeno_bajo: number; pequeno_cargo: number; drive_tope: number; desde: string | null };
async function vigente(c: Q, ciudad: string): Promise<Vig> {
  return (await c.query<Vig>(`select regla_id::text, comision_bp, servicio_bp, servicio_min, servicio_max, pequeno_bajo, pequeno_cargo, drive_tope, desde::text from margen_vigente($1)`, [ciudad])).rows[0]!;
}

/* La regla de los cargos al cliente que rige en una ciudad (la que se congela en el pedido y la que la pantalla usa para mostrar). */
export async function reglaCargos(c: Q, ciudad: string): Promise<ReglaCargos & { comisionBp: number | null }> {
  const v = await vigente(c, ciudad);
  return { regla: v.regla_id, bp: v.servicio_bp, min: v.servicio_min, max: v.servicio_max, bajo: v.pequeno_bajo, pequeno: v.pequeno_cargo, comisionBp: v.comision_bp };
}

/* El ejemplo que ve el equipo antes de guardar (lo calcula el servidor): un pedido de $21.19 para recoger, con tarjeta, sin impuesto ni propina. */
export const EJEMPLO_SUBTOTAL = 2119;
export type EjemploMargen = { subtotal: number; servicio: number; pequeno: number; total: number; comision: number; stripe: number; queda: number };
export function ejemploMargen(v: ValoresMargen, subtotal = EJEMPLO_SUBTOTAL): EjemploMargen {
  const k = cargosDe({ bp: v.servicioBp, min: v.servicioMin, max: v.servicioMax, bajo: v.pequenoBajo, pequeno: v.pequenoCargo }, subtotal, true);
  const total = subtotal + k.servicio + k.pequeno, comision = Math.floor((subtotal * v.comisionBp + 5000) / 10000), stripe = costoSim(total);
  return { subtotal, servicio: k.servicio, pequeno: k.pequeno, total, comision, stripe, queda: comision + k.servicio + k.pequeno - stripe };
}

export type FilaMargen = ValoresMargen & { id: string; desde: string; cuando: string; quien: string; motivo: string; anulada: boolean; rige: boolean; programada: boolean };
export type VistaMargenes = {
  ciudad: string; ciudades: { id: string; nombre: string }[];
  vigente: ValoresMargen & { id: string | null; desde: string | null }; programada: FilaMargen | null; historial: FilaMargen[];
  ejemplo: EjemploMargen; puedeCambiar: boolean; abierta: boolean;
};
const COLS = `r.id::text, r.commission_bp as "comisionBp", r.service_bp as "servicioBp", r.service_min_cents as "servicioMin", r.service_max_cents as "servicioMax",
  r.small_under_cents as "pequenoBajo", r.small_fee_cents as "pequenoCargo",
  to_char(r.effective_from at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as desde, to_char(r.created_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as cuando,
  coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, r.reason as motivo,
  exists (select 1 from margin_rule_voids v where v.rule_id = r.id) as anulada, r.effective_from > now() as programada`;

/* Lo que lee Super Admin › Planes › Márgenes: la vigente, la programada, las últimas 12 y el ejemplo. Ver: «Planes › ver» y la ciudad del rol. */
export async function margenesParaEditar(s: Staff, ciudadPedida: string | null): Promise<VistaMargenes | null> {
  if (!s.puede("plan", "ver")) return null;
  const ciudades = (await db().query<{ id: string; nombre: string }>(
    `select id, name as nombre from cities where (cardinality($1::text[]) = 0 or id = any($1::text[])) order by (status in ('on', 'beta')) desc, name`, [s.cities])).rows;
  const ciudad = ciudades.find((x) => x.id === ciudadPedida)?.id ?? ciudades[0]?.id;
  if (!ciudad) return null;
  const ab = (await db().query<{ abierta: boolean }>(`select status in ('on', 'beta') as abierta from cities where id = $1`, [ciudad])).rows[0];
  const v = await vigente(db(), ciudad);
  const com = (await db().query<{ n: number }>(`select margen_comision_hoy($1) as n`, [ciudad])).rows[0]!.n;
  const h = (await db().query<FilaMargen>(
    `select ${COLS}, false as rige from margin_rules r join cities ci on ci.id = r.city_id left join users u on u.id = r.created_by
      where r.city_id = $1 order by r.effective_from desc, r.id desc limit 12`, [ciudad])).rows.map((f) => ({ ...f, rige: f.id === v.regla_id }));
  const vig: ValoresMargen = { comisionBp: com, servicioBp: v.servicio_bp, servicioMin: v.servicio_min, servicioMax: v.servicio_max, pequenoBajo: v.pequeno_bajo, pequenoCargo: v.pequeno_cargo };
  return {
    ciudad, ciudades, vigente: { ...vig, id: v.regla_id, desde: h.find((f) => f.rige)?.desde ?? null }, programada: h.find((f) => f.programada && !f.anulada) ?? null, historial: h,
    ejemplo: ejemploMargen(vig), puedeCambiar: s.puede("plan", "aprobar") && s.puede("tx", "aprobar") && !!ab?.abierta, abierta: !!ab?.abierta,
  };
}

/* El ejemplo con lo que se está editando (sin guardar): el servidor lo calcula. Mismos límites que guardar. */
export function simularMargen(s: Staff, v: ValoresMargen): { ok: true; ejemplo: EjemploMargen } | { ok: false; msg: Bi } {
  if (!s.puede("plan", "ver")) return no("No tienes permiso para ver los márgenes.", "You don't have permission to see margins.");
  const e = validar(v);
  return e ? e : { ok: true, ejemplo: ejemploMargen(v) };
}

function validar(v: ValoresMargen): { ok: false; msg: Bi } | null {
  for (const k of Object.keys(NOMBRE) as (keyof ValoresMargen)[]) {
    const x = v?.[k], L = LIMITES_MARGEN[k];
    if (typeof x !== "number" || !Number.isSafeInteger(x) || x < L.min || x > L.max) {
      const pct = k === "comisionBp" || k === "servicioBp";
      return no(`Revisa «${NOMBRE[k].es}»: va de ${pct ? `${L.min / 100} %` : usd(L.min)} a ${pct ? `${L.max / 100} %` : usd(L.max)}, con dos decimales como mucho.`,
        `Check “${NOMBRE[k].en}”: it goes from ${pct ? `${L.min / 100}%` : usd(L.min)} to ${pct ? `${L.max / 100}%` : usd(L.max)}, with at most two decimals.`);
    }
  }
  if (v.servicioMin > v.servicioMax) return no("El mínimo del cargo de servicio no puede pasar del máximo.", "The service fee minimum can't be over the maximum.");
  return null;
}
export const NOMBRE: Record<keyof ValoresMargen, Bi> = {
  comisionBp: { es: "Comisión al negocio", en: "Business commission" }, servicioBp: { es: "Cargo de servicio", en: "Service fee" },
  servicioMin: { es: "Mínimo del cargo de servicio", en: "Service fee minimum" }, servicioMax: { es: "Máximo del cargo de servicio", en: "Service fee maximum" },
  pequenoBajo: { es: "Pedido pequeño: menos de", en: "Small order: under" }, pequenoCargo: { es: "Cargo de pedido pequeño", en: "Small order fee" },
};

/* Cambiar los márgenes de una ciudad: una regla NUEVA (nada se edita), con motivo y su AuditEntry en la misma transacción. `vista` = la regla que la pantalla
   tenía a la vista (null = la de fábrica): si alguien la cambió en medio, no se pisa. Aplica a los pedidos que se hagan desde que rige. */
export async function nuevoMargen(s: Staff, ciudad: string, v: ValoresMargen, motivo: string, vista: string | null, confirmado?: unknown): Promise<{ ok: true; id: string; desde: string; programada: boolean } | { ok: false; msg: Bi; confirma?: CambioPrecio[] }> {
  if (!s.puede("plan", "aprobar") || !s.puede("tx", "aprobar")) return no("No tienes permiso para cambiar los márgenes (es el permiso de dinero).", "You don't have permission to change margins (it's the money permission).");
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  const m = limpiarMotivo(String(motivo ?? "").replace(/\s+/g, " ").trim());
  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambian los márgenes (de 3 a 200 letras).", "Write why the margins change (3 to 200 characters).");
  const e = validar(v);
  if (e) return e;
  if (vista !== null && (typeof vista !== "string" || !ID.test(vista))) return no("Vuelve a abrir la pantalla.", "Open the screen again.");
  try {
    return await tx(async (c) => {
      const ci = (await c.query<{ status: string }>(`select status from cities where id = $1`, [ciudad])).rows[0];
      if (!ci) return no("Esa ciudad no existe.", "That city doesn't exist.");
      if (ci.status !== "on" && ci.status !== "beta") return no("Esa ciudad todavía no está abierta: no se cambia.", "That city isn't open yet: it can't be changed.");
      await c.query(`select pg_advisory_xact_lock(hashtext('margen:' || $1))`, [ciudad]);
      const a = await vigente(c, ciudad);
      if ((a.regla_id ?? null) !== (vista ?? null)) return no("Alguien cambió los márgenes mientras los editabas. Vuelve a abrirlos para ver lo nuevo.", "Someone changed the margins while you were editing them. Open them again to see the new ones.");
      // Un monto ya guardado que cambia diez veces o más se confirma (la pantalla manda `confirmado`, aunque sea null).
      const pide = confirmado === undefined || !a.regla_id ? null : pideConfirmar([
        { campo: "servicioMin", nombre: { es: "Servicio, mínimo", en: "Service, minimum" }, antes: a.servicio_min, ahora: v.servicioMin }, { campo: "servicioMax", nombre: { es: "Servicio, máximo", en: "Service, maximum" }, antes: a.servicio_max, ahora: v.servicioMax },
        { campo: "pequenoCargo", nombre: { es: "Pedido pequeño, cargo", en: "Small order, fee" }, antes: a.pequeno_cargo, ahora: v.pequenoCargo }, { campo: "pequenoBajo", nombre: { es: "Pedido pequeño, bajo", en: "Small order, under" }, antes: a.pequeno_bajo, ahora: v.pequenoBajo }], confirmado);
      if (pide) return { ok: false as const, msg: pide.mensaje, confirma: pide.confirma };
      const com = (await c.query<{ n: number }>(`select margen_comision_hoy($1) as n`, [ciudad])).rows[0]!.n;
      const antes: ValoresMargen = { comisionBp: com, servicioBp: a.servicio_bp, servicioMin: a.servicio_min, servicioMax: a.servicio_max, pequenoBajo: a.pequeno_bajo, pequenoCargo: a.pequeno_cargo };
      if ((Object.keys(antes) as (keyof ValoresMargen)[]).every((k) => antes[k] === v[k])) return no("Eso es lo que ya vale: no cambia nada.", "That is what already applies: nothing changes.");
      const aTreinta = v.comisionBp !== com;
      const r = (await c.query<{ id: string; desde: string }>(
        `insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, drive_cap_cents, effective_from, created_by, reason)
         values ($1, $2, $3, $4, $5, $6, $7, $8, case when $9::boolean then now() + interval '30 days' else now() end, $10::uuid, $11)
         returning id::text, to_char(effective_from at time zone (select timezone from cities where id = $1), 'YYYY-MM-DD HH24:MI') as desde`,
        [ciudad, v.comisionBp, v.servicioBp, v.servicioMin, v.servicioMax, v.pequenoBajo, v.pequenoCargo, a.drive_tope, aTreinta, s.id, m])).rows[0]!;
      await auditar(c, { actor: s.id, action: "margen.nuevo", targetKind: "margin_rule", targetId: r.id, city: ciudad, before: { regla: a.regla_id, ...antes }, after: { regla: r.id, ...v, desde: r.desde }, reason: m });
      return { ok: true as const, id: r.id, desde: r.desde, programada: aTreinta };
    });
  } catch (x) {
    const h = (x as { hint?: string })?.hint;
    if (h === "margen_programado") return no("Esta ciudad tiene un cambio programado. Anúlalo antes de hacer otro.", "This city has a scheduled change. Cancel it before making another.");
    if (h === "margen_comision_30") return no("Un cambio de la comisión rige a 30 días como pronto.", "A commission change takes effect in 30 days at the earliest.");
    throw x;
  }
}

/* Anular un cambio PROGRAMADO (todavía no rige), con motivo y auditoría. Lo vigente no se anula: se cambia con otra regla. */
export async function anularMargen(s: Staff, ciudad: string, id: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "aprobar") || !s.puede("tx", "aprobar")) return no("No tienes permiso para cambiar los márgenes (es el permiso de dinero).", "You don't have permission to change margins (it's the money permission).");
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  const m = limpiarMotivo(String(motivo ?? "").replace(/\s+/g, " ").trim());
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se anula (de 3 a 200 letras).", "Write why it's canceled (3 to 200 characters).");
  if (!ID.test(String(id))) return no("Ese cambio no existe.", "That change doesn't exist.");
  try {
    return await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('margen:' || $1))`, [ciudad]);
      // Antes de escribir (bajo el candado de la ciudad): si ya estaba anulado, no se escribe nada. La llave primaria (rule_id) cierra cualquier carrera.
      if ((await c.query(`select 1 from margin_rule_voids where rule_id = $1::bigint`, [id])).rowCount) return no("Ese cambio ya estaba anulado.", "That change was already canceled.");
      await c.query(`insert into margin_rule_voids (rule_id, city_id, created_by, reason) values ($1::bigint, $2, $3::uuid, $4)`, [id, ciudad, s.id, m]);
      await auditar(c, { actor: s.id, action: "margen.anular", targetKind: "margin_rule", targetId: String(id), city: ciudad, after: { anulada: String(id) }, reason: m });
      return { ok: true as const };
    });
  } catch (x) {
    if ((x as { hint?: string })?.hint === "margen_ya_rige") return no("Ese cambio ya rige: no se anula, se cambia con otro.", "That change is already in effect: it isn't canceled, it's changed with another one.");
    if ((x as { code?: string })?.code === "23514") return no("Ese cambio no es de esa ciudad.", "That change isn't from that city.");
    throw x;
  }
}
