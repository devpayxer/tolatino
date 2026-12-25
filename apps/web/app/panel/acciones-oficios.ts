"use server";
/* Servicios de Auto y Hogar y Tu herramienta desde el panel (Lo que vendes). Mismo sitio, miembro activo con acceso a
   «Lo que vendes» (parte cat), datos limpios en el servidor (lib/oficios.ts limpiarOficio), una línea en la auditoría y
   los filtros de la categoría recalculados (nunca se editan a mano). Nada se borra. Mostrar, quitar y ordenar un servicio
   usan las acciones de Servicios (acciones-servicios.ts), que valen para cualquier negocio con servicios. */
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { fotosDeCatalogoOk, fotosPorAviso } from "@/lib/fotos-catalogo";
import { espAplicar, especialidadesVivas, herramientaAplicar, limpiarOficio, recalcularFiltros, rubroDe, tienePrecio, wPorPerfil, type Attrs, type HerramientaIn, preciosOficio } from "@/lib/oficios";
import { perfilesDe, perfilesEncendidosDe, sinAbogado } from "@/lib/catalogo-sub";
import { ETIQUETAS_EDITABLES } from "@/lib/esp-etiquetas-comun";
import { puedeGratis } from "@/lib/oficios-texto";
import { CON_DEPOSITO, GRATIS_NO_COBRA, gratisCobra, peorCombinacion, sinCobros } from "@/lib/total-servicio";
import type { OpcionSvc } from "@/lib/servicios";
import { PRES_NO_CAMBIA, SIN_OPCIONES, cambiosDeOpciones, llevaOpciones, opcionesDeOficio, presCobra } from "@/lib/opciones-svc";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { ListaFuera } from "@/lib/cierre-txt";
import type { Res } from "./acciones";
import { mirando } from "./mirando";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const ID = /^\d{1,18}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
import { usd, leerCentavos, pideConfirmar, type CambioPrecio } from "@/lib/dinero-comun";
import { depositoCita } from "@/lib/monto";
import { PLANTILLA_MENSUAL } from "@/lib/visible-publico";
import { plazoCitaH } from "@/lib/plazos-cita";
import { revisarEscritos } from "@/lib/escrito-a-mano";
import { ESCOGER, faltaEscoger } from "@/lib/especialidad-servicio";

