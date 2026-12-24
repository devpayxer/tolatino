"use server";
/* 9w-9 · Super Admin › Repartidores › Tarifas (Tarifas-Admin.dc.html): guardar una tarifa nueva, anular la programada, prender o apagar el mal tiempo y
   simular un viaje. El permiso («Planes › aprobar» para cambiar, «Planes › ver» para ver y simular) y la ciudad del rol los vuelve a exigir lib/reparto-tarifas.ts;
   aquí solo se leen los argumentos. Todo cambio de dinero pide su motivo y queda en la auditoría (guardián adminDineroConMotivo). El simulador no
   calcula: llama a simularViaje, que llama a cotizacion_calcular, la cuenta con la que cotiza de verdad (guardián simuladorEsLaCotizacion). */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { anularTarifa, fechaDeLaCiudad, horasValidas, malTiempo, nuevaTarifa, simularViaje, type Pico, type Simulado, type ValoresTarifa, type Zona } from "@/lib/reparto-tarifas";
import { nuevaListaProhibidos, type ItemProhibido } from "@/lib/reparto-prohibidos";
import { nuevaReglaPaga, type ModoPaga } from "@/lib/reparto-paga";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { leerDinero, type CambioPrecio } from "@/lib/dinero-comun";
import { fechaHoraReal, formaDeFecha, NO_EXISTE } from "@/lib/fecha-real";

const listo = () => revalidatePath("/admin/repartidores/tarifas");
const sinSesion = (E2: (a: string, b: string) => string): ResAdm => ({ ok: false, mensaje: E2("Tu sesión no sirve para esto.", "Your session can't do this.") });

/* 10 dic (W4) · Además de los valores: las ventanas de hora pico y las zonas EDITADAS (null = se copian las de la versión anterior) y «desde», la hora de la pared
   de la ciudad («AAAA-MM-DD HH:MM»; vacío = desde ahora). Lo que llega se vuelve a forma aquí (nada se interpreta suelto); la validez de verdad, el permiso, la
   ciudad del rol, el reloj de la base, el motivo y la auditoría los exige nuevaTarifa. */
