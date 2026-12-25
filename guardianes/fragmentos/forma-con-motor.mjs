// 22 dic · Guardián formaConMotor (contrato de formas de cobro, previo a CA-7b; docs/diseno/plan/catalogo-abierto.md). Las formas (svc_kind) que cobra cada
// categoría se escriben en UN sitio, apps/web/lib/cobro/<categoría>.ts, y son de verdad:
//   (1) cada archivo carga, está en indice.ts, y tiene motor si y solo si tiene formas;
//   (2) cada forma está en charge_kinds (migraciones), es del catálogo y se llama igual; el nombre lo trae un solo archivo;
//   (3) su motor la acepta: se carga el validador REAL y se le pasa la muestra de pruebas/cobro/<categoría>.json. La muestra dice además qué hace la forma con
//       $0 (la regla de dinero): «no» (el motor lo rechaza), «si» (puede valer $0), «siempre» (nunca lleva precio) o «aparte» (el precio sale de sus
//       datos); las tres últimas, con su porqué. Así una forma nueva que cae en una regla genérica del validador no se cuela sin que alguien lo diga;
//       Y `pide` (los datos que tiene que traer un sugerido, 0535) es EXACTAMENTE lo que ese validador exige: se le quita a la muestra un dato cada vez;
//   (4) el motor rechaza toda forma de charge_kinds que no está en el archivo de SU categoría;
//   (5) ninguna lista de formas vuelve a escribirse fuera, se llame como se llame: se leen los literales de TODO el código de apps/web y scripts/catalogo
//       (literales(), abajo) y cada lista de formas es un fallo salvo las de LEGITIMAS, que dicen por qué; la que repite la lista entera de una categoría
//       queda atada a ella y falla cuando esa categoría cambia. Tampoco en un check de la base;
//   (6) la base lo hace cumplir y nadie lo quita: las llaves de items y service_templates, los disparadores, y la app sin escribir charge_kinds.
// Al revés: pruebas/alreves/alrevesFormaConMotor.cjs (un caso por regla).
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { cargarCobro, cargarPuro, DIR_COBRO } from "../../scripts/catalogo/cobro.mjs";
const G = "formaConMotor";
export const NOMBRE = G;
const DM = "packages/db/migrations", INDICE = `${DIR_COBRO}/indice.ts`, CK = "apps/web/lib/catalogo-kinds.ts", M3 = "0527_formas_de_cobro_sin_checks.sql";
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* charge_kinds como queda después de todas las migraciones: { clave: { es, en, cat } }. Solo entiende la forma de la receta; otra cosa es un problema. */
function formasDeLaBase(migs, mal) {
  const K = {};
  for (const [f, t] of migs) {
    for (const m of t.matchAll(/insert into charge_kinds\b\s*(?:\(([^)]*)\))?([\s\S]*?);/gi)) {
      const cols = (m[1] ?? "").replace(/\s/g, ""), filas = m[2].replace(/^\s*values/i, "").replace(/on conflict \(key\) do nothing\s*$/i, "");
      const resto = filas.replace(/\(\s*'([a-z0-9_]+)'\s*,\s*'((?:[^']|'')*)'(?:::jsonb)?\s*(?:,\s*(true|false)\s*)?\)/gi, (_, k, n, c) => {
        try { const v = JSON.parse(n.replace(/''/g, "'")); K[k] ??= { es: v.es, en: v.en, cat: c !== "false" }; } catch { mal(f, `el nombre de «${k}» no es JSON`); }
        return "";
      });
      if (!/^key,name(,en_catalogo)?$/.test(cols) || resto.replace(/[\s,]/g, "")) mal(f, "un insert en charge_kinds va como en la receta: (key, name) values ('clave', '{\"es\": …, \"en\": …}') on conflict (key) do nothing");
    }
    for (const m of t.matchAll(/update charge_kinds\b([\s\S]*?);/gi)) {
      const k = /where key = '([a-z0-9_]+)'\s*$/i.exec(m[1])?.[1], n = /\bname = '((?:[^']|'')*)'/i.exec(m[1])?.[1], c = /\ben_catalogo = true\b/i.test(m[1]);
      if (!k || !K[k] || (n === undefined && !c)) { mal(f, "un update de charge_kinds cambia una clave que existe, con «where key = '…'», su name o en_catalogo = true"); continue; }
      if (n !== undefined) try { const v = JSON.parse(n.replace(/''/g, "'")); K[k] = { ...K[k], es: v.es, en: v.en }; } catch { mal(f, `el nombre de «${k}» no es JSON`); }
      if (c) K[k].cat = true;
    }
  }
  return K;
}
/* Cómo se llama cada validador. Uno nuevo con la firma (k, cents, a) no necesita estar aquí. */
const LLAMAR = {
  limpiarOficio: (mod, cat, k, x) => { const r = mod.limpiarOficio(mod.rubroDe(cat), { k, cents: x.cents, dur: x.dur, a: x.a }); return r.ok ? { ok: true, ...r.v } : r; },
  limpiarSP: (mod, cat, k, x) => mod.limpiarSP(mod.rubroSvc(cat), k, x.cents, x.a),
  limpiarInsc: (mod, cat, k, x) => mod.limpiarInsc(k, x.cents, x.a, mod.rubroSvc(cat)),
  limpiarFe: (mod, cat, k, x) => mod.limpiarFe(k, x.cents, x.a, x.fun === true),
};

