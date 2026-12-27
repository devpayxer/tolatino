import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { datosDinero } from "@/lib/admin-dinero";
import { negocio360 } from "@/lib/admin-negocios";
import { colasVisibles } from "@/lib/admin-colas";
import { vendeAlcohol } from "@/lib/admin-alcohol-comun";
import { N360 } from "../../N360";

/* ADM-NEG · 360° de un negocio (pantalla completa, como el prototipo por defecto en Negocios). ?tab= la pestaña.
   Dinero solo sale a quien ve transacciones (tx:ver); sus datos se leen solo en esa pestaña. */
const TABS = new Set(["resumen", "ficha", "vende", "oper", "din", "alc", "equipo", "cont", "confianza", "soporte", "compa"]);
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; k?: string; antes?: string; art?: string }> }) {
  const s = await requerir("neg", "ver");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const n = await negocio360(s, id);
  if (!n) notFound();
  const veDinero = s.puede("tx", "ver");
  const tab = TABS.has(sp.tab ?? "") && ((sp.tab !== "din" && sp.tab !== "oper") || veDinero) ? sp.tab! : "resumen";
  const din = !veDinero ? undefined : tab === "din" ? await datosDinero(s, n.id) : null;
  // 9n-18 · Operación: cifras y operaciones de 90 días (con nombre del cliente y totales: quien ve transacciones, como Dinero).
  const O = await import("@/lib/admin-negocio-oper");
  const operK = sp.k && O.GRUPOS_OPER[sp.k] ? sp.k : "all";
  const oper = !veDinero ? undefined : tab === "oper" ? await O.operacion360(n.id, operK, typeof sp.antes === "string" ? sp.antes : null) : null;
  // 6a · Contenido › Eventos (quien ve Eventos y boletos).
  // 6j · Más las liquidaciones (por estado) y las cancelaciones del organizador.
  const evts = tab === "cont" && s.puede("evt", "ver") ? { ...(await (await import("@/lib/evt-revision")).eventosDeNegocioAdmin(n.id)), ...(await (await import("@/lib/evt-admin")).eventos360(n.id)), puede: { aprobar: s.puede("evt", "aprobar") && !n.suyo, retirar: s.puede("evt", "retirar") && !n.suyo } } : null; // 30 nov (0260) · ni los eventos de su propio negocio
  // 7b · Soporte: los casos que el negocio abrió desde su panel (quien ve Soporte).
  const sop = s.puede("sop", "ver") ? (tab === "soporte" ? await (await import("@/lib/soporte-equipo")).casosDe(s, { negocio: n.id }) : []) : undefined;
  // 7e · El Compa en el panel de este negocio: cifras (quien ve El Compa).
  const cpa0 = s.puede("compa", "ver") ? (tab === "compa" ? await (await import("@/lib/compa/admin-compa")).compaDeNegocio(s, n.id) : null) : undefined;
  const cpa = cpa0 && n.suyo ? { ...cpa0, puedeApagar: false } : cpa0; // 30 nov (0260) · ni apagar El Compa en su propio negocio (compaAutoNegocio lo exige)
  // 9n-8 · Los cambios sensibles que esperan (para no pedirlos dos veces), las categorías (Cambiar categoría) y, en Confianza, sus posibles duplicados.
  const D = await import("@/lib/admin-negocios-dup");
  const [cambios, cats, dups] = await Promise.all([D.cambiosPendientes(s, n.id), D.categorias(), tab === "confianza" ? D.paresDup(s, { negocio: n.id }).then((r) => r.filas) : null]);
  // 9al-7 · Alcohol: la licencia de licor, la pausa y los artículos (solo en las categorías que pueden vender alcohol); se lee solo en esa pestaña.
  // Las mismas categorías que el panel (lib/admin-alcohol-comun.ts › vendeAlcohol: Comida y Mercados; Noche fuera, F5).
  const alc = !vendeAlcohol(n.cat_id) ? undefined : tab === "alc" ? await (await import("@/lib/admin-alcohol")).alcoholDeNegocio(s, n.id, { art: typeof sp.art === "string" ? sp.art : null }) : null;
  // Las mismas reglas que las acciones (app/admin/acciones-alcohol.ts › NEGOCIOS y LICENCIAS: la cola «Licencias» que su rol ve de verdad).
  const alcPuede = { pausar: s.puede("neg", "editar"), revocar: s.puede("colas", "aprobar") && colasVisibles(s).includes("lic") };
  // E-3 · Auto: «24 horas» y la zona en la ficha 360 (admin-negocio-auto.ts).
  const auto = n.cat_id === "NEG-AUTO" ? await (await import("@/lib/admin-negocio-auto")).autoFicha360(n.id) : null;
  // P-3 · Puestos de un mercado de agricultores (para ocultar con motivo); solo en la pestaña Vende.
  const puestos = n.cat_id === "NEG-MERC" && tab === "vende" ? await (await import("@/lib/puestos")).puestosAdmin(s.id, n.id) : null;
  // CTA-2 · Equipo: los traspasos del negocio (se leen solo en esa pestaña).
  const traspasos = tab === "equipo" ? await (await import("@/lib/traspaso")).traspasosDelNegocio(s, n.id) : [];
  return <N360 traspasos={traspasos} puestos={puestos && puestos.length ? puestos : null} auto={auto} n={n} tab={tab} din={din} oper={oper} operK={operK} evts={evts} sop={sop} cpa={cpa} cambios={cambios} cats={cats} dups={dups} alc={alc} alcPuede={alcPuede} />;
}
