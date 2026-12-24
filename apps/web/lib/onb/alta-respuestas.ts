/* Alta · Lo que el dueño contestó en el paso 2 llega a su página y a su panel: cada respuesta se guarda en la tabla de su herramienta, por la MISMA función que usa
   el panel (sus reglas y sus topes), dentro de la transacción de publicar(). Lo que no contestó no se guarda ni se inventa. A qué tabla va cada una: ./destinos.ts.
   Si una función del panel no la acepta, no se publica a medias: se deshace todo y la persona vuelve a esa pregunta con el motivo (AltaCatNo). */
import "server-only";
import type { PoolClient } from "pg";
import { AltaCatNo } from "./alta-catalogo";
import { centavosDe } from "../dinero-comun";
import { herramientaAplicar, recalcularFiltros } from "../oficios";
import { guardarNoche, recalcularFiltrosNoche } from "../noche";
import { recalcularFiltrosRetail } from "../retail";
import { guardarTrans, recalcularFiltrosTrans } from "../transporte";
import { guardarEdu, recalcularFiltrosEdu } from "../edu";
import { guardarNinos, recalcularFiltrosNinos } from "../ninos";
import { guardarDeporte, recalcularFiltrosDeporte } from "../deporte";
import { guardarFe, herramientaFe, recalcularFiltrosFe } from "../fe";
import { conHorarios, type KindFe } from "../fe-comun";
import { guardarHerramientaInm, herramientaInm, recalcularFiltrosInm } from "../inmuebles";
import { sinPropiedades } from "../inmuebles-comun";
import { guardarHerramientaAutos, herramientaAutos, recalcularFiltrosAutos } from "../autos";
import { conInventario } from "../autos-comun";

type Resp = Record<string, unknown>;
type Ctx = { c: PoolClient; id: string; yo: string; ciudad: string; r: Resp; op: string | null };
type Res = { ok: true } | { ok: false; es: string; en: string };
const van = (x: Res | { ok: boolean; es?: string; en?: string }) => { if (!x.ok) throw new AltaCatNo((x as { es: string }).es, (x as { en: string }).en, "C1"); };
const cents = (v: unknown) => centavosDe(v);
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/* Una licencia que el dueño dice tener: nace «por verificar» (review) y abre su caso en la cola Licencias. Nunca «valid»: eso solo lo pone el equipo. */
async function licenciaPorVerificar({ c, id, ciudad }: Ctx, kind: string) {
  await c.query(
    `with ins as (
       insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source)
       select $1, $2, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'review', 'publica'
         from license_kinds k where k.key = $3 and exists (select 1 from license_kind_categories kc join businesses b on b.category_id = kc.category_id where kc.kind = k.key and b.id = $1)
       on conflict do nothing returning id, business_id, city_id)
     insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', id::text, business_id, city_id from ins`,
    [id, ciudad, kind]);
}

