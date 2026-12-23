"use server";
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { enviarLicenciaAlcohol, renovarLicenciaAlcohol, licenciaAlcoholVigente } from "@/lib/alcohol-licencia";
import { revisarId, type EntradaRevision } from "@/lib/alcohol-id";
import { errorDeEntrega, rampDeNegocio, retirarRamp, volvioALaTienda } from "@/lib/alcohol-entrega";
import { usd } from "@/lib/dinero-comun";
import { CLASES_ALCOHOL, CLASE_ALCOHOL_NOMBRE, CLAVE_LICENCIA_ALCOHOL, type ClaseAlcohol } from "@/lib/alcohol-comun";
import { fechaIso, vendeAlcohol } from "@/lib/admin-alcohol-comun";
import { agregarSugerido } from "@/lib/onb/alta-catalogo";
import { editorDe } from "@/lib/modulos-editor";
import type { Res } from "./acciones";
import { enteroDe, leerDecimal, leerEntero, numeroDe, primerMal } from "@/lib/numero-escrito";

/* 9al-7 (plan docs/diseno/plan/alcohol.md §7.1) · El alcohol desde el panel del negocio: enviar y renovar la licencia de licor (Tu página › Licencias, parte
   «page»), clasificar un artículo como alcohol (Lo que vendes, parte «cat») y revisar la identificación en el mostrador de un pedido para recoger (Hoy y
   pedidos, parte «ord»). Cada una pide su acceso en el servidor (accesoPanel); lo que decide (licencia vigente, quién revisa, el «Lo recogió») lo vuelve a
   decidir la base. Sin fechas de nacimiento ni datos de una identificación en ningún registro. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const conAlcohol = (cat: string) => vendeAlcohol(cat) && Object.hasOwn(CLAVE_LICENCIA_ALCOHOL, cat); // Comida y Mercados (admin-alcohol-comun); Noche queda fuera: F5

async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after)]);
}
const deLib = (r: { ok: true } | { ok: false; msg: Bi }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });

/* ── Licencia de licor ── el número tal como sale, el tipo, el LID (opcional) y el vencimiento (MM/DD/AAAA). Entra en revisión; no vende hasta que dos
   personas del equipo la verifican. */
export async function alcLicEnviar(id: string, x: { tipo: string; numero: string; lid: string; vence: string }): Promise<Res> {
  const a = await entrar(id, "page");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (!conAlcohol(a.negocio.category_id)) return no("Tu categoría no vende alcohol por la app.", "Your category does not sell alcohol through the app.");
  const vence = fechaIso(String(x?.vence ?? ""));
  if (!vence) return no("Escribe la fecha en que vence la licencia (MM/DD/AAAA).", "Enter the license expiration date (MM/DD/YYYY).");
  return deLib(await tx((c) => enviarLicenciaAlcohol(c, { negocio: a.negocio.id, usuario: a.yo.id, tipo: String(x?.tipo ?? ""), numero: String(x?.numero ?? ""), lid: String(x?.lid ?? ""), vence })));
}
export async function alcLicRenovar(id: string, venceTxt: string): Promise<Res> {
  const a = await entrar(id, "page");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  const vence = fechaIso(String(venceTxt ?? ""));
  if (!vence) return no("Escribe la nueva fecha de vencimiento (MM/DD/AAAA).", "Enter the new expiration date (MM/DD/YYYY).");
  return deLib(await tx((c) => renovarLicenciaAlcohol(c, { negocio: a.negocio.id, usuario: a.yo.id, vence })));
}

/* ── Un artículo con alcohol ── la clase (define su límite y sus horas), lo que trae cada unidad en ml, cuántas trae el paquete y el grado (informativo).
   Se clasifica solo con la licencia vigente; queda 21+, «alcohol» y sin EBT (items_alcohol_forma). Mientras la venta por la app siga apagada, se compra en la
   tienda (in_store_only): lo que se pide en línea lo decide alcohol_puede_vender (9al-5). null = deja de ser alcohol clasificado (vuelve a 21+ en la tienda). */
