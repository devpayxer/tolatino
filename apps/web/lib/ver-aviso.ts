/* Un aviso que aparece fuera de la pantalla no lo lee nadie: se trae a la vista. Dos usos, el mismo efecto:
   · como ref (`ref={verAviso}`, estable): al salir el mensaje, no en cada dibujo.
   · Seguridad · S-48 · llamada: «El precio cambió» (role="alert"), que en el teléfono puede quedar debajo de lo que se está mirando, y el botón de confirmar siempre está; con «bajo», la
     confirmación que dice que quedó en menos (data-bajo), al llegar a ella desde una pantalla más larga. La pantalla lo pinta como siempre; esto solo la mueve hasta él. */
export function verAviso(cual: HTMLElement | null | "alerta" | "bajo" = "alerta"): void {
  if (cual === null) return;
  if (typeof cual !== "string") { cual.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  setTimeout(() => { [...document.querySelectorAll<HTMLElement>(cual === "bajo" ? "[data-bajo]" : '[role="alert"]')].find((x) => x.offsetParent !== null)?.scrollIntoView({ block: "center" }); }, 60);
}