async function autoTaller({ c, id, yo, r }: Ctx) {
  if (r.bays != null) await c.query(`insert into trade_settings (business_id, bays, updated_by) values ($1, $2, $3) on conflict (business_id) do update set bays = $2`, [id, r.bays, yo]);
}
async function comida({ c, id, r, op }: Ctx) {
  const how = lista(r.how);
  // Un camión nace sin dirección en el mapa y desde ella se mide la entrega: «Delivery propio» queda apagado hasta que la guarde en su panel (E1 se lo dice).
  await c.query(`insert into delivery_settings (business_id, pickup, delivery, pay_cash_delivery) values ($1, $2, $3, $4) on conflict (business_id) do nothing`, [id, how.includes("llevar"), how.includes("delivery") && op !== "truck", r.efe === true]);
  if (r.fee != null) await c.query(`update delivery_settings set fee_cents = $2 where business_id = $1`, [id, cents(r.fee)]);
}
async function hogar({ c, id, yo, r }: Ctx) {
  if (r.h24 !== true) return;
  van(await herramientaAplicar(c, id, "NEG-HOGAR", { h24: true }, yo));
  await recalcularFiltros(c, id);
}
async function noche({ c, id, yo, r }: Ctx) {
  van(await guardarNoche(c, id, { cover: cents(r.cover), edad: Number(r.edad) as 18 | 21, lista: r.lista === true ? 660 : null }, yo)); // «antes de las 11 PM», lo que dice la pregunta
  await recalcularFiltrosNoche(c, id);
}
async function mercado({ c, id, yo, r }: Ctx) {
  const how = lista(r.how);
  await c.query(`insert into delivery_settings (business_id, pickup, delivery, pay_cash_delivery) values ($1, $2, $3, $4) on conflict (business_id) do nothing`, [id, how.includes("pickup"), how.includes("envio"), r.efe === true]);
  if (r.fee != null) await c.query(`update delivery_settings set fee_cents = $2 where business_id = $1`, [id, cents(r.fee)]);
  if (r.min != null) await c.query(`update delivery_settings set min_order_cents = $2 where business_id = $1`, [id, cents(r.min)]);
  await c.query(`insert into retail_settings (business_id, ebt, cash, weighs_front, updated_by) values ($1, $2, false, $3, $4) on conflict (business_id) do nothing`, [id, r.ebt === true, r.lb === true, yo]);
  await c.query(`update businesses set category_attrs = jsonb_set(category_attrs, '{weighs_in_front}', to_jsonb($2::boolean)) where id = $1`, [id, r.lb === true]); // lo lee la tarjeta del buscador
  await recalcularFiltrosRetail(c, id);
}
async function tienda({ c, id, yo, r }: Ctx) {
  await c.query(`insert into delivery_settings (business_id, pickup, delivery, ship, ship_fee_cents) values ($1, true, false, $2, $3) on conflict (business_id) do nothing`, [id, r.env === true, r.efee != null ? cents(r.efee) : 0]);
  await c.query(`insert into retail_settings (business_id, hold_hours, returns_days, cash, updated_by) values ($1, 48, $2, false, $3) on conflict (business_id) do nothing`, [id, r.dev != null ? Number(r.dev) : 0, yo]);
  await recalcularFiltrosRetail(c, id);
}
async function fiesta({ c, id, yo, r }: Ctx) {
  await c.query(`insert into fiesta_settings (business_id, deposit_cents, updated_by) values ($1, $2, $3) on conflict (business_id) do nothing`, [id, cents(r.dep ?? 0), yo]);
}
async function transporte({ c, id, yo, r }: Ctx) {
  if (r.silla !== true) return;
  van(await guardarTrans(c, id, { nino: true }, yo));
  await recalcularFiltrosTrans(c, id);
}
async function cursos({ c, id, yo, r }: Ctx) {
  const how = lista(r.how);
  van(await guardarEdu(c, id, { how: { presencial: how.includes("presencial"), linea: how.includes("linea"), hibrido: how.includes("hibrido") } }, yo));
  await recalcularFiltrosEdu(c, id);
}
const EDADES: Record<string, [number, number]> = { "0": [0, 2], "3": [3, 5], "6": [6, 12], "13": [13, 17] };
async function ninos(x: Ctx) {
  const { c, id, yo, r } = x, E = lista(r.ages).map((k) => EDADES[k]).filter((e) => !!e);
  if (E.length) van(await guardarNinos(c, id, { edad: [Math.min(...E.map((e) => e[0])), Math.max(...E.map((e) => e[1]))] }, yo));
  if (r.ccis !== undefined) van(await guardarNinos(c, id, { ccis: r.ccis === true }, yo));
  if (r.com !== undefined) van(await guardarNinos(c, id, { comidas: r.com === true }, yo));
  if (r.lic === "si") await licenciaPorVerificar(x, "pa_dhs_childcare");
  if (r.lic === "tramite") await c.query(`update insc_settings set license_pending = true where business_id = $1`, [id]);
  await recalcularFiltrosNinos(c, id);
}
async function deporte({ c, id, yo, r }: Ctx) {
  if (r.con != null) van(await guardarDeporte(c, id, { contrato: r.con === "no" ? 0 : Number(r.con) }, yo));
  if (r.salir != null) van(await guardarDeporte(c, id, { salir: cents(r.salir) }, yo));
  van(await guardarDeporte(c, id, { guarderia: r.guard === true }, yo));
  await recalcularFiltrosDeporte(c, id);
}
/* El nombre de cada horario, según el tipo de lugar (se cambia en Tu herramienta › Otro horario). */
const HORARIO: Partial<Record<KindFe, [string, string, "misa" | "culto" | "grupo" | "oracion"]>> = { misa: ["Misa", "Mass", "misa"], culto: ["Culto", "Service", "culto"], oracion: ["Oración", "Prayer", "oracion"] };
async function iglesia({ c, id, yo, r }: Ctx) {
  const h = await herramientaFe(id, c);
  if (!h || h.kind === "tienda") return; // una tienda religiosa va por contacto: no se le preguntan horarios ni ayuda, y su idioma va en sus filtros
  const [es, en, kind] = HORARIO[h.kind] ?? ["Reunión", "Meeting", "grupo"], lang = r.idi === "bil" ? "bil" : r.idi === "en" ? "en" : "es";
  for (const v of lista(r.cul)) {
    const [dow, hora] = v.split("-").map(Number);
    if (conHorarios(h.kind)) van(await guardarFe(c, id, { nuevo: { dow: dow!, min: hora! * 60, label: { es, en }, lang, kind } }, yo));
  }
  van(await guardarFe(c, id, { bil: r.idi === "bil" }, yo));
  for (const k of lista(r.ay)) van(await guardarFe(c, id, { ayuda: { k, on: true } }, yo));
  await recalcularFiltrosFe(c, id);
}
async function inmuebles(x: Ctx) {
  const { c, id, yo, r } = x, h = await herramientaInm(id, c), acc = lista(r.acc);
  if (h && !sinPropiedades(h.kind)) { // la primera vez su fila nace con lo contestado (Section 8 y mascotas incluidas)
    van(await guardarHerramientaInm(c, id, { itin: acc.includes("itin") }, yo));
    await recalcularFiltrosInm(c, id);
  }
  if (r.lic === true) await licenciaPorVerificar(x, "pa_corredor"); // sin persona: es la que «Tus licencias» de Inmuebles enseña y deja completar
}
async function autos({ c, id, yo, r }: Ctx) {
  const h = await herramientaAutos(id, c);
  if (!h || !conInventario(h.kind)) return; // un taller, un trámite o un seguro va en Servicios: no tiene lote
  const pon = async (p: Parameters<typeof guardarHerramientaAutos>[2]) => van(await guardarHerramientaAutos(c, id, p, yo));
  if (r.fin === "itin") await pon({ itin: true });
  else if (h.kind !== "bhph") await pon({ fin: r.fin === "si" });
  await pon({ trade: r.trade === true });
  await pon({ garantia: r.gar === true ? 3 : 0 }); // «Al menos 3 meses o 3,000 millas», lo que dice la pregunta
  if (r.fee != null) await pon({ cargo: cents(r.fee) });
  await recalcularFiltrosAutos(c, id);
}

