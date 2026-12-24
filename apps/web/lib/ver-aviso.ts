/* Seguridad · S-48 · Un aviso que cambia lo que se va a confirmar («El precio cambió») se pone a la vista: en el teléfono puede quedar debajo de lo que se
   está mirando, y el botón de confirmar siempre está. La pantalla lo pinta como siempre (role="alert"); esto solo la mueve hasta él.
   «bajo»: la confirmación que dice que quedó en menos (data-bajo), al llegar a ella desde una pantalla más larga. */
export function verAviso(cual: "alerta" | "bajo" = "alerta"): void {
  setTimeout(() => { [...document.querySelectorAll<HTMLElement>(cual === "bajo" ? "[data-bajo]" : '[role="alert"]')].find((x) => x.offsetParent !== null)?.scrollIntoView({ block: "center" }); }, 60);
}
