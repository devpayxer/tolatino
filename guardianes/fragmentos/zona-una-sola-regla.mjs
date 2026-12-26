// 23 dic (fallos de Hogar y Auto, zona) · Guardián zonaUnaSolaRegla: si un negocio llega o no a una casa lo dice una sola regla, en la base (negocio_llega y punto_de_casa, 0730), y la app
// la pregunta solo por apps/web/lib/zona-llega.ts. El fallo real: cada consulta medía el radio por su cuenta y varias daban por buena una dirección o un negocio sin punto.
//   (1) la función: falta un punto = no; radio vacío = 20 millas; «sin límite» solo si se pide; la casa sin punto vale por el centro de su código postal;
//   (2) lib/zona-llega.ts contesta las cuatro respuestas y no mide nada por su cuenta;
//   (3) nadie más mide el radio de un negocio ni acepta «sin punto». Lo de antes está en LISTA con su cuenta exacta: solo puede encoger (más = cae; menos = hay que bajar el número aquí).
//   (4) sin saber si llega, nada nace confirmado: si falta el punto de la casa o el del negocio, la visita queda como solicitud y el plan no empieza; y la pantalla lo dice igual.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesZonaUnaRegla.cjs. Lo que pasa de verdad: pruebas/e2e/zona-una-regla.cjs y zona-promesas.cjs.
const G = "zonaUnaSolaRegla";
export const NOMBRE = G;
const Z = "apps/web/lib/zona-llega.ts", M = "packages/db/migrations/0730_zona_una_regla.sql", L = "apps/web/lib/";
const AUTO = "Auto: las listas de a quién se le pide miden por su cuenta, y ya son estrictas (falta un punto = no)", OTRA = "pendiente: la conecta la sesión de esa categoría (en Transporte, radio vacío = sin límite, pedido con sinLimite)", BUSCA = "solo busca y ordena en el directorio: salir en una lista no promete que llega";
// archivo → [cuántas veces mide, cuántas veces acepta «sin punto», por qué sigue]
const LISTA = new Map([
  [L + "solicitudes.ts", [3, 0, AUTO]],
  [L + "fiestas-reservas.ts", [3, 9, OTRA]], [L + "viajes.ts", [2, 6, OTRA]],
  [L + "punto.ts", [1, 1, BUSCA]], [L + "ciudad.ts", [0, 1, BUSCA]], [L + "mapa.ts", [0, 1, BUSCA]], [L + "hoy.ts", [0, 2, BUSCA]],
]);

// Lo que va entre paréntesis desde la posición i (justo después de «(»), y dónde cierra.
const dentroDe = (s, i) => { let d = 1, j = i; for (; j < s.length && d; j++) { if (s[j] === "(") d++; else if (s[j] === ")") d--; } return [s.slice(i, j - 1), j]; };
function cuentas(s) {
  let mide = 0, vacio = 0;
  for (const m of s.matchAll(/\bst_dwithin\s*\(/gi)) {
    const [a, fin] = dentroDe(s, m.index + m[0].length);
    if (!/\b(?:geo_publico|service_radius_mi)\b/i.test(a)) continue;
    if (/\bc\.center\b/.test(a) && !/service_radius_mi/i.test(a)) continue; // el radio que eligió la persona para buscar, no la zona del negocio
    mide++;
    if (/^(?:\s+from\s+\w+(?:\s+\w+)?\s*\))?\s*,\s*true\s*\)/i.test(s.slice(fin, fin + 60))) vacio++;
  }
  for (const m of s.matchAll(/\bst_distance\s*\(/gi)) {
    const [a, fin] = dentroDe(s, m.index + m[0].length);
    if (/\bgeo_publico\b/i.test(a) && /^[\s)]*(?:\/\s*1609(?:\.\d+)?)?[\s)]*(?:::\w+)?\s*(?:<=?|>=?)(?!-)/.test(s.slice(fin, fin + 60))) mide++;
  }
  // «si falta un punto, la distancia es nula» no es dar por bueno: solo no hay millas que enseñar.
  const t = s.replace(/\bwhen\s+(?:[\w.$:]+(?:\s+is\s+null)?\s+or\s+)*[\w.]+\s+is\s+null\s+then\s+null\b/gi, "");
  vacio += [...t.matchAll(/\b\w+\.(?:geo_publico|geo|g)\s+is\s+null\s+or\b|\bor\s+\w+\.(?:geo_publico|geo|g)\s+is\s+null\b/gi)].length;
  return [mide, vacio];
}

