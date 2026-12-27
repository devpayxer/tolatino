// 24 dic · Guardián importeSinRecorte (dinero: CE, nace con su «al revés»). Un importe que escribe un negocio y se pasa de su límite se dice y no se guarda: nunca se recorta en silencio.
//   (1) fueraDeTope (lib/dinero-comun.ts) contesta por arriba, por abajo y a lo que no es un número.
//   (2) Servicios, sillas, renta, opciones (Belleza y menú), Eventos e Iglesias leen el importe con su límite y responden con la frase antes de guardar. Que nadie lo recorte (Math.min, Math.max) lo guarda numeroAmbiguo.
//   (3) limpiarOficio (Auto y Hogar): cada importe que lee `din` tiene su `tope` con el mismo límite, y lo pasado sale antes de guardar.
// Al revés: pruebas/alreves/alrevesImporteSinRecorte.cjs. De verdad: pruebas/e2e/importe-tope.cjs.
export const NOMBRE = "importeSinRecorte";
const W = "apps/web/", D = `${W}lib/dinero-comun.ts`, S = `${W}app/panel/acciones-servicios.ts`, M = `${W}app/panel/acciones-menu.ts`, E = `${W}lib/evt.ts`, V = `${W}lib/servicios.ts`, O = `${W}lib/oficios.ts`;
const USA = {
  [S]: ["leerDinero(p.price, rub === \"fe\" ? LIM_NUM.servicioFe : LIM_NUM.servicio); if (lp && !lp.ok) return no(lp.msg.es, lp.msg.en);", "leerDinero(v, LIM_NUM.servicio); if (!l.ok) return no(l.msg.es, l.msg.en);", "!Number.isFinite(precioBelleza(o?.p))))) return no(", "leerDinero(renta, { max: 5000 }) : null; if (lr && !lr.ok) return no(lr.msg.es, lr.msg.en);"],
  [M]: ["const leerOpcion = (t: unknown) => leerDinero(t, LIM_NUM.opcion);", "const malO = opcionMal(p?.o); if (malO) return no(malO.es, malO.en);"],
  [E]: ["if (mal) return no((mal as Bi).es, (mal as Bi).en);", "p: lee(leerCentavos(b?.p, LIM_NUM.boleto)", "min = lee(leerCentavos(m?.min, LIM_NUM.mesaMin)", "dep: lee(leerCentavos(m?.dep, {", "p: lee(leerCentavos(a?.p, LIM_NUM.extraEvt)"],
  [V]: ["fueraDeTope({ es: \"El precio\", en: \"The price\" }, cents, 5000000); if (tope) return { ok: false, ...tope };"],
};
export function importeSinRecorte({ existsSync, falla, sinComent }) {
  const mal = (f, m) => falla(NOMBRE, f, 0, m), lee = (f) => sinComent(f).replace(/\s+/g, " ");
  for (const f of [D, S, M, E, V, O]) if (!existsSync(f)) return mal(f, "falta una pieza de los límites de un importe");
  // (1)
  const d = lee(D), i = d.indexOf("export const fueraDeTope ="), h = i < 0 ? "" : d.slice(i, d.indexOf("};", d.indexOf("return n < min", i)));
  if (!["if (Number.isNaN(n)) return {", "if (n > max) return {", "return n < min ? {"].every((x) => h.includes(x))) mal(D, "fueraDeTope dice lo que se pasa por arriba, por abajo y lo que no es un número");
  // (2)
  for (const [f, L] of Object.entries(USA)) { const t = lee(f); for (const x of L) if (!t.includes(x)) mal(f, `el importe fuera de su límite se contesta y no se guarda (falta «${x.slice(0, 60)}»)`); }
  // (3)
  const o = lee(O), a = o.indexOf("export function limpiarOficio("), b = o.indexOf("export function tienePrecio(", a), lo = a < 0 || b < 0 ? "" : o.slice(a, b);
  if (!lo) return mal(O, "no se encuentra limpiarOficio");
  const num = (x) => Number(x.replace(/_/g, "")), de = (re) => new Set([...lo.matchAll(re)].map((m) => num(m[1])));
  // El rango lleva dos `din` (desde y hasta) y un solo `tope`: por eso se cuentan los límites distintos, y los importes con el mismo límite por su dato.
  const tiene = de(/\btope\(([\d_]{6,}),/g);
  for (const n of de(/\bdin\([^;]{1,60}?, ([\d_]{6,})\)/g)) if (!tiene.has(n)) mal(O, `limpiarOficio lee un importe con límite ${n} y no lo dice con su nombre`);
  if (/\bent\([^;]{1,60}?, 0, [\d_]{6,}\)/.test(lo)) mal(O, "limpiarOficio recorta un importe en silencio");
  for (const x of ["p?.cents", "o.p", "s.alt", "s.min", "s.sur", "...rg", "s.sz : []"]) if (!new RegExp(`\\btope\\([^;]*${x.replace(/[.?$()[\]]/g, "\\$&")}\\)`).test(lo)) mal(O, `limpiarOficio no dice el límite de «${x}»`);
  if (!/if \(pasados\[0\]\) return \{ ok: false, \.\.\.pasados\[0\] \};.*return \{ ok: true/.test(lo) || !/mal \?\?= r\.msg; return 0;.*if \(mal\) return \{ ok: false, es: \(mal as Bi\)\.es/.test(lo)) mal(O, "en limpiarOficio lo que se pasa del límite sale antes de guardar");
}
