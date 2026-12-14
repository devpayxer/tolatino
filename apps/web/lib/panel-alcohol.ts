import "server-only";
import { db } from "./db";
import { historialLicenciaAlcohol, licenciaAlcoholDe, type EventoLic, type LicenciaAlcohol } from "./alcohol-licencia";
import { reglaAlcohol, type ReglaAlcohol } from "./alcohol-reglas";
import { revisionDe, type Revision } from "./alcohol-id";
import type { ClaseAlcohol } from "./alcohol-comun";
import { estadoVuelta, rampDeNegocio, type EstadoVuelta } from "./alcohol-entrega";
import { estadoDeRamp, type RampRepartidor } from "./alcohol-ramp-estado";

/* 9al-7 (plan docs/diseno/plan/alcohol.md §7.1) · Lo que el PANEL del negocio ve del alcohol, en lecturas baratas: su licencia de licor y su historia, la regla
   de su tipo de licencia (horas y límites, solo lectura), si To'Latino pausó su alcohol, la clase de cada artículo y las cifras de Cobros. Lo decide la base
   (alcohol_licencia_vigente, alcohol_bloqueado); aquí solo se lee. Quien llama ya comprobó el acceso al panel (accesoPanel). Sin datos de ninguna persona. */
type Bi = { es: string; en: string };
export type ArtAlc = { clase: ClaseAlcohol; ml: number; abv: number | null };
export type PausaAlc = { motivo: string; texto: string; at: string };
export type CifrasAlcPanel = { pedidos30: number; cobrado30: number; noEntregados30: number };
/* 9al-13 · La constancia RAMP de cada repartidor activo del negocio (solo el estado: el archivo nunca llega al panel) y si la entrega con alcohol está encendida
   en su ciudad (sin «alcohol.entrega», no se sube). */
export type RampPanel = { on: boolean; repartidores: RampRepartidor[] };
export type AlcPanel = {
  lic: LicenciaAlcohol | null; historial: EventoLic[]; regla: ReglaAlcohol | null; tipos: { key: string; t: Bi }[]; pausa: PausaAlc | null;
  articulos: Record<string, ArtAlc>; pausados: string[]; cifras: CifrasAlcPanel | null; pedido: PedidoAlc | null; ramp: RampPanel | null;
};
export type PedidoAlc = { op: string; numero: string; modo: string; listo: boolean; revisiones: Revision[]; ok: boolean; vigMin: number; vuelta: EstadoVuelta | null };

export async function alcoholPanel(negocio: string, o: { cobros?: boolean; pedido?: { numero: string; usuario: string } | null; entrega?: boolean } = {}): Promise<AlcPanel> {
  const lic = await licenciaAlcoholDe(db(), negocio);
  const [historial, regla, tipos, pausa, arts, cifras, pedido, ramp] = await Promise.all([
    lic ? historialLicenciaAlcohol(db(), lic.licencia, { limite: 10 }) : Promise.resolve([] as EventoLic[]),
    lic ? reglaAlcohol(db(), "PA", lic.tipo) : Promise.resolve(null),
    db().query<{ key: string; t: Bi }>(`select key, title as t from alcohol_license_types where status = 'active' order by sort, key`).then((r) => r.rows),
    // La última fila manda: pausa o reanuda. alcohol_bloqueos tiene RLS (solo el equipo): el panel lee lo suyo por alcohol_pausa_de (0444).
    db().query<PausaAlc & { paused: boolean }>(`select p.motive as motivo, p.reason as texto, p.at, p.paused from alcohol_pausa_de('business', $1) p`, [negocio])
      .then((r) => { const x = r.rows[0]; return x?.paused ? { motivo: x.motivo, texto: x.texto, at: x.at } : null; }),
    // Sus artículos con alcohol (los clasificados son pocos por negocio; el tope protege la página) y si el equipo pausó cada uno.
    db().query<{ id: string; clase: ClaseAlcohol; ml: number; abv: string | null; pausado: boolean }>(
      `select i.id::text, i.alcohol_class as clase, i.alcohol_ml as ml, i.alcohol_abv::text as abv, alcohol_bloqueado('item', i.id::text) as pausado
         from items i where i.business_id = $1 and i.alcohol_class is not null and i.removed_at is null order by i.id limit 500`, [negocio]).then((r) => r.rows),
    o.cobros ? cifrasPanel(negocio) : Promise.resolve(null),
    o.pedido ? pedidoAlc(negocio, o.pedido.numero, o.pedido.usuario) : Promise.resolve(null),
    o.entrega ? rampPanel(negocio) : Promise.resolve(null),
  ]);
  const articulos: Record<string, ArtAlc> = {};
  for (const a of arts) articulos[a.id] = { clase: a.clase, ml: a.ml, abv: a.abv == null ? null : Number(a.abv) };
  const pausados = arts.filter((a) => a.pausado).map((a) => a.id);
  return { lic, historial, regla, tipos, pausa, articulos, pausados, cifras, pedido, ramp };
}