export function zonaUnaSolaRegla({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [Z, M]) if (!existsSync(f)) return falla(G, f, 0, "falta la regla de la zona");
  const migr = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x)), sql = (f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
  const ultima = (re) => { const f = migr.filter((x) => re.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M; return [f, sql(f).replace(/\s+/g, " ")]; };
  // (1)
  const [fn, qn] = ultima(/create or replace function negocio_llega\(/);
  if (!/select case when p_negocio is null or p_destino is null then false when coalesce\(p_sin_limite, false\) then true else st_dwithin\(p_negocio, p_destino, coalesce\(p_radio_mi, 20\) \* 1609\.344\) end/.test(qn) || !/p_sin_limite boolean default false/.test(qn))
    falla(G, fn, 0, "negocio_llega: falta un punto = no; radio vacío = 20 millas; sin límite solo si se pide");
  const [fc, qc] = ultima(/create or replace function punto_de_casa\(/);
  if (!/select coalesce\(p_geo, \(select z\.geom::geography from geo_zips z where z\.zip = left\(btrim\(p_zip\), 5\)\)\)/.test(qc)) falla(G, fc, 0, "punto_de_casa: el punto de la casa y, si falta, el centro de su código postal");
  // (2)
  const z = sinComent(Z);
  if (!/case when \$\{b\}\.geo_publico is null then 'sin_punto_negocio' when \$\{destino\} is null then 'sin_punto_destino' when \$\{LLEGA\(b, destino, sinLimite\)\} then 'dentro' else 'fuera' end/.test(z)) falla(G, Z, 0, "las cuatro respuestas: dentro, fuera, sin_punto_negocio y sin_punto_destino");
  if (!/negocio_llega\(\$\{b\}\.geo_publico, \$\{b\}\.service_radius_mi, /.test(z) || /st_dwithin|st_distance|1609/i.test(z)) falla(G, Z, 0, "lib/zona-llega.ts pregunta a negocio_llega con el punto público y no mide por su cuenta");
  if (!/punto_de_casa\(\$\{a\}\.geo, \$\{a\}\.zip\)/.test(z)) falla(G, Z, 0, "el punto de la casa sale de punto_de_casa");
  // (3)
  const deApp = archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && x !== Z && existsSync(x)), vistos = new Set();
  let suma = 0;
  const mirar = (f, s) => {
    if (!/geo_publico|service_radius_mi|\b(?:geo|g) is null/i.test(s)) return;
    const [mide, vacio] = cuentas(s), [mx, vx] = LISTA.get(f) ?? [0, 0];
    suma += mide; if (LISTA.has(f)) vistos.add(f);
    if (mide > mx) falla(G, f, 0, `mide la zona de un negocio por su cuenta (${mide}; en la lista, ${mx}): pregúntala por lib/zona-llega.ts (LLEGA o ZONA)`);
    if (vacio > vx) falla(G, f, 0, `da por buena una dirección o un negocio sin punto (${vacio}; en la lista, ${vx}): sin punto no se promete, lo dice lib/zona-llega.ts`);
    if (mide < mx || vacio < vx) falla(G, f, 0, `ahora son ${mide} y ${vacio}, y la lista dice ${mx} y ${vx}: baja el número en LISTA (solo puede encoger)`);
  };
  for (const f of deApp) mirar(f, sinComent(f));
  for (const f of migr.filter((x) => Number(x.match(/\/(\d{4})_/)[1]) >= 730 && x !== fn)) mirar(f, sql(f));
  for (const [f, [, , por]] of LISTA) { if (!vistos.has(f)) falla(G, f, 0, "ya no mide ni acepta «sin punto»: quítalo de LISTA (solo puede encoger)"); if (!por) falla(G, f, 0, "está en LISTA sin su porqué"); }
  // (4)
  const V = L + "visitas.ts", P = L + "planes.ts", OF = L + "oficios-publico.ts", FI = "apps/web/app/(app)/n/[id]/Oficios.tsx", VI = "apps/web/app/(app)/n/[id]/visita/Visita.tsx", PL = "apps/web/app/(app)/n/[id]/plan/Plan.tsx";
  for (const f of [V, P, OF, FI, VI, PL]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la zona de la casa");
  const v = sinComent(V), p = sinComent(P), fi = sinComent(FI), vi = sinComent(VI), REGLA = '${ZONA("b", PUNTO_CASA("a"))}';
  for (const [f, s] of [[V, v], [P, p], [OF, sinComent(OF)]]) if (!s.includes(REGLA)) falla(G, f, 0, "la casa se mide con ZONA y PUNTO_CASA (lib/zona-llega.ts)");
  if (!v.includes('if (casa.zona === "fuera") { await c.query("rollback"); return no(')) falla(G, V, 0, "una visita a una casa fuera de la zona no se envía");
  if (!v.includes('const auto = pol.auto && (!casa || casa.zona === "dentro"),') || (v.match(/\bpol\.auto\b/g) ?? []).length !== 1) falla(G, V, 0, "la visita solo se confirma al instante si se sabe que el negocio llega a esa casa");
  const iP = p.indexOf('if (casa.zona !== "dentro") return no('), iI = p.indexOf("insert into operations", iP);
  if (iP < 0 || iI < 0 || p.lastIndexOf("insert into operations", iP) > p.indexOf(REGLA)) falla(G, P, 0, "un plan solo empieza si se sabe que el negocio llega a esa casa, y se mira antes de guardarlo");
  if (!/if \(c\.zona === "fuera"\) return \{ ok: false,/.test(fi) || !/if \(c\.zona !== "dentro"\) \{ [^\n]*confirma: true,/.test(fi)) falla(G, FI, 0, "la ficha no dice «llega» sin saberlo: fuera no deja seguir y, si falta un punto, lo confirma el negocio");
  if (!vi.includes('const alInstante = op.pol.auto && !(cp && "confirma" in cp);') || (vi.match(/op\.pol\.auto\b/g) ?? []).length !== 1) falla(G, VI, 0, "la pantalla dice «Confirmar cita» solo cuando el servidor la va a confirmar (alInstante)");
  if (!sinComent(PL).includes('z === "sin_punto_negocio" || z === "sin_punto_destino" ? { ok: false,')) falla(G, PL, 0, "la pantalla del plan no deja empezar sin saber si llega");
  if (suma < 1 && LISTA.size) falla(G, L, 0, "no encontró ninguna consulta que mida: el extractor está roto");
}
