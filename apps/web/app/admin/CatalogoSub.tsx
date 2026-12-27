"use client";
/* A2 · Catálogo › una subcategoría › «Experiencia y servicios». Dos bloques: «Cómo se comporta» (el perfil: familia, botón, formas de cobrar, qué se le pide
   al cliente, datos del negocio, nombre del equipo) y «Servicios sugeridos» (las plantillas, en orden, con cuántos negocios las usan). Todo se compone con
   los bloques del Panel (PanelBloques); el borrador vive en Catalogo (se conserva al pasar por la hoja del motivo) y el servidor valida y audita. */
import { estadoNombre } from "@/lib/estados";
import { useAhora } from "@/lib/ahora";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import type { ComponentType, Dispatch, SetStateAction } from "react";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { subControl } from "./acciones-permisos";
import { fechaDeIso, fechaTecleada } from "@/lib/admin-alcohol-comun";
import { CAMINO_ETIQ, CAMINOS, type Camino } from "@/lib/pro-camino";
import { perfilGuardar, plantillaAgregar, plantillaControl, plantillaEditar, plantillaEstado, plantillaMover } from "./acciones-catalogo-sub";
import type { Familia, Cta, Pide, Perfil } from "@/lib/catalogo-sub";
import type { PlantillaAdmin } from "@/lib/admin-catalogo";
import type { FilaAutoSub } from "@/lib/admin-analitica";
import { ASK_ETIQ, DONDE_ETIQ, KIND_ETIQ, MARCA_ETIQ, PERMISO_ETIQ, type Control } from "@/lib/catalogo-sub-comun";
import { PQ_ETIQ, ESP, TIPO_ETIQ } from "@/lib/catalogo-auto-comun";
import { unidadL } from "@/lib/oficios-texto";
import { VERBO_SUB } from "./catalogo-verbos";
import { leerEntero, malEscrito, tecleo, cajaCantidad } from "@/lib/dinero-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AuditLog" | "AdminNote", ComponentType<any>>;
type Bi = { es: string; en: string };
type EF = (es: string, en: string) => string;
/* Por medida, también su unidad («Por área · por cuadro»): la que lee el cliente. */
const uniDe = (t: PlantillaAdmin, es: boolean) => (t.k === "area" && typeof t.a.u === "string" ? (unidadL(es) as Record<string, string>)[t.a.u] : undefined);
export type SubExp = {
  id: string; cat: string; catEs: string; catEn: string; es: string; en: string; status: string; rubro: string | null; kinds: string[];
  /* CA-2b · la experiencia de la categoría (categories.catalog_on), sus familias (catalog_families) y lo que acepta en ask y biz_fields (lib/catalogo-kinds.ts). */
  catalogOn: boolean; familias: { key: string; name: Bi; sort: number; on: boolean }[]; askOk: string[]; bizOk: string[];
  perfil: Perfil | null; plantillas: PlantillaAdmin[];
  control: { control: Exclude<Control, "normal">; motivo: Bi | null; permiso: string | null; desde: string | null; gracia: string | null } | null; clasesConRegla: string[]; estadosControl: string[] /* donde se puede comprobar el permiso de la subcategoría */; // CA-7a · el de la subcategoría entera
  /* CA-4 · Qué clase de sugerido acepta la categoría (servicio, plato, producto) y cuántas formas de cobrar exige el perfil (Auto, 1; las demás, 0). */
  modulos: Mod[]; kindsMin: number;
  urg?: { k: string; es: string; en: string }[]; // AUT-75 · las urgencias de Auto que un sugerido de grúa puede atender
  etq?: Record<string, { es: string; en: string }>; // Revisión E · el rótulo vigente de ASE, inspector de PA y seguros (Catálogo › Etiquetas de Auto)
  actividad?: FilaAutoSub | null; minCasos?: number; // E-2 · su actividad de 30 días (Auto, con el mínimo de casos), si quien mira ve Analítica
  historial: { action: string; target_id: string; before: unknown; after: unknown; reason: string | null; at: string; quien: string | null }[];
};
export type DraftPerfil = { camino: Camino; familia: Familia; cta: Cta; kinds: string[]; veh: Pide; vin: Pide; fotos: Pide; ubic: Pide; sintomas: boolean; seguro: boolean; pq: "" | "flota" | "traslado"; biz: string; esEs: string; esEn: string };
export type DraftPl = { id: string | null; nameEs: string; nameEn: string; descEs: string; descEn: string; k: string; dur: string; w: string; coordina: boolean; q: [string, string][]; a: Record<string, unknown>;
  mod: Mod; unit: string; sk: string }; // CA-4 · plato o producto: su unidad y, en la tienda, su clase (los checks de items, 0022 y 0064)
type Mod = "svc" | "menu" | "shop";
/* CA-7a (P3 y P6) · El control de un sugerido o de la subcategoría entera, en borrador. */
export type DraftCtl = { control: Control; need: string; es: string; en: string; gracia: string };
export type Edicion = { t: "ctl"; id: string | null /* null = la subcategoría entera */; f: DraftCtl } | { t: "perfil"; f: DraftPerfil } | { t: "pl"; f: DraftPl } | { t: "ver"; id: string } | null; // CA-7a · «ver»: un sugerido entero, solo lectura

const FAM = (E2: EF): Record<string, string> => ({ taller: E2("Taller con cita y estimado", "Shop with appointment and estimate"), rapido: E2("Servicio rápido de precio fijo", "Quick fixed-price service"), domicilio: E2("A domicilio", "At the customer’s place"), cotiza: E2("Cotización con fotos", "Quote with photos"), cristales: E2("Cristales", "Glass"), estetica: E2("Estética y lavado", "Detailing and wash"), llantas: E2("Llantas y rines", "Tires and wheels"), urgencia: E2("Urgencias en carretera", "Roadside emergencies"), piezas: E2("Repuestos y yonke", "Parts and salvage"), flota: E2("Flotas y traslado", "Fleets and transport") });
const CTA = (E2: EF): Record<string, string> => ({ reservar: E2("Reservar", "Book"), cotizar: E2("Pedir cotización", "Request a quote"), pedir: E2("Pedir ahora", "Order now"), llamar: E2("Llamar", "Call"), piezas: E2("Buscar la pieza", "Find the part") });
const KIND = (E2: EF): Record<string, string> => Object.fromEntries(Object.entries(KIND_ETIQ).map(([k, v]) => [k, E2(v.es, v.en)]));
const PIDE = (E2: EF): Record<Pide, string> => ({ req: E2("Obligatorio", "Required"), opt: E2("Opcional", "Optional"), no: E2("No se pide", "Not asked") });
const DONDE = (E2: EF): [string, string][] => Object.entries(DONDE_ETIQ).map(([k, v]) => [k, E2(v.es, v.en)]);
/* CA-4 · Plantillas de producto (como Square: el artículo sugerido con su unidad). Las mismas claves que items.unit y items.shop_kind. */
const MODL = (E2: EF): Record<Mod, string> => ({ svc: E2("Servicio", "Service"), menu: E2("Plato", "Dish"), shop: E2("Producto", "Product") });
const UNIDAD = (E2: EF): [string, string][] => [["u", E2("Por pieza", "Per item")], ["lb", E2("Por libra", "Per pound")], ["hora", E2("Por hora", "Per hour")], ["dia", E2("Por día", "Per day")], ["semana", E2("Por semana", "Per week")], ["mes", E2("Por mes", "Per month")], ["persona", E2("Por persona", "Per person")]];
const CLASE = (E2: EF): [string, string][] => [["", E2("Sin clase", "No kind")], ["peso", E2("Por peso", "By weight")], ["unid", E2("Por unidad", "By unit")], ["plato", E2("Plato preparado", "Prepared dish")], ["talla", E2("Con talla", "With size")], ["plan", E2("Plan", "Plan")], ["serv", E2("Servicio", "Service")]];
const ASK: ("veh" | "vin" | "fotos" | "ubic")[] = ["veh", "vin", "fotos", "ubic"];
/* Etiquetas en claro (lib/catalogo-sub-comun.ts): «Placa o VIN», «Marcas que atiendes»… y, para una clave que no conocemos, la clave tal cual. */
const askL = (k: keyof typeof ASK_ETIQ, en: boolean) => (en ? ASK_ETIQ[k].en : ASK_ETIQ[k].es);
const claveL = (k: string, en: boolean, etq?: Record<string, { es: string; en: string }>) => { const x = etq?.[k] ?? ESP[k]; return x ? (en ? x.en || x.es : x.es) : k; };
const claveTipo = (k: string, en: boolean) => (ESP[k] ? (en ? TIPO_ETIQ[ESP[k]!.tipo].en : TIPO_ETIQ[ESP[k]!.tipo].es) : "");
/* CA-7a, porción H · El control de un sugerido, en claro: lo que pide permiso o lo revisa un abogado está apagado y no se enciende todavía (0528). */
/* CA-7a (P3) · En qué estados se puede comprobar un permiso (license_rules encendidas). Sin ninguno, nadie lo puede cumplir: se dice. */
export const dondeSeComprueba = (estados: string[], E2: EF, en: boolean) => !estados.length ? E2("Ningún estado tiene regla todavía: nadie lo puede cumplir.", "No state has a rule yet: nobody can meet it.")
  : estados.includes("US") ? E2("Se comprueba en todo el país.", "It is checked nationwide.") : `${E2("Se comprueba en", "It is checked in")}: ${estados.map((x) => (en ? estadoNombre(x).en : estadoNombre(x).es)).join(", ")}.`;
