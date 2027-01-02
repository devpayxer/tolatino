/* 1 ene · La ayuda de Comida plato por plato (docs/diseno/plan/comida-ayuda-motor.md, A1 a A4): cada plato por su línea y hasta los que llevó, el monto lo calcula el servidor y nunca llega de la
   pantalla, y el negocio solo la lee si es suya. Al revés: pruebas/alreves/alrevesAyudaPorPlato.cjs. Prueba: pruebas/e2e/ayuda-por-plato.cjs. */
const G = "ayudaPorPlato";
export const NOMBRE = G;
const W = "apps/web", P = `${W}/lib/ayuda-platos.ts`, C = `${W}/lib/ayuda-platos-cuenta.ts`, A = `${W}/lib/ayuda.ts`, M = "packages/db/migrations/1513_ayuda_por_plato.sql";
export function ayudaPorPlato({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [P, C, A, M]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), p = sinComent(P), c = sinComent(C), a = sinComent(A), m = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  const lee = p.slice(p.indexOf("export function leerPlatos("), p.indexOf("export async function pedirPorPlatos(")), pide = p.slice(p.indexOf("export async function pedirPorPlatos("), p.indexOf("export type PlatoAyuda"));
  if (!lee || !pide) return no(P, "ya no está leerPlatos o pedirPorPlatos");
  if (/monto|amount|cents|precio|total/i.test(lee) || /\bp\??\.(?:monto|amount|total|cents)/.test(pide)) no(P, "el monto lo calcula el servidor: de la pantalla no se lee ninguno");
  if (!pide.includes("SIN_MONTO.has(x.que) || l.pagado === null ? null : pagadoPorUnidades(l.pagado, l.qty, x.q)")) no(P, "el monto de cada plato sale de lo pagado por su línea, y «le falta algo» y «tamaño equivocado» no llevan");
  if (/on conflict/.test(pide) && !pide.includes("if (!h) throw new Error(")) no(P, "después de escribir ya no se contesta que no: se deshace");
  if (!pide.includes("if (!l) return no(") || !pide.includes("if (x.q > l.qty) return no(")) no(P, "solo los platos de ese pedido y hasta los que llevó");
  if (!lee.includes("if (CON_FOTO.has(que) && !foto) return no(")) no(P, "«es otro», «frío» y «dañado» piden foto");
  if (!pide.includes("if (!o.abierta) return APAGADA();") || !p.includes("const ABIERTA = `flag_en_ciudad('comida.ayuda_por_plato', o.city_id) and ${PEDIDO_DEL_DIA}`;")) no(P, "con el interruptor apagado no se abre ninguna por platos");
  const orden = ["pg_advisory_xact_lock(hashtext('persona:'", "for update of p`", "for update of o`", "insert into help_requests ", "insert into help_request_items ", "await pasarLoDeAntes("].map((x) => pide.indexOf(x));
  if (orden.some((x, i) => x < 0 || (i && x < orden[i - 1]))) no(P, "los candados van en orden (persona, cobros, pedido, solicitud) y lo de un dueño anterior pasa al equipo al final");
  if (!/export async function platosDelNegocio[\s\S]*?h\.business_id = \$2 and o\.kind = 'order' and \$\{AYUDA_DE_HOY\(\)\} order by i\.id`/.test(p) || !p.includes("case when not $3::boolean and ${FOTO_AYUDA_NEGOCIO} then ${FOTO} end")) no(P, "el negocio lee los platos solo si la ayuda es suya, y la foto con su regla");
  if (!/if \(p\?\.platos !== undefined\) return \(await import\("\.\/ayuda-platos"\)\)\.pedirPorPlatos\(userId, numero, p\);/.test(a)) no(A, "la ayuda por platos entra por pedirAyuda");
  if (!c.includes("if (L.reduce((a, l) => a + l.total, 0) !== P.sub) return null;") || !c.includes("return hasta(Math.min(qty, desde + n)) - hasta(Math.min(qty, desde));")) no(C, "la cuenta suma exacto lo pagado, o no dice un monto");
  const t = String(ultimaFn("help_request_items_antes") ?? "");
  if (!t.includes("l.operation_id <> h.operation_id") || !t.includes("if new.qty > l.qty then raise") || !t.includes("raise exception 'ayuda: lo que se pidió por plato no se cambia'")) no(M, "la base no deja un plato de otro pedido, más de los que llevó ni cambiar lo pedido");
  if (!m.includes("force row level security") || !/'comida\.ayuda_por_plato', false, true/.test(m) || !/'comida\.devolver_al_momento', false, true/.test(m) || !/'comida\.pasar_a_recoger', false, true/.test(m)) no(M, "RLS forzada e interruptores apagados de fábrica");
}
