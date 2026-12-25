"use client";
import { useEffect } from "react";

/* 25 dic · Lo que se escribe antes de que la página despierte, cuenta. La caja llega del servidor ya escribible: con señal lenta la persona la llena antes de
   que React la conecte, y React no se entera. El texto quedaba a la vista con el botón apagado («Dinos qué pieza buscas»), o la caja volvía a su valor de antes.
   Aquí se apunta lo escrito mientras la caja no responde y, cuando ya responde, se le entrega como si se acabara de escribir (su onChange de siempre). Nunca pulsa,
   envía ni guarda nada, y lo apuntado vive solo en la memoria de la página hasta entregarlo.
   Manda la página si puso algo después de lo que mandó el servidor (un borrador recuperado): entonces la caja enseña eso. Si ya tiene lo escrito, no se toca nada.
   Fuera: contraseñas, códigos de un solo uso, archivos y campos sin valor de React.
   Se monta una vez en el layout raíz. El trabajo empieza al cargar este archivo, antes de conectar la página: en un efecto ya sería tarde. */

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const TIPOS = new Set(["text", "search", "tel", "email", "url", "number", "date", "time", "datetime-local", "month", "week", "checkbox"]);
const LIBRES = new Set(["text", "search", "tel", "url", "textarea"]); // el navegador no les vacía un valor mal formado
const CADA_MS = 60, HASTA_MS = 90_000, INTENTOS = 50, VECES = 3;
let conectada = false; // la página ya corrió sus efectos (ahí recupera los borradores)

const sirve = (e: EventTarget | null): e is Campo =>
  e instanceof HTMLTextAreaElement || (e instanceof HTMLSelectElement && !e.multiple) || (e instanceof HTMLInputElement && TIPOS.has(e.type) && !e.autocomplete.includes("one-time-code"));
const esCasilla = (e: Campo): e is HTMLInputElement => e instanceof HTMLInputElement && e.type === "checkbox";
const txt = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n");

/* Las propiedades que React tiene puestas en ese elemento; null mientras no lo ha conectado (la misma señal que usan las pruebas, pruebas/lib/hidratado.cjs). */
const deReact = (e: Element): Record<string, unknown> | null => {
  const k = Object.keys(e).find((x) => x.startsWith("__reactProps$"));
  return k ? (e as unknown as Record<string, Record<string, unknown>>)[k] ?? null : null;
};

/* Lo que se ve en la caja, lo que mandó el servidor (null: un selector sin opción marcada, no se sabe) y lo que tiene la página (null: la caja no la lleva React). */
const enCaja = (e: Campo) => (esCasilla(e) ? String(e.checked) : txt(e.value));
const delServidor = (e: Campo) => (esCasilla(e) ? String(e.defaultChecked) : e instanceof HTMLSelectElement ? [...e.options].find((o) => o.defaultSelected)?.value ?? null : txt(e.defaultValue));
const deLaPagina = (e: Campo, p: Record<string, unknown>) => (esCasilla(e) ? ("checked" in p ? String(!!p.checked) : null) : "value" in p ? txt(p.value) : null);

function entregar(e: Campo, v: string, pagina: string) {
  const casilla = esCasilla(e), clase = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  // React guarda el último valor que vio en la caja y no avisa si no cambió: se le dice que vio el suyo. La caja, su cursor y el teclado no se tocan.
  (e as unknown as { _valueTracker?: { setValue(v: string): void } })._valueTracker?.setValue(pagina);
  // Si la página ya la había borrado, se vuelve a poner por debajo de React.
  if (enCaja(e) !== v) Object.getOwnPropertyDescriptor(clase.prototype, casilla ? "checked" : "value")?.set?.call(e, casilla ? v === "true" : v);
  // Para una casilla React escucha «click». Este es un aviso, no una pulsación: el navegador no cambia nada con él (un Event, no un MouseEvent).
  e.dispatchEvent(new Event(casilla ? "click" : e instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function vigilar() {
  const escrito = new Map<Campo, { v: string; servidor: string | null; n: number; lista: number }>();
  let reloj: ReturnType<typeof setInterval> | undefined;
  const revisar = () => {
    for (const [e, x] of escrito) {
      if (!e.isConnected) { escrito.delete(e); continue; }
      const p = deReact(e);
      // React marca la caja antes de terminar de conectar la página, y ahí aún no recuperó el borrador: se espera a sus efectos y, por lo que llega más tarde, a que
      // la caja lleve unas vueltas marcada.
      if (!p || !conectada || ++x.lista < VECES) continue;
      const pagina = deLaPagina(e, p);
      if (pagina === null || pagina === x.v || x.n >= INTENTOS) { escrito.delete(e); continue; }
      // La página tiene otra cosa que la que mandó el servidor (un borrador, o lo escrito con su tope o sus mayúsculas): manda ella, y la caja lo enseña.
      if ((x.servidor !== null && pagina !== x.servidor) || (x.n > 0 && enCaja(e) === pagina)) {
        if (enCaja(e) !== pagina) { if (esCasilla(e)) e.checked = pagina === "true"; else e.value = pagina; }
        escrito.delete(e); continue;
      }
      x.n++; entregar(e, x.v, pagina);
    }
    if (!escrito.size) { clearInterval(reloj); reloj = undefined; }
  };
  const apuntar = (e: Campo) => {
    const x = escrito.get(e);
    escrito.set(e, { v: enCaja(e), servidor: x ? x.servidor : delServidor(e), n: x?.n ?? 0, lista: x?.lista ?? 0 });
    reloj ??= setInterval(revisar, CADA_MS);
  };
  // Solo lo que hace la persona o su teléfono (isTrusted) en una caja que React aún no lleva; si ya estaba apuntada, manda lo último. En «window»: antes que React,
  // que escucha en el documento y puede conectar la caja en ese mismo aviso.
  const alEscribir = (ev: Event) => { if (ev.isTrusted && sirve(ev.target) && (escrito.has(ev.target) || !deReact(ev.target))) apuntar(ev.target); };
  window.addEventListener("input", alEscribir, true); window.addEventListener("change", alEscribir, true);
  setTimeout(() => {
    window.removeEventListener("input", alEscribir, true); window.removeEventListener("change", alEscribir, true);
    escrito.clear(); clearInterval(reloj); reloj = undefined;
  }, HASTA_MS);
  // Lo escrito antes de que cargara este archivo: lo que la caja enseña no es lo que mandó el servidor. Al recargar o volver atrás no se mira: ahí puede ser un
  // valor viejo que repuso el navegador, no algo que la persona acaba de escribir. Tampoco lo que el navegador corrige por su cuenta (una fecha mal formada).
  const visita = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  if (visita === "reload" || visita === "back_forward") return;
  for (const e of document.querySelectorAll("input,textarea,select")) {
    if (!sirve(e) || deReact(e)) continue;
    const s = delServidor(e), v = enCaja(e);
    if (s !== null && v !== s && (LIBRES.has(e.type) || (v !== "" && v !== s.trim()))) apuntar(e);
  }
}

if (typeof document !== "undefined") vigilar();

/* Va la última en el layout: su efecto corre después de los de la página. */
export function LoEscrito() { useEffect(() => { conectada = true; }, []); return null; }
