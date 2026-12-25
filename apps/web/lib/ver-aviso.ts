/* 24 dic · Un mensaje que aparece fuera de la pantalla no lo lee nadie: al salir, se trae a la vista. LA pieza para esto, una sola:
   va como ref del recuadro del error (role="alert"): <div role="alert" ref={verAviso} …>. Estable: no corre en cada dibujo.
   - Se mueve solo si no se ve entero: cuenta con lo que tapa (la cabecera y las barras fijas o pegadas, el teclado, el borde de una hoja).
   - Si la pantalla lleva el mensaje dos veces (teléfono y computadora), solo cuenta el que se ve.
   - Corre al aparecer, al cambiar el texto (un segundo error) y al volver a tocar el mismo botón con el mismo error todavía puesto.
   - Nunca mueve el foco, y no quita de la vista el campo donde alguien está escribiendo (un aviso que llega solo, como el de una foto). Salvo el
     porqué de ESE campo, puesto justo debajo (data-bajo-campo): ese sí se trae, moviendo solo lo que falte, así el campo sigue a la vista.
   - Con «reducir movimiento», llega sin animación. */
const CAMPO = 'textarea,[contenteditable="true"],input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="range"])';
const vivos = new Map<HTMLElement, Element | null>(); // cada mensaje puesto y el botón que se tocó justo antes de que saliera
let boton: Element | null = null, escribe = false, gestos = 0;

const desplazables = (n: Element): Element[] => {
  const L: Element[] = [], raiz = document.scrollingElement ?? document.documentElement;
  for (let e = n.parentElement; e && e !== raiz && e !== document.body; e = e.parentElement)
    if (e.scrollHeight > e.clientHeight && /auto|scroll/.test(getComputedStyle(e).overflowY)) L.push(e);
  return [...L, raiz];
};
const marco = (e: Element): [number, number] => {
  const s = desplazables(e)[0]!;
  if (s === (document.scrollingElement ?? document.documentElement)) return [0, window.innerHeight];
  const r = s.getBoundingClientRect();
  return [Math.max(0, r.top), Math.min(window.innerHeight, r.bottom)];
};
const pegado = (e: Element): boolean => {
  const s = getComputedStyle(e);
  if (s.position === "fixed") return true;
  if (s.position !== "sticky") return false;
  const [a, b] = marco(e), r = e.getBoundingClientRect(), t = parseFloat(s.top), k = parseFloat(s.bottom);
  return (Number.isFinite(t) && Math.abs(r.top - a - t) < 2) || (Number.isFinite(k) && Math.abs(b - k - r.bottom) < 2);
};
/* La franja libre donde el mensaje se lee: su marco menos lo que esté fijo encima, de arriba y de abajo. */
const hueco = (n: HTMLElement): [number, number] => {
  let [a, b] = marco(n);
  const v = window.visualViewport;
  if (v && v.scale < 1.01) { a = Math.max(a, v.offsetTop); b = Math.min(b, v.offsetTop + v.height); }
  const r = n.getBoundingClientRect(), x = r.left + r.width / 2, medio = (a + b) / 2, alto = b - a, vistos = new Set<Element>();
  let arriba = a, abajo = b;
  for (let y = a + 1; y < b; y += 8) for (let e = document.elementFromPoint(x, y); e && !vistos.has(e) && !e.contains(n); e = e.parentElement) {
    vistos.add(e);
    const c = e.getBoundingClientRect();
    if (c.height > alto * 0.6 || !pegado(e)) continue;
    if ((c.top + c.bottom) / 2 < medio) arriba = Math.max(arriba, c.bottom); else abajo = Math.min(abajo, c.top);
  }
  return [arriba, abajo];
};
const seVe = (n: HTMLElement): boolean => {
  const [a, b] = hueco(n), r = n.getBoundingClientRect();
  return r.top >= a - 1 && (r.bottom <= b + 1 || (r.height > b - a && r.top < a + 24));
};
const traer = (n: HTMLElement): void => {
  if (!n.isConnected || !n.getClientRects().length || seVe(n)) return;
  const escribiendo = escribe && !!document.activeElement?.matches(CAMPO);
  if (escribiendo && !n.hasAttribute("data-bajo-campo")) return;
  const S = desplazables(n), antes = S.map((s) => s.scrollTop), { scrollMarginTop, scrollMarginBottom } = n.style;
  // Se busca el sitio sin pintarlo (varias vueltas: una columna pegada solo se mueve al final de la página) y luego se va hasta él.
  for (let k = 0; k < 12 && !seVe(n); k++) {
    const [a, b] = hueco(n), [c, d] = marco(n), y = S.map((s) => s.scrollTop).join();
    n.style.scrollMarginTop = `${Math.max(0, a - c) + 12}px`; n.style.scrollMarginBottom = `${Math.max(0, d - b) + 12}px`;
    n.scrollIntoView({ block: escribiendo ? "nearest" : "center", inline: "nearest", behavior: "instant" });
    if (S.map((s) => s.scrollTop).join() === y) break;
  }
  Object.assign(n.style, { scrollMarginTop, scrollMarginBottom });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const fin = S.map((s) => s.scrollTop);
  S.forEach((s, i) => { if (fin[i] === antes[i]) return; s.scrollTo({ top: antes[i], behavior: "instant" }); s.scrollTo({ top: fin[i], behavior: "smooth" }); });
};
/* Y otra mirada al asentarse la pantalla (horas o fotos que llegan después y lo empujan), si la persona no ha tocado nada desde entonces. */
const luego = (n: HTMLElement): void => { const g = gestos; requestAnimationFrame(() => traer(n)); setTimeout(() => { if (g === gestos) traer(n); }, 900); };

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    escribe = false; boton = (e.target as Element | null)?.closest?.("button,[role=button],a") ?? null;
    if (boton) for (const [n, b] of vivos) if (b === boton) requestAnimationFrame(() => luego(n));
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter") escribe = false; }, true);
  for (const g of ["pointerdown", "wheel", "touchmove", "keydown"]) document.addEventListener(g, () => { gestos++; }, { capture: true, passive: true });
  document.addEventListener("input", () => { escribe = true; }, true);
}