export const controlTag = (c: Control, E2: EF) => (c === "permiso" ? E2("PIDE PERMISO", "NEEDS A PERMIT") : c === "abogado" ? E2("LO REVISA UN ABOGADO", "UNDER LEGAL REVIEW") : E2("APAGADO", "OFF"));
export const permisoL = (k: string, en: boolean) => { const x = PERMISO_ETIQ[k]; return x ? (en ? x.en : x.es) : k; };
const marcaL = (k: string, en: boolean) => { const x = MARCA_ETIQ[k]; return x ? (en ? x.en : x.es) : k; };
const val = (x: unknown) => (x && typeof x === "object" ? Object.values(x as Record<string, unknown>).filter((v) => typeof v === "string" || typeof v === "number").join(" · ") : String(x ?? "—"));
const hace = (iso: string, ahora: number, E2: EF) => { const h = (ahora - new Date(iso).getTime()) / 3_600_000; return h < 1 ? E2("hace un momento", "just now") : h < 24 ? E2(`hace ${Math.floor(h)} h`, `${Math.floor(h)} h ago`) : E2(`hace ${Math.floor(h / 24)} d`, `${Math.floor(h / 24)} d ago`); };

const draftPerfil = (p: Perfil | null, kinds: string[], fam0 = ""): DraftPerfil => ({
  camino: p?.camino ?? "caso", familia: p?.familia ?? fam0, cta: p?.cta ?? "reservar", kinds: p?.kinds ?? kinds.slice(0, 1), veh: p?.ask.veh ?? "no", vin: p?.ask.vin ?? "no", fotos: p?.ask.fotos ?? "no", ubic: p?.ask.ubic ?? "no",
  sintomas: p?.ask.sintomas === true, seguro: p?.ask.seguro === true, pq: p?.ask.pq ?? "", biz: (p?.biz ?? []).join(", "), esEs: p?.equipo?.es ?? "", esEn: p?.equipo?.en ?? "",
});
const draftPl = (t: PlantillaAdmin | null, kinds: string[], mod: Mod = "svc"): DraftPl => ({
  mod: t?.mod ?? mod, unit: t?.unit ?? "u", sk: t?.sk ?? "",
  id: t?.id ?? null, nameEs: t?.name.es ?? "", nameEn: t?.name.en ?? "", descEs: t?.desc.es ?? "", descEn: t?.desc.en ?? "", k: t?.k ?? kinds[0] ?? "", dur: t?.dur ? String(t.dur) : "",
  w: t?.a.w ?? "", coordina: t?.coordina === true, q: (t?.preguntas ?? []).map((x): [string, string] => [x.es, x.en]), a: { ...(t?.a ?? {}) },
});

/* H-1b (P3) · Cada cuánto va un plan del catálogo. Solo el de cada mes se le sugiere al negocio y se contrata en la app; los demás esperan a H-5. */
const cadaL = (cada: string | null, E2: (a: string, b: string) => string): string => {
  const n: Record<string, string> = { quincena: E2("Cada dos semanas", "Every two weeks"), semana: E2("Cada semana", "Every week"), veces_semana: E2("Varias veces por semana", "Several times a week"), trimestre: E2("Cada tres meses", "Every three months"),
    semestre: E2("Dos veces al año", "Twice a year"), temporada: E2("Por temporada", "Per season"), nevada: E2("Por nevada", "Per snowfall") };
  return cada && n[cada] ? `${n[cada]} · ${E2("todavía no se ofrece", "not offered yet")}` : E2("Cada mes", "Monthly");
};

