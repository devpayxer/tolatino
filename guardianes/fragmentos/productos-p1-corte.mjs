// P-1 (DA, 22 dic) · Guardián opcionesMercado: corte y punto por línea en Mercados (plan docs/diseno/plan/productos-p1.md, parte B, reglas 11–14). Lo que la
// persona eligió se compara con la base (etiqueta y centavos), lo que cuesta va DENTRO del precio de la línea (de ahí salen estimado, retención, pesaje y
// captura), las existencias se suman por artículo, y la nota pasa por su filtro y no sale al equipo ni al repartidor.
// Lo engancha solo cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesOpcionesMercado.cjs. De punta a punta: pruebas/e2e/prd1-corte.cjs.
const G = "opcionesMercado";
export const NOMBRE = G;
const L = "apps/web/lib/", M = L + "mercado.ts", O = L + "merc-opciones.ts", N = L + "nota-linea.ts", P = L + "merc-publico.ts", T = L + "admin-tx.ts", R = L + "repartidor.ts", RO = L + "repartidor-ofertas.ts", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx";
const fn = (t, n) => { const i = t.search(new RegExp(`function ${n}\\(`)); if (i < 0) return ""; const f = t.indexOf("\n}", i); return t.slice(i, f < 0 ? undefined : f); };

export function opcionesMercado({ existsSync, falla, sinComent }) {
  for (const f of [M, O, N, P, T, R, RO, PG]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las opciones por línea del mercado");
  const pide = (f, t, re, msg) => { if (!re.test(t)) falla(G, f, 0, msg); };
  const o = sinComent(O), m = sinComent(M), crear = fn(m, "crearPedidoMercado"), elegir = fn(o, "elegirOpciones"), sus = fn(m, "decidirSustituto"), vista = fn(m, "vistaMercado");
  // Lo que se eligió contra la base.
  pide(O, o, /g\.business_id = \$\{i\}\.business_id and g\.removed_at is null/, "los grupos son los vivos del mismo negocio");
  pide(O, elegir, /if \(sel\.length > g\.max \|\| \(g\.req && !sel\.length\)\) return falta\(g\);/, "cada grupo obligatorio elegido y sin pasar de max_pick");
  pide(O, elegir, /new Set\(sel\)\.size !== sel\.length/, "la misma opción no va dos veces");
  pide(O, elegir, /!o \|\| o\.off \|\| /, "una opción apagada o que ya no está no se acepta");
  pide(O, elegir, /!Array\.isArray\(k\) \|\| k\[i\] !== o\.es/, "la etiqueta que vio la persona es obligatoria y se compara con la de la base");
  pide(O, elegir, /!Array\.isArray\(c\) \|\| c\[i\] !== o\.cents/, "los centavos que vio la persona son obligatorios y se comparan con los de la base");
  pide(O, elegir, /if \(!g \|\| !o \|\| g\.o\.some\(\(x\) => x\.off\) \|\| o\.cents !== 0\) return cambio;/, "el cuerpo viejo (o) solo vale si la opción cuesta 0 y nada del grupo está apagado");
  pide(O, elegir, /extra: ops\.reduce\(\(a, o\) => a \+ o\.cents, 0\)/, "lo que suman las opciones sale de la base");
  // El dinero: dentro del precio de la línea, y de ahí todo lo demás.
  pide(M, crear, /if \(!it\.puede \|\| sinOpciones\(G\)\)/, "un producto con un grupo obligatorio sin nada encendido no se pide");
  pide(M, crear, /const E = elegirOpciones\(it\.name, G, l\);\s*if \(!E\.ok\) \{ await c\.query\("rollback"\); return/, "cada línea pasa por elegirOpciones y, si no, no hay pedido");
  pide(M, crear, /const unit = it\.cents \+ E\.extra;/, "el precio de la línea es el del producto más sus opciones");
  pide(M, crear, /tot: unit \* q,/, "el total de la línea lleva sus opciones (estimado y retención)");
  pide(M, crear, /x\.peso \? 1 : x\.q, x\.unit, x\.tot,/, "la línea guarda el precio con sus opciones (el pesaje sale de unit_price_cents)");
  // Existencias por artículo.
  pide(M, crear, /cuenta\.set\(it\.id, \(cuenta\.get\(it\.id\) \?\? 0\) \+ q\);\s*if \(it\.left < \(cuenta\.get\(it\.id\) \?\? 0\)\)/, "las existencias se comparan con la suma de todas las líneas del artículo");
  pide(M, crear, /for \(const \[id, q\] of cuenta\) await c\.query\(/, "las existencias se restan una vez por artículo");
  // El sustituto: la nota sí, las opciones no.
  pide(M, sus, /\(select x\.instructions from operation_lines x where x\.id = \$8::bigint and x\.operation_id = \$1::bigint\)/, "el sustituto hereda la nota de la línea que no había");
  if (/\boptions\b/.test(sus)) falla(G, M, 0, "el sustituto no lleva las opciones de la línea que no había");
  // La nota: su filtro y quién no la ve.
  pide(M, crear, /const x = notaLinea\(l\?\.nota\); if \(!x\.ok\) return/, "la nota pasa por notaLinea antes de pedir");
  pide(N, sinComent(N), /notaLinea\(x: unknown, max = NOTA_LINEA_MAX\)[\s\S]*normalizarDatos\(t\)[\s\S]*\.length > max\) return \{ ok: false[\s\S]*if \(PII\.test\(leido\) \|\| ENLACE\.test\(leido\)\) return \{ ok: false/, "notaLinea rechaza lo largo, los teléfonos, los correos y los enlaces sobre el texto normalizado");
  pide(M, vista, /case when \$2::boolean then null else l\.instructions end as nota/, "la vista del equipo sale sin la nota");
  pide(PG, sinComent(PG), /vistaMercado\(ruta\.det\.slice\(5\), \{ negocio: d\.id, equipo: !!acc\.soloVer \}\)/, "el panel en solo lectura pide el pedido como equipo (sin la nota)");
  for (const f of [T, R, RO]) if (/\binstructions\b/.test(sinComent(f))) falla(G, f, 0, "la nota de la línea no se lee para el equipo ni para el repartidor");
  // Las pantallas: los mismos grupos en la ficha y en el pedido.
  for (const [f, t] of [[P, fn(sinComent(P), "mercPublico")], [M, fn(m, "opcionesMercado")]]) pide(f, t, /GRUPOS_MERC_SQL\("i"\)[\s\S]*sinOpciones\(grp\)/, "la ficha y el pedido leen todos los grupos con GRUPOS_MERC_SQL y no ofrecen lo que no tiene opciones");
}
