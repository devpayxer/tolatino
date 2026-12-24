import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { autoPorSub } from "@/lib/admin-analitica";
import { categoriaAdmin, categoriasAdmin, subExperiencia, filtrosAdmin, frasesViviendaJusta, cargoDealer, historial, historialModulos, limitesPlan, moduloAdmin, modulosAdmin, segurosAdmin, SIN_POR_PAGINA, sinOferta, sinonimos } from "@/lib/admin-catalogo";
import { permisosAdmin } from "@/lib/admin-permisos";
import { alcoholCatalogo } from "@/lib/admin-alcohol";
import { Catalogo, type DatosCatalogo } from "../Catalogo";

/* ADM-CAT · Catálogo. ?tab= cats | syn | nosup | filt | mod | seg | vj | dealer | alc | perm · ?c= detalle de una categoría · ?s= la experiencia y los servicios de una subcategoría · ?f= sus filtros · ?m= un módulo. */
const TABS = new Set(["cats", "syn", "nosup", "filt", "mod", "seg", "vj", "cuota", "reglasviv", "dealer", "etq", "alc", "perm"]);
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("cat", "ver");
  const sp = await searchParams;
  const puede = s.puede("cat", "editar");
  // A2 · «Experiencia y servicios» de una subcategoría: ?s= (la categoría sigue en ?c= para volver).
  if (sp.s) {
    const sub = await subExperiencia(sp.s);
    if (!sub) notFound();
    // E-2 · Su actividad de 30 días (la misma consulta agrupada de Analítica › Hogar y Auto, por la base de análisis y con el mínimo de casos), solo para
    // quien ve Analítica; con enlaces a la analítica y a las colas filtradas.
    if (sub.cat === "NEG-AUTO" && s.puede("analit", "ver")) {
      const a = await autoPorSub(s, 30);
      return <Catalogo d={{ tab: "cats", puede, encender: puede && s.puede("cat", "encender"), sub: { ...sub, actividad: a.filas.find((x) => x.sub === sub.id) ?? null, minCasos: a.min } }} />;
    }
    return <Catalogo d={{ tab: "cats", puede, encender: puede && s.puede("cat", "encender"), sub }} />;
  }
  if (sp.c) {
    const cat = await categoriaAdmin(sp.c);
    if (!cat) notFound();
    // CA-4 · cat:encender (0523, solo Admin): el interruptor de la experiencia y el tipo de cada subcategoría.
    return <Catalogo d={{ tab: "cats", puede, encender: puede && s.puede("cat", "encender"), cat }} />;
  }
  if (sp.f) {
    const filt = await filtrosAdmin(sp.f);
    if (!filt) notFound();
    return <Catalogo d={{ tab: "filt", puede, filt }} />;
  }
  // 9n · Un módulo: activo por ciudad y sus límites del plan.
  if (sp.m) {
    const [mod, limites] = await Promise.all([moduloAdmin(sp.m), limitesPlan()]);
    if (!mod) notFound();
    return <Catalogo d={{ tab: "mod", puede, mod, limites: { filas: limites.filter((l) => l.mods.includes(mod.key)), admin: s.role === "admin" && puede } }} />;
  }
  const tab = TABS.has(sp.tab ?? "") ? sp.tab! : "cats";
  const d: DatosCatalogo = { tab, puede };
  if (tab === "cats" || tab === "filt") d.cats = await categoriasAdmin();
  if (tab === "syn") {
    const q = (sp.q ?? "").slice(0, 60), pag = Math.min(100, Math.max(1, Number(sp.pag) || 1));
    const [r, h] = await Promise.all([sinonimos(q, pag), historial(["synonym"], null)]);
    d.sin = { ...r, q, pag, porPagina: SIN_POR_PAGINA, historial: h };
  }
  if (tab === "nosup") d.nosup = await sinOferta(s);
  // 9n · Módulos y Free/Pro: los límites del plan se leen de Configuración (lib/config.ts) y un Admin los cambia aquí.
  if (tab === "mod") {
    const [mods, limites, h] = await Promise.all([modulosAdmin(), limitesPlan(), historialModulos()]);
    d.mods = mods; d.limites = { filas: limites, admin: s.role === "admin" && puede }; d.histMod = h;
  }
  // Vivienda justa (4ib): la lista la ve quien ve el Catálogo; solo un Admin la cambia.
  if (tab === "vj") d.vj = { ...(await frasesViviendaJusta()), admin: s.role === "admin" };
  // Cargo del dealer (4ic): el tope de PA lo ve quien ve el Catálogo; solo un Admin lo cambia.
  if (tab === "dealer") d.dealer = { ...(await cargoDealer()), admin: s.role === "admin" };
  // Br-1 · Cuota de una casa: la ve quien ve el Catálogo; solo un Admin la cambia.
  if (tab === "cuota") { const { cuotaAdmin } = await import("@/lib/admin-cuota"), [q, h] = await Promise.all([cuotaAdmin(s.role === "admin"), historial(["home_payment"], null)]); d.cuota = { ...q, historial: h }; }
  // Br-2 · Reglas de vivienda por estado: las ve quien ve el Catálogo; solo un Admin las cambia.
  if (tab === "reglasviv") { const { reglasAdmin } = await import("@/lib/admin-vivienda-estado"), [q, h] = await Promise.all([reglasAdmin(s.role === "admin"), historial(["housing_rule"], null)]); d.reglasviv = { ...q, historial: h }; }
  // 9al-7 · Alcohol: reglas por licencia y direcciones sin alcohol; cada cambio lo confirma otra persona del equipo.
  if (tab === "alc") { const [a, h] = await Promise.all([alcoholCatalogo(s), historial(["alcohol_rule", "alcohol_area"], null)]); d.alc = { ...a, historial: h }; }
  // CA-7a · Permisos por estado: quien ve el Catálogo las ve; solo quien enciende categorías (cat:encender) las cambia.
  if (tab === "perm") { const [p, h] = await Promise.all([permisosAdmin(puede && s.puede("cat", "encender"), s.cities), historial(["license_rule"], null)]); d.perm = { ...p, historial: h }; }
  // E-3 · Etiquetas de Auto (ASE, inspector de PA, seguros): quien ve el Catálogo las ve; quien tiene cat:editar las cambia.
  if (tab === "etq") d.etq = { filas: await (await import("@/lib/esp-etiquetas")).etiquetasEsp(), historial: await historial(["esp_label"], null) };
  if (tab === "seg") { const [seg, h] = await Promise.all([segurosAdmin(s.id), historial(["insurer"], null)]); d.seg = { ...seg, historial: h }; }
  return <Catalogo d={d} />;
}