type ConDentro = Res & { id?: string; dentro?: ListaFuera };
/* `mira`: el cambio puede dejar citas sin resolver (ocultar un servicio): pasa por la puerta (mirando.ts). */
async function hacer(id: string, fn: (c: PoolClient, a: Acceso, cat: string) => Promise<Res | null>, mira = false): Promise<ConDentro> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "cat") : null;
  if (!a) return SIN_ACCESO;
  const todo = async (c: PoolClient): Promise<Res> => {
    const cat = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1`, [a.negocio.id])).rows[0]?.cat ?? "";
    if (!rubroDe(cat)) return no("Esto es para talleres y servicios del hogar.", "This is for auto shops and home services.");
    const r = await fn(c, a, cat);
    if (!r || r.ok) await recalcularFiltros(c, a.negocio.id);
    return r ?? { ok: true };
  };
  if (!mira) return tx(todo);
  const g = await mirando(a, todo);
  return g.r.ok ? { ...g.r, ...g.res } : g.r;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* Las opciones en una línea, para la auditoría. */
const opcL = (G: readonly OpcionSvc[]) => G.map((g) => `${g.t.es}: ${g.o.map((o) => `${o.n.es} ${o.p < 0 ? "" : "+"}${usd(o.p)}`).join(", ")}`).join(" · ");
/* ── Un servicio (dash2-asv asvDet · Hogar con sus formas de cobrar) ── */
export type OficioForm = { name: string; en: string; desc: string; descEn: string; sec: string; newSec: string; k: string; cents: number; dur: number | null; a: Attrs; foto: string | null; visible: boolean;
  /* De qué subcategoría del negocio y de qué servicio sugerido sale (0484). Sin el campo, al editar se conserva lo que tenía; null lo quita. */
  subcategory_id?: string | null; template_id?: string | null;
  /* CZ (0531, 0536) · El dueño lo marcó «Gratis» (las formas de GRATIS_K). Sin el campo, al editar se conserva. */
  gratis?: boolean;
  /* H-2 (pieza 4) · Las opciones, con el precio como se escribió («+1.50», «-20», «0»). Sin el campo, al editar se conservan las que tenía. confirma: un cambio de diez veces, ya visto. */
  opts?: { t: string; tEn: string; o: { n: string; nEn: string; p: string; m: number }[] }[]; confirma?: CambioPrecio[] | null };
export async function oficioGuardar(negocio: string, itemId: string, p: OficioForm, confirmado?: CambioPrecio[] | null): Promise<ConDentro> {
  let nuevoId: string | undefined, aviso: { es: string; en: string } | undefined, escoger: string | undefined;
  const r = await hacer(negocio, async (c, a, cat) => {
    const name = txt(p?.name, 50), en = txt(p?.en, 50), desc = txt(p?.desc, 140), descEn = txt(p?.descEn, 140);
    if (name.length < 2) return no("Escribe el nombre del servicio.", "Type the service name.");
    // CA-2b · El motor de oficios es de Auto y Hogar (hacer() ya rechaza las demás); sin «!»: otra categoría con la experiencia encendida no truena aquí.
    const rub = rubroDe(cat);
    if (!rub) return no("Esto es para talleres y servicios del hogar.", "This is for auto shops and home services.");
    // Marcado «Gratis»: se revisa como los demás con un precio de paso de $1 que nunca se guarda (abajo queda en $0) y sin lo que cobra.
    const pideG = p?.gratis === true && Number(p?.cents) === 0 && puedeGratis(rub, String(p?.k ?? ""));
    if (pideG && gratisCobra(p?.a)) return no(GRATIS_NO_COBRA.es, GRATIS_NO_COBRA.en);
    const v = limpiarOficio(rub, { k: p?.k, cents: pideG ? 100 : p?.cents, dur: p?.dur, a: pideG ? sinCobros(p?.a) : p?.a });
    if (!v.ok) return no(v.es, v.en);
    if (pideG) v.v.cents = 0;
    // De qué subcategoría y plantilla sale: la subcategoría es del negocio y la plantilla, de esa subcategoría (y encendida si es nueva).
    const SUBID = /^NEG-[A-Z]+-\d{2,3}$/;
    const antes = itemId === "new" ? null : ID.test(itemId)
      ? (await c.query<{ cents: number; at: Attrs | null; k: string | null; sub: string | null; tpl: string | null; w: string | null; fr: string | null; gratis: boolean; opts: OpcionSvc[] }>(`select price_cents as cents, svc_attrs as at, is_free as gratis, coalesce(svc_opts, '[]'::jsonb) as opts, svc_kind as k, subcategory_id as sub, template_id::text as tpl, svc_attrs->>'w' as w, case when svc_kind = 'plan' then coalesce(svc_attrs->>'fr', 'mes') end as fr from items where id = $1 and business_id = $2 and module = 'svc' and removed_at is null for update`, [itemId, a.negocio.id])).rows[0] ?? null
      : null;
    if (itemId !== "new" && !antes) return no("Ese servicio ya no está.", "That service is gone.");
    // Un precio ya guardado que cambia diez veces o más se confirma (lib/dinero-comun pideConfirmar).
    // Se pregunta una sola vez, junto con las opciones (abajo).
    const era = antes ? preciosOficio(antes.cents, antes.at) : [], suben = antes ? preciosOficio(v.v.cents, v.v.a).map((x) => ({ ...x, antes: era.find((y) => y.campo === x.campo)?.ahora })) : [];
    // H-1b (P3) · Un plan nuevo es de cada mes. «Por temporada» y los demás solo se conservan en el plan que ya los tenía.
    if (v.v.k === "plan" && v.v.a.fr !== "mes" && v.v.a.fr !== antes?.fr) return no("Por ahora un plan es de una visita y un cobro cada mes.", "For now a plan is one visit and one charge a month.");
    let sub: string | null = p?.subcategory_id === undefined ? antes?.sub ?? null : p.subcategory_id === null ? null : String(p.subcategory_id);
    let tpl: string | null = p?.template_id === undefined ? antes?.tpl ?? null : p.template_id === null ? null : String(p.template_id);
    if (sub !== null && !SUBID.test(sub)) return no("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (tpl !== null && !ID.test(tpl)) return no("Ese servicio sugerido no existe.", "That suggested service does not exist.");
    if (tpl !== null && tpl !== antes?.tpl) {
      // Una plantilla NUEVA tiene que estar encendida y ser de la especialidad elegida o de una fusionada en ella. La que el servicio ya tenía se conserva
      // tal cual (aunque el Super Admin la haya apagado o su subcategoría se haya fusionado en otra después): no se vuelve a comparar.
      const t = (await c.query<{ sub: string; on: boolean; fusionada: boolean }>(
        `select t.subcategory_id as sub, t.status = 'on' and ${PLANTILLA_MENSUAL("t")} as on,
                exists (select 1 from subcategory_merges m where m.from_id = t.subcategory_id and m.into_id = $2 and m.undone_at is null) as fusionada
           from service_templates t where t.id = $1`, [tpl, sub])).rows[0];
      if (!t || !t.on || (p?.subcategory_id != null && t.sub !== sub && !t.fusionada)) return no("Ese servicio sugerido no es de esta especialidad.", "That suggested service is not from this specialty.");
      // CA-7a (H2) · Con la experiencia de la categoría apagada no se sugiere nada: tampoco se liga con la petición a mano.
      if (!(await perfilesEncendidosDe(cat, [t.sub], c)).size) return no("Ese servicio sugerido ya no está.", "That suggested service is gone.");
      if (p?.subcategory_id == null) sub = t.sub;
    }
    // CA-7a, P2 · La especialidad y el sugerido de un servicio no se quitan ni se cambian: de ahí sale su control. La base también lo rechaza (items_origen_fijo, 0534).
    if ((antes?.sub && sub !== antes.sub) || (antes?.tpl && tpl !== antes.tpl)) return no("La especialidad de un servicio no se cambia. Si es otro servicio, créalo aparte y quita este.", "A service’s specialty can’t be changed. If it is a different service, create it separately and remove this one.");
    if (sub !== null && sub !== antes?.sub) {
      const es = (await c.query(`select 1 from businesses where id = $1 and subcategory_ids @> array[$2]`, [a.negocio.id, sub])).rowCount;
      if (!es) return no("Tu negocio no tiene esa especialidad.", "Your business does not have that specialty.");
      // Y que siga encendida en el catálogo (se lee «for share»: nadie la apaga ni la fusiona mientras se guarda).
      if (!(await c.query(`select 1 from subcategorias_vivas where id = $1 for share`, [sub])).rowCount) return no("Esa especialidad ya no está disponible.", "That specialty is no longer available.");
    }
    // C-0a · Una especialidad que revisa un abogado no recibe nada nuevo, ni sus sugeridos (lo que ya estaba publicado ahí se sigue editando).
    if (sub !== null && (sub !== antes?.sub || tpl !== (antes?.tpl ?? null)) && !(await sinAbogado([sub], c)).length)
      return no("Esa especialidad está en revisión: por ahora no se agregan servicios ahí.", "That specialty is under review: services can’t be added there for now.");
    if (tpl !== null && sub === null && !antes?.tpl) tpl = null;
    // La forma de cobrar sale de las de la subcategoría, solo al crear o al cambiarla y solo si la subcategoría tiene perfil (Hogar y lo ya creado siguen igual).
    if (sub !== null && (itemId === "new" || antes?.k !== v.v.k)) {
      const perfil = (await perfilesEncendidosDe(cat, [sub], c)).get(sub); // apagada la categoría, como antes de cargarla: cualquier forma de su rubro
      if (perfil && !perfil.kinds.includes(v.v.k)) return no("Esa forma de cobrar no va con esta especialidad.", "That way to charge does not fit this specialty.");
    }
    // Auto C1 · Dónde se hace (a domicilio o no) lo manda el perfil de la subcategoría, al crear el servicio o al cambiar dónde se hace (lib/oficios.ts wPorPerfil).
    if (cat === "NEG-AUTO" && sub !== null && (itemId === "new" || (antes?.w ?? null) !== (v.v.a.w ?? null))) {
      const w = wPorPerfil((await perfilesDe([sub], c)).get(sub)?.ask.ubic, v.v.a);
      if (!w.ok) return no(w.es, w.en);
    }
    // H-2 (pieza 4) · Las opciones: con sus reglas y cada una con su precio dicho (una sugerida sin precio no entra). Sin el campo se conservan; lo que no se reserva eligiendo no las lleva.
    let opts: OpcionSvc[] = antes?.opts ?? [];
    if (p?.opts !== undefined) {
      const o = opcionesDeOficio(p.opts);
      if (!o.ok) return no(o.es, o.en);
      if (o.v.length && !llevaOpciones(v.v.k)) return no(SIN_OPCIONES.es, SIN_OPCIONES.en);
      suben.push(...cambiosDeOpciones(opts, o.v));
      opts = o.v;
    }
    if (rub === "hogar" && !llevaOpciones(v.v.k)) opts = [];
    // Un presupuesto no cobra por sus opciones: ni las nuevas ni las que ya tenía al cambiar de forma de cobrar.
    if (presCobra(v.v.k, opts)) return no(PRES_NO_CAMBIA.es, PRES_NO_CAMBIA.en);
    // Un servicio que nace de un servicio sugerido trae su precio (el sugerido no lo tiene: lo pone el negocio).
    if (itemId === "new" && tpl !== null && !pideG && ["fijo", "insp", "goma", "grua"].includes(v.v.k) && !(v.v.cents > 0)) return no("Ponle tu precio.", "Set your price.");
    // E-1 (cambio 2), CA-2a · Un servicio ligado a una subcategoría del catálogo no se guarda como visible sin precio (el alta lo crea sin
    // precio y oculto): ni «Mostrar» ni editarlo lo dejan reservable a $0. Oculto sí se guarda (el dueño completa sus datos y lo muestra al poner el precio).
    // La misma regla que CON_PRECIO_CATALOGO (lib/visible-publico.ts), esté o no encendida la categoría (22 dic, hallazgo E).
    // CZ (0531) · «Gratis» es lo que el dueño marca, nunca un $0: solo en las formas que lo admiten (puedeGratis), ligado al catálogo o propio (lo propio de antes a $0
    // sin marcar sigue como estaba). Un precio mayor que $0 lo apaga; no lleva extras ni opciones con precio, y no retiene depósito (depositoDe).
    const marca = p?.gratis === undefined ? antes?.gratis === true : p.gratis === true, gratis = marca && v.v.cents === 0 && puedeGratis(rub, v.v.k);
    if (p?.gratis === true && !puedeGratis(rub, v.v.k)) return no("Esa forma de cobrar no puede ser gratis.", "That way to charge can’t be free.");
    if (gratis && gratisCobra(v.v.a, opts)) return no(GRATIS_NO_COBRA.es, GRATIS_NO_COBRA.en);
    if (gratis) v.v.a = sinCobros(v.v.a);
    // La peor combinación con sus opciones (las de ahora o las que ya tenía, también al bajar el precio) nunca queda en $0 o menos.
    const mal = peorCombinacion(v.v.a.sz ?? [v.v.cents], opts);
    if (mal) return no(mal.es, mal.en);
    if (sub !== null && p?.visible !== false && !tienePrecio(cat, v.v.k, v.v.cents, v.v.dur, v.v.a, gratis))
      return no("Ponle tu precio para que salga en tu página.", "Set your price so it shows on your page.");
    // 0792 · La inspección del estado (o la de emisiones) nace de su propio servicio: ni un extra ni otro servicio se vuelve una, y ella no se vuelve otra cosa. La base también lo rechaza.
    if (cat === "NEG-AUTO") {
      const z = (await c.query<{ es: boolean; extra: boolean; suya: boolean }>(`select inspeccion_en_servicio($1, jsonb_build_object('es', $2::text, 'en', $3::text), $6::jsonb) as es, inspeccion_en_extras(jsonb_build_object('x', $4::jsonb)) as extra,
                   exists (select 1 from service_templates t where t.id = $5::bigint and t.license_need = 'inspeccion_estado') as suya`, [v.v.k, name, en, JSON.stringify(v.v.a.x ?? []), tpl, JSON.stringify(antes?.opts ?? [])])).rows[0]!;
      if (z.extra) return no("La inspección del estado o de emisiones va como un servicio aparte, no como extra.", "The state inspection or emissions test goes as its own service, not as an extra.");
      if (z.es && tpl && !z.suya) return no("Este servicio es otro: para la inspección del estado o de emisiones, crea uno nuevo.", "This is a different service: create a new one for the state inspection or emissions test.");
      if (antes?.tpl && z.suya && !z.es && v.v.k !== antes.k) return no("Esta es tu inspección del estado: para otro servicio, crea uno nuevo.", "This is your state inspection: create a new one for a different service.");
    }
    // HGR-40 (24 dic) · Un servicio nuevo, o uno al que se le quita el precio o la marca, no queda en $0 callado: su precio, o «Gratis» si su forma lo admite. En la visita y el presupuesto
    // $0 es «sin cargo de visita» (DS), y un diagnóstico a $0 lleva su «si no» (limpiarOficio lo pide). Lo que ya estaba a $0 se sigue editando.
    if (v.v.cents === 0 && !gratis && !["visita", "pres", "diag"].includes(v.v.k) && (!antes || antes.cents > 0 || antes.gratis || antes.k !== v.v.k))
      return puedeGratis(rub, v.v.k) ? no("Ponle precio o toca «Gratis».", "Set a price or tap “Free”.") : no("Ponle precio.", "Set a price.");
    // Confirmar un cambio grande va al final: nunca se pide el sí a algo que después no se puede guardar.
    const pide = pideConfirmar(suben, confirmado ?? p?.confirma);
    if (pide) return pide;
    const foto = typeof p?.foto === "string" && /^(https?:\/\/|\/)[^\s"']{1,500}$/.test(p.foto) ? p.foto : null;
    // F3 · Una foto nueva: de media, visible, no privada (lib/fotos-catalogo.ts; el mismo criterio que los demás destinos públicos).
    const der = await fotosPorAviso(c, { negocio: a.negocio.id, userId: a.yo.id, itemId: itemId === "new" ? null : itemId, fotos: foto ? [foto] : [] });
    if (der) return no(der.es, der.en);
    if (!(await fotosDeCatalogoOk(c, { negocio: a.negocio.id, userId: a.yo.id, itemId: itemId === "new" ? null : itemId, fotos: foto ? [foto] : [] }))) return no("Vuelve a subir la foto.", "Upload the photo again.");
    let sec: string | null = ID.test(String(p?.sec ?? "")) ? String(p.sec) : null;
    if (sec && !(await c.query(`select 1 from item_sections where id = $1 and business_id = $2 and module = 'svc' and removed_at is null`, [sec, a.negocio.id])).rowCount) sec = null;
    const nueva = txt(p?.newSec, 30);
    // La sección de su plantilla trae su inglés; una que escribió el negocio sale igual en los dos.
    const secT = !sec && nueva && tpl !== null ? (await c.query<{ en: string | null }>(`select section->>'en' as en from service_templates where id = $1::bigint and left(section->>'es', 30) = $2`, [tpl, nueva])).rows[0]?.en : null;
    if (!sec && nueva) sec = (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', $2::jsonb, (select coalesce(max(sort), -1) + 1 from item_sections where business_id = $1 and module = 'svc')) returning id::text`,
      [a.negocio.id, JSON.stringify({ es: nueva, en: secT ? secT.slice(0, 30) : nueva })])).rows[0]!.id;
    if (!sec) return no("Elige la sección.", "Pick the section.");
    const x = v.v, vals = [a.negocio.id, sec, JSON.stringify({ es: name, en }), JSON.stringify({ es: desc, en: descEn }), x.cents, x.dur, !gratis && ["desde", "cotiza", "pres"].includes(x.k), x.k, JSON.stringify(x.a), foto ? [foto] : [], p?.visible !== false, gratis, JSON.stringify(opts)];
    if (itemId === "new") {
      nuevoId = (await c.query<{ id: string }>(
        `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, photos, sell, is_free, svc_opts, sort, subcategory_id, template_id)
         values ($1, 'svc', $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13::jsonb, (select coalesce(max(sort), -1) + 1 from items where business_id = $1 and module = 'svc'), $14, $15) returning id::text`, [...vals, sub, tpl])).rows[0]!.id;
    } else {
      const u = await c.query(`update items set section_id = $2, name = $3::jsonb, descr = $4::jsonb, price_cents = $5, duration_min = $6, price_from = $7, svc_kind = $8, svc_attrs = $9::jsonb, photos = $10, sell = $11, is_free = $12, svc_opts = $13::jsonb,
                                 subcategory_id = $15, template_id = $16, updated_at = now()
                               where id = $14 and business_id = $1 and module = 'svc' and removed_at is null`, [...vals, itemId, sub, tpl]);
      if (!u.rowCount) return no("Ese servicio ya no está.", "That service is gone.");
    }
    aviso = (await revisarEscritos(c, a.negocio.id, [itemId === "new" ? nuevoId : itemId])).aviso; // 1146 · lo escrito a mano, contra el catálogo
    const idG = itemId === "new" ? nuevoId : itemId;
    if (p?.visible !== false && (await faltaEscoger(c, a.negocio.id, idG))) { escoger = idG; aviso ??= ESCOGER; } // S-91 · la base lo guardó sin salir (1263)
    await auditar(c, a, itemId === "new" ? "servicio.crear" : "servicio.editar", p?.opts !== undefined && antes?.opts.length ? { opciones: opcL(antes.opts) } : null, { servicio: name, cobra: x.k, precio: usd(x.cents), ...(gratis ? { gratis: true } : {}), dura: x.a.days ? `${x.a.days[0]}–${x.a.days[1]} días` : x.dur ? `${x.dur} min` : "—", ...(p?.opts !== undefined && (opts.length || antes?.opts.length) ? { opciones: opcL(opts) || "—" } : {}), ...(sub ? { especialidad: sub } : {}) });
    return null;
  }, true);
  return { ...r, id: nuevoId, ...(r.ok && aviso ? { aviso } : {}), ...(r.ok && escoger ? { escoger } : {}) };
}

