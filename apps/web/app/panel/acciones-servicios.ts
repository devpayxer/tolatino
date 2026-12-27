"use server";
import { cadaSilla, cambiosDePrecio, firmaCambios, type PrecioSilla } from "@/lib/modelo-precios";
import { limpiarBell, limpiarFe, limpiarFiesta, limpiarInsc, limpiarNoche, limpiarSP, limpiarTrans, rubroSvc, type AttrsSP } from "@/lib/servicios";
import { recalcularFiltrosNoche } from "@/lib/noche";
import { recalcularFiltrosEdu } from "@/lib/edu";
import { recalcularFiltrosFiesta } from "@/lib/fiestas";
import { recalcularFiltrosTrans } from "@/lib/transporte";
import { invitarCobro } from "@/lib/sillas";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
/* Servicios y reglas de citas desde el panel (Lo que vendes › Servicios, Citas y Sillas y agenda). Cada acción: mismo
   sitio, miembro activo con acceso a «Lo que vendes» (parte cat), datos revisados en el servidor y una línea en la
   auditoría. Nada se borra (removed_at). Las citas ya pedidas guardan su copia del servicio: cambiar aquí no las toca. */
import type { PoolClient } from "pg";
import { TIENDA_CON_CITA } from "@/lib/citas-tienda";
import { avisoPanel } from "@/lib/derechos-retencion";
import { mismoOrigen } from "@/lib/cuenta";
import { ponerAcceso } from "@/lib/acceso-db";
import { tx } from "@/lib/db";
import { fotosDeCatalogoOk, fotosPorAviso } from "@/lib/fotos-catalogo";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { ListaFuera } from "@/lib/cierre-txt";
import type { Res } from "./acciones";
import { mirando } from "./mirando";
import { usd, centavosDe, leerDinero, LIM_NUM, numeroDe, parejas, pideConfirmar, type CambioPrecio } from "@/lib/dinero-comun";
import { rubroDe, tienePrecio, type Attrs } from "@/lib/oficios";
import { puedeGratis } from "@/lib/oficios-texto";
import { GRATIS_NO_COBRA, gratisCobra, peorCombinacion, sinCobros } from "@/lib/total-servicio";
import { opcionesDeBelleza, precioBelleza } from "@/lib/opciones-svc";
import { CONTROL_OK, PLAN_OFRECIDO } from "@/lib/visible-publico";
import { plazoCitaH } from "@/lib/plazos-cita";
import { faltaPermiso } from "@/lib/viaje-permiso";
import { revisarEscritos } from "@/lib/escrito-a-mano";
import { ESCOGER, escogerEspecialidad, faltaEscoger } from "@/lib/especialidad-servicio";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f-]{36}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const ent = (v: unknown, min: number, max: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

// Hogar y Autos tienen sus propias reglas de citas (citasOficioGuardar): las de Belleza (del negocio, de cada silla y el modelo) no se guardan encima.
const OTRAS_REGLAS = no("Las reglas de tus citas se cambian en Lo que vendes › Citas.", "Change your booking rules in What you sell › Bookings.");

/* Un «no» después de haber escrito: se lanza para que la transacción se deshaga entera (tx confirma lo que solo retorna). */
class SinGuardar extends Error { constructor(readonly res: Res) { super("sin guardar"); } }

type ConDentro = Res & { id?: string; dentro?: ListaFuera };
/* `mira`: el cambio puede dejar citas sin resolver (belleza-cierre.md): pasa por la puerta, que toma sus candados antes que el negocio y devuelve lo que quedó dentro.
   `antes`: lo que se mira con el acceso ya comprobado y fuera de la transacción (vivienda justa deja su registro aunque no se guarde nada). */
async function hacer(id: string, fn: (c: PoolClient, a: Acceso) => Promise<Res | null>, mira = false, antes?: (a: Acceso) => Promise<{ es: string; en: string } | null>): Promise<ConDentro> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "cat") : null;
  if (!a) return SIN_ACCESO;
  const alto = await antes?.(a);
  if (alto) return no(alto.es, alto.en);
  const todo = async (c: PoolClient) => {
    await c.query(`select 1 from businesses where id = $1 for no key update`, [a.negocio.id]); // el negocio antes que el servicio, como todos (los filtros de abajo lo escriben)
    const x = await fn(c, a);
    // Doctores y Profesionales: sus filtros salen de los servicios (sin cita, consulta gratis, por video…).
    if (!x || x.ok) { await recalcularFiltrosSP(c, a.negocio.id); await recalcularFiltrosFiesta(c, a.negocio.id); await recalcularFiltrosTrans(c, a.negocio.id); await recalcularFiltrosNoche(c, a.negocio.id); await recalcularFiltrosEdu(c, a.negocio.id); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, a.negocio.id); await (await import("@/lib/deporte")).recalcularFiltrosDeporte(c, a.negocio.id); await (await import("@/lib/fe")).recalcularFiltrosFe(c, a.negocio.id); }
    return x;
  };
  try {
    if (!mira) return (await tx(todo)) ?? { ok: true };
    const g = await mirando(a, todo);
    return g.r && !g.r.ok ? g.r : { ...(g.r ?? { ok: true as const }), ...g.res };
  } catch (e) { if (e instanceof SinGuardar) return e.res; throw e; }
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* Br-2 · El nombre de cada grupo de opciones y de cada opción, para la revisión de vivienda justa. */
const opcionesDe = (p: ServicioIn, g: "t" | "tEn", n: "n" | "nEn"): string[] => (Array.isArray(p?.opts) ? p.opts : []).slice(0, 3).flatMap((x) => [txt(x?.[g], 60), ...(Array.isArray(x?.o) ? x.o : []).slice(0, 5).map((o) => txt(o?.[n], 60))]);
/* ── Servicio: crear o guardar ── */
export type ServicioIn = {
  name: string; en: string; desc: string; descEn: string; sec: string; newSec: string; price: number; desde: boolean; dur: number; buf: number;
  foto: string | null; visible: boolean; extra: boolean; hacen: Record<string, number | null>; k?: string; a?: AttrsSP;
  /* 0536 · El dueño lo marcó «Gratis». Sin el campo, al editar se conserva. */
  gratis?: boolean;
  /* Belleza · Cómo trabajaba el negocio cuando se abrió el editor: si ya cambió, los precios que trae son de la otra forma y no se guardan. */
  model?: string; sub?: string; /* S-37 · Transporte: cuál de sus subcategorías es */ opts: { t: string; tEn: string; o: { n: string; nEn: string; p: number; m: number }[] }[];
};
export async function servicioGuardar(negocio: string, itemId: string, p: ServicioIn, confirmado?: CambioPrecio[] | null): Promise<ConDentro> {
  let nuevoId: string | undefined, aviso: { es: string; en: string } | undefined, escoger: string | undefined;
  const r = await hacer(negocio, async (c, a) => {
    const name = txt(p?.name, 50), en = txt(p?.en, 50), desc = txt(p?.desc, 120), descEn = txt(p?.descEn, 120), extra = !!p?.extra;
    if (name.length < 2) return no("Escribe el nombre del servicio.", "Type the service name.");
    // Doctores y Profesionales: la forma de cobrar decide si el precio puede ser $0 (gratis con tu seguro, consulta gratis…).
    const cat = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1`, [a.negocio.id])).rows[0]?.cat ?? "", rub = extra ? null : rubroSvc(cat);
    // Los servicios de Auto y Hogar tienen su propio motor y sus propias reglas (oficioGuardar): por este camino no se escriben.
    const modelo = cat === "NEG-BELL" ? (await c.query<{ m: string }>(`select svc_model as m from businesses where id = $1 for no key update`, [a.negocio.id])).rows[0]?.m : null;
    if (modelo && p?.model !== undefined && p.model !== modelo) return no("Cambió cómo trabaja tu negocio. Recarga para ver los precios de ahora.", "How your business works changed. Reload to see the current prices.");
    if (rubroDe(cat)) return no("Este servicio se edita en Servicios de tu taller o de tu oficio.", "Edit this service in your shop or trade Services.");
    // El precio, con el lector de la pantalla: lo mal escrito o de más se dice, nunca se recorta. Sin precio (null) = -1, como siempre.
    const lp = p?.price == null ? null : leerDinero(p.price, rub === "fe" ? LIM_NUM.servicioFe : LIM_NUM.servicio);
    if (lp && !lp.ok) return no(lp.msg.es, lp.msg.en);
    const cents = lp?.ok ? lp.v : -1, sillasP = new Map<string, number>();
    for (const [m, v] of Object.entries(p?.hacen ?? {})) if (v != null && v !== -1) { const l = leerDinero(v, LIM_NUM.servicio); if (!l.ok) return no(l.msg.es, l.msg.en); sillasP.set(m, l.v); }
    let k: string | null = null, attrs: AttrsSP | null = null, cents2 = cents;
    // CZ (0536) · «Gratis» es lo que el dueño marca, nunca un $0: solo en las formas que lo admiten y sin nada que cobre. Un precio mayor que $0 lo apaga.
    const era = itemId !== "new" && ID.test(itemId) ? (await c.query<{ g: boolean; cents: number; k: string | null; a: AttrsSP | null; o: { t: { es: string }; o: { n: { es: string }; p: number }[] }[] | null }>(`select is_free as g, price_cents as cents, svc_kind as k, svc_attrs as a, svc_opts as o from items where id = $2 and business_id = $1 and module = 'svc' for update`, [a.negocio.id, itemId])).rows[0] : undefined, antesG = era?.g === true;
    const kG = rub === "fe" ? (p?.k === "curso" ? "curso" : p?.k === "gratis" ? "clase" : "don") : rub ? String(p?.k ?? "") : "", puedeG = !extra && puedeGratis(rub ?? "gen", kG);
    if (p?.gratis === true && !puedeG) return no("Esa forma de cobrar no puede ser gratis.", "That way to charge can’t be free.");
    const gratis = (p?.gratis === undefined ? antesG : p.gratis === true) && puedeG && cents === 0;
    if (gratis && (p?.desde || gratisCobra(p?.a, p?.opts, Object.values(p?.hacen ?? {})))) return no(GRATIS_NO_COBRA.es, GRATIS_NO_COBRA.en);
    if (rub) {
      // Iglesias (4ia): el precio total es solo de las funerarias (el tipo sale de las subcategorías, como la herramienta) y llega a
      // $30,000, por encima del tope general; limpiarFe revisa el número sin redondearlo al tope.
      const fun = rub === "fe" ? (await (await import("@/lib/fe")).herramientaFe(a.negocio.id, c))?.kind === "fun" : false;
      // Un servicio gratis se revisa como los demás (salidas, asientos, semanas…) con un precio de paso de $1 que nunca se guarda: queda en $0. El depósito,
      // la matrícula y los pagos van en 0 (no ausentes): mesas y cursos exigen que vengan.
      const cV = gratis ? 100 : cents, aV = gratis ? { ...sinCobros(p?.a), dep: 0, plan_n: 0 } : p?.a;
      const familia = rub === "fe" ? await (await import("@/lib/fe")).familiaFe(c, a.negocio.id, itemId, p?.k, { es: name, en }) : null; // Ig-2: precio de caja y piezas, solo en su familia
      const v = rub === "fe" ? limpiarFe(p?.k, centavosDe(p?.price), p?.a, fun, familia) : rub === "fiesta" ? limpiarFiesta(p?.k, cV, aV) : rub === "trans" ? limpiarTrans(p?.k, cV, aV) : rub === "noche" ? limpiarNoche(p?.k, cV, aV) : rub === "edu" || rub === "ninos" || rub === "dep" ? limpiarInsc(p?.k, cV, aV, rub) : limpiarSP(rub, p?.k, rub === "pro" && p?.k === "pct" ? centavosDe(p?.price) : cV, aV);
      if (!v.ok) return no(v.es, v.en);
      k = v.k; attrs = v.a; cents2 = gratis ? 0 : v.cents;
      // Doctores · «Gratis con tu seguro»: con cuáles, de los que acepta hoy. Lo dice el consultorio; sin ninguno no se guarda como gratis.
      if (rub === "salud" && k === "free") {
        const mios = (await c.query<{ i: string[] }>(`select insurers as i from health_settings where business_id = $1 for share`, [a.negocio.id])).rows[0]?.i ?? [];
        attrs.seg = (attrs.seg ?? []).filter((s) => mios.includes(s));
        if (!attrs.seg.length) return no("Marca con qué seguros no cuesta. Si falta uno, agrégalo primero en «Seguros e idiomas».", "Pick which insurance it costs nothing with. If one is missing, add it first in “Insurance and languages”.");
      }
      // 6b · Noche especial: el evento tiene que ser de este negocio.
      if (rub === "noche" && k === "evento" && attrs.event_id && !(await c.query(`select 1 from events where id = $1::bigint and business_id = $2`, [attrs.event_id, a.negocio.id])).rowCount) return no("Ese evento no es de tu negocio.", "That event is not from your business.");
      // Noche: la entrada sigue al cover de «Esta noche» (no tiene precio propio).
      if (rub === "noche" && k === "cover") cents2 = (await c.query<{ c: number }>(`select coalesce((select cover_cents from noche_settings where business_id = $1), 0) as c`, [a.negocio.id])).rows[0]!.c;
    } else if (cents < 0 || (!extra && !gratis && cents === 0 && !Object.values(p?.hacen ?? {}).some((v) => (v ?? 0) > 0))) return no("Ponle precio.", "Set a price.");
    // Belleza (S-1) · La forma sale de lo que el dueño ve en el editor: extra, «Desde · varía» o precio fijo; una consulta sigue siendo consulta. Un extra propio
    // a $0 se queda sin forma, como hasta hoy (uno del catálogo no se muestra a $0: abajo).
    if (cat === "NEG-BELL" && (cents > 0 || gratis)) {
      const antes = ID.test(itemId) ? (await c.query<{ k: string | null }>(`select svc_kind as k from items where id = $2 and business_id = $1`, [a.negocio.id, itemId])).rows[0]?.k : null;
      const v = limpiarBell(extra ? "extra" : p?.desde ? "desde" : antes === "cons" ? "cons" : "fijo", gratis ? 100 : cents, {}); // lo gratis se revisa con un precio de paso, que nunca se guarda
      if (!v.ok) return no(v.es, v.en);
      k = v.k; attrs = v.a;
    }
    const dur = ent(p?.dur, 5, 480, 30), buf = extra ? 0 : [0, 5, 10, 15].includes(Number(p?.buf)) ? Number(p.buf) : 0;
    // Revisión E (dinero), CA-2a · Un servicio con subcategoría o plantilla (el alta lo crea sin precio) no queda a la venta sin precio por este camino
    // genérico tampoco: la misma regla que oficioGuardar, servicioVisible y CON_PRECIO_CATALOGO (lib/oficios.ts tienePrecio), esté o no encendida la categoría.
    // El precio se mira con la forma que se guarda (k y attrs nuevos si el motor los da), no con la de antes.
    if (itemId !== "new" && p?.visible !== false && ID.test(itemId)) {
      const x = (await c.query<{ k: string; dur: number | null; a: Attrs }>(
        `select coalesce(i.svc_kind, 'fijo') as k, i.duration_min as dur, i.svc_attrs as a from items i
          where i.id = $2 and i.business_id = $1 and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null) for update of i`, [a.negocio.id, itemId])).rows[0];
      if (x && !tienePrecio(cat, k ?? x.k, cents2, dur, k ? (attrs as Attrs) : x.a, gratis)) return no("Ponle tu precio para que salga en tu página.", "Set your price so it shows on your page.");
    }
    // S-1 · Belleza, lo del catálogo: tampoco a $0 por el precio propio de una persona o silla, aunque se guarde oculto («mostrar» no lo mira).
    const delCat = (cat === "NEG-BELL" || cat === "NEG-TIENDA") && ID.test(itemId) && !!(await c.query(`select 1 from items where id = $2 and business_id = $1 and (subcategory_id is not null or template_id is not null)`, [a.negocio.id, itemId])).rowCount;
    if (delCat && Object.values(p?.hacen ?? {}).some((v) => v != null && v !== -1 && !(Number(v) > 0))) return no("Cada persona que lo hace lleva su precio.", "Each person who does it needs a price.");
    const foto = typeof p?.foto === "string" && /^(https?:\/\/|\/)[^\s"']{1,500}$/.test(p.foto) ? p.foto : null;
    // F3 · Una foto nueva: de media, visible, no privada (lib/fotos-catalogo.ts; el mismo criterio que los demás destinos públicos).
    const der = await fotosPorAviso(c, { negocio: a.negocio.id, userId: a.yo.id, itemId: itemId === "new" ? null : itemId, fotos: foto ? [foto] : [] });
    if (der) return no(der.es, der.en);
    if (!(await fotosDeCatalogoOk(c, { negocio: a.negocio.id, userId: a.yo.id, itemId: itemId === "new" ? null : itemId, fotos: foto ? [foto] : [] }))) return no("Vuelve a subir la foto.", "Upload the photo again.");
    // Opciones (lib/opciones-svc.ts, lo común con Auto y Hogar): hasta 3 grupos de 2 a 5; cada una cambia el precio (−$200 a +$500) y el tiempo (−120 a +240 min).
    // Fuera del tope se dice siempre, también en un grupo que después no se guarda por tener una sola opción.
    if (!extra && (Array.isArray(p?.opts) ? p.opts : []).some((g) => (Array.isArray(g?.o) ? g.o : []).some((o) => !Number.isFinite(precioBelleza(o?.p))))) return no("Una opción cambia el precio de −$200 a +$500.", "An option changes the price from −$200 to +$500.");
    const opts = extra ? [] : opcionesDeBelleza(p?.opts);
    // PR-2b H2 · Profesionales: solo un precio fijo cambia con la opción; en las demás formas el total llega por escrito y la opción solo cambia el tiempo.
    if (rub === "pro" && k !== "fijo" && opts.some((g) => g.o.some((o) => o.p !== 0))) return no("Solo un servicio de precio fijo lleva opciones que cambian el precio.", "Only a flat-price service can have options that change the price.");
    // S-1 · Lo del catálogo tampoco queda en $0 con las opciones que restan, y ningún servicio baja de $0 (la reserva lo rechaza igual: lib/citas.ts calcular).
    const menor = opts.reduce((n, g) => n + Math.min(...g.o.map((o) => o.p)), 0), suyos = Object.values(p?.hacen ?? {}).map((v) => centavosDe(v)).filter((v) => v >= 0);
    const precios = delCat ? [cents2, ...suyos].filter((v) => v > 0) : cents2 > 0 || !suyos.length ? [cents2, ...suyos] : suyos;
    if (precios.length && Math.min(...precios) + menor < (delCat ? 1 : 0)) return no("Con esas opciones el precio queda en $0. Baja menos el precio.", "With those options the price drops to $0. Lower it by less.");
    // La peor combinación (el precio más barato, también el de cada silla, con la opción más barata de cada grupo) nunca queda en $0 o menos.
    if (!extra && k !== "pct") {
      const sillas = Object.values(p?.hacen ?? {}).filter((v) => v !== -1).map((v) => (v == null ? cents2 : centavosDe(v)));
      const mal = peorCombinacion(sillas.length ? sillas : [cents2], opts);
      if (mal) return no(mal.es, mal.en);
    }
    // Un precio ya guardado (el del servicio, el de una silla o lo que va aparte) que cambia diez veces o más se confirma. El porcentaje no es dinero, y «Gratis» lo dijo el dueño con su interruptor.
    if (era) {
      const de = new Map((await c.query<{ m: string; p: number | null }>(`select member_id::text as m, price_cents as p from staff_services where item_id = $1`, [itemId])).rows.map((x) => [x.m, x.p]));
      const aP = (q: "dep" | "gov" | "child", es: string, en: string) => { const x = (attrs as Record<string, unknown> | null)?.[q], y = (era.a as Record<string, unknown> | null)?.[q]; return typeof x === "number" ? [{ campo: q, nombre: { es, en }, antes: typeof y === "number" ? y : null, ahora: x }] : []; };
      const pide = pideConfirmar([...(k === "pct" || era.k === "pct" || (gratis && cents2 === 0) ? [] : [{ campo: "precio", antes: era.cents, ahora: cents2 }]), ...[...sillasP].map(([m, v]) => ({ campo: `silla:${m}`, antes: de.get(m), ahora: v })),
        ...aP("dep", "Depósito", "Deposit"), ...aP("gov", "Tarifa del gobierno", "Government fee"), ...aP("child", "Precio de niño", "Child price"),
        ...opts.flatMap((g, i) => { const v = parejas(g.o, (era.o ?? []).find((z) => z.t.es === g.t.es)?.o ?? era.o?.[i]?.o ?? [], (o) => o.n.es); return g.o.map((o, j) => ({ campo: `opcion:${i}:${j}`, nombre: { es: o.n.es, en: o.n.en || o.n.es }, antes: v[j]?.p, ahora: o.p })); })], confirmado);
      if (pide) return pide;
    }
    // La categoría: una que ya existe, una nueva o «Extras».
    let sec: string | null = ID.test(String(p?.sec ?? "")) ? String(p.sec) : null;
    if (sec && !(await c.query(`select 1 from item_sections where id = $1 and business_id = $2 and module = 'svc' and removed_at is null`, [sec, a.negocio.id])).rowCount) sec = null;
    const nueva = txt(p?.newSec, 30);
    if (!sec && nueva) sec = (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', $2::jsonb, (select coalesce(max(sort), -1) + 1 from item_sections where business_id = $1 and module = 'svc')) returning id::text`,
      [a.negocio.id, JSON.stringify({ es: nueva, en: nueva })])).rows[0]!.id;
    if (!sec) return no("Elige la categoría.", "Pick the category.");
    const vals = [a.negocio.id, sec, JSON.stringify({ es: name, en }), JSON.stringify({ es: desc, en: descEn }), cents2, dur, buf, !!p?.desde && !extra, JSON.stringify(opts), extra, foto ? [foto] : [], p?.visible !== false, k, JSON.stringify(attrs ?? {}), gratis];
    let id = itemId;
    if (itemId === "new") {
      // S-56 · Un servicio nuevo de Transporte nace con su tipo: ponérselo después sería un cambio de tipo.
      const nace = rub === "trans" && typeof p?.sub === "string" && p.sub ? p.sub : null;
      if (nace && !(await c.query(`select 1 from businesses b join subcategorias_vivas s on s.id = $2 and s.category_id = 'NEG-TRANS' where b.id = $1 and $2 = any (b.subcategory_ids)`, [a.negocio.id, nace])).rowCount) return no("Elige uno de los servicios de tu negocio.", "Pick one of your business services.");
      id = (await c.query<{ id: string }>(
        `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, buffer_min, price_from, svc_opts, is_extra, photos, sell, svc_kind, svc_attrs, is_free, subcategory_id, sort)
         values ($1, 'svc', $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14::jsonb, $15, $16, (select coalesce(max(sort), -1) + 1 from items where business_id = $1 and module = 'svc')) returning id::text`, [...vals, nace])).rows[0]!.id;
      nuevoId = id;
    } else {
      if (!ID.test(itemId)) return no("Ese servicio no existe.", "That service does not exist.");
      const u = await c.query(`update items set section_id = $2, name = $3::jsonb, descr = $4::jsonb, price_cents = $5, duration_min = $6, buffer_min = $7, price_from = $8, svc_opts = $9::jsonb, is_extra = $10, photos = $11, sell = $12,
                               svc_kind = coalesce($13, svc_kind), svc_attrs = case when $13::text is null then svc_attrs else $14::jsonb end, is_free = $15, updated_at = now()
                               where id = $16 and business_id = $1 and module = 'svc' and removed_at is null and coalesce(svc_kind, '') not in ('renta', 'venta', 'auto')`, [...vals, itemId]); // una propiedad (4ib) se edita en Propiedades
      if (!u.rowCount) throw new SinGuardar(no("Ese servicio ya no está.", "That service is gone."));
    }
    // S-37 · Transporte: qué es (una de las suyas; puesta una vez no cambia, 0534) y, si se muestra, con el permiso que pide su ruta.
    if (rub === "trans") {
      if (typeof p?.sub === "string" && p.sub) {
        const u = await c.query(`update items i set subcategory_id = $3 from businesses b where i.id = $2 and i.business_id = $1 and b.id = $1 and i.subcategory_id is null and $3 = any (b.subcategory_ids)
                                    and exists (select 1 from subcategorias_vivas s where s.id = $3 and s.category_id = 'NEG-TRANS')`, [a.negocio.id, id, p.sub]);
        if (!u.rowCount && !(await c.query(`select 1 from items where id = $2 and business_id = $1 and subcategory_id = $3`, [a.negocio.id, id, p.sub])).rowCount) throw new SinGuardar(no("Elige uno de los servicios de tu negocio.", "Pick one of your business services."));
      }
      const f = p?.visible !== false ? await faltaPermiso(c, id) : null;
      if (f?.p === "no") throw new SinGuardar(no(f.msg.es, f.msg.en));
    }
    // Noche: el depósito de la mesa o del VIP (lo que se retiene al pedirla en 4nc). Lo demás, sin depósito.
    if (rub === "noche" || rub === "edu" || rub === "ninos" || rub === "dep") await c.query(`update items set deposit_cents = $3 where id = $2 and business_id = $1`, [a.negocio.id, id, attrs?.dep ?? 0]);
    // Iglesias (4ia): nunca un depósito (§3); el donativo es sugerido y se da en persona.
    if (rub === "fe") await c.query(`update items set deposit_cents = 0 where id = $2 and business_id = $1 and deposit_cents <> 0`, [a.negocio.id, id]);
    // La lista de precios lleva la fecha del último cambio de PRECIO (o de uno nuevo), no la de una foto o un nombre.
    const fe0 = (era?.a as { fe?: string } | null | undefined)?.fe;
    if (rub === "fe" && (attrs?.fe === "tot" || attrs?.fe === "pieza") && cents2 > 0 && (era?.cents !== cents2 || (fe0 !== "tot" && fe0 !== "pieza"))) await (await import("@/lib/fe")).tocarLista(c, a.negocio.id);
    // Quién lo hace (y su precio, con sillas rentadas). Solo gente activa de este negocio.
    const gente = (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and status = 'active'`, [a.negocio.id])).rows.map((x) => x.id);
    const hacen = Object.entries(p?.hacen ?? {}).filter(([k, v]) => UUID.test(k) && gente.includes(k) && v !== undefined);
    const suyos2 = hacen.filter(([, v]) => v !== -1), sillas2 = cadaSilla(modelo);
    await c.query(`delete from staff_services where item_id = $1 and not (member_id = any($2::uuid[]))`, [id, suyos2.map(([k]) => k)]); // tabla de relación (no historial): quien ya no lo hace, sale
    // El precio de cada silla solo se escribe con sillas rentadas; con empleados se queda guardado tal cual (por si vuelve). «Gratis» lo quita.
    for (const [k, v] of suyos2) await c.query(`insert into staff_services (member_id, item_id, price_cents) values ($1, $2, $3) on conflict (member_id, item_id) do update set price_cents = case when $4::boolean then excluded.price_cents else staff_services.price_cents end`,
      [k, id, !sillas2 || v == null ? null : sillasP.get(k) ?? 0, gratis || (sillas2 && v != null)]);
    aviso = (await revisarEscritos(c, a.negocio.id, [id])).aviso; // 1146 · lo escrito a mano, contra el catálogo
    if (p?.visible !== false && (await faltaEscoger(c, a.negocio.id, id))) { escoger = id; aviso ??= ESCOGER; } // S-91 · la base lo guardó sin salir (1263)
    await auditar(c, a, itemId === "new" ? "servicio.crear" : "servicio.editar", null, { servicio: name, precio: usd(cents2), ...(gratis ? { gratis: true } : {}), dura: `${dur} min` });
    return null;
  }, true, async (a) => (await import("@/lib/vivienda-textos")).frenoVivienda(a.negocio.id, { es: [txt(p?.name, 50), txt(p?.desc, 120), txt(p?.newSec, 40), ...opcionesDe(p, "t", "n")], en: [txt(p?.en, 50), txt(p?.descEn, 120), ...opcionesDe(p, "tEn", "nEn")], donde: txt(p?.name, 50) || "Servicio", actor: a.yo.id })); // Br-2 · Bienes Raíces: vivienda justa
  return { ...r, id: nuevoId, ...(r.ok && aviso ? { aviso } : {}), ...(r.ok && escoger ? { escoger } : {}) };
}
export async function servicioVisible(negocio: string, itemId: string, visible: boolean): Promise<ConDentro> {
  return hacer(negocio, async (c, a) => {
    if (!ID.test(String(itemId))) return no("Ese servicio no existe.", "That service does not exist.");
    // E-1 (cambio 2), CA-2a · Un servicio ligado a una subcategoría (o plantilla) del catálogo y sin precio (lib/oficios.ts tienePrecio) no se
    // muestra: primero el precio. La misma regla que CON_PRECIO_CATALOGO (lib/visible-publico.ts).
    if (visible) {
      const der = (await c.query(`select 1 from items where id = $2::bigint and business_id = $1`, [a.negocio.id, itemId])).rowCount ? await avisoPanel(c, "item", itemId) : null;
      if (der) return no(der.es, der.en);
      // H-1b (P3) · Un plan que no es de una vez al mes no sale en la página: no se enciende como si saliera.
      if ((await c.query(`select 1 from items i where i.id = $2 and i.business_id = $1 and i.svc_kind = 'plan' and not coalesce(${PLAN_OFRECIDO("i")}, false)`, [a.negocio.id, itemId])).rowCount)
        return no("Ese plan no es de una vez al mes: todavía no se ofrece en la app.", "That plan is not once a month: it is not offered in the app yet.");
      const x = (await c.query<{ cat: string; k: string; cents: number; dur: number | null; a: Attrs; gratis: boolean }>(
        `select b.category_id as cat, coalesce(i.svc_kind, 'fijo') as k, i.price_cents as cents, i.duration_min as dur, i.svc_attrs as a, i.is_free as gratis from items i join businesses b on b.id = i.business_id
          where i.id = $2 and i.business_id = $1 and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null) for update of i`, [a.negocio.id, itemId])).rows[0];
      if (x && !tienePrecio(x.cat, x.k, x.cents, x.dur, x.a, x.gratis)) return no("Ponle tu precio para que salga en tu página.", "Set your price so it shows on your page.");
      // S-37 · Transporte: no se muestra sin el permiso que pide su ruta.
      const viaje = (await c.query(`select 1 from items i join businesses b on b.id = i.business_id where i.id = $2 and i.business_id = $1 and b.category_id = 'NEG-TRANS' and i.module = 'svc' and not i.is_extra`, [a.negocio.id, itemId])).rowCount;
      const f = viaje ? await faltaPermiso(c, itemId) : null;
      if (f?.p === "no") return no(f.msg.es, f.msg.en);
      // TR-2 · Ni sin lo que su motor pide (las horas de salida, los asientos): un sugerido nace sin su hora.
      const t = viaje ? (await c.query<{ k: string; cents: number; a: Attrs }>(`select coalesce(svc_kind, 'priv') as k, price_cents as cents, svc_attrs as a from items where id = $2 and business_id = $1`, [a.negocio.id, itemId])).rows[0] : null;
      const v = t ? limpiarTrans(t.k, t.cents || 100, t.a) : null;
      if (v && !v.ok) return no(v.es, v.en);
      // PR-2a F · Profesionales: el alta guarda servicios sin subcategoría; los que su forma no deja a $0 (la regla del motor al guardarlos) tampoco salen sin precio.
      const y = x ? undefined : (await c.query<{ k: string; cents: number; a: Attrs }>(`select coalesce(i.svc_kind, 'fijo') as k, i.price_cents as cents, i.svc_attrs as a from items i join businesses b on b.id = i.business_id
        where i.id = $2 and i.business_id = $1 and i.module = 'svc' and b.category_id = 'NEG-PRO' and i.price_cents <= 0 and not i.is_extra`, [a.negocio.id, itemId])).rows[0];
      if (y && !limpiarSP("pro", y.k, y.cents, y.a).ok) return no("Ponle tu precio para que salga en tu página.", "Set your price so it shows on your page.");
      // Ig-2 · Un precio de caja sin ser ya tienda, o una pieza sin ser ya funeraria: se dice claro (la base tampoco lo deja: items_fe_forma).
      if ((await c.query(`select 1 from items i where i.id = $2 and i.business_id = $1 and i.svc_attrs->>'fe' in ('pcaja', 'pieza') and not fe_item_cabe(i.business_id, i.svc_attrs->>'fe', i.subcategory_id, i.template_id)`, [a.negocio.id, itemId])).rowCount)
        return no("Ese precio es de una tienda religiosa o de una funeraria, y tu negocio ya no lo es. Ábrelo y ponlo «Gratis» o con «Donativo sugerido».", "That price is for a religious goods store or a funeral home, and your business no longer is one. Open it and set it as “Free” or “Suggested donation”.");
    }
    await c.query(`update items set sell = $3, svc_attrs = svc_attrs - 'alta', updated_at = now() where id = $2 and business_id = $1 and module = 'svc' and coalesce(svc_kind, '') not in ('renta', 'venta', 'auto')`, [a.negocio.id, itemId, !!visible]);
    if (visible && (await faltaEscoger(c, a.negocio.id, itemId))) return { ok: true, aviso: ESCOGER, escoger: itemId }; // S-91 · la base no lo publica sin su especialidad (1263)
    await auditar(c, a, visible ? "servicio.mostrar" : "servicio.ocultar", null, { servicio: itemId });
    return null;
  }, true);
}
/* Seguridad · S-91 · De qué especialidad es (una de las suyas). `publicar`: venía de guardarlo o de «mostrar»; se muestra por el mismo camino de siempre, con sus reglas. */
export async function servicioEspecialidad(negocio: string, itemId: string, sub: string, publicar = false): Promise<Res> {
  const r = await hacer(negocio, async (c, a) => {
    const mal = await escogerEspecialidad(c, a.negocio.id, String(itemId), String(sub));
    if (mal) return no(mal.es, mal.en);
    await auditar(c, a, "servicio.especialidad", null, { servicio: itemId, especialidad: sub });
    return null;
  });
  if (!r.ok || publicar !== true) return r;
  const v = await servicioVisible(negocio, itemId, true);
  return v.ok ? v : { ok: true, aviso: v.mensaje }; // la especialidad quedó; lo que falta (su precio…) se dice
}
export async function servicioQuitar(negocio: string, itemId: string): Promise<ConDentro> {
  return hacer(negocio, async (c, a) => {
    if (!ID.test(String(itemId))) return no("Ese servicio no existe.", "That service does not exist.");
    const r = await c.query<{ n: string }>(`update items set removed_at = now(), updated_at = now() where id = $2 and business_id = $1 and module = 'svc' and removed_at is null and coalesce(svc_kind, '') not in ('renta', 'venta', 'auto') returning name->>'es' as n`, [a.negocio.id, itemId]);
    if (r.rows[0]) await auditar(c, a, "servicio.quitar", { servicio: r.rows[0].n }, null);
    return null;
  }, true);
}
export async function servicioMover(negocio: string, itemId: string, dir: number): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const L = (await c.query<{ id: string; sec: string | null; extra: boolean }>(`select id::text, section_id::text as sec, is_extra as extra from items where business_id = $1 and module = 'svc' and removed_at is null order by sort, items.id`, [a.negocio.id])).rows;
    const i = L.findIndex((x) => x.id === String(itemId));
    if (i < 0) return no("Ese servicio no existe.", "That service does not exist.");
    let j = i + (dir < 0 ? -1 : 1);
    while (j >= 0 && j < L.length && L[j]!.sec !== L[i]!.sec) j += dir < 0 ? -1 : 1;
    if (j < 0 || j >= L.length) return null;
    const a2 = L.slice(); [a2[i], a2[j]] = [a2[j]!, a2[i]!];
    for (let k = 0; k < a2.length; k++) await c.query(`update items set sort = $2 where id = $1`, [a2[k]!.id, k]);
    return null;
  });
}

/* ── Cómo trabaja el negocio ── */
// Los mismos servicios y la misma gente (activa) que enseña el panel (lib/servicios.ts serviciosPanel).
const PRECIOS_SILLA = `from staff_services s join items i on i.id = s.item_id join business_members m on m.id = s.member_id and m.business_id = i.business_id and m.status = 'active' where i.business_id = $1 and i.module = 'svc' and i.removed_at is null`;
async function conDepositoVivo(c: PoolClient, negocio: string): Promise<boolean> {
  await ponerAcceso(c, { negocio });
  return (await c.query<{ si: boolean }>(`select exists (select 1 from operations o join payments p on p.operation_id = o.id where o.business_id = $1 and o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed')
     and (p.status = 'held' or (p.status in ('captured', 'partially_refunded') and cobro_queda(p.id) > 0))) as si`, [negocio])).rows[0]!.si;
}
/* `visto`: los cambios de precio que el panel enseñó (firmaCambios). Si al pasar de un modelo a otro cambia algún precio y no es lo que se vio, no se cambia nada. Lo ya reservado conserva el
   precio que el cliente aceptó (operations.total_cents). */
export async function modeloGuardar(negocio: string, model: string, renta: number | null, comision: number | null, confirmado?: CambioPrecio[] | null, visto?: string): Promise<ConDentro> {
  return hacer(negocio, async (c, a) => {
    if (rubroDe(a.negocio.category_id) && model !== "emp") return OTRAS_REGLAS; // volver a «Empleados» sí: la salida de quien llegó de otra categoría con sillas
    if (!["emp", "comm", "chair"].includes(model)) return no("Elige cómo trabajas.", "Pick how you work.");
    const lr = model === "chair" && renta != null ? leerDinero(renta, { max: 5000 }) : null;
    if (lr && !lr.ok) return no(lr.msg.es, lr.msg.en);
    if (lr) { const pide = pideConfirmar([{ campo: "renta", antes: (await c.query<{ r: number | null }>(`select svc_rent_cents as r from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.r, ahora: lr.v }], confirmado); if (pide) return pide; }
    const antes = (await c.query<{ m: string }>(`select svc_model as m from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.m;
    const cambian = cambiosDePrecio(a.negocio.category_id === "NEG-BELL" ? (await c.query<PrecioSilla>(`select s.item_id::text as item, s.member_id::text as member, s.price_cents as cents, i.price_cents as base ${PRECIOS_SILLA}`, [a.negocio.id])).rows : [], antes, model);
    // Con un depósito de por medio en una cita viva no se cambia entre silla y empleados: ese dinero está en la cuenta de una silla o en la del negocio.
    if (cadaSilla(antes) !== cadaSilla(model) && (await conDepositoVivo(c, a.negocio.id))) return no("Tienes citas con depósito por delante. Atiéndelas o cancélalas antes de cambiar entre silla rentada y empleados.", "You have upcoming bookings with a deposit. Serve or cancel them before you switch between chair rental and employees.");
    if (cambian.length && firmaCambios(cambian) !== String(visto ?? "")) return no("Con este cambio cambian precios. Revisa la lista y vuelve a guardar.", "This change also changes prices. Check the list and save again.");
    await c.query(`update businesses set svc_model = $2, svc_rent_cents = $3, svc_comm_pct = $4, updated_at = now(),
                    category_attrs = case when category_attrs #> '{onb,own,team}' is null then category_attrs else jsonb_set(category_attrs, '{onb,own,team}', to_jsonb($2::text)) end where id = $1`, // lo que elige aquí reemplaza lo que dijo en el alta
      [a.negocio.id, model, lr ? lr.v : null, model === "comm" && comision != null ? ent(comision, 0, 100, 60) : null]);
    // Con sillas rentadas cada uno tiene su número de silla.
    if (model === "chair") await c.query(`update business_members m set chair_seat = x.n from (select id, row_number() over (order by (kind = 'owner') desc, sort, id) as n from business_members where business_id = $1 and status = 'active') x
                                          where m.id = x.id and m.chair_seat is null`, [a.negocio.id]);
    const L: Record<string, string> = { emp: "Empleados", comm: "A comisión", chair: "Rentan silla" };
    await auditar(c, a, "servicios.modelo", { modelo: L[antes ?? "emp"] }, { modelo: L[model], ...(cambian.length ? { precios_que_cambian: cambian.length } : {}) });
    return null;
  }, true);
}