export type ArtAlcIn = { clase: string; mlUnidad: string; unidades: string; abv: string } | null;
/* Lo que trae: mililitros por unidad, unidades del paquete y grado. La misma regla al clasificar un artículo y al crear uno sugerido. */
function leerMedida(x: { mlUnidad: string; unidades: string; abv: string }): { ok: true; ml: number; abv: number | null } | { ok: false; res: Res } {
  const mal = (es: string, en: string) => ({ ok: false as const, res: no(es, en) });
  const mlU = enteroDe(x.mlUnidad), uds = enteroDe(x.unidades, 1), abv = String(x.abv ?? "").trim() === "" ? null : numeroDe(x.abv, (t) => leerDecimal(t, { decimales: 1 }));
  const feo = primerMal([x.mlUnidad, leerEntero], [x.unidades, leerEntero], [x.abv, (t) => leerDecimal(t, { decimales: 1 })]);
  if (feo) return mal(feo.es, feo.en);
  if (!Number.isInteger(mlU) || mlU < 30 || mlU > 5000) return mal("Escribe lo que trae cada unidad en ml (de 30 a 5,000).", "Enter what each unit holds in ml (30 to 5,000).");
  if (!Number.isInteger(uds) || uds < 1 || uds > 48) return mal("Las unidades del paquete van de 1 a 48.", "Units in the pack go from 1 to 48.");
  if (mlU * uds > 60000) return mal("Ese paquete pasa de 60 litros: revisa los números.", "That pack is over 60 liters: check the numbers.");
  if (abv !== null && !(Number.isFinite(abv) && abv >= 0.5 && abv <= 80)) return mal("El grado alcohólico va de 0.5 a 80 %.", "Alcohol by volume goes from 0.5 to 80%.");
  return { ok: true, ml: mlU * uds, abv: abv === null ? null : Math.round(abv * 10) / 10 };
}
const SIN_LICENCIA = no("Para marcar alcohol necesitas tu licencia de licor verificada y vigente (Entrega › Alcohol).", "To mark alcohol you need your liquor license verified and current (Delivery › Alcohol).");
export async function alcArticulo(id: string, item: string, x: ArtAlcIn): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (!conAlcohol(a.negocio.category_id)) return no("Tu categoría no vende alcohol por la app.", "Your category does not sell alcohol through the app.");
  if (typeof item !== "string" || !/^\d{1,18}$/.test(item)) return no("Ese artículo ya no está.", "That item is gone.");
  let v: { clase: ClaseAlcohol; ml: number; abv: number | null } | null = null;
  if (x) {
    const clase = String(x.clase) as ClaseAlcohol;
    if (!(CLASES_ALCOHOL as readonly string[]).includes(clase)) return no("Elige la clase: cerveza, vino, licor o bebida lista para tomar.", "Choose the class: beer, wine, liquor or ready-to-drink.");
    const m = leerMedida(x);
    if (!m.ok) return m.res;
    v = { clase, ml: m.ml, abv: m.abv };
  }
  return tx(async (c) => {
    const it = (await c.query<{ nombre: string; clase: ClaseAlcohol | null; ml: number | null }>(
      `select name->>'es' as nombre, alcohol_class as clase, alcohol_ml as ml from items where id = $1::bigint and business_id = $2 and removed_at is null for update`, [item, a.negocio.id])).rows[0];
    if (!it) return no("Ese artículo ya no está.", "That item is gone.");
    if (v && !(await licenciaAlcoholVigente(c, a.negocio.id))) return SIN_LICENCIA;
    if (v) await c.query(
      `update items set alcohol_class = $3, alcohol_ml = $4, alcohol_abv = $5, restricted = 'alcohol', age_min = 21, ebt = false, in_store_only = true, updated_at = now()
        where id = $1::bigint and business_id = $2`, [item, a.negocio.id, v.clase, v.ml, v.abv]);
    else if (it.clase) await c.query(
      `update items set alcohol_class = null, alcohol_ml = null, alcohol_abv = null, restricted = 'alcohol', age_min = 21, in_store_only = true, updated_at = now() where id = $1::bigint and business_id = $2`, [item, a.negocio.id]);
    else return { ok: true } as Res;
    const L = (k: ClaseAlcohol | null, ml: number | null) => (k ? `${CLASE_ALCOHOL_NOMBRE[k].es} · ${ml} ml` : "sin alcohol");
    await auditar(c, a, "panel.alcohol_articulo", { articulo: it.nombre, alcohol: L(it.clase, it.ml) }, { articulo: it.nombre, alcohol: v ? L(v.clase, v.ml) : "sin alcohol", ref: { item } });
    return { ok: true } as Res;
  });
}

/* CA-7a, porción C (C-a; ca7a-c.md, regla 4) · Una bebida sugerida: el alta y «Agregar sugerido» no crean alcohol; se crea aquí, con la licencia vigente, la ÚNICA clase
   que dice su plantilla (la pantalla no la manda) y los mililitros que escribe el dueño. Nace a $0 y sin vender, 21+, solo en la tienda, sin EBT y con su template_id.
   Comparado (regla 4 del proyecto): Instacart y Uber Eats (el artículo de alcohol lleva su clase y su medida antes de salir). */
export async function alcSugerido(id: string, tpl: string, x: { mlUnidad: string; unidades: string; abv: string }): Promise<Res & { id?: string }> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (!conAlcohol(a.negocio.category_id)) return no("Tu categoría no vende alcohol por la app.", "Your category does not sell alcohol through the app.");
  const mod = editorDe(a.negocio.category_id);
  if (!mod || !x || typeof x !== "object") return no("Ese sugerido ya no está.", "That suggestion is gone.");
  const m = leerMedida(x);
  if (!m.ok) return m.res;
  return tx(async (c) => {
    if (!(await licenciaAlcoholVigente(c, a.negocio.id))) return SIN_LICENCIA;
    const r = await agregarSugerido(c, a.negocio.id, mod, String(tpl ?? ""), { ml: m.ml, abv: m.abv });
    if (!r.ok) return no(r.es, r.en);
    if (r.nuevo) await auditar(c, a, "panel.alcohol_sugerido", null, { plantilla: String(tpl), alcohol: `${m.ml} ml`, sin_precio: true, ref: { item: r.id } });
    return { ok: true, id: r.id } as Res & { id: string };
  });
}