/* ── Tu herramienta (dash2-cat.js blocksB): cada toque se guarda (como el diseño). ── */
export async function herramientaGuardar(negocio: string, p: HerramientaIn): Promise<Res> {
  return hacer(negocio, async (c, a, cat) => {
    // E-1 (cambio 4) · La misma regla que el alta (lib/oficios.ts herramientaAplicar).
    const r = await herramientaAplicar(c, a.negocio.id, cat, p, a.yo.id);
    if (!r.ok) return no(r.es, r.en);
    await auditar(c, a, "herramienta.guardar", null, r.after);
    return null;
  });
}

/* ── Datos de tu especialidad (category_attrs.esp): solo las claves que piden las subcategorías del negocio, cada valor contra su lista cerrada.
   Las que ya viven en otro lado (zona, 24 h, garantía) se editan en su sitio (Tu herramienta) y aquí se rechazan. No pisa otras claves de category_attrs. ── */
export async function especialidadGuardar(negocio: string, esp: Record<string, unknown>): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    // E-1 (cambio 4) · La misma regla que el alta (lib/oficios.ts espAplicar): claves que piden sus especialidades vivas, listas cerradas, mk/veh derivados.
    const r = await espAplicar(c, a.negocio.id, esp);
    if (!r.ok) return no(r.es, r.en);
    const claro = (v: unknown) => (v === undefined || v === null ? "—" : Array.isArray(v) ? v.join(", ") || "—" : v === true ? "sí" : v === false ? "no" : String(v));
    await auditar(c, a, "especialidad.datos", Object.fromEntries(Object.keys(r.out).map((k) => [k, claro(r.antes[k])])), Object.fromEntries(Object.entries(r.out).map(([k, v]) => [k, claro(v)])));
    return null;
  });
}

