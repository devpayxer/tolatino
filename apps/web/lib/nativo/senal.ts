"use client";
/* 8a · La señal, en un solo lugar (guardián senalHonesta): ninguna pantalla lee navigator.onLine ni escucha online/offline por su cuenta.
   - sinRed(): lo que dice el teléfono. Si dice «sin red» (modo avión, sin Wi-Fi ni datos) es verdad; si dice «con red», NO prueba que nuestro
     servidor responda (un portal cautivo, un Wi-Fi sin internet, el servidor caído). En Android lo cuenta la cáscara (RedWebView).
   - haySenal(): la prueba real. Una petición HEAD corta a un archivo estático de NUESTRO servidor (sin cookies, sin caché, con tiempo
     límite; desde una isla, al servidor de la cáscara por urlServidor). Cualquier respuesta del servidor = hay señal. Los service workers
     de /puerta y /cuenta/boletos solo atienden GET: un HEAD nunca sale de su caché.
   - useSenal(): para una pantalla que ofrece «hay señal, abre la app en línea»: null mientras prueba; vuelve a probar al volver la red y
     cada `cada` ms; «sin red» del teléfono apaga al momento.
   - alCambiarRed(): el aviso del teléfono (online/offline) para volver a intentar o anotar; nunca para afirmar que hay señal. */
import { useEffect, useState } from "react";
import { urlServidor } from "./puente";

const PRUEBA = "/assets/logo-tolatino.svg", T_PRUEBA = 4000;

export function sinRed(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/* 12 dic (QA2) · router.refresh() SIN RED recarga la página entera (Next cae a navegación del navegador cuando no puede pedir el árbol) y la deja en
   BLANCO: pasaba en /pedido y /reserva a los 20 s sin señal (su sondeo), y tras cualquier acción que fallaba sin red. Todo refresco de pantalla pasa
   por aquí (guardián refrescoConGuarda); sin red no hace nada y la pantalla se queda como estaba. */
let pendiente: { refresh: () => void } | null = null, esperando = false;
/* 25 dic · Abrir el teléfono desde una acción. En Safari (iPhone, iPad) salir a `tel:` corta lo que la página tiene en vuelo: si el refresco de la acción
   iba en ese momento, Next recargaba la página entera y se perdía lo escrito («No pude entrar» › «Llamar», y el PIN de la llamada). Mientras se sale,
   refrescar(router) espera; se hace una vez, al volver a la app o a los 2 s. Guardián telSinRecargaAntes. */
let saliendo = false, alRegreso: { refresh: () => void } | null = null, reloj: ReturnType<typeof setTimeout> | undefined;
export function abrirTelefono(numero: string): void {
  saliendo = true;
  clearTimeout(reloj);
  document.addEventListener("visibilitychange", regreso);
  reloj = setTimeout(regreso, 2000);
  window.location.href = `tel:${numero}`;
}
function regreso(): void {
  if (document.visibilityState !== "visible") return; // sigue en la llamada: lo hace al volver
  clearTimeout(reloj);
  document.removeEventListener("visibilitychange", regreso);
  saliendo = false;
  const r = alRegreso; alRegreso = null;
  if (r) refrescar(r);
}
export function refrescar(router: { refresh: () => void }): void {
  if (saliendo) { alRegreso = router; return; }
  if (!sinRed()) { router.refresh(); return; }
  /* Sin red no se refresca, pero un refresco de una sola vez (tras guardar, al cerrar una hoja) no se pierde: queda pendiente y se hace, una vez,
     cuando vuelve la red (el evento online; en Android lo cuenta la cáscara, RedWebView). */
  pendiente = router;
  if (typeof window !== "undefined" && !esperando) { esperando = true; window.addEventListener("online", alVolver, { once: true }); }
}
function alVolver(): void {
  esperando = false;
  const r = pendiente; pendiente = null;
  if (r && !sinRed()) r.refresh();
}

export async function haySenal(ms = T_PRUEBA): Promise<boolean> {
  if (typeof window === "undefined" || sinRed()) return false;
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), ms);
  try {
    await fetch(await urlServidor(`${PRUEBA}?senal=${Date.now()}`), { method: "HEAD", mode: "no-cors", cache: "no-store", credentials: "omit", signal: ab.signal });
    return true;
  } catch { return false; } finally { clearTimeout(t); }
}

export function alCambiarRed(f: (red: boolean) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const on = () => f(true), off = () => f(false);
  window.addEventListener("online", on); window.addEventListener("offline", off);
  return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
}

export function useSenal(cada = 20000): boolean | null {
  const [s, setS] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true, n = 0;
    const probar = async () => { const k = ++n; const r = await haySenal(); if (vivo && k === n) setS(r); };
    void probar();
    const quitar = alCambiarRed((red) => { if (red) void probar(); else { n++; setS(false); } });
    const i = setInterval(() => { void probar(); }, cada);
    return () => { vivo = false; quitar(); clearInterval(i); };
  }, [cada]);
  return s;
}