async function cifrasPanel(negocio: string): Promise<CifrasAlcPanel> {
  return (await db().query<CifrasAlcPanel>(
    `select count(*)::int as "pedidos30", coalesce(sum(o.total_cents) filter (where o.status = 'done'), 0)::int as "cobrado30",
            count(*) filter (where (o.status = 'cancelled' and alcohol_revision_ok(o.id, null) is null) or (o.status = 'done' and o.status_detail = 'devuelto'))::int as "noEntregados30"
       from operations o where o.business_id = $1 and o.kind in ('order', 'market_order') and o.alcohol and o.sent_at > now() - interval '30 days'`, [negocio])).rows[0]!;
}

/* Un pedido con alcohol en el detalle del panel: su modo, si está listo y las revisiones de identificación (las del negocio, sin ubicación). */
async function pedidoAlc(negocio: string, numero: string, usuario: string): Promise<PedidoAlc | null> {
  if (!/^(M-)?\d{1,12}$/.test(numero)) return null;
  const o = (await db().query<{ op: string; modo: string; listo: boolean }>(
    `select o.id::text as op, coalesce(o.mode, 'pickup') as modo, o.stage = 'ready' as listo from operations o
      where o.business_id = $1 and o.number = $2 and o.kind in ('order', 'market_order') and o.alcohol`, [negocio, numero])).rows[0];
  if (!o) return null;
  const r = await revisionDe({ usuario }, o.op);
  // 9al-8 · cuántos minutos vale una revisión «ok» (alcohol_id_vigencia_min): solo para AVISAR en el panel; la base decide (alcohol_entrega_motivo).
  const vigMin = await (await import("./config")).valor("alcohol_id_vigencia_min").catch(() => 0);
  // 9al-13 · La vuelta (pedido con una revisión que no pasó): si «Volvió a la tienda» se puede tocar lo dice la misma regla de volvioALaTienda.
  const vuelta = await estadoVuelta(negocio, numero, usuario);
  return { op: o.op, numero, modo: o.modo, listo: o.listo, revisiones: r.revisiones.map((x) => ({ ...x, punto: null })), ok: r.ok, vigMin, vuelta };
}

/* 9al-13 · Entrega › Alcohol › la constancia RAMP de cada repartidor activo del equipo (fijo): el estado que manda (estadoDeRamp), nunca el archivo ni su llave. */
const RAMP_VIVAS = new Set(["review", "approved", "rejected", "expired"]);
async function rampPanel(negocio: string): Promise<RampPanel> {
  const [b, reps, certs] = await Promise.all([
    db().query<{ on: boolean }>(`select flag_en_ciudad('alcohol.entrega', b.city_id) as on from businesses b where b.id = $1`, [negocio]).then((r) => r.rows[0]?.on === true),
    db().query<{ id: string; nombre: string }>(`select d.id::text, d.display_name as nombre from delivery_drivers d where d.business_id = $1 and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null order by d.id limit 200`, [negocio]).then((r) => r.rows),
    // alcohol_ramp_de (0443) también trae las retiradas (y corta en 200): aquí solo cuentan las vivas.
    rampDeNegocio(negocio, { negocio }).then((L) => L.filter((x) => RAMP_VIVAS.has(x.estado))),
  ]);
  return { on: b, repartidores: reps.map((d) => ({ driver: d.id, nombre: d.nombre, ...estadoDeRamp(certs.filter((x) => x.repartidor === d.id)) })) };
}