/* Marcas y tipos de vehículo: cada toque manda SOLO lo que se tocó. La lista se arma aquí, con el candado del negocio, para que dos toques seguidos
   (o dos teléfonos) no se pisen; la regla de qué se acepta sigue siendo la de espAplicar. */
export async function especialidadTocar(negocio: string, clave: "marcas" | "tipos_veh", valor: string, poner: boolean): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    if ((clave !== "marcas" && clave !== "tipos_veh") || typeof valor !== "string" || typeof poner !== "boolean") return no("No hay nada que guardar.", "Nothing to save.");
    const e = (await c.query<{ l: unknown }>(`select category_attrs->'esp'->$2::text as l from businesses where id = $1 for update`, [a.negocio.id, clave])).rows[0]?.l;
    const antes = Array.isArray(e) ? e.map(String) : [], lista = poner ? [...new Set([...antes, valor])] : antes.filter((x) => x !== valor);
    const r = await espAplicar(c, a.negocio.id, { [clave]: lista });
    if (!r.ok) return no(r.es, r.en);
    await auditar(c, a, "especialidad.datos", { [clave]: antes.join(", ") || "—" }, { [clave]: (r.out[clave] as string[]).join(", ") || "—" });
    return null;
  });
}

/* ASE, inspector y seguros: lo que el negocio DECLARA (category_attrs.declarado). Nunca toca filter_values: la etiqueta verificada la pone To’Latino. */
export async function especialidadDeclarar(negocio: string, clave: string, si: boolean): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    if (!(ETIQUETAS_EDITABLES as readonly string[]).includes(clave) || typeof si !== "boolean") return no("Ese dato no se guarda aquí.", "That field is not saved here.");
    const subs = (await especialidadesVivas(a.negocio.id, c)).map((x) => x.id);
    // 0792 · La etiqueta de inspector también la declara quien ya ofrece la inspección del estado, tenga o no esa especialidad.
    const ofrece = clave === "inspector_pa" && !!(await c.query(`select 1 from items i join service_templates t on t.id = i.template_id where i.business_id = $1 and i.removed_at is null and t.license_need = 'inspeccion_estado' limit 1`, [a.negocio.id])).rowCount;
    if (!ofrece && ![...(await perfilesDe(subs, c)).values()].some((x) => x.biz.includes(clave))) return no("Tu especialidad no pide ese dato.", "Your specialty does not ask for that field.");
    const antes = (await c.query<{ v: boolean | null }>(`select (category_attrs->'declarado'->>$2::text)::boolean as v from businesses where id = $1 for update`, [a.negocio.id, clave])).rows[0]?.v === true;
    await c.query(`update businesses set category_attrs = jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{declarado}', coalesce(category_attrs->'declarado', '{}'::jsonb) || jsonb_build_object($2::text, $3::boolean), true) || case when $2::text = 'inspector_pa' and $3::boolean then jsonb_build_object('inspector_pide', now()) else '{}'::jsonb end, updated_at = now() where id = $1`, [a.negocio.id, clave, si]); // 0792 · cuándo la declaró: después de un «No aparece», declararla otra vez la devuelve a la cola
    await auditar(c, a, "especialidad.declarado", { [clave]: antes ? "sí" : "no" }, { [clave]: si ? "sí" : "no" });
    return null;
  });
}