export type PicoIn = { dias: number[]; desde: string; hasta: string };
export type ZonaIn = { nombre: string; extraCents: number; poligono: { lat: number; lng: number }[] };
export async function tarifaGuardar(ciudad: string, valores: ValoresTarifa, zonaExtraCents: number | null, motivo: string, vista: string | null, desdeLocal: string | null, aPartirDe: string | null = null,
  picos: PicoIn[] | null = null, zonas: ZonaIn[] | null = null, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return sinSesion(E2);
  const c = String(ciudad ?? "");
  let desde: string | null = null;
  if (desdeLocal && String(desdeLocal).trim()) {
    const x = String(desdeLocal).trim();
    if (formaDeFecha(x) && x.length > 10 && !fechaHoraReal(x)) return { ok: false, mensaje: E2(NO_EXISTE.es, NO_EXISTE.en) };
    desde = await fechaDeLaCiudad(c, x);
    if (!desde) return { ok: false, mensaje: E2("Escribe la fecha así: 2026-12-20 14:30 (hora de la ciudad).", "Write the date like this: 2026-12-20 14:30 (city time).") };
  }
  // Sin recortar en silencio: si llegan de más, se rechaza (la pantalla ya los limita).
  if ((Array.isArray(picos) && picos.length > 20) || (Array.isArray(zonas) && (zonas.length > 8 || zonas.some((z) => Array.isArray(z?.poligono) && z.poligono.length > 200))))
    return { ok: false, mensaje: E2("Demasiadas ventanas o zonas (hasta 20 ventanas, 8 zonas y 200 puntos por zona).", "Too many windows or zones (up to 20 windows, 8 zones and 200 points per zone).") };
  const pl: Pico[] | null = Array.isArray(picos) ? picos.map((p) => ({ dias: Array.isArray(p?.dias) ? p.dias.map(Number) : [], desde: String(p?.desde ?? ""), hasta: String(p?.hasta ?? "") })) : null;
  const zl: Zona[] | null = Array.isArray(zonas) ? zonas.map((z) => ({ nombre: String(z?.nombre ?? ""), extraCents: Number(z?.extraCents), poligono: Array.isArray(z?.poligono) ? z.poligono.map((p) => ({ lat: Number(p?.lat), lng: Number(p?.lng) })) : [] })) : null;
  const r = await nuevaTarifa(s, c, valores, String(motivo ?? ""), vista ? String(vista) : null, { desde, aPartirDe: aPartirDe ? String(aPartirDe) : null, zonaExtraCents: zl ? null : zonaExtraCents ?? null, picos: pl, zonas: zl, confirmado: confirmado ?? null });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en), confirma: r.confirma };
  listo();
  return { ok: true, mensaje: E2("Tarifa guardada · ya la ven los repartidores", "Rate saved · drivers see it now") };
}
export async function tarifaAnular(ciudad: string, id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return sinSesion(E2);
  const r = await anularTarifa(s, String(ciudad ?? ""), String(id ?? ""), String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  listo();
  return { ok: true, mensaje: E2("Tarifa programada anulada", "Scheduled rate canceled") };
}
export async function tarifaMalTiempo(ciudad: string, prender: boolean, horas: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return sinSesion(E2);
  // Las horas son un número entero de 1 o 2 cifras tal cual: «.5», «-3», «1h» o vacío no se interpretan (no se limpian caracteres).
  const h = horasValidas(horas);
  if (prender === true && h === null) return { ok: false, mensaje: E2("Escribe las horas como un número entero, de 1 a 24.", "Write the hours as a whole number, from 1 to 24.") };
  const r = await malTiempo(s, String(ciudad ?? ""), prender === true, prender === true ? (h as number) : 0, String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  listo();
  return { ok: true, mensaje: prender ? E2("Mal tiempo prendido", "Bad weather on") : E2("Mal tiempo apagado", "Bad weather off") };
}
/* 9w-12h3 · Lo que no se manda: una versión nueva de la lista de prohibidos y del tope del valor declarado (con motivo y auditoría; lo exige nuevaListaProhibidos). */
export async function prohGuardar(items: ItemProhibido[], maxCents: number, motivo: string, vista: string | null, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return sinSesion(E2);
  const lista = Array.isArray(items) ? items.slice(0, 40).map((i) => ({ k: String(i?.k ?? ""), es: String(i?.es ?? ""), en: String(i?.en ?? "") })) : [];
  const r = await nuevaListaProhibidos(s, lista, Number(maxCents), String(motivo ?? ""), vista ? String(vista) : null, confirmado ?? null);
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en), confirma: r.confirma };
  revalidatePath("/admin/repartidores/prohibidos");
  return { ok: true, mensaje: E2("Lista guardada · quien pida desde ahora la acepta otra vez", "List saved · whoever requests from now on accepts it again") };
}
export async function tarifaSimular(ciudad: string, valores: ValoresTarifa, a: { millas: number; subtotalCents: number; pico: boolean; zona: boolean; zonaExtraCents: number | null; lluvia: boolean; base: string | null }):
  Promise<{ ok: true; nueva: Simulado; actual: Simulado | null } | { ok: false; mensaje: string }> {
  const es = (await idioma()) !== "en", E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  const s = await staff();
  if (!s) return { ok: false, mensaje: sinSesion(E2).mensaje ?? "" };
  const r = await simularViaje(s, String(ciudad ?? ""), valores, { millas: Number(a?.millas), subtotalCents: Number(a?.subtotalCents), pico: a?.pico === true, zona: a?.zona === true,
    zonaExtraCents: a?.zonaExtraCents == null ? null : Number(a.zonaExtraCents), lluvia: a?.lluvia === true, base: a?.base ? String(a.base) : null });
  return r.ok ? r : { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
}

/* Encargo «paga» (BI) · Quién paga el viaje del independiente en los pedidos de una ciudad: el cliente, el negocio, o el negocio hasta un monto. El monto
   llega como lo escribió el equipo («3.50», en dólares) y se pasa a centavos enteros AQUÍ, en el servidor (1 o 2 decimales; nada más se interpreta); los
   límites (0 a $50), el permiso («Planes › aprobar»), la ciudad del rol, el motivo y la auditoría los vuelve a exigir nuevaReglaPaga. */
export async function pagaGuardar(ciudad: string, modo: string, tope: string, motivo: string, vista: string | null, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return sinSesion(E2);
  const m = String(modo ?? "") as ModoPaga, t = String(tope ?? "").trim();
  let centavos = 0;
  if (m === "split") {
    if (!t) return { ok: false, mensaje: E2("Escribe cuánto cubre el negocio en dólares, por ejemplo 3.50.", "Write how much the business covers in dollars, for example 3.50.") };
    const n = leerDinero(t);
    if (!n.ok) return { ok: false, mensaje: E2(n.msg.es, n.msg.en) };
    centavos = n.v;
  }
  const r = await nuevaReglaPaga(s, String(ciudad ?? ""), m, centavos, String(motivo ?? ""), vista ? String(vista) : null, confirmado);
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en), confirma: r.confirma };
  listo();
  return { ok: true, mensaje: E2("Guardado · aplica a los pedidos que se coticen desde ahora", "Saved · it applies to orders quoted from now on") };
}