const poner = (n: HTMLElement | null, sigue: boolean) => {
  if (!n) return;
  let texto = n.textContent;
  vivos.set(n, boton); luego(n);
  const o = sigue ? new MutationObserver(() => { if (n.textContent !== texto) { texto = n.textContent; vivos.set(n, boton); luego(n); } }) : null;
  o?.observe(n, { childList: true, characterData: true, subtree: true });
  return () => { o?.disconnect(); vivos.delete(n); };
};
export const verAviso = (n: HTMLElement | null) => poner(n, true);
/* Para la lista de «Te falta»: se acorta sola mientras la persona corrige, y eso no la lleva de vuelta a la lista. */
export const verLista = (n: HTMLElement | null) => poner(n, false);
/* Seguridad · S-48 · Por llamada, cuando la pantalla cambia entera: «El precio cambió» (el botón de confirmar siempre está y el recuadro puede quedar lejos) y, con «bajo», la
   confirmación que dice que quedó en menos (data-bajo), al llegar a ella desde una pantalla más larga. */
export function verAlerta(cual: "alerta" | "bajo" = "alerta"): void {
  setTimeout(() => { [...document.querySelectorAll<HTMLElement>(cual === "bajo" ? "[data-bajo]" : '[role="alert"]')].find((x) => x.offsetParent !== null)?.scrollIntoView({ block: "center" }); }, 60);
}
/* Para llevar a un campo que ya está en la pantalla (el que falta o está mal): misma manera, con su segunda mirada. Un scrollIntoView animado suelto, al
   mismo tiempo que sale un recuadro arriba, Safari lo corta y la persona se queda donde estaba. */
export const verCampo = (sel: string): void => { requestAnimationFrame(() => { const n = [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.getClientRects().length); if (n) luego(n); }); };
