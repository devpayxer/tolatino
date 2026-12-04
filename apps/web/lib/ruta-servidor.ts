import "server-only";

/* 9w-1 · La ruta que mide el servidor (plan repartidor-envios-mandao.md §2.3; PLAN §6: OSRM propio para las rutas del repartidor). La distancia y el tiempo
   de un viaje que se cobra o se paga salen SOLO de aquí: nunca de lo que diga el teléfono ni de una línea recta (guardián millasDelServidor). La única
   dirección es OSRM_URL (el servicio interno de rutas); sin ella, o si no contesta, no hay ruta y no hay cotización (nada se inventa).
   Puntos: { lat, lng }. Con origen (dónde está el repartidor), la ruta es origen → recogida → entrega y las millas cuentan todo el viaje; el alcance y los
   minutos son del tramo recogida → entrega. */
export type Punto = { lat: number; lng: number };
export type Ruta = { metros: number; viajeMetros: number; viajeSegundos: number };
const base = () => (process.env.OSRM_URL ?? "").replace(/\/+$/, "");
const ESPERA_MS = 4000;

export const puntoValido = (p: unknown): p is Punto => {
  const x = p as Punto | null;
  return !!x && typeof x.lat === "number" && typeof x.lng === "number" && Number.isFinite(x.lat) && Number.isFinite(x.lng)
    && Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180;
};

export async function rutaServidor(recogida: Punto, entrega: Punto, origen: Punto | null = null): Promise<Ruta | null> {
  const b = base();
  if (!b || !puntoValido(recogida) || !puntoValido(entrega) || (origen !== null && !puntoValido(origen))) return null;
  const pts = [...(origen ? [origen] : []), recogida, entrega].map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  try {
    const r = await fetch(b + `/route/v1/driving/${pts}?overview=false&alternatives=false&steps=false`, { signal: AbortSignal.timeout(ESPERA_MS), cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { code?: string; routes?: { distance?: number; legs?: { distance?: number; duration?: number }[] }[] };
    const ru = j.code === "Ok" ? j.routes?.[0] : undefined, legs = ru?.legs ?? [];
    if (!ru || legs.length !== (origen ? 2 : 1)) return null;
    const viaje = legs[legs.length - 1]!, metros = Math.round(Number(ru.distance)), viajeMetros = Math.round(Number(viaje.distance)), viajeSegundos = Math.round(Number(viaje.duration));
    if (![metros, viajeMetros, viajeSegundos].every((n) => Number.isFinite(n) && n >= 0) || viajeMetros > metros) return null;
    return { metros, viajeMetros, viajeSegundos };
  } catch {
    return null;
  }
}

/* 9w-4 · Cuánto tarda cada repartidor en llegar a la recogida (segundos), con la tabla de OSRM: solo ORDENA a los candidatos del despacho (§4.3), nunca
   paga ni cobra. Sin OSRM, o si no contesta, null: el despacho ordena por la distancia que mide la base (y lo dice). Un valor por origen (null si OSRM no
   encontró camino desde ese). */
export async function llegadas(origenes: Punto[], destino: Punto): Promise<(number | null)[] | null> {
  const b = base();
  if (!b || !origenes.length || origenes.length > 25 || !puntoValido(destino) || !origenes.every(puntoValido)) return null;
  const pts = [...origenes, destino].map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  const fuentes = origenes.map((_, i) => i).join(";");
  try {
    const r = await fetch(b + `/table/v1/driving/${pts}?sources=${fuentes}&destinations=${origenes.length}&annotations=duration`, { signal: AbortSignal.timeout(ESPERA_MS), cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { code?: string; durations?: (number | null)[][] };
    if (j.code !== "Ok" || !Array.isArray(j.durations) || j.durations.length !== origenes.length) return null;
    return j.durations.map((fila) => { const s = Array.isArray(fila) ? fila[0] : null; return typeof s === "number" && Number.isFinite(s) && s >= 0 ? Math.round(s) : null; });
  } catch {
    return null;
  }
}
