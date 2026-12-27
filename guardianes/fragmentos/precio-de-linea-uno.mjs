// 23 dic (C-6, pieza 5; plan docs/diseno/plan/c6-menu-y-alergias.md, reglas 7, 10 y 11) · Guardián precioDeLineaUno (dinero: CE, nace con su «al revés»).
// El precio de una línea del menú (opciones, partes de combo, libras) lo suma UNA función: cuentaLinea, en lib/linea-menu.ts. Afirma:
//   (a) Nadie más suma centavos de opciones o de partes en apps/web/lib, app/panel ni app/(app)/n. DEUDA: lo del menú que hoy todavía suma; se quita de la lista al enganchar (y si un
//       archivo de la lista ya no suma, el guardián pide quitarlo). OTRO_MOTOR: el mercado y los servicios tienen su propia cuenta; no son líneas del menú.
//   (b) linea-menu.ts redondea una sola vez y suma en un solo sitio.
//   (c) Las partes de un combo van por su clase de impuesto (tax_class), nunca por el porcentaje: en la base (0853 o quien la reemplace) y en lib/combos.ts.
//   (d) Guardar un combo pide «Lo que vendes», el interruptor menu_completo y Pro.
// Al revés: pruebas/alreves/alrevesLineaMenu.cjs. De punta a punta: pruebas/e2e/c6-combos-base.cjs y c6-linea-base.cjs.
import { readdirSync } from "node:fs";
export const NOMBRE = "precioDeLineaUno";
const W = "apps/web", LM = `${W}/lib/linea-menu.ts`, CB = `${W}/lib/combos.ts`, CG = `${W}/lib/combo-grupos.ts`, AC = `${W}/app/panel/acciones-combo.ts`, MIG = "packages/db/migrations";
const DEUDA = {
  [`${W}/lib/pedir.ts`]: "el pedido (pieza 9)",
  [`${W}/app/(app)/n/[id]/MenuCliente.tsx`]: "la hoja del plato y el carrito (pieza 9)",
  [`${W}/app/panel/Menu.tsx`]: "«con sus opciones obligatorias va de… a…» del editor del plato",
};
const OTRO_MOTOR = new Set([
  `${W}/lib/merc-opciones.ts`, `${W}/app/(app)/n/[id]/Mercado.tsx`, // Mercados
  `${W}/lib/oficios-texto.ts`, // Auto y Hogar (H-2): masBarata, el «Desde» de un servicio con opciones; ningún plato pasa por ahí
  `${W}/lib/citas.ts`, `${W}/app/panel/acciones-servicios.ts`, `${W}/app/(app)/n/[id]/cita/Booking.tsx`, // Belleza y servicios
]);
const DIN = String.raw`\.(?:cents|extra|extra_cents|p)\b`;
const SUMAS = [
  new RegExp(String.raw`\b(?:ops|opts|ol|elegidas|partes|huecos|options|opciones|grps?|req)\b[^;\n]{0,80}\.reduce\([^;\n]{0,220}${DIN}`),
  new RegExp(String.raw`\.reduce\([^;\n]{0,140}\.(?:o|options|partes)\b[^;\n]{0,80}${DIN}`),
  /\+=?\s*\(?\s*(?:Number\()?(?:[\w.]+\.(?:o|options|partes)\[[^\]\n]{1,40}\]|(?:o|op|opt|opcion|parte|elegida))[!?]*\.(?:cents|extra|extra_cents)\b/,
  /\bsum\([^)\n]{0,60}extra_cents/i,
];

export function precioDeLineaUno({ existsSync, falla, sinComent }) {
  const G = NOMBRE, no = (f, t, l = 0) => falla(G, f, l, t);
  for (const f of [LM, CB, CG, AC]) if (!existsSync(f)) return no(f, "falta un archivo del precio de una línea del menú");

  // (a) · Una sola suma.
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const suma = (f) => sinComent(f).split("\n").findIndex((l) => SUMAS.some((re) => re.test(l))) + 1;
  for (const f of [...ver(`${W}/lib`), ...ver(`${W}/app/panel`), ...ver(`${W}/app/(app)/n`)]) {
    if (f === LM || OTRO_MOTOR.has(f)) continue;
    const l = suma(f);
    if (l && !DEUDA[f]) no(f, "suma centavos de opciones o de partes por su cuenta: el precio de una línea sale de cuentaLinea (lib/linea-menu.ts)", l);
  }
  for (const f of Object.keys(DEUDA)) if (!existsSync(f) || !suma(f)) no(f, `ya no suma por su cuenta (${DEUDA[f]}): quítalo de DEUDA en guardianes/fragmentos/precio-de-linea-uno.mjs`);

  // (b) · Un redondeo, una suma.
  const lm = sinComent(LM);
  if ((lm.match(/Math\.(?:round|floor|ceil|trunc)|\.toFixed\(/g) ?? []).length !== 1 || !/porLb \? Math\.round\(\(unit \* cuartos\) \/ 4\) : unit \* l\.q/.test(lm)) no(LM, "la línea se redondea una sola vez, al final (libras en cuartos enteros)");
  if ((lm.match(/\bunit \+=/g) ?? []).length !== 1 || !/unit \+= o\.cents \* veces;/.test(lm)) no(LM, "cada opción suma sus centavos por las veces que se eligió, en un solo sitio");

  // (c) · Por clase, no por porcentaje.
  const ult = (fn) => readdirSync(MIG).filter((n) => n.endsWith(".sql")).sort().reverse().map((n) => `${MIG}/${n}`).find((f) => new RegExp(`create or replace function ${fn}\\(`).test(sinComent(f)));
  const cuerpo = (fn) => { const f = ult(fn); return f ? [f, sinComent(f).split(`create or replace function ${fn}(`)[1].split("$$")[1] ?? ""] : [`${MIG}/0853_combos.sql`, ""]; };
  const [fc, clase] = cuerpo("combo_clase"), [fp, parte] = cuerpo("combo_parte_mal");
  if (!/select coalesce\(i\.tax_class, t\.tax_class, case when i\.tax_pct = 0 then 'antes:exento' else 'antes:ciudad' end\)/.test(clase) || /tasa_|rate_pct|tax_rate/.test(clase)) no(fc, "combo_clase es la clase de impuesto (tax_class), no el porcentaje");
  if (!/combo_clase\(p_combo\) is distinct from combo_clase\(p_parte\) then 'impuesto'/.test(parte) || /tasa_|tax_pct|rate_pct|tax_rate/.test(parte)) no(fp, "una parte de otra clase de impuesto (combo_clase) no va en el combo");
  const cb = sinComent(CB), cg = sinComent(CG);
  if (/tax_pct|rate_pct|tax_rate/.test(cb) || (cb.match(/combo_parte_mal\(/g) ?? []).length < 3 || !/combo_parte_mal\(k\.id, p\.id\) as mal/.test(cb)) no(CB, "las partes se miran con combo_parte_mal (por tax_class) al leer y al guardar, sin comparar porcentajes");
  if (!/if \(p\.viva && p\.mal\) return no\(p\.mal, p\.name\);/.test(cg) || !/if \(!k\.pro\) return no\("pro"\);/.test(cg) || !/if \(!k\.on\) return no\("apagado"\);/.test(cg)) no(CG, "un combo sin Pro, con el interruptor apagado o con una parte que ya no puede ir no se vende");

  // (d) · Quién guarda.
  const ac = sinComent(AC);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return SIN_ACCESO;/.test(ac) || !/await accesoPanel\(negocio, "cat"\)/.test(ac)) no(AC, "guardar un combo pide mismo sitio y acceso a «Lo que vendes» (cat)");
  if (!/if \(!\(await menuCompleto\(c\)\)\) return no\(/.test(ac) || !/accion === "guardar" && !\(await esProNegocio\(c, a\.negocio\.id\)\)\) return no\(/.test(ac)) no(AC, "guardar un combo pide el interruptor menu_completo encendido y Pro");
}