/* ── Reglas de citas del negocio ── */
// 9n-7 · Horario por módulo: la última cita termina N min antes de cerrar (0 = al cerrar, como antes).
const CORTES_CITA = [0, 15, 30, 60];
export async function citasGuardar(negocio: string, p: { auto: boolean; resp: number; dep: number; cxh: number; pick: boolean; corte?: number; exp?: number }): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    if (rubroDe(a.negocio.category_id)) return OTRAS_REGLAS;
    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, cxh = [2, 4, 24, 72].includes(Number(p?.cxh)) ? Number(p.cxh) : 2;
    const dep = [0, 500, 1000, 2000, 5000].includes(Number(p?.dep)) ? Number(p.dep) : 0;
    const corte = CORTES_CITA.includes(Number(p?.corte)) ? Number(p.corte) : 0, exp = plazoCitaH(p?.exp);
    await c.query(`insert into booking_policies (business_id, auto_approve, response_min, deposit_cents, cancel_free_h, staff_pick, updated_by, updated_at, close_cut_min, expires_h) values ($1, $2, $3, $4, $5, $6, $7, now(), $8, coalesce($9::int, 2))
                   on conflict (business_id) do update set auto_approve = $2, response_min = $3, deposit_cents = $4, cancel_free_h = $5, staff_pick = $6, updated_by = $7, updated_at = now(), close_cut_min = $8, expires_h = coalesce($9::int, booking_policies.expires_h)`,
      [a.negocio.id, !!p?.auto, resp, dep, cxh, p?.pick !== false, a.yo.id, corte, exp]);
    await auditar(c, a, "citas.reglas", null, { al_instante: p?.auto ? "sí" : "no", contesta_en: `${resp} min`, deposito: `${usd(dep)}`, cancelar_gratis: `${cxh} h`, ultima_cita: corte ? `${corte} min antes de cerrar` : "al cerrar", ...(exp ? { plazo_para_contestar: `${exp} h` } : {}) });
    return null;
  });
}
export async function citasModulo(negocio: string, on: boolean): Promise<ConDentro> {
  return hacer(negocio, async (c, a) => {
    // TIE-1b · Una tienda enciende a la vez Servicios y Citas: sin servicios no hay nada que reservar.
    //          Solo la que atiende con hora: su subcategoría se reserva y la lista está encendida (o ya tiene servicios).
    const r = await c.query(`update businesses set modules_on = case when $2 then array(select distinct unnest(modules_on || case when category_id = 'NEG-TIENDA' then array['svc', 'citas'] else array['citas'] end)) else array_remove(modules_on, 'citas') end, updated_at = now()
      where id = $1 and (not $2 or category_id <> 'NEG-TIENDA' or ${TIENDA_CON_CITA("businesses")})`, [a.negocio.id, !!on]);
    if (!r.rowCount) return no("Tu tipo de tienda todavía no recibe citas en To'Latino.", "Your type of store cannot take appointments on To'Latino yet.");
    await auditar(c, a, on ? "citas.encender" : "citas.apagar", null, null);
    return null;
  }, true);
}
/* TIE-1b · Un servicio que la tienda ya tiene en sus productos («Ruedo de pantalón», «Baño») pasa a reservarse con cita: la misma fila, con su nombre, su precio y su foto,
   deja de salir en Productos y sale en Servicios. Solo lo que es un servicio, nunca una mercancía ni algo de 21+. Entra con 30 min; el dueño los ajusta enseguida. */