/* ── Citas de un taller o servicio del hogar: el depósito por forma de cobrar, por trabajo grande y con mínimo. ── */
export type CitasOficioIn = { auto: boolean; resp: number; dep: number; cxh: number; pick: boolean; kinds: string[]; bigOver: number | null; big: number | null; min: number | null; exp?: number };
export async function citasOficioGuardar(negocio: string, p: CitasOficioIn, confirmado?: CambioPrecio[] | null): Promise<Res> {
  return hacer(negocio, async (c, a, cat) => {
    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, cxh = [2, 4, 12, 24, 72].includes(Number(p?.cxh)) ? Number(p.cxh) : 2;
    const D = depositoCita(p); // lo que no puso es null y lo que no cabe se rechaza (lib/monto.ts)
    if ("mal" in D) return no(D.mal.es, D.mal.en);
    const { dep, big, bigOver, min } = D.v;
    const era = (await c.query<{ dep: number | null; big: number | null; over: number | null; min: number | null }>(`select deposit_cents as dep, deposit_big_cents as big, deposit_big_over_cents as over, deposit_min_price_cents as min from booking_policies where business_id = $1 for update`, [a.negocio.id])).rows[0];
    const pide = pideConfirmar([{ campo: "dep", nombre: { es: "Depósito", en: "Deposit" }, antes: dep ? era?.dep : null, ahora: dep }, { campo: "big", nombre: { es: "Depósito del trabajo grande", en: "Big job deposit" }, antes: big ? era?.big : null, ahora: big ?? 0 },
      { campo: "over", nombre: { es: "Desde qué precio es grande", en: "Price that makes it big" }, antes: big && bigOver ? era?.over : null, ahora: bigOver ?? 0 }, { campo: "min", nombre: { es: "Precio mínimo para pedir depósito", en: "Minimum price to ask for a deposit" }, antes: min ? era?.min : null, ahora: min ?? 0 }], confirmado);
    if (pide) return pide;
    const kinds = [...new Set((Array.isArray(p?.kinds) ? p.kinds : []).map(String))], K = CON_DEPOSITO[cat === "NEG-AUTO" ? "auto" : "hogar"];
    if (!kinds.every((k) => K.includes(k))) return no("Elige de la lista en qué servicios pides depósito.", "Pick from the list which services ask for a deposit.");
    await c.query(`insert into booking_policies (business_id, auto_approve, response_min, deposit_cents, cancel_free_h, staff_pick, deposit_kinds, deposit_big_over_cents, deposit_big_cents, deposit_min_price_cents, updated_by, updated_at, expires_h)
                   values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), coalesce($12::int, 2))
                   on conflict (business_id) do update set auto_approve = $2, response_min = $3, deposit_cents = $4, cancel_free_h = $5, staff_pick = $6, deposit_kinds = $7, deposit_big_over_cents = $8,
                     deposit_big_cents = $9, deposit_min_price_cents = $10, updated_by = $11, updated_at = now(), expires_h = coalesce($12::int, booking_policies.expires_h)`,
      [a.negocio.id, !!p?.auto, resp, dep, cxh, p?.pick !== false, kinds, bigOver, big, min, a.yo.id, plazoCitaH(p?.exp)]);
    await auditar(c, a, "citas.reglas", null, { al_instante: p?.auto ? "sí" : "no", contesta_en: `${resp} min`, deposito: usd(dep), solo_en: kinds.join(", ") || "todos", trabajo_grande: big != null ? `${usd(big)} desde ${usd(bigOver ?? 0)}` : "—", solo_desde: min != null ? usd(min) : "—", cancelar_gratis: `${cxh} h`, ...(plazoCitaH(p?.exp) ? { plazo_para_contestar: `${plazoCitaH(p?.exp)} h` } : {}) });
    return null;
  });
}