const POR_CAT: Record<string, (x: Ctx) => Promise<void>> = {
  "NEG-AUTO": autoTaller, "NEG-FOOD": comida, "NEG-HOGAR": hogar, "NEG-NOCHE": noche, "NEG-MERC": mercado, "NEG-FIESTA": fiesta, "NEG-TIENDA": tienda, "NEG-TRANS": transporte,
  "NEG-EDU": cursos, "NEG-NINOS": ninos, "NEG-DEPORTE": deporte, "NEG-FE": iglesia, "NEG-INMUEBLE": inmuebles, "NEG-DEALER": autos,
};
/* publicar() la llama una vez, con el negocio, su dueño y sus servicios ya creados. Belleza, Salud y Profesionales guardan lo suyo en publicar() (./destinos.ts). */
export async function aplicarRespuestas(c: PoolClient, p: { cat: string; negocio: string; ciudad: string; actor: string; resp: Resp; op: string | null }) {
  await POR_CAT[p.cat]?.({ c, id: p.negocio, yo: p.actor, ciudad: p.ciudad, r: p.resp, op: p.op });
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after)
    select 'user', $1, 'alta.respuestas', 'business', $2, $3, jsonb_build_object('via', 'publica', 'categoria', $4::text, 'contesto', $5::jsonb,
           'licencias', (select coalesce(jsonb_agg(l.kind order by l.kind), '[]'::jsonb) from licenses l where l.business_id = $2 and l.source = 'publica'))`,
    [p.actor, p.negocio, p.ciudad, p.cat, JSON.stringify(Object.keys(p.resp).filter((k) => p.resp[k] != null))]);
}