/* (5) Las listas que SÍ van escritas donde están, cada una con su motivo. Se agrega una solo si NO es la lista de lo que una categoría cobra (esa sale de
   lib/cobro). Se nombra «#nombre» (la constante, el tipo o la función que la contiene: rótulos y consultas de una categoría entera, que crecen con ella) o
   «tipo:formas» (un subconjunto exacto: si cambia, se vuelve a decir). Tipos: arr, obj, uni y tip (tipos), enum, case, sql, str (texto con separadores) y re
   (expresión regular). Una que ya no está en su archivo es un fallo. Dos cosas más van escritas con ella:
   «=auto+hogar»: la que repite la lista ENTERA de una categoría dice de cuál (el nombre de su archivo en lib/cobro). Queda atada a la categoría, no a las palabras:
     entre todas sus apariciones tiene que decir todas las formas de esas categorías y ninguna de más, así que sumar una forma la pone en rojo hasta revisar ese sitio.
     Una que hoy es igual a la lista entera de una categoría (tres o más) y no lo dice es un fallo; «=» a secas dice que es casualidad: son
     palabras de otra cosa, y ni se atan ni se cuentan.
   « x2»: cuántas veces aparece en el archivo (una si no se dice). Una copia más, o una menos, es un fallo. */
const LEGITIMAS = [
  ["no son formas de un servicio: son las dos clases de cobro fuera de sesión (offsession_charges.kind) que frenan una fusión de cuentas", {
    "apps/web/lib/datos/fusion-dinero.ts": ["sql:plan renta"] }],
  ["rótulos propios de la pantalla (lo que el dueño o el cliente lee de cada forma, con su explicación): al sumar una forma se suma aquí", {
    "apps/web/app/panel/Oficios.tsx": ["#formas=auto+hogar x2"], "apps/web/app/panel/Servicios.tsx": ["#KF=fiesta", "#KT=trans", "#KN=noche", "#KE=edu+ninos+deporte x3", "#KL=salud+pro x2"], "apps/web/lib/inscripciones-comun.ts": ["#FORMA=edu+ninos+deporte"],
    "apps/web/app/(app)/n/[id]/Pro.tsx": ["#meta=pro"], "apps/web/app/(app)/n/[id]/Salud.tsx": ["#meta=salud"], 
    "apps/web/app/admin/N360.tsx": ["#KIND_L"] }],
  ["qué ve el público de Inscripciones y de Noche, con su condición propia (la lista encendida, el evento en vivo): sumar una forma la enseña, y eso se decide aquí", {
    "apps/web/lib/visible-publico.ts": ["#CURSO_INSC=edu+ninos+deporte", "#SERVICIO_NOCHE=noche"] }],
  ["las formas que se reservan en Viajes: calcularViaje cobra como vehículo completo una que no conoce, así que una nueva no se reserva hasta escribir ahí su cuenta", {
    "apps/web/lib/viajes.ts": ["sql:asiento priv caja cotiza"], "apps/web/lib/viajes-buscar.ts": ["sql:asiento priv x2"], "apps/web/lib/trans-publico.ts": ["#EN_LA_APP"], "apps/web/app/admin/Transacciones.tsx": ["obj:asiento priv caja cotiza"] }],
  ["cómo se comportan algunas formas de Inscripciones y de Transporte (cuáles terminan solas, cuáles siguen cada mes, cuáles son un viaje): un subconjunto", {
    "apps/web/lib/inscripciones.ts": ["sql:curso clase hora"], "apps/web/lib/ninos-privado.ts": ["sql:mes semana"], "apps/web/lib/resenas.ts": ["sql:mes semana"], "apps/web/lib/transporte.ts": ["arr:asiento priv cotiza semana mes"] }],
  ["qué formas puede marcar «Gratis» el negocio (decisión CZ, items.is_free): motor por motor, y la base repite la lista en gratis_admite (0536); que otra entre se decide aquí, no al sumarla", {
    "apps/web/lib/oficios-texto.ts": ["#GRATIS_K x11"] }],
  ["cómo se comporta Auto y Hogar con algunas formas (sin cita, «desde», depósito, estimado previo, unidad, gancho): un subconjunto, no la lista", {
    "apps/web/app/(app)/n/[id]/Oficios.tsx": ["arr:desde pres"], "apps/web/lib/opciones-svc.ts": ["arr:emer plan grua"],
    "apps/web/app/(app)/n/[id]/visita/Visita.tsx": ["arr:desde cotiza pres diag visita hora area", "arr:desde pres", "arr:diag desde cotiza", "arr:visita hora area pres", "arr:lav insp"],
    "apps/web/app/(app)/n/[id]/visita/page.tsx": ["arr:grua emer plan"], "apps/web/lib/visitas.ts": ["arr:grua emer plan"], "apps/web/lib/total-servicio.ts": ["arr:desde cotiza pres"],
    "apps/web/app/panel/Oficios.tsx": ["arr:fijo desde goma x4", "arr:desde hora area emer plan", "arr:fijo insp goma grua", "arr:fijo diag lav goma insp", "arr:visita fijo hora area pres"],
    "apps/web/lib/cita-cuenta-db.ts": ["sql:cotiza desde"],
    "apps/web/app/panel/acciones-oficios.ts": ["arr:visita pres diag", "arr:fijo insp goma grua", "arr:desde cotiza pres", "arr:fijo diag lav goma insp", "arr:visita fijo hora area pres"],
    "apps/web/lib/estimados.ts": ["#EST_K x2"], "apps/web/lib/solicitudes-comun.ts": ["#SOL x2"], "apps/web/lib/oficios-texto.ts": ["#SIN_DESDE", "#CON_ESTIMADO x2", "arr:fijo desde goma"],
    "apps/web/lib/oficios.ts": ["arr:fijo desde goma", "arr:fijo desde", "arr:fijo area"], "apps/web/lib/solicitudes.ts": ["sql:diag visita x2"] }],
  ["qué formas se guardan como «desde» o pueden ir sin precio al crear la fila: un subconjunto", {
    "apps/web/lib/onb/alta-catalogo.ts": ["sql:desde cotiza x1"], "apps/web/app/panel/Servicios.tsx": ["arr:free cotiza walk"] }],
  ["las formas de Noche que se reservan (lista, mesa y VIP) y las que cuentan como incidente: un subconjunto", {
    "apps/web/lib/noche-reservas.ts": ["uni:lista mesa vip x2", "sql:lista mesa vip"], "apps/web/lib/noche-vigilar.ts": ["sql:mesa lista"] }],
  ["lo que vive en su propio módulo (propiedades y vehículos), para dejarlo fuera de Servicios, y los dos tratos de una propiedad", {
    "apps/web/app/panel/acciones-servicios.ts": ["sql:renta venta auto x3"], "apps/web/lib/autos-publico.ts": ["sql:renta venta auto"], "apps/web/lib/inmuebles-publico.ts": ["sql:renta venta auto"],
    "apps/web/lib/servicios.ts": ["sql:renta venta auto"], "apps/web/lib/visible-publico.ts": ["sql:renta venta auto"], "apps/web/lib/visitas-inm.ts": ["sql:renta venta auto"], "apps/web/lib/viajes-falta.ts": ["sql:renta venta auto"],
    "apps/web/lib/inmuebles.ts": ["sql:renta venta"], "apps/web/app/panel/Inmuebles.tsx": ["arr:renta venta"], "apps/web/lib/inmuebles-comun.ts": ["#Deal", "uni:hora fecha"],
    "apps/web/lib/inventario-buscar.ts": ["uni:renta venta"] }],
  ["no son formas de cobro, solo comparten palabras: cada cuánto sale un reporte, cómo entrega la puerta, clases de cobro de la pasarela y las unidades de precio del alta", {
    "apps/web/lib/reportes.ts": ["#Cada=", "#CADA="], "apps/web/app/admin/Analitica.tsx": ["#CADA=", "arr:dia semana mes="], "apps/web/app/panel/PuertaPestanas.tsx": ["uni:persona mesa="],
    "apps/web/lib/puerta-app.ts": ["uni:persona mesa="], "apps/web/lib/puerta-flujo.ts": ["uni:persona mesa=", "arr:persona mesa="], "apps/web/lib/pagos/pasarela.ts": ["uni:renta plan="],
    "apps/web/lib/onb/datos.ts": ["#CFG="], "apps/web/app/(app)/publica/logica.ts": ["#uL=", "#U="] }],
];
const COD5 = /^(apps\/web|scripts\/catalogo)\/.*\.(tsx?|jsx?|mjs|cjs|mts|cts)$/;
/* (5) Cada literal de un archivo que es una lista de palabras: { tipo, ks, nombre, linea }. Un arreglo (también de pares [clave, …] y de objetos con k, key, id…), las
   claves de un objeto SEA CUAL SEA su valor (un orden, un ícono, null, una función), los campos de un tipo o una interfaz, una unión de tipos, un enum, los case de un
   switch, un in ('a', 'b') o '{a,b}' de SQL, un texto «a b c» o «a-b-c» y una expresión regular a|b|c. «datos»: un objeto con algún valor que se lee al correr, o los
   campos de un tipo ({ dia: x.d, hora: x.h }): con solo dos palabras son datos, no una lista; con tres o más, cuenta. No ve una cadena de k === "a" || k === "b":
   eso es comportamiento, no una lista. */
