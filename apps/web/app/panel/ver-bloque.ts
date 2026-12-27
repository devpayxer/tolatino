/* En el teléfono, lo que se abre lejos del botón (los motivos al rechazar desde Hoy, cerrar un día) se trae a la vista: si no, parece que el toque no hizo nada.
   El bloque lleva `ancla` (Bloques); se espera a que exista, porque abrir un detalle lo pide al servidor y la página sube al principio. */
export function verBloque(ancla: string): void {
  let ya: Element | null = null, veces = 0;
  const mira = () => {
    const e = [...document.querySelectorAll(`[data-ancla="${CSS.escape(ancla)}"]`)].find((x) => x.getClientRects().length > 0) ?? null;
    if (e && e === ya) { const r = e.getBoundingClientRect(); if (r.top < 80 || r.top > window.innerHeight * 0.45) e.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    ya = e; if (++veces < 40) setTimeout(mira, 150);
  };
  setTimeout(mira, 60);
}
