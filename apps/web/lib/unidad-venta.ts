/* CA-7a, porción C (C-a; ca7a-c.md, regla 7) · Por qué se cobra un plato o producto (items.unit), en palabras: una sola lista para la ficha, el carrito, el recibo y el
   panel. «u» (por unidad) es lo de siempre y no dice nada. Un plato por libra se pide en cantidades enteras, sin pesaje. Sin base ni cookies: la leen cliente y servidor.
   Comparado (regla 4): Instacart y Toast («/lb» pegado al precio; «per person» en las bandejas). */
type E = (es: string, en: string) => string;
/* Pegado al precio: «$12.00 por persona», «$9.00/lb». */
export function porUnidad(E2: E, u: string | null | undefined): string {
  return u === "lb" ? "/lb" : u === "persona" ? E2(" por persona", " per person") : u === "hora" ? E2("/hora", "/hour") : u === "dia" ? E2("/día", "/day") : u === "semana" ? E2("/semana", "/week") : u === "mes" ? E2("/mes", "/month") : "";
}
/* Solo, en una línea del pedido o del recibo: «por persona», «por libra». Vacío si va por unidad. */
export function nombreUnidad(E2: E, u: string | null | undefined): string {
  return u === "lb" ? E2("por libra", "per pound") : u === "persona" ? E2("por persona", "per person") : u === "hora" ? E2("por hora", "per hour") : u === "dia" ? E2("por día", "per day") : u === "semana" ? E2("por semana", "per week") : u === "mes" ? E2("por mes", "per month") : "";
}
/* Los alérgenos entre las marcas de un artículo (items.tags): lo que la ficha pone en «Puede contener». Las demás (picante, vegetariano, sin gluten) dicen cómo es. */
export const ALERGENOS = ["mar", "lac", "hue", "nuez"] as const;
export const esAlergeno = (t: string) => (ALERGENOS as readonly string[]).includes(t);

/* Una talla como se escribe en una etiqueta: las de letras y las de número con letra van en mayúscula («s» → «S», «2xl» → «2XL», «7w» → «7W»); lo demás («0-3 meses»,
   «Única») se queda como lo escribió el dueño. */
export const comoTalla = (x: string): string => (/^(\d{0,2}x{0,4}[sml]|\d{0,2}x{1,4}|\d{1,3}[a-z])$/i.test(x) ? x.toUpperCase() : x);