function literales(ts, f, t) {
  const S = ts.createSourceFile(f, t, { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone }, true, /x$/.test(f) ? ts.ScriptKind.TSX : undefined), out = [];
  const pela = (e) => { while (e && (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e))) e = e.expression; return e; };
  const texto = (e) => { const x = e && pela(e); return x && ts.isStringLiteralLike(x) ? x.text : undefined; };
  const pon = (n, tipo, l, datos = false) => {
    const ks = [...new Set(l.filter((k) => k !== undefined))];
    if (ks.length < 2) return;
    let p = n;
    while (p && !((ts.isVariableDeclaration(p) || ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p) || ts.isTypeAliasDeclaration(p) || ts.isInterfaceDeclaration(p) || ts.isEnumDeclaration(p)) && p.name?.text)) p = p.parent;
    out.push({ tipo, ks, datos, nombre: p?.name.text ?? "", linea: S.getLineAndCharacterOfPosition(n.getStart(S)).line + 1 });
  };
  const leido = (e) => { // un valor que se lee al correr (x.d, f(x), d, `${d}`), sin ningún texto escrito dentro; un número, null, una función o una Constante no lo son
    const v = pela(e);
    if (v && ts.isStringLiteralLike(v)) return !v.text; // «» es un campo por llenar
    if (!v || ts.isNumericLiteral(v) || ts.isArrowFunction(v) || ts.isFunctionExpression(v) || /^(true|false|null|undefined|[A-Z]\w*)$/.test(v.getText(S))) return false;
    let txt = false;
    const w = (q) => { if ((ts.isStringLiteralLike(q) || ts.isTemplateHead(q)) && q.text) txt = true; else if (!txt) ts.forEachChild(q, w); };
    w(v);
    return !txt;
  };
  const elem = (e0) => {
    const e = pela(e0);
    if (ts.isArrayLiteralExpression(e)) return texto(e.elements[0]);
    if (ts.isObjectLiteralExpression(e)) return texto(e.properties.find((p) => ts.isPropertyAssignment(p) && /^(k|key|kind|svc_kind|forma|id|v|value)$/.test(p.name.text ?? ""))?.initializer);
    return texto(e);
  };
  const ve = (n) => {
    if (ts.isArrayLiteralExpression(n)) pon(n, "arr", n.elements.map(elem));
    else if (ts.isObjectLiteralExpression(n)) {
      const P = n.properties.filter((p) => !ts.isSpreadAssignment(p));
      pon(n, "obj", P.map((p) => p.name?.text ?? "?"), P.some((p) => ts.isShorthandPropertyAssignment(p) || (ts.isPropertyAssignment(p) && leido(p.initializer))));
    } else if (ts.isTypeLiteralNode(n) || ts.isInterfaceDeclaration(n)) pon(n, "tip", n.members.map((p) => p.name?.text ?? "?"), true);
    else if (ts.isEnumDeclaration(n)) pon(n, "enum", n.members.map((p) => texto(p.initializer) ?? p.name.text ?? "?"));
    else if (ts.isCaseBlock(n)) pon(n, "case", n.clauses.filter((c) => ts.isCaseClause(c)).map((c) => texto(c.expression) ?? "?"));
    else if (ts.isUnionTypeNode(n)) pon(n, "uni", n.types.map((x) => (ts.isLiteralTypeNode(x) && ts.isStringLiteralLike(x.literal) ? x.literal.text : undefined)));
    else if (ts.isRegularExpressionLiteral(n)) for (const m of n.text.matchAll(/[a-z0-9_]+(?:\|[a-z0-9_]+)+/g)) pon(n, "re", m[0].split("|"));
    else if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      for (const m of n.text.matchAll(/'[^']*'(?:\s*,\s*'[^']*')+/g)) pon(n, "sql", [...m[0].matchAll(/'([^']*)'/g)].map((x) => x[1]));
      for (const m of n.text.matchAll(/'\{([a-z0-9_",\s]+)\}'/g)) pon(n, "sql", m[1].split(/[",\s]+/).filter(Boolean));
      if (/^\s*[a-z0-9_]+(?:[\s,;|/.·+-]+[a-z0-9_]+)+\s*$/.test(n.text)) pon(n, "str", n.text.trim().split(/[\s,;|/.·+-]+/));
    }
    ts.forEachChild(n, ve);
  };
  ve(S);
  return out;
}

export function formaConMotor({ readFileSync, readdirSync, existsSync, falla, sinComent, archivos }) {
  let C;
  try { C = cargarCobro(resolve(".")); } catch (e) { return falla(G, DIR_COBRO, 0, `las formas de cobro no cargan: ${String(e?.message ?? e).split("\n")[0]}`); }
  const migs = readdirSync(DM).filter((f) => f.endsWith(".sql")).sort().map((f) => [`${DM}/${f}`, readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, "")]);
  const K = formasDeLaBase(migs, (f, que) => falla(G, f, 0, que));

  // (1) y (2)
  const arch = Object.entries(C.porArchivo).map(([n, c]) => ({ n, f: `${DIR_COBRO}/${n}.ts`, ...c })), nombra = {};
  if (!igual(C.COBROS.map((c) => c.cat).sort(), arch.map((c) => c.cat).sort()) || new Set(arch.map((c) => c.cat)).size !== arch.length)
    falla(G, INDICE, 0, "indice.ts junta todos los archivos de lib/cobro, uno por categoría y una sola vez");
  for (const c of arch) {
    if (new Set(c.kinds).size !== c.kinds.length) falla(G, c.f, 0, "una forma repetida en kinds");
    if (!!c.motor !== c.kinds.length > 0) falla(G, c.f, 0, "tiene motor si y solo si tiene formas: una forma sin quien la guarde y la cobre no se ofrece");
    for (const k of c.kinds) {
      if (!K[k]) falla(G, c.f, 0, `la forma «${k}» no está en charge_kinds: falta su insert en una migración`);
      else if (!K[k].cat) falla(G, c.f, 0, `la forma «${k}» no es del catálogo (en_catalogo = false): la base la rechaza en plantillas y perfiles`);
    }
    for (const [k, v] of Object.entries(c.etiquetas)) {
      if (!c.kinds.includes(k)) falla(G, c.f, 0, `etiqueta de «${k}», que no es una forma de esta categoría`);
      if (nombra[k]) falla(G, c.f, 0, `«${k}» ya la nombra ${nombra[k]}: el nombre lo trae un solo archivo`);
      nombra[k] = c.f;
      if (K[k] && (v.es !== K[k].es || v.en !== K[k].en)) falla(G, c.f, 0, `«${k}» se llama distinto en charge_kinds («${K[k].es}» / «${K[k].en}»)`);
    }
  }
  for (const c of arch) for (const k of c.kinds) if (!nombra[k]) falla(G, c.f, 0, `la forma «${k}» no tiene etiqueta ES/EN: el Super Admin mostraría la clave`);

  let ATR = [];
  try { ATR = cargarPuro(resolve("."), "apps/web/lib/attrs-plantilla.ts").CLAVES_ATTRS; } catch (e) { falla(G, "apps/web/lib/attrs-plantilla.ts", 0, `no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
  for (const c of arch) {
    for (const [k, l] of Object.entries(c.pide ?? {})) if (!c.kinds.includes(k) || !l.length || l.some((x) => !ATR.includes(x))) falla(G, c.f, 0, `pide.${k}: una forma de esta categoría con datos de attrs-plantilla.ts (los que la base deja llevar a una plantilla)`);
    if (c.formas && !igual([...new Set(Object.values(c.formas))].sort(), [...c.kinds].sort())) falla(G, c.f, 0, "formas: cada palabra que recibe el motor dice en qué forma se guarda, y están todas las de kinds");
  }

  // (3) y (4) · el validador real de cada motor, con la base de mentira (aquí no se consulta nada).
  const L = createRequire(import.meta.url)("../../pruebas/lib/ts-servidor.cjs"), mods = new Map();
  const db = { db: () => { throw new Error("un validador no consulta la base"); }, tx: () => { throw new Error("un validador no consulta la base"); } };
  for (const c of arch.filter((x) => x.motor && x.kinds.length)) {
    const [ruta, fn] = c.motor.split("#"), MU = `pruebas/cobro/${c.n}.json`;
    if (!existsSync(ruta)) { falla(G, c.f, 0, `su motor no existe: ${ruta}`); continue; }
    if (!mods.has(ruta)) { try { mods.set(ruta, L.cargarApp(ruta, { "apps/web/lib/db.ts": db })); } catch (e) { mods.set(ruta, null); falla(G, ruta, 0, `el motor no carga: ${String(e?.message ?? e).split("\n")[0]}`); } }
    const mod = mods.get(ruta);
    if (!mod) continue;
    if (typeof mod[fn] !== "function") { falla(G, c.f, 0, `su motor no exporta ${fn}`); continue; }
    if (!existsSync(MU)) { falla(G, MU, 0, `falta la muestra de cada forma de ${c.cat}`); continue; }
    const M = JSON.parse(readFileSync(MU, "utf8")), pasar = (k, x) => { try { return (LLAMAR[fn] ?? ((m, _c, k2, y) => m[fn](k2, y.cents, y.a)))(mod, c.cat, k, { a: {}, ...x }); } catch (e) { return { ok: false, es: `lanza: ${e.message}` }; } };
    for (const k of Object.keys(M)) if (!c.kinds.includes(k)) falla(G, MU, 0, `muestra de «${k}», que no es una forma de ${c.cat}`);
    for (const k of c.kinds) {
      const m = M[k], en = m?.entrada ?? k;
      if (!m?.va || !["no", "si", "siempre", "aparte"].includes(m.cero)) { falla(G, MU, 0, `«${k}» no tiene su muestra (va) y lo que hace con $0 (cero: no, si, siempre o aparte)`); continue; }
      const r = pasar(en, m.va), r0 = pasar(en, { ...m.va, cents: 0 }), da = m.cero === "siempre" ? 0 : m.da ?? m.va.cents;
      if (!r.ok || r.k !== k) { falla(G, c.f, 0, `${fn} no acepta «${k}» de ${c.cat}: ${r.ok ? `guarda «${r.k}»` : r.es}`); continue; }
      if (r.cents !== da || (m.cero !== "siempre" && !(da > 0))) falla(G, MU, 0, `«${k}»: ${fn} guarda ${r.cents} y la muestra dice ${da}`);
      const real = r.cents === 0 ? "siempre" : !r0.ok ? "no" : r0.cents > 0 ? "aparte" : "si";
      if (m.cero !== real) falla(G, MU, 0, `«${k}» sin regla de dinero clara: a $0 el motor hace «${real}» y la muestra dice «${m.cero}»`);
      if (m.cero !== "no" && !(String(m.por ?? "").trim().length > 9)) falla(G, MU, 0, `«${k}» puede guardarse a $0 y la muestra no dice por qué (por)`);
      if (m.cero === "aparte" && !m.mal?.length) falla(G, MU, 0, `«${k}» saca el precio de sus datos: la muestra trae al menos una sin ellos que el motor rechaza (mal)`);
      const exige = fn === "limpiarOficio" ? [] : Object.keys(m.va.a ?? {}).filter((x) => { const { [x]: _, ...a } = m.va.a; return !pasar(en, { ...m.va, a }).ok; }), pide = c.pide?.[k] ?? [];
      if (!igual([...pide].sort(), exige.sort())) falla(G, c.f, 0, `pide.${k} dice «${pide.join(", ") || "nada"}» y ${fn} exige «${exige.join(", ") || "nada"}»: un sugerido se cargaría sin poder sugerirse nunca (o se rechazaría de más)`);
      for (const x of m.mal ?? []) if (pasar(en, x).ok) falla(G, MU, 0, `«${k}»: ${fn} acepta una muestra que tiene que rechazar (${JSON.stringify(x)})`);
    }
    const deMas = Object.keys(K).filter((k) => !c.kinds.includes(k) && Object.values(M).some((m) => m?.va && pasar(k, m.va).ok));
    if (deMas.length) falla(G, ruta, 0, `${fn} acepta en ${c.cat} formas que no están en ${c.f}: ${deMas.join(", ")}`);
  }

  // (5) Ninguna otra lista: dos o más palabras que son TODAS formas, o las de una categoría entera (tres o más) con lo que sea al lado.
  const ts = createRequire(import.meta.url)("typescript"), enteras = arch.filter((c) => c.kinds.length > 2), vistas = new Set();
  const UNA = `(?:${Object.keys(K).join("|")})`, // una forma pegada a una comilla, | o {}, como clave de un objeto, o junto a otra: lo que puede ser una lista
    CERCA = new RegExp(`(?<=["'\`|{]\\s*)${UNA}\\b|\\b${UNA}(?=\\s*["'\`|}:?=(])|\\b${UNA}(?=[\\s,;|/.·+-]+${UNA}\\b)`, "g"), orden = (x) => [...x].sort().join(" "), EXC = new Map(); // archivo → { clave: { como: como está escrita, cats, veces, hay, dice } }
  for (const [por, porArch] of LEGITIMAS) for (const [f, l] of Object.entries(porArch)) {
    if (!(String(por ?? "").trim().length > 29)) falla(G, f, 0, `la excepción ${l.join(", ")} de LEGITIMAS no dice su motivo`);
    if (!EXC.has(f)) EXC.set(f, new Map());
    for (const como of l) {
      const [, que, , cats, n] = /^(.*?)(=([a-z+]*))?(?: x(\d+))?$/.exec(como), sinCat = cats?.split("+").filter((c) => c && !C.porArchivo[c]) ?? [];
      if (sinCat.length) falla(G, f, 0, `la excepción «${como}» de LEGITIMAS nombra una categoría que no está en lib/cobro: ${sinCat.join(", ")}`);
      EXC.get(f).set(que[0] === "#" ? que : `${que.split(":")[0]}:${orden(que.split(":")[1].split(" "))}`, { como, cats: cats?.split("+").filter((c) => C.porArchivo[c]), veces: Number(n ?? 1), hay: 0, visto: false, dice: new Set() });
    }
  }
  for (const f of archivos.filter((x) => COD5.test(x) && (!x.startsWith(`${DIR_COBRO}/`) || x === INDICE))) {
    const t = readFileSync(f, "utf8"), exc = EXC.get(f) ?? new Map();
    EXC.delete(f);
    if (!exc.size && new Set(t.match(CERCA) ?? []).size < 2) continue; // sin dos formas distintas en esos lugares no hay lista: no se analiza
    for (const { tipo, ks, datos, nombre, linea } of literales(ts, f, t)) {
      for (const x of [`#${nombre}`, `${tipo}:${orden(ks)}`]) if (exc.has(x)) exc.get(x).visto = true; // está, aunque sus palabras todavía no sean formas
      if (!(ks.every((k) => K[k]) ? !datos || ks.length > 2 : enteras.some((c) => c.kinds.every((k) => ks.includes(k))))) continue;
      const e = exc.get(`#${nombre}`) ?? exc.get(`${tipo}:${orden(ks)}`);
      if (e) {
        e.hay++;
        ks.forEach((k) => e.dice.add(k));
        const es = e.cats ? null : enteras.find((c) => orden(c.kinds) === orden(ks));
        if (es) falla(G, f, linea, `la excepción «${e.como}» de LEGITIMAS es hoy la lista entera de ${es.f}: se ata a ella («=${es.n}») para que sumar una forma la revise`);
        continue;
      }
      vistas.add(`${f} ${nombre}`);
      falla(G, f, linea, `${nombre || "un literal suelto"} vuelve a escribir la lista de formas (${ks.slice(0, 4).join(", ")}${ks.length > 4 ? "…" : ""}): sale de lib/cobro/<categoría>.ts; si es un subconjunto de comportamiento, va en LEGITIMAS con su motivo`);
    }
    for (const { como, cats, veces, hay, visto, dice } of exc.values()) {
      if (!visto) { falla(G, f, 0, `la excepción «${como}» de LEGITIMAS ya no está en el archivo: se quita (o se corrige)`); continue; }
      if (cats && !cats.length) continue;
      if (hay !== veces) falla(G, f, 0, `la excepción «${como}» de LEGITIMAS vale para ${veces} y en el archivo hay ${hay}: una copia más de la lista sale de lib/cobro (o se dice con « x${hay}»)`);
      if (!cats) continue;
      const suyas = new Set(cats.flatMap((c) => C.porArchivo[c].kinds)), falta = [...suyas].filter((k) => !dice.has(k)), demas = [...dice].filter((k) => !suyas.has(k));
      if (falta.length) falla(G, f, 0, `«${como}» repite la lista de ${cats.join(", ")} y no dice «${falta.join("», «")}»: revisa ese sitio y súmala (o di en LEGITIMAS por qué no va)`);
      if (demas.length) falla(G, f, 0, `«${como}» repite la lista de ${cats.join(", ")} y dice «${demas.join("», «")}», que ya no es de ahí`);
    }
  }
  for (const f of EXC.keys()) falla(G, f, 0, "LEGITIMAS nombra un archivo que no existe: se quita su excepción");
  // Una constante KIND o FORMA de los validadores que reparte sus formas en varios literales (dos o más en total) también es una lista.
  for (const f of new Set([CK, "apps/web/lib/inscripciones-comun.ts", "apps/web/lib/oficios.ts", "apps/web/lib/servicios.ts", ...arch.filter((c) => c.motor).map((c) => c.motor.split("#")[0])])) {
    if (!existsSync(f)) continue;
    for (const m of sinComent(f).matchAll(/\b(?:const|let|var)\s+(\w*(?:KIND|FORMA)\w*)\b[^=;]*=(?!>)([^;]*);/g)) {
      const ks = [...m[2].matchAll(/["'`]([^"'`]*)["'`]/g)].map((x) => x[1]);
      if (ks.length > 1 && ks.every((k) => K[k]) && !vistas.has(`${f} ${m[1]}`)) falla(G, f, 0, `${m[1]} vuelve a escribir la lista de formas (${ks.slice(0, 4).join(", ")}…): sale de lib/cobro/<categoría>.ts`);
    }
  }
  if (!/export const KINDS_CAT\b[^=]*= Object\.fromEntries\(COBROS\.map\(\(c\) => \[c\.cat, c\.kinds\]\)\);/.test(sinComent(CK))) falla(G, CK, 0, "KINDS_CAT sale entera de lib/cobro/indice.ts (COBROS)");
  for (const [f, t] of migs.filter(([x]) => x.slice(DM.length + 1) > M3)) {
    const u = t.replace(/\s+/g, " ").toLowerCase();
    if (/check \(+ ?(\w+ is null or )?svc_kind (= any|in\b)|\bkinds <@/.test(u)) falla(G, f, 0, "una lista de formas en un check: agregar una forma es un insert en charge_kinds, no rehacer un check (el último que lo rehace borra lo del otro carril)");
    // (6)
    if (/drop constraint (if exists )?(items|service_templates)_svc_kind_fk|(drop|disable) trigger (if exists )?(subcategory_profiles_formas|service_templates_forma|charge_kinds_fija)\b|grant [^;]*\bon (table )?(public\.)?charge_kinds\b|create or replace function (public\.)?charge_kinds_(fija|del_catalogo)\b/.test(u))
      falla(G, f, 0, "quita o cambia lo que hace cumplir las formas de cobro (llaves, disparadores o permisos de charge_kinds)");
  }
  const todo = migs.filter(([x]) => /\/052[567]_/.test(x)).map(([, t]) => t.replace(/\s+/g, " ")).join(" ");
  for (const [que, re] of [["la llave de items", /alter table items validate constraint items_svc_kind_fk;/], ["la llave de service_templates", /alter table service_templates validate constraint service_templates_svc_kind_fk;/],
    ["el disparador de los perfiles", /create trigger subcategory_profiles_formas before insert or update of kinds on subcategory_profiles for each row execute function charge_kinds_del_catalogo\(\);/],
    ["el disparador de las plantillas", /create trigger service_templates_forma before insert or update of svc_kind on service_templates for each row execute function charge_kinds_del_catalogo\(\);/],
    ["que una clave no se borre ni cambie", /create trigger charge_kinds_fija before update or delete on charge_kinds for each row execute function charge_kinds_fija\(\);/],
    ["que la app no escriba charge_kinds", /revoke insert, update, delete on charge_kinds from tolatino_app;/]]) if (!re.test(todo)) falla(G, `${DM}/${M3}`, 0, `falta ${que} (0525 a 0527)`);
}
