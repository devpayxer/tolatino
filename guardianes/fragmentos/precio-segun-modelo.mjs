// 24 dic · Guardián precioSegunModelo (dinero: CE, nace con su «al revés»). El fallo real: al pasar un salón de «Rentan silla» a «Empleados» se seguía cobrando el precio de cada silla.
//   (1) la regla vive en lib/modelo-precios.ts: el precio de una silla solo cuenta con sillas rentadas;
//   (2) quien lee staff_services.price_cents está en la lista y pasa por la regla (precioDe o cadaSilla); un archivo nuevo que lo lea sin ella falla;
//   (3) cambiar de modelo compara antes lo que el panel enseñó; guardar un servicio con empleados no borra ni pisa el precio de cada silla.
// Al revés: pruebas/alreves/alrevesPrecioSegunModelo.cjs. Lo que pasa de verdad: pruebas/e2e/modelo-precios.cjs.
export const NOMBRE = "precioSegunModelo";
const M = "apps/web/lib/modelo-precios.ts", A = "apps/web/app/panel/acciones-servicios.ts";
const LEE = { "apps/web/lib/citas.ts": /filter\(\(h\) => h\.item === s\.id\)\.map\(\(h\) => \(\{ \.\.\.h, cents: cadaSilla\(x\.model\) \? h\.cents : null \}\)\)/, "apps/web/lib/citas-negocio.ts": /not \(\$3::boolean and [^`]*s\.price_cents is not distinct from 0[^`]*`, \[svc, o\.biz, cadaSilla\(x\.model\)\]/,
  "apps/web/lib/servicios.ts": /cents: cadaSilla\(x\.model\) \? h\.cents : null/, [A]: /cambiosDePrecio\(/ };
export function precioSegunModelo({ falla, sinComent, archivos }) {
  const G = NOMBRE, m = sinComent(M);
  if (!/cadaSilla = \([^)]*\) => m === "chair"/.test(m) || !/precioDe = [^\n]*\(cadaSilla\(m\) \? silla \?\? negocio : negocio\)/.test(m)) falla(G, M, 0, "el precio de cada silla solo manda con sillas rentadas");
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x))) {
    const t = sinComent(f);
    // Cuántas consultas leen el precio de una silla, con el alias que sea.
    const n = [...t.matchAll(/`[^`]*staff_services (?:as )?(\w+)[^`]*`/g)].filter((x) => new RegExp(`\\b${x[1]}\\.(?:price_cents|\\*)`).test(x[0])).length + (f === A ? 1 : 0); // en A la consulta se arma con PRECIOS_SILLA
    if (!n || (f === A && !/PRECIOS_SILLA/.test(t))) continue;
    if (!LEE[f]) falla(G, f, 0, "lee el precio de cada silla: pasa por precioDe o cadaSilla (lib/modelo-precios.ts) y entra en la lista del guardián");
    else if (n > 1) falla(G, f, 0, `lee el precio de cada silla en ${n} consultas y la regla está en una: pasa todas por lib/modelo-precios.ts`);
    else if (!LEE[f].test(t)) falla(G, f, 0, "usa el precio de cada silla sin mirar cómo trabaja el negocio");
  }
  const a = sinComent(A), g = a.slice(a.indexOf("function modeloGuardar("), a.indexOf("function citasGuardar(")), i = g.indexOf('if (cambian.length && firmaCambios(cambian) !== String(visto ?? "")) return no('), u = g.indexOf("update businesses set svc_model");
  if (i < 0 || u < 0 || i > u) falla(G, A, 0, "cambiar de modelo cambia precios sin que el dueño los haya visto");
  if (!/on conflict \(member_id, item_id\) do update set price_cents = case when \$4::boolean then excluded\.price_cents else staff_services\.price_cents end/.test(a) || !/gratis \|\| \(sillas2 && v != null\)/.test(a)) falla(G, A, 0, "guardar un servicio con empleados pisa el precio de cada silla");
  if ([...a.matchAll(/delete from staff_services[^`]*/g)].some((x) => !/and not \(member_id = any\(/.test(x[0]))) falla(G, A, 0, "guardar un servicio borra el precio guardado de cada silla");
  if (!/if \(pagada && \(o\.det\?\.cuenta \?\? \(de === "renter" \? "silla" : "negocio"\)\) === "silla"\) return nadie\(/.test(sinComent("apps/web/lib/citas-negocio.ts"))) falla(G, "apps/web/lib/citas-negocio.ts", 0, "una cita cuyo depósito quedó en la cuenta de una silla se pasa a otra persona al cambiar de forma de trabajar");
  if (!/p\.model !== modelo\) return no\(/.test(a)) falla(G, A, 0, "un editor abierto con otra forma de trabajar guarda sus precios");
}