export async function servicioConCita(negocio: string, itemId: string): Promise<Res & { id?: string }> {
  return hacer(negocio, async (c, a) => {
    if (!ID.test(String(itemId))) return no("Ese servicio no existe.", "That service does not exist.");
    const b = (await c.query<{ cat: string; mods: string[] }>(`select category_id as cat, modules_on as mods from businesses where id = $1`, [a.negocio.id])).rows[0];
    if (b?.cat !== "NEG-TIENDA" || !b.mods.includes("svc")) return no("Enciende primero los servicios con cita.", "Turn on services by appointment first.");
    const it = (await c.query<{ name: { es: string } }>(`select name from items i where id = $2::bigint and business_id = $1 and module = 'shop' and shop_kind = 'serv' and age_min = 0 and restricted is null and alcohol_class is null and removed_at is null and ${CONTROL_OK("i")} for update`, [a.negocio.id, itemId])).rows[0];
    if (!it) return no("Ese servicio ya no está en tus productos.", "That service is no longer in your products.");
    // Una oferta viva se quedaría con un precio que la cita no cobra: primero se quita.
    if ((await c.query(`select 1 from business_posts where business_id = $1 and item_id = $2::bigint and kind = 'oferta' and status = 'live' and (ends_at is null or ends_at > now()) limit 1`, [a.negocio.id, itemId])).rowCount)
      return no("Tiene una oferta en tus novedades. Quítala primero: en la cita se cobra su precio normal.", "It has an offer in your updates. Remove it first: the appointment charges its regular price.");
    const sec = (await c.query<{ id: string }>(`select id::text from item_sections where business_id = $1 and module = 'svc' and removed_at is null and lower(name->>'es') <> 'extras' order by sort, item_sections.id limit 1`, [a.negocio.id])).rows[0]?.id
      ?? (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', '{"es":"Servicios","en":"Services"}'::jsonb, 0) returning id::text`, [a.negocio.id])).rows[0]!.id;
    await c.query(`update items set module = 'svc', shop_kind = null, section_id = $3::bigint, group_ids = '{}', duration_min = coalesce(duration_min, 30), stock_mode = 'none', sell = price_cents > 0, featured = false, updated_at = now() where id = $2::bigint and business_id = $1`, [a.negocio.id, itemId, sec]);
    await auditar(c, a, "servicio.con_cita", { modulo: "shop", nombre: it.name.es }, { modulo: "svc" });
    return null;
  });
}
/* Una silla: confirma al instante, cuánto tarda en contestar, depósito y si recibe citas («Sillas y agenda»). */
export async function sillaGuardar(negocio: string, miembro: string, p: { auto: boolean; resp: number; dep: number; recibe: boolean }): Promise<ConDentro> {
  return hacer(negocio, async (c, a) => {
    if (rubroDe(a.negocio.category_id)) return OTRAS_REGLAS;
    if (!UUID.test(String(miembro))) return no("Esa silla no existe.", "That chair does not exist.");
    if (!cadaSilla((await c.query<{ m: string }>(`select svc_model as m from businesses where id = $1 for share`, [a.negocio.id])).rows[0]?.m)) return no("Con empleados o a comisión mandan las reglas del negocio, en Citas.", "With employees or on commission, the business’s rules apply, in Bookings.");
    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, dep = [0, 500, 1000, 1500, 2000].includes(Number(p?.dep)) ? Number(p.dep) : 0;
    const r = await c.query<{ n: string }>(`update business_members set chair_auto = $3, chair_response_min = $4, chair_deposit_cents = $5, takes_bookings = $6 and leaving is null, updated_at = now()
                                           where id = $2 and business_id = $1 and status = 'active' returning display_name as n`, [a.negocio.id, miembro, !!p?.auto, resp, dep, p?.recibe !== false]);
    if (!r.rowCount) return no("Esa silla ya no está.", "That chair is gone.");
    await auditar(c, a, "citas.silla", null, { silla: r.rows[0]!.n, al_instante: p?.auto ? "sí" : "no", deposito: `${usd(dep)}` });
    return null;
  }, true);
}

/* Pedirle a una silla rentada que conecte su cuenta de cobro (3d): le llega el aviso con el enlace. */
export async function sillaInvitarCobro(negocio: string, miembro: string): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const r = await invitarCobro(a.negocio.id, String(miembro ?? ""));
    if (!r.ok) return no(r.msg.es, r.msg.en);
    await auditar(c, a, "citas.silla.cobro", null, { silla: r.nombre ?? "", pedido: "Conectar su cuenta de cobro" });
    return null;
  });
}
