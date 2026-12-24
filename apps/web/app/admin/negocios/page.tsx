import { conBusqueda } from "@/lib/busqueda";
import { requerir } from "@/lib/admin";
import { leerFiltros, listaNegocios, POR_PAGINA } from "@/lib/admin-negocios";
import { Negocios } from "../Negocios";
import { idioma } from "@/lib/idioma";

/* Nombres cortos de las 17 categorías para las pestañas (adm-data.js CATS[].s). */
const CATS = [["NEG-FOOD", "Comida"], ["NEG-BELL", "Belleza"], ["NEG-AUTO", "Auto"], ["NEG-HOGAR", "Hogar"], ["NEG-NOCHE", "Noche"], ["NEG-MERC", "Mercados"], ["NEG-FIESTA", "Fiestas"],
  ["NEG-SALUD", "Salud"], ["NEG-PRO", "Trámites"], ["NEG-TIENDA", "Tiendas"], ["NEG-TRANS", "Transporte"], ["NEG-EDU", "Cursos"], ["NEG-NINOS", "Niños"], ["NEG-DEPORTE", "Deporte"],
  ["NEG-FE", "Iglesias"], ["NEG-INMUEBLE", "Vivienda"], ["NEG-DEALER", "Carros"]].map(([id, s]) => ({ id: id!, s: s! }));
const CATS_EN: Record<string, string> = { "NEG-FOOD": "Food", "NEG-BELL": "Beauty", "NEG-AUTO": "Auto", "NEG-HOGAR": "Home", "NEG-NOCHE": "Nightlife", "NEG-MERC": "Markets",
  "NEG-FIESTA": "Parties", "NEG-SALUD": "Health", "NEG-PRO": "Paperwork", "NEG-TIENDA": "Stores", "NEG-TRANS": "Transport", "NEG-EDU": "Classes", "NEG-NINOS": "Kids",
  "NEG-DEPORTE": "Sports", "NEG-FE": "Churches", "NEG-INMUEBLE": "Housing", "NEG-DEALER": "Car dealers" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("neg", "ver");
  const sp = conBusqueda("/admin/negocios", await searchParams, s.id);
  const f = leerFiltros(sp);
  // 9n-8 · Vistas del prototipo (secNeg): Lista · Posibles duplicados · Reclamos. Cada vista lee solo lo suyo.
  const vista = sp.vista === "dup" || sp.vista === "rec" || sp.vista === "cx" || sp.vista === "px" ? sp.vista : "lista";
  const D = await import("@/lib/admin-negocios-dup"), P = await import("@/lib/admin-precios");
  const lejos = sp.de === "lejos";
  const [r, n, dup, rec, cx, ncx, px, lx, hx, npx] = await Promise.all([
    listaNegocios(s, vista === "lista" ? f : { ...f, cur: null, ant: [] }),
    D.cuentasVistas(s),
    vista === "dup" ? D.paresDup(s, { cur: sp.cur ?? null }) : null,
    vista === "rec" ? D.vistaReclamos(s, sp.cur ?? null) : null,
    vista === "cx" ? D.vistaCancelaciones(s, sp.cur ?? null) : null, // BX · cancelaciones de pedidos aceptados, la tasa más alta primero
    D.cuentaCancelaciones(s),
    vista === "px" && !sp.item && !lejos ? P.vistaPrecios(s, sp.cur ?? null) : null, // precios que cambiaron diez veces o más; ?item= el historial de uno
    vista === "px" && !sp.item && lejos ? P.vistaLejos(s, sp.cur ?? null) : null, // y los que están muy por encima de lo demás de su negocio
    vista === "px" && sp.item ? P.historialPrecio(s, sp.item) : null,
    P.cuentaPrecios(s),
  ]);
  return <Negocios vista={vista} cuentas={{ ...n, cx: ncx, px: npx }} px={px} lx={lx} hx={hx} item={vista === "px" ? sp.item ?? null : null} dup={dup} rec={rec} cx={cx} filas={r.filas} siguiente={r.siguiente} total={r.total} porCat={r.porCat} cab={r.cab} f={f} cats={(await idioma()) === "en" ? CATS.map((c) => ({ id: c.id, s: CATS_EN[c.id] ?? c.s })) : CATS} porPagina={POR_PAGINA}
    puedeExportar={s.puede("neg", "exportar")} puedeEditar={s.puede("neg", "editar")} />;
}