/* ── El mostrador ── revisar la identificación de quien recoge un pedido con alcohol (listo para recoger). Las fechas se usan y se olvidan en revisarId; la base
   registra solo los sí/no y el resultado, y no deja marcar «Lo recogió» sin una revisión en regla (operations_alcohol_mostrador). */
export async function alcRevisar(id: string, numero: string, e: EntradaRevision): Promise<Res & { entregar?: boolean; resultado?: string }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (typeof numero !== "string" || !/^(M-)?\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  if (!e || typeof e !== "object") return no("Ese pedido no existe.", "That order does not exist.");
  const op = (await db().query<{ id: string }>(`select id::text from operations where business_id = $1 and number = $2 and kind in ('order', 'market_order') and alcohol`, [a.negocio.id, numero])).rows[0]?.id;
  if (!op) return no("Este pedido no lleva alcohol.", "This order has no alcohol.");
  // La pantalla escribe las fechas como MM/DD/AAAA (lo que sale en la identificación); revisarId lee AAAA-MM-DD. Se pasan sin guardarse en ningún lado.
  const dia = (v: unknown) => (typeof v === "string" ? fechaIso(v) ?? v : v);
  const r = await revisarId(a.yo.id, "equipo", op, e.vista === true ? { ...e, nacimiento: dia(e.nacimiento), vence: dia(e.vence) } : e);
  if (!r.ok) return { ok: false, mensaje: r.msg };
  // Su renglón de auditoría: el pedido, quién y el resultado (nunca las fechas ni datos de la identificación).
  await tx((c) => auditar(c, a, "panel.alcohol_revision", null, { pedido: numero, resultado: r.resultado, ref: { revision: r.id } }));
  return { ok: true, mensaje: r.msg, entregar: r.entregar, resultado: r.resultado } as Res & { entregar: boolean; resultado: string };
}

/* ── 9al-13 · «Volvió a la tienda» (a domicilio) / «Se queda en la tienda» (mostrador) ── un pedido con alcohol cuya identificación no pasó. Solo el equipo con
   «Hoy y pedidos»; la regla (aviso del repartidor, repartidor que ya no está, o pasados alcohol_vuelta_espera_min) la decide volvioALaTienda y la base lo repite.
   Lo que falle en la base llega en palabras (ES/EN), nunca crudo. Su renglón de auditoría va en la MISMA transacción que el cierre. */
export async function alcVolvio(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (typeof numero !== "string" || !/^(M-)?\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  try {
    const r = await volvioALaTienda(a.negocio.id, numero, a.yo.id, (c) => auditar(c, a, "panel.alcohol_vuelta", null, { pedido: numero, resultado: "devuelto" }));
    if (!r.ok) return { ok: false, mensaje: r.msg };
    return { ok: true, mensaje: r.devuelto ? { es: `Listo: el alcohol volvió a la tienda. Al cliente le devolvemos ${usd(r.devuelto)}; lo demás se cobra.`, en: `Done: the alcohol is back at the store. We refund the customer ${usd(r.devuelto)}; the rest is charged.` }
      : { es: "Listo: el alcohol volvió a la tienda y no se le cobra al cliente; lo demás se cobra.", en: "Done: the alcohol is back at the store and the customer is not charged for it; the rest is charged." } } as Res;
  } catch (e) {
    return { ok: false, mensaje: errorDeEntrega(e) ?? { es: "No pudimos cerrar la vuelta. Inténtalo otra vez.", en: "We could not close the return. Try again." } };
  }
}

/* ── 9al-13 · Retirar la constancia RAMP de un repartidor (ya no lleva alcohol de este negocio desde ya). La base exige que sea del negocio (alcohol_ramp_retirar). */
export async function alcRampRetirar(id: string, cert: string): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  if (a.soloVer) return SIN_ACCESO;
  if (typeof cert !== "string" || !/^\d{1,18}$/.test(cert)) return no("Esa constancia no existe.", "That certificate does not exist.");
  // La de ESTE negocio (el del panel abierto), no la de otro donde la persona también esté.
  if (!(await rampDeNegocio(a.negocio.id, { negocio: a.negocio.id })).some((x) => x.id === cert && (x.estado === "review" || x.estado === "approved"))) return no("Esa constancia no existe.", "That certificate does not exist.");
  return deLib(await retirarRamp(a.yo.id, cert, (c) => auditar(c, a, "panel.alcohol_ramp_retirar", null, { constancia: "RAMP retirada", ref: { constancia: cert } })));
}