export function SubFicha({ d, puede, encender, ed, setEd, setConf, setToast, desk, volver }: {
  d: SubExp; puede: boolean; encender: boolean /* cat:encender: cambia el control */; ed: Edicion; setEd: Dispatch<SetStateAction<Edicion>>; setConf: (c: Confirmar) => void; setToast: (m: string) => void;
  desk: boolean; volver: () => void;
}) {
  const { E2 } = useE2(), en = E2("", "x") === "x";
  const ahora = useAhora(); // «hace N h»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const FA = d.cat === "NEG-AUTO" ? FAM(E2) : {}, F: Record<string, string> = Object.fromEntries(d.familias.filter((x) => x.on || x.key === d.perfil?.familia).map((x) => [x.key, FA[x.key] ?? (en ? x.name.en || x.name.es : x.name.es)]));
  const C = CTA(E2), K = KIND(E2), P = PIDE(E2), kn = (k: string) => K[k] ?? k;
  const nombre = en ? d.en || d.es : d.es, catN = en ? d.catEn || d.catEs : d.catEs;
  const sinPermiso = () => setToast(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  const nNeg = (n: number) => `${n} ${n === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}`;
  const nUsan = (n: number) => n === 1 ? E2("1 negocio lo usa", "1 business uses it") : E2(`${n} negocios lo usan`, `${n} businesses use it`);
  const conExp = d.catalogOn, pideOk = (k: string) => d.askOk.includes(k), fam0 = d.familias.find((x) => x.on)?.key ?? "";
  const p = d.perfil, kindsOk = d.kinds;
  const cabeza: Bloque = { type: "head", eye: E2("EXPERIENCIA Y SERVICIOS", "EXPERIENCE AND SERVICES"), t: nombre, s: `${d.id} · ${catN}`, onBack: volver, h1: desk ? 26 : 22 };
  const chip = (l: string, on: boolean, onClick: () => void) => ({ l, v: on ? "selected" : "filter", onClick: puede ? onClick : sinPermiso });
  const salir = () => setEd(null);
  /* Lo que pide permiso se puede encender cuando su clase tiene regla en algún estado; lo de abogado, solo quien enciende categorías. */
  const plazoL = (g: string | null) => (g ? E2(`Lo publicado antes sigue saliendo hasta el ${fechaDeIso(g)}.`, `What was listed before keeps showing until ${fechaDeIso(g)}.`) : E2("Lo publicado antes sigue saliendo, sin fecha límite.", "What was listed before keeps showing, with no deadline."));
  const conRegla = (k: string | null) => !!k && d.clasesConRegla.includes(k), puedeEncender = (t: PlantillaAdmin) => t.control === "normal" || (t.control === "abogado" ? encender : conRegla(t.permiso));
  const sigueApagado = (c: Control, need: string | null = null) => c === "permiso" ? (conRegla(need) ? E2("Solo sale del negocio que tiene ese permiso verificado y vigente en su estado.", "It only shows for a business with that permit verified and current in its state.") : E2("Sigue apagado hasta que To’Latino pueda comprobar ese permiso.", "It stays off until To’Latino can check that permit.")) : E2("Sigue apagado hasta que lo revise un abogado.", "It stays off until a lawyer reviews it.");
  const ctlDe = (t: PlantillaAdmin): Edicion => ({ t: "ctl", id: t.id, f: { control: t.control, need: t.permiso ?? "", es: t.motivo?.es ?? "", en: t.motivo?.en ?? "", gracia: "" } });
  const ctlSub = (): Edicion => ({ t: "ctl", id: null, f: { control: d.control?.control ?? "normal", need: d.control?.permiso ?? "", es: d.control?.motivo?.es ?? "", en: d.control?.motivo?.en ?? "", gracia: fechaDeIso(d.control?.gracia ?? null) } });
  const nControl = d.plantillas.filter((t) => t.control !== "normal" && !t.on).length, edita = puede && d.catalogOn; // apagada la categoría, se revisa; se edita al encenderla (el servidor lo exige)

  /* ── Formulario del perfil ── */
  if (ed?.t === "perfil") {
    const f = ed.f, set = (x: Partial<DraftPerfil>) => setEd({ t: "perfil", f: { ...f, ...x } });
    const bizN = f.biz.split(",").map((x) => x.trim()).filter(Boolean);
    const enviar = () => setConf({
      titulo: p ? E2(`Experiencia de «${d.es}»`, `Experience of “${nombre}”`) : E2(`Crear la experiencia de «${d.es}»`, `Create the experience of “${nombre}”`), cta: E2("Guardar", "Save"), 
      sub: E2("Cambia lo que ve el cliente y lo que pide el panel en esta subcategoría. Queda en la auditoría.", "It changes what the customer sees and what the panel asks for in this subcategory. It stays in the audit log."),
      nota: "interna", hacer: (m) => perfilGuardar(d.id, { ...(d.cat === "NEG-PRO" ? { camino: f.camino } : {}), familia: f.familia, cta: f.cta, kinds: f.kinds, ask: { veh: f.veh, vin: f.vin, fotos: f.fotos, ubic: f.ubic, sintomas: f.sintomas, seguro: f.seguro, ...(f.pq ? { pq: f.pq } : {}) }, biz: bizN,
        equipo: f.esEs.trim() ? { es: f.esEs.trim(), en: f.esEn.trim() || f.esEs.trim() } : null }, m),
    });
    const yn = (k: string, v: boolean, on: (b: boolean) => void): Bloque => ({ type: "chips", k, items: [chip(E2("Sí", "Yes"), v, () => on(true)), chip(E2("No", "No"), !v, () => on(false))] });
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}>
        <PanelBloques bloques={[{ ...cabeza, onBack: salir, eye: E2("CÓMO SE COMPORTA · EDITAR", "HOW IT BEHAVES · EDIT") },
          { type: "chips", k: E2("FAMILIA", "FAMILY"), items: Object.keys(F).map((x) => chip(F[x]!, f.familia === x, () => set({ familia: x as Familia }))) },
          { type: "chips", k: E2("BOTÓN PRINCIPAL", "MAIN BUTTON"), items: Object.keys(C).map((x) => chip(C[x]!, f.cta === x, () => set({ cta: x as Cta }))) },
          ...(kindsOk.length ? [{ type: "chips", k: E2("CÓMO SE COBRA", "HOW IT IS CHARGED"), help: d.kindsMin ? E2("Una o más", "One or more") : E2("Ninguna si solo sugiere productos", "None if it only suggests products"), items: kindsOk.map((x) => chip(kn(x), f.kinds.includes(x), () => set({ kinds: f.kinds.includes(x) ? f.kinds.filter((y) => y !== x) : [...f.kinds, x] }))) } as Bloque] : []),
          ...(d.cat === "NEG-PRO" ? [{ type: "chips", k: E2("CAMINO", "PATH"), help: E2("«De una vez» solo cambia los de precio fijo: se reservan, se hacen y se pagan en la oficina. Los otros caminos siguen hoy el del caso. Las citas ya hechas no cambian.", "“One-time” only changes flat-fee services: booked, done and paid at the office. The other paths follow the case path today. Existing bookings do not change."),
            items: CAMINOS.map((x) => chip(CAMINO_ETIQ[x][en ? "en" : "es"], f.camino === x, () => set({ camino: x }))) } as Bloque] : []),
          { type: "group", k: E2("QUÉ SE LE PIDE AL CLIENTE", "WHAT THE CUSTOMER IS ASKED") },
          ...ASK.filter(pideOk).map((k): Bloque => ({ type: "chips", k: askL(k, en).toUpperCase(), items: (["req", "opt", "no"] as Pide[]).map((x) => chip(P[x], f[k] === x, () => set({ [k]: x }))) })),
          ...(pideOk("sintomas") ? [yn(askL("sintomas", en).toUpperCase(), f.sintomas, (b) => set({ sintomas: b }))] : []), ...(pideOk("seguro") ? [yn(askL("seguro", en).toUpperCase(), f.seguro, (b) => set({ seguro: b }))] : []),
          ...(!pideOk("pq") ? [] : [{ type: "chips", k: askL("pq", en).toUpperCase(), help: E2("Solo flotas y traslado de vehículos: cambia el formulario de cotizar.", "Only fleets and vehicle transport: it changes the quote form."),
            items: (["", "flota", "traslado"] as const).map((x) => chip(x ? PQ_ETIQ[x][en ? "en" : "es"] : E2("Ninguna", "None"), f.pq === x, () => set({ pq: x }))) } as Bloque]),
          { type: "group", k: E2("DATOS QUE LLENA EL NEGOCIO", "WHAT THE BUSINESS FILLS IN") },
          { type: "chips", k: E2("DATOS QUE PIDE", "FIELDS IT ASKS FOR"), help: E2("Los que están marcados le aparecen al negocio. «Ya vive en otro lado» se muestra o se enlaza, no se llena dos veces.", "Marked ones show for the business. “Lives elsewhere” is shown or linked, not filled in twice."),
            items: [...d.bizOk, ...bizN.filter((x) => !d.bizOk.includes(x))].map((k) => chip(`${claveL(k, en, d.etq)}${claveTipo(k, en) ? ` · ${claveTipo(k, en)}` : ""}`, bizN.includes(k), () => set({ biz: (bizN.includes(k) ? bizN.filter((x) => x !== k) : [...bizN, k]).join(", ") }))) },
          { type: "group", k: E2("QUIÉN ATIENDE", "WHO SERVES") },
          { type: "field", k: E2("NOMBRE DEL EQUIPO · ESPAÑOL", "TEAM NAME · SPANISH"), val: f.esEs, onChange: (v) => set({ esEs: v }), max: 40, ph: E2("Mecánicos", "Mechanics") },
          { type: "field", k: E2("NOMBRE DEL EQUIPO · INGLÉS", "TEAM NAME · ENGLISH"), val: f.esEn, onChange: (v) => set({ esEn: v }), max: 40, ph: "Mechanics" },
          { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: f.kinds.length < d.kindsMin || !f.familia, onClick: enviar }, { l: E2("Cancelar", "Cancel"), icon: "close", onClick: salir }] }]} />
      </div>);
  }

  /* ── Formulario de una plantilla ── */
  if (ed?.t === "pl" && ed.f.mod !== "svc") {
    /* CA-4 · Plato o producto sugerido: nombre, descripción, unidad y (en la tienda) su clase. Sin precio, sin duración ni preguntas: lo pone cada negocio. */
    const f = ed.f, set = (x: Partial<DraftPl>) => setEd({ t: "pl", f: { ...f, ...x } }), ML = MODL(E2)[f.mod].toUpperCase();
    const unidad = (u: string) => set({ unit: u, sk: f.mod === "shop" ? (u === "lb" ? "peso" : f.sk === "peso" ? "" : f.sk) : "" });
    const clase = (k: string) => set({ sk: k, unit: k === "peso" ? "lb" : f.unit === "lb" ? "u" : f.unit });
    const enviar = () => setConf({
      titulo: f.id ? E2(`${MODL(E2)[f.mod]} «${f.nameEs}»`, `${MODL(E2)[f.mod]} “${f.nameEs}”`) : f.mod === "menu" ? E2("Nuevo plato sugerido", "New suggested dish") : E2("Nuevo producto sugerido", "New suggested product"), cta: E2("Guardar", "Save"),
      sub: f.id ? E2("Lo que cada negocio ya creó con este no cambia. Queda en la auditoría.", "What each business already created from this one doesn’t change. It stays in the audit log.") : E2("Entra al final de la lista y los negocios lo ven como sugerido. Sin precio: lo pone cada negocio y sin precio no se vende.", "It goes at the end of the list and businesses see it as suggested. No price: each business sets its own and nothing sells without one."),
      nota: "interna", hacer: (m) => { const datos = { name: { es: f.nameEs, en: f.nameEn.trim() || f.nameEs }, desc: { es: f.descEs, en: f.descEn }, mod: f.mod, unit: f.unit, sk: f.mod === "shop" && f.sk ? f.sk : null };
        return f.id ? plantillaEditar(f.id, datos, m) : plantillaAgregar(d.id, datos, m); },
    });
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}>
        <PanelBloques bloques={[{ ...cabeza, onBack: salir, eye: `${ML} ${E2("SUGERIDO", "SUGGESTION")} · ${f.id ? E2("EDITAR", "EDIT") : E2("NUEVO", "NEW")}` },
          { type: "field", k: E2("NOMBRE · ESPAÑOL", "NAME · SPANISH"), val: f.nameEs, onChange: (v) => set({ nameEs: v }), max: 60, count: `${f.nameEs.length}/60` },
          { type: "field", k: E2("NOMBRE · INGLÉS", "NAME · ENGLISH"), val: f.nameEn, onChange: (v) => set({ nameEn: v }), max: 60, count: `${f.nameEn.length}/60` },
          { type: "field", k: E2("DESCRIPCIÓN · ESPAÑOL", "DESCRIPTION · SPANISH"), val: f.descEs, onChange: (v) => set({ descEs: v }), area: true, rows: 2, max: 200, count: `${f.descEs.length}/200` },
          { type: "field", k: E2("DESCRIPCIÓN · INGLÉS", "DESCRIPTION · ENGLISH"), val: f.descEn, onChange: (v) => set({ descEn: v }), area: true, rows: 2, max: 200, count: `${f.descEn.length}/200` },
          { type: "chips", k: E2("SE VENDE", "SOLD"), help: E2("La unidad con la que el negocio pone su precio.", "The unit the business sets its price in."), items: UNIDAD(E2).map(([u, l]) => chip(l, f.unit === u, () => unidad(u))) },
          ...(f.mod === "shop" ? [{ type: "chips", k: E2("CLASE DE PRODUCTO", "PRODUCT KIND"), help: E2("«Por peso» va siempre por libra.", "“By weight” always goes per pound."), items: CLASE(E2).map(([k, l]) => chip(l, f.sk === k, () => clase(k))) } as Bloque] : []),
          { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: !f.nameEs.trim(), onClick: enviar }, { l: E2("Cancelar", "Cancel"), icon: "close", onClick: salir }] }]} />
      </div>);
  }
  if (ed?.t === "pl") {
    const f = ed.f, set = (x: Partial<DraftPl>) => setEd({ t: "pl", f: { ...f, ...x } });
    const q = [0, 1, 2].map((i) => f.q[i] ?? ["", ""]) as [string, string][];
    const setQ = (i: number, j: 0 | 1, v: string) => set({ q: q.map((x, n): [string, string] => (n === i ? (j === 0 ? [v, x[1]] : [x[0], v]) : x)) });
    const preguntas = q.filter((x) => x[0].trim()).map((x) => ({ es: x[0].trim(), en: x[1].trim() || x[0].trim() }));
    const a = { ...f.a } as Record<string, unknown>; if (f.w) a.w = f.w; else delete a.w;
    const sym = Array.isArray(f.a.sym) ? f.a.sym.map(String) : [], esGrua = f.k === "grua" && !!d.urg?.length;
    if (!esGrua) { const r = sym.filter((x) => !x.startsWith("u:")); if (r.length) a.sym = r; else delete a.sym; }
    const enviar = () => setConf({
      titulo: f.id ? E2(`Servicio «${f.nameEs}»`, `Service “${f.nameEs}”`) : E2("Nuevo servicio sugerido", "New suggested service"), cta: E2("Guardar", "Save"),
      sub: f.id ? E2("Los servicios que cada negocio ya creó con este no cambian. Queda en la auditoría.", "Services each business already created from this one don’t change. It stays in the audit log.") : E2("Entra al final de la lista y los negocios lo ven como sugerido. Sin precio: lo pone cada negocio.", "It goes at the end of the list and businesses see it as suggested. No price: each business sets its own."),
      nota: "interna", hacer: (m) => { const datos = { name: { es: f.nameEs, en: f.nameEn.trim() || f.nameEs }, desc: { es: f.descEs, en: f.descEn }, k: f.k, dur: f.dur.trim(), a, preguntas, coordina: f.coordina };
        return f.id ? plantillaEditar(f.id, datos, m) : plantillaAgregar(d.id, datos, m); },
    });
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}>
        <PanelBloques bloques={[{ ...cabeza, onBack: salir, eye: f.id ? E2("SERVICIO SUGERIDO · EDITAR", "SUGGESTED SERVICE · EDIT") : E2("SERVICIO SUGERIDO · NUEVO", "SUGGESTED SERVICE · NEW") },
          { type: "field", k: E2("NOMBRE · ESPAÑOL", "NAME · SPANISH"), val: f.nameEs, onChange: (v) => set({ nameEs: v }), max: 60, count: `${f.nameEs.length}/60` },
          { type: "field", k: E2("NOMBRE · INGLÉS", "NAME · ENGLISH"), val: f.nameEn, onChange: (v) => set({ nameEn: v }), max: 60, count: `${f.nameEn.length}/60` },
          { type: "field", k: E2("DESCRIPCIÓN · ESPAÑOL", "DESCRIPTION · SPANISH"), val: f.descEs, onChange: (v) => set({ descEs: v }), area: true, rows: 2, max: 200, count: `${f.descEs.length}/200` },
          { type: "field", k: E2("DESCRIPCIÓN · INGLÉS", "DESCRIPTION · ENGLISH"), val: f.descEn, onChange: (v) => set({ descEn: v }), area: true, rows: 2, max: 200, count: `${f.descEn.length}/200` },
          { type: "chips", k: E2("CÓMO SE COBRA", "HOW IT IS CHARGED"), items: (p?.kinds ?? []).map((x) => chip(kn(x), f.k === x, () => set({ k: x }))) },
          cajaCantidad(E2, { k: E2("DURACIÓN · MINUTOS (5 A 480)", "DURATION · MINUTES (5 TO 480)"), val: f.dur, decimales: 0, cero: false, onChange: (v) => set({ dur: v }) }),
          { type: "chips", k: E2("DÓNDE SE HACE", "WHERE IT IS DONE"), items: DONDE(E2).map(([v, l]) => chip(l, f.w === v, () => set({ w: v }))) },
          ...(esGrua ? [{ type: "chips", k: E2("PARA QUÉ URGENCIA ES", "WHICH EMERGENCY IT IS FOR"), help: E2("El servicio que se cree con este sugerido solo recibe estas urgencias. Sin marcar, ninguna.", "A service created from this suggestion only gets these emergencies. Unmarked, none."),
            items: d.urg!.map((x) => chip(en ? x.en : x.es, sym.includes(x.k), () => { const r = sym.includes(x.k) ? sym.filter((y) => y !== x.k) : [...sym, x.k]; const b = { ...f.a }; if (r.length) b.sym = r; else delete b.sym; set({ a: b }); })) } as Bloque] : []),
          { type: "chips", k: E2("SE COORDINA POR TELÉFONO", "COORDINATED BY PHONE"), items: [chip(E2("Sí", "Yes"), f.coordina, () => set({ coordina: true })), chip(E2("No, se reserva en línea", "No, booked online"), !f.coordina, () => set({ coordina: false }))] },
          { type: "group", k: E2("PREGUNTAS AL CLIENTE · HASTA 3", "QUESTIONS FOR THE CUSTOMER · UP TO 3") },
          ...q.flatMap(([es, e], i): Bloque[] => [
            { type: "field", k: E2(`PREGUNTA ${i + 1} · ESPAÑOL`, `QUESTION ${i + 1} · SPANISH`), val: es, onChange: (v) => setQ(i, 0, v), max: 200 },
            { type: "field", k: E2(`PREGUNTA ${i + 1} · INGLÉS`, `QUESTION ${i + 1} · ENGLISH`), val: e, onChange: (v) => setQ(i, 1, v), max: 200 }]),
          { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: !f.nameEs.trim() || !f.k, onClick: enviar }, { l: E2("Cancelar", "Cancel"), icon: "close", onClick: salir }] }]} />
      </div>);
  }

  /* ── El control: de un sugerido (plantillaControl) o de la subcategoría entera, con su plazo (subControl) ── */
  if (ed?.t === "ctl") {
    const f = ed.f, set = (x: Partial<DraftCtl>) => setEd({ ...ed, f: { ...f, ...x } }), t = ed.id ? d.plantillas.find((x) => x.id === ed.id) : null, deSub = ed.id === null;
    const quien = t ? (en ? t.name.en || t.name.es : t.name.es) : nombre, clases = Object.keys(PERMISO_ETIQ).filter((k) => k !== "licor");
    const listo = f.control === "normal" || ((f.control !== "permiso" || !!f.need) && ((deSub && f.control === "permiso") || (f.es.trim().length >= 5 && f.en.trim().length >= 5)));
    const opcion = (k: Control, l: string) => chip(l, f.control === k, () => set({ control: k }));
    const enviar = () => setConf({ titulo: E2(`Cambiar el control de «${deSub ? d.es : t?.name.es ?? ""}»`, `Change the control of “${quien}”`), cta: E2("Cambiar", "Change"), peligro: f.control !== "normal",
      sub: deSub && !d.catalogOn ? E2("La categoría está apagada: empezará a valer al encenderla, para lo que se cree desde entonces. Queda en la auditoría.", "The category is off: it will apply once it is turned on, to what is created from then on. It stays in the audit log.") : deSub && f.control === "abogado" ? E2("Desde ahora nadie agrega esta subcategoría ni sus sugeridos, y lo que se cree ahí no sale ni se reserva. Queda en la auditoría.", "From now on nobody can add this subcategory or its suggestions, and what is created there doesn’t show and can’t be booked. It stays in the audit log.") : deSub && f.control === "normal" ? E2("Vuelve a ofrecerse como las demás, también lo que no salía por su control. Queda en la auditoría.", "It is offered like the others again, including what wasn’t showing because of its control. It stays in the audit log.") : deSub ? E2("Vale desde ahora para lo que se cree en esta subcategoría, también lo escrito a mano. Queda en la auditoría.", "It applies from now on to what is created in this subcategory, including handwritten items. It stays in the audit log.") : E2(`Vale desde ahora, también para lo que ya crearon${t?.usos ? ` (${nUsan(t.usos)})` : ""}. Queda en la auditoría.`, `It applies from now on, also to what was already created${t?.usos ? ` (${nUsan(t.usos)})` : ""}. It stays in the audit log.`),
      nota: "interna", hacer: async (m) => { const r = deSub ? await subControl(d.id, { control: f.control, need: f.need, gracia: f.gracia, razon: { es: f.es, en: f.en } }, m) : await plantillaControl(ed.id!, { control: f.control, need: f.need, razon: { es: f.es, en: f.en } }, m); if (r.ok) setEd(null); return r; } });
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}>
        <PanelBloques bloques={[{ ...cabeza, onBack: salir, eye: deSub ? E2("CONTROL DE LA SUBCATEGORÍA", "SUBCATEGORY CONTROL") : E2("CONTROL DEL SUGERIDO", "SUGGESTION CONTROL"), t: quien },
          { type: "chips", k: E2("CÓMO SE OFRECE", "HOW IT IS OFFERED"), items: [opcion("normal", E2("Normal", "Normal")), opcion("permiso", E2("Pide permiso", "Needs a permit")), opcion("abogado", E2("Lo revisa un abogado", "Under legal review"))] },
          ...(f.control === "permiso" ? [{ type: "chips", k: E2("QUÉ PERMISO", "WHICH PERMIT"), items: clases.map((k) => chip(permisoL(k, en), f.need === k, () => set({ need: k }))) } as Bloque,
            ...(f.need && !conRegla(f.need) ? [{ type: "note", tone: "warn", icon: "lock", t: deSub ? E2("Ningún estado tiene regla para este permiso: lo nuevo de esta subcategoría no saldrá en ninguna parte hasta que haya una (Catálogo › Permisos por estado).", "No state has a rule for this permit: anything new in this subcategory won’t show anywhere until there is one (Catalog › Permits by state).") : E2("Ningún estado tiene regla para este permiso: quedará apagado hasta que haya una (Catálogo › Permisos por estado).", "No state has a rule for this permit: it will stay off until there is one (Catalog › Permits by state).") } as Bloque] : [])] : []),
          ...(deSub && f.control !== "normal" ? [{ type: "field", k: E2("PLAZO PARA LO YA PUBLICADO", "DEADLINE FOR WHAT’S ALREADY LISTED"), val: f.gracia, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (v: string) => set({ gracia: fechaTecleada(v) }), help: E2("Lo publicado antes sigue saliendo hasta el final de ese día. Vacío: sin límite.", "What was listed before keeps showing until the end of that day. Empty: no limit.") } as Bloque] : []),
          ...((deSub ? f.control === "abogado" : f.control !== "normal") ? [{ type: "field", k: E2("POR QUÉ · ESPAÑOL", "WHY · SPANISH"), val: f.es, onChange: (v: string) => set({ es: v }), area: true, rows: 2, max: 300, count: `${f.es.length}/300` } as Bloque, { type: "field", k: E2("POR QUÉ · INGLÉS", "WHY · ENGLISH"), val: f.en, onChange: (v: string) => set({ en: v }), area: true, rows: 2, max: 300, count: `${f.en.length}/300` } as Bloque] : []),
          { type: "acts", items: [{ l: E2("Cambiar el control", "Change the control"), v: "action", icon: "check", off: !listo, onClick: enviar }, { l: E2("Cancelar", "Cancel"), icon: "close", onClick: salir }] }]} />
      </div>);
  }

  /* ── Un sugerido entero, solo lectura (CA-7a): lo que aprobó el fundador, para revisarlo antes de encender la categoría ── */
  if (ed?.t === "ver") {
    const t = d.plantillas.find((x) => x.id === ed.id), L = (x: Bi) => (en ? x.en || x.es : x.es);
    if (t) return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}>
        <PanelBloques bloques={[{ ...cabeza, onBack: salir, eye: E2("SERVICIO SUGERIDO", "SUGGESTED SERVICE"), t: L(t.name), s: `${nombre} · ${en ? t.name.es : t.name.en || t.name.es}` },
          ...(t.control !== "normal" ? [{ type: "note", tone: "warn", icon: "lock", t: `${controlTag(t.control, E2)}${t.permiso ? ` · ${permisoL(t.permiso, en)}` : ""}. ${t.motivo ? L(t.motivo) : ""} ${sigueApagado(t.control, t.permiso)}` } as Bloque] : []),
          ...(encender ? [{ type: "acts", items: [{ l: E2("Cambiar el control", "Change the control"), v: "secondary", icon: "lock", onClick: () => setEd(ctlDe(t)) }] } as Bloque] : []),
          { type: "kv", cols: desk ? 2 : 1, items: [
            { k: E2("QUÉ ES", "WHAT IT IS"), v: L(t.desc) || "—" }, { k: E2("SECCIÓN", "SECTION"), v: t.seccion ? L(t.seccion) : "—" },
            { k: E2("CÓMO SE COBRA", "HOW IT IS CHARGED"), v: t.mod === "svc" ? `${kn(t.k)}${uniDe(t, !en) ? ` · ${E2("por", "per")} ${uniDe(t, !en)}` : ""}` : MODL(E2)[t.mod] }, { k: E2("DURACIÓN", "DURATION"), v: t.dur ? `${t.dur} min` : "—" },
            ...(t.k === "plan" ? [{ k: E2("CADA CUÁNTO", "HOW OFTEN"), v: cadaL(t.cada, E2) }] : []),
            { k: E2("LO BUSCAN COMO", "PEOPLE SEARCH IT AS"), v: t.alias.join(" · ") || "—" }, { k: E2("MARCAS", "MARKS"), v: t.marcas.map((m) => marcaL(m, en)).join(" · ") || "—" }, ...(t.edad ? [{ k: E2("EDAD MÍNIMA", "MINIMUM AGE"), v: E2(`${t.edad} años`, `${t.edad} years`) }] : [])] },
          ...(t.aviso ? [{ type: "note", tone: "info", icon: "warning", t: `${E2("Aviso para el cliente", "Notice for the customer")}: ${L(t.aviso)}` } as Bloque] : []),
          ...(t.preguntas.length ? [{ type: "group", k: E2("PREGUNTAS AL CLIENTE", "QUESTIONS FOR THE CUSTOMER") } as Bloque, { type: "rows", items: t.preguntas.map((x, i) => ({ key: `q${i}`, icon: "edit", t: L(x), s: en ? x.es : x.en, chev: false })) } as Bloque] : []),
          ...(t.opts.length ? [{ type: "group", k: E2("OPCIONES DE LA LISTA", "OPTIONS IN THE LIST") } as Bloque,
            { type: "note", tone: "info", icon: "grid", t: E2("Guardadas para cuando el negocio pueda ponerle precio a cada opción. Hoy no se copian a su servicio.", "Saved for when the business can price each option. Today they aren’t copied to its service.") } as Bloque,
            { type: "rows", items: t.opts.map((g, i) => ({ key: `o${i}`, icon: "filter", t: L(g.t), s: g.o.map((o) => L(o.n)).join(" · "), chev: false })) } as Bloque] : [])]} />
      </div>);
  }

  /* ── La ficha ── */
  const apagar = (t: PlantillaAdmin) => (!puede ? sinPermiso : !t.on && !conExp ? () => setToast(E2("Enciende primero la experiencia de la categoría.", "Turn on the category’s experience first.")) : t.on
    ? () => setConf({ titulo: E2(`¿Apagar «${t.name.es}»?`, `Turn off “${en ? t.name.en || t.name.es : t.name.es}”?`), cta: E2("Apagar", "Turn off"), peligro: t.usos > 0,
        sub: t.usos ? E2(`${nNeg(t.usos)} lo usan: lo que ya crearon se queda; deja de sugerirse a los demás.`, `${nNeg(t.usos)} use it: what they already created stays; it stops being suggested to others.`) : E2("Nadie lo usa hoy. Deja de sugerirse.", "No one uses it today. It stops being suggested."), nota: "interna", hacer: (m) => plantillaEstado(t.id, false, m) })
    : () => setConf({ titulo: E2(`¿Por qué vuelve «${t.name.es}»?`, `Why is “${en ? t.name.en || t.name.es : t.name.es}” coming back?`), cta: E2("Encender", "Turn on"), nota: "interna", hacer: (m) => plantillaEstado(t.id, true, m) }));
  const mover = (t: PlantillaAdmin, dir: 1 | -1) => () => setConf({ titulo: E2(`${dir < 0 ? "Subir" : "Bajar"} «${t.name.es}»`, `Move “${en ? t.name.en || t.name.es : t.name.es}” ${dir < 0 ? "up" : "down"}`), cta: E2("Cambiar el orden", "Change the order"), nota: "interna", hacer: (m) => plantillaMover(t.id, dir, m) });
  const dondeL = Object.fromEntries(DONDE(E2));
  const perfilKv: Bloque | null = p ? { type: "kv", cols: desk ? 3 : 1, items: [
    { k: E2("FAMILIA", "FAMILY"), v: F[p.familia] ?? p.familia }, { k: E2("BOTÓN PRINCIPAL", "MAIN BUTTON"), v: C[p.cta] ?? p.cta }, { k: E2("CÓMO SE COBRA", "HOW IT IS CHARGED"), v: p.kinds.map(kn).join(" · ") || E2("Solo productos", "Products only") },
    { k: E2("QUÉ SE LE PIDE AL CLIENTE", "WHAT THE CUSTOMER IS ASKED"), v: [...ASK.filter(pideOk).map((k) => `${askL(k, en)}: ${P[p.ask[k] ?? "no"].toLowerCase()}`), p.ask.sintomas ? askL("sintomas", en) : "", p.ask.seguro ? askL("seguro", en) : "", p.ask.pq ? `${askL("pq", en)}: ${PQ_ETIQ[p.ask.pq][en ? "en" : "es"].toLowerCase()}` : ""].filter(Boolean).join(" · ") },
    { k: E2("DATOS QUE LLENA EL NEGOCIO", "WHAT THE BUSINESS FILLS IN"), v: p.biz.map((k) => claveL(k, en, d.etq)).join(" · ") || "—" }, { k: E2("QUIÉN ATIENDE", "WHO SERVES"), v: p.equipo ? (en ? p.equipo.en || p.equipo.es : p.equipo.es) : "—" },
    ...(p.camino ? [{ k: E2("CAMINO", "PATH"), v: CAMINO_ETIQ[p.camino][en ? "en" : "es"] }] : []),
    ...(p.edad ? [{ k: E2("EDAD MÍNIMA", "MINIMUM AGE"), v: E2(`${p.edad} años: se confirma al reservar`, `${p.edad}: confirmed when booking`) }] : [])] } : null;
  const crear = conExp && fam0 ? () => setEd({ t: "perfil", f: draftPerfil(null, kindsOk, fam0) }) : undefined;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 1120 }}>
      {d.cat === "NEG-AUTO" ? <PanelBloques bloques={actividadBloques(d, E2)} /> : null}
      <PanelBloques bloques={[cabeza,
        ...(p && !conExp ? [{ type: "note", tone: "info", icon: "lock", t: E2("La experiencia de esta categoría está apagada: ningún negocio ni cliente ve nada de esto. Revísala aquí; se edita cuando un Admin encienda la categoría.", "This category’s experience is off: no business or customer sees any of this. Review it here; it can be edited once an Admin turns the category on.") } as Bloque] : []),
        { type: "group", k: E2("CÓMO SE COMPORTA", "HOW IT BEHAVES"), first: true },
        ...(perfilKv ? [perfilKv, ...(edita ? [{ type: "acts", items: [{ l: E2("Editar cómo se comporta", "Edit how it behaves"), v: "action", icon: "edit", onClick: () => setEd({ t: "perfil", f: draftPerfil(p, kindsOk) }) }] } as Bloque] : [])]
          : [{ type: "empty", icon: "grid", t: E2("Sin experiencia propia: se comporta como la categoría", "No experience of its own: it behaves like the category"),
              s: !conExp ? E2("Esta categoría todavía no tiene experiencia por subcategoría.", "This category does not have experience by subcategory yet.") : fam0 ? E2("Puedes crearla: elige su familia, su botón y cómo se cobra.", "You can create it: pick its family, its button and how it is charged.") : E2("Esta categoría todavía no tiene familias de experiencia.", "This category has no experience families yet."),
              ...(puede && crear ? { cta: E2("Crear experiencia", "Create experience"), onCta: crear } : {}) } as Bloque])]} />
      {/* C-0a · También sin experiencia propia: el control es de la subcategoría, no de su perfil. */}
      {p || d.control || encender ? <PanelBloques bloques={[{ type: "group", k: E2("CONTROL DE LA SUBCATEGORÍA", "SUBCATEGORY CONTROL") },
          d.control?.control === "abogado" ? { type: "note", tone: "warn", icon: "lock", t: `${controlTag("abogado", E2)}. ${d.control.motivo ? (en ? d.control.motivo.en || d.control.motivo.es : d.control.motivo.es) : ""} ${!d.catalogOn ? E2("La categoría está apagada: al encenderla, esta subcategoría se queda apagada.", "The category is off: when it is turned on, this subcategory stays off.") : E2("Nadie la agrega ni agrega sus sugeridos, y lo nuevo no sale ni se reserva.", "Nobody can add it or its suggestions, and anything new doesn’t show and can’t be booked.")} ${plazoL(d.control.gracia)}` }
            : d.control?.control === "permiso" ? { type: "note", tone: "warn", icon: "law", t: `${E2("Todo lo que se ofrece aquí pide", "Everything offered here needs")}: ${permisoL(d.control.permiso ?? "", en)}. ${dondeSeComprueba(d.estadosControl, E2, en)} ${!d.catalogOn ? E2("La categoría está apagada: hoy no se pide a nadie; empezará a pedirse al encenderla.", "The category is off: nobody is asked for it today; it will be required once the category is turned on.") + " " : ""}${plazoL(d.control.gracia)}` }
            : { type: "note", tone: "info", icon: "info", t: E2("Esta subcategoría entera no tiene control. Cada sugerido puede tener el suyo.", "This whole subcategory has no control. Each suggestion can have its own.") },
          ...(encender ? [{ type: "acts", items: [{ l: d.control ? E2("Cambiar el control o el plazo", "Change the control or the deadline") : E2("Poner un control a toda la subcategoría", "Set a control on the whole subcategory"), v: "secondary", icon: "lock", onClick: () => setEd(ctlSub()) }] } as Bloque] : [])]} /> : null}
      {p ? <>
        <PanelBloques bloques={[{ type: "group", k: `${d.modulos.includes("svc") ? E2("SERVICIOS SUGERIDOS", "SUGGESTED SERVICES") : E2("PRODUCTOS SUGERIDOS", "SUGGESTED PRODUCTS")} · ${d.plantillas.filter((t) => t.on).length}/${d.plantillas.length}` },
          { type: "note", tone: "info", icon: "grid", t: E2("Sin precio: cada negocio pone el suyo. Apagar un servicio solo deja de sugerirlo; lo que los negocios ya crearon se queda.", "No price: each business sets its own. Turning a service off only stops suggesting it; what businesses already created stays.") },
          ...(nControl ? [{ type: "note", tone: "warn", icon: "lock", t: nControl === 1 ? E2("1 está apagado porque pide un permiso o lo revisa un abogado: abajo dice por qué.", "1 is off because it needs a permit or is under legal review: the reason is below.") : E2(`${nControl} están apagados porque piden un permiso o los revisa un abogado: abajo dice por qué.`, `${nControl} are off because they need a permit or are under legal review: the reason is below.`) } as Bloque] : []),
          ...(edita ? [{ type: "acts", items: [
            ...(d.modulos.includes("svc") && p.kinds.length ? [{ l: E2("Agregar servicio", "Add service"), v: "action", icon: "plus", onClick: () => setEd({ t: "pl", f: draftPl(null, p.kinds) }) }] : []),
            ...(d.modulos.includes("menu") ? [{ l: E2("Agregar plato", "Add dish"), v: d.modulos.includes("svc") && p.kinds.length ? "secondary" : "action", icon: "plus", onClick: () => setEd({ t: "pl", f: draftPl(null, [], "menu") }) }] : []),
            ...(d.modulos.includes("shop") ? [{ l: E2("Agregar producto", "Add product"), v: (d.modulos.includes("svc") && p.kinds.length) || d.modulos.includes("menu") ? "secondary" : "action", icon: "plus", onClick: () => setEd({ t: "pl", f: draftPl(null, [], "shop") }) }] : [])] } as Bloque] : [])]} />
        {d.plantillas.length ? <PanelBloques bloques={[{ type: "rows", cols: desk ? "repeat(auto-fill,minmax(420px,1fr))" : undefined, items: d.plantillas.map((t, i) => { const fijo = t.control !== "normal", abre = puedeEncender(t), det = [t.seccion ? (en ? t.seccion.en || t.seccion.es : t.seccion.es) : "", t.mod === "svc" ? kn(t.k) : `${MODL(E2)[t.mod]} · ${UNIDAD(E2).find(([u]) => u === t.unit)?.[1] ?? t.unit ?? ""}${t.sk ? ` · ${CLASE(E2).find(([k]) => k === t.sk)?.[1] ?? t.sk}` : ""}`, t.dur ? `${t.dur} min` : "", t.a.w ? dondeL[t.a.w] ?? "" : "", t.preguntas.length ? `${t.preguntas.length} ${t.preguntas.length === 1 ? E2("pregunta", "question") : E2("preguntas", "questions")}` : "",
            t.name.en && t.name.en !== t.name.es ? (en ? t.name.es : t.name.en) : "", t.usos ? nUsan(t.usos) : E2("sin negocios", "no businesses")].filter(Boolean).join(" · "); return {
          // Lo que pide permiso o abogado lleva interruptor solo cuando se puede encender (su clase tiene regla y quien mira puede: cat:encender); siempre dice su motivo en la fila.
          key: t.id, icon: fijo ? "lock" : "grid", t: en ? t.name.en || t.name.es : t.name.es, dim: !fijo && !t.on, chev: false, ...(fijo && !t.on && !abre ? {} : { tgOn: t.on, onTg: apagar(t) }),
          s: fijo ? `${t.permiso ? `${permisoL(t.permiso, en)}. ` : ""}${t.motivo ? (en ? t.motivo.en || t.motivo.es : t.motivo.es) : ""}` : det, m: fijo ? (desk ? det : `${controlTag(t.control, E2)} · ${det}`) : undefined, mFg: fijo && !desk ? "var(--tl-ink)" : undefined,
          tag: t.on || (fijo && !desk) ? null : controlTag(t.control, E2), tone: t.control === "normal" ? "danger" : "ink",
          acts: [{ l: E2("Ver", "View"), icon: "search", onClick: () => setEd({ t: "ver", id: t.id }) }, ...(encender ? [{ l: E2("Control", "Control"), icon: "lock", onClick: () => setEd(ctlDe(t)) }] : []), ...(!edita ? [] : [{ l: E2("Editar", "Edit"), icon: "edit", onClick: () => setEd({ t: "pl", f: draftPl(t, p.kinds) }) },
            ...(i > 0 ? [{ l: E2("Subir", "Up"), onClick: mover(t, -1) }] : []), ...(i < d.plantillas.length - 1 ? [{ l: E2("Bajar", "Down"), icon: "chevronDown", onClick: mover(t, 1) }] : [])])],
        }; }) }]} /> : <PanelBloques bloques={[{ type: "empty", icon: "grid", t: E2("Sin servicios sugeridos", "No suggested services"), s: E2("Agrega el primero.", "Add the first one.") }]} />}
      </> : null}
      <PanelBloques bloques={[{ type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {d.historial.length
        ? <A.AuditLog rows={d.historial.slice(0, 8).map((x) => ({ who: x.quien ?? E2("Equipo", "Team"), initials: (x.quien ?? "E").slice(0, 1), action: VERBO_SUB(E2)[x.action] ?? x.action, before: val(x.before), after: val(x.after), why: x.reason ?? undefined, when: hace(x.at, ahora, E2) }))} />
        : <A.AdminNote tone="info" icon="folder">{E2("Nadie del equipo ha hecho cambios aquí todavía.", "No one on the team has made changes here yet.")}</A.AdminNote>}
    </div>);
}

/* E-2 · La actividad de la subcategoría (30 días, sin las de ejemplo, con el mínimo de casos: una cifra chica sale «menos de N») y los enlaces a Analítica
   › Hogar y Auto y a las colas filtradas por ella. Comparado con Yelp for Business y Thumbtack Pro (el embudo por servicio a un toque de la ficha). */
function actividadBloques(d: SubExp, E2: EF): Bloque[] {
  const go = (u: string) => () => { window.location.href = u; };
  const links: Bloque = { type: "acts", items: [
    { l: E2("Ver en Analítica", "See in Analytics"), v: "secondary", icon: "grid", onClick: go(`/admin/analitica?tab=ha&sub=${encodeURIComponent(d.id)}`) },
    { l: E2("Sus cotizaciones", "Its quotes"), v: "secondary", icon: "quote", onClick: go(`/admin/colas/cotizaciones?sub=${encodeURIComponent(d.id)}`) },
    ...(["NEG-AUTO-33", "NEG-AUTO-34", "NEG-AUTO-35"].includes(d.id) ? [{ l: E2("Sus urgencias", "Its emergencies"), v: "secondary", icon: "truck", onClick: go(`/admin/colas/urgencias?sub=${encodeURIComponent(d.id)}`) }] : []),
    { l: E2("Sus citas", "Its bookings"), v: "secondary", icon: "calendar", onClick: go(`/admin/transacciones?tab=auto&sub=${encodeURIComponent(d.id)}`) }] };
  const a = d.actividad, n = d.minCasos ?? 0, c = (v: number | null | undefined) => (v == null ? E2(`menos de ${n}`, `under ${n}`) : String(v));
  if (!a) return [{ type: "group", k: E2("ACTIVIDAD · 30 DÍAS", "ACTIVITY · 30 DAYS"), first: true }, links];
  return [{ type: "group", k: E2("ACTIVIDAD · 30 DÍAS", "ACTIVITY · 30 DAYS"), first: true },
    { type: "kv", cols: 4, items: [{ k: E2("CITAS", "BOOKINGS"), v: c(a.citas) }, { k: E2("COTIZACIONES", "QUOTES"), v: c(a.pq) }, { k: E2("FLOTAS", "FLEETS"), v: c(a.flota) }, { k: E2("TRASLADOS", "TRANSPORT"), v: c(a.tr) },
      { k: E2("PIEZAS", "PARTS"), v: c(a.pz) }, { k: E2("URGENCIAS", "EMERGENCIES"), v: c(a.em) }, { k: E2("A CITA O APARTADO", "TO BOOKING OR HOLD"), v: a.conv == null ? "—" : `${a.conv} %` },
      { k: E2("RESPUESTA MEDIANA", "MEDIAN REPLY"), v: a.resp_min == null ? "—" : `${a.resp_min} min` }, { k: E2("NEGOCIOS ACTIVOS", "ACTIVE BUSINESSES"), v: `${a.negocios} (${a.pro} Pro)` }] },
    { type: "note", tone: "info", icon: "shield", t: E2(`Sin las de ejemplo. Una cifra con menos de ${n} casos no se muestra.`, `Sample data excluded. A figure with fewer than ${n} cases is not shown.`) }, links];
}
