// 23 dic (A-2, textos de dinero; plan docs/diseno/plan/a2-el-panel-se-entera.md, reglas 10, 12 y 13) · Guardián pagoDichoComoFue (dinero: CE, nace con su «al revés»).
// Lo que se vio: listas que decían «pagado» o «Pagas en el local» por el estado o por lo que se eligió, no por el cobro. Afirma:
//   (a) Las listas de pedidos y apartados del cliente (y las del panel) sacan cómo se pagó de comoSePago + COBRO_SQL, no de un texto fijo según el estado.
//   (b) comoSePago no dice «DEVUELTO» sin c.dev >= c.cob y dice «DEVOLUCIÓN EN CAMINO» con devoluciones pendientes.
//   (c) COBRO_SQL solo se usa dentro de txAcceso / qAcceso (payments tiene RLS: sin declarar quién pide, el cobro saldría vacío).
//   (d) La promesa «El precio que ves es el que pagas en la caja» (y su inglés) no vuelve a apps/web ni a docs/ayuda.
//   (e) La tarjeta «Ordenar» de las listas pasa por recibenPedidos.
// Al revés: pruebas/alreves/alrevesPagoDicho.cjs. De punta a punta: pruebas/e2e/a2-textos-dinero.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "pagoDichoComoFue";

export function pagoDichoComoFue({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", C = `${W}/lib/como-se-pago.ts`, MC = `${W}/lib/mi-cuenta.ts`, AP = `${W}/lib/apartados.ts`, PC = `${W}/app/(app)/cuenta/pedidos/Pedidos.tsx`,
    PA = `${W}/app/panel/Apartados.tsx`, TS = `${W}/lib/tarjetas.ts`, TA = `${W}/lib/tarjeta.ts`;
  for (const f of [C, MC, AP, PC, PA, TS, TA]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo que dice cómo se pagó");
  const no = (f, t) => falla(G, f, 0, t);

  // (a) · Del cobro, no del estado.
  if (!/o\.pay_mode as pm, \$\{COBRO_SQL\} as cobro/.test(sinComent(MC))) no(MC, "la lista de pedidos del cliente lee el cobro (COBRO_SQL)");
  if ((sinComent(AP).match(/\$\{COBRO_SQL\} as cobro/g) ?? []).length !== 3) no(AP, "los apartados (cliente, lista del panel y detalle) leen el cobro (COBRO_SQL)");
  const pc = sinComent(PC);
  if (!/vs: comoSePago\(\{ c: o\.cobro, pm: o\.pm,/.test(pc) || !/comoSePago\(\{ c: a\.cobro, pm: a\.pm,/.test(pc)) no(PC, "cómo se pagó sale de comoSePago con el cobro de cada fila");
  if (/E2\("(?:PAGADO|PAGADO EN LÍNEA|NO SE COBRÓ|DEVUELTO|PAGAS EN EL LOCAL|TARJETA RETENIDA)"/.test(pc)) no(PC, "nada de un texto de pago fijo según el estado: lo dice comoSePago");
  const pa = sinComent(PA);
  if (/x\.st === "done" \? E2\("pagado en línea"/.test(pa) || !/if \(!muerto && k\.cob > 0 && !k\.dev && !k\.camino\) return E2\("pagado en línea"/.test(pa)
    || !/if \(!muerto && x\.st !== "done" && !k\.cob && k\.ret > 0\) return E2\("pago retenido"/.test(pa) || !/return \(comoSePago\(\{ c: k,/.test(pa)
    || /x\.pagado \? E2\("PAGO RETENIDO"/.test(pa)) no(PA, "el panel dice «pagado en línea» o «pago retenido» según el cobro, no según lo que se eligió al apartar");

  // (b) · Devuelto solo si volvió todo; lo pendiente, «en camino».
  const c = sinComent(C);
  if ((c.match(/E2\("DEVUELTO", "REFUNDED"\)/g) ?? []).length !== 1 || !/if \(c\.dev >= c\.cob\) return E2\("DEVUELTO", "REFUNDED"\);\s*if \(c\.camino > 0\) return E2\("DEVOLUCIÓN EN CAMINO", "REFUND ON ITS WAY"\);/.test(c))
    no(C, "«DEVUELTO» solo con c.dev >= c.cob, y lo pendiente es «DEVOLUCIÓN EN CAMINO»");
  if (!/'camino', coalesce\(\(select sum\(r\.amount_cents\) from refunds r [^\n]*r\.status = 'pending'\), 0\)::int/.test(c)) no(C, "«en camino» son las devoluciones pendientes");

  // (c) · Con quién pide declarado.
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const fuentes = [...ver(`${W}/lib`), ...ver(`${W}/app`)];
  for (const f of fuentes) {
    const t = sinComent(f);
    for (const x of t.matchAll(/\$\{COBRO_SQL\}/g)) {
      const antes = [...t.slice(0, x.index).matchAll(/\b(txAcceso|qAcceso|db\(\)\s*\.query|db\.query|c\.query)\b/g)].pop()?.[1];
      if (antes !== "txAcceso" && antes !== "qAcceso") no(f, "COBRO_SQL se usa dentro de txAcceso o qAcceso: los cobros tienen RLS");
    }
  }

  // (d) · La promesa que no era.
  const ayuda = readdirSync("docs/ayuda").filter((n) => n.endsWith(".md")).map((n) => `docs/ayuda/${n}`);
  for (const f of [...fuentes, ...ayuda, `${W}/lib/cms-cadenas.json`, `${W}/lib/cms-cadenas-e2.json`].filter((x) => existsSync(x)))
    if (/el precio que ves es el que pagas en la caja|price you see is (?:the price|what) you pay at the register/i.test(readFileSync(f, "utf8")))
      no(f, "vuelve «El precio que ves es el que pagas en la caja»: en la caja la tienda suma el impuesto");

  // (e) · «Ordenar» solo donde se puede pedir.
  if (!/recibenPedidos\(items\.filter\(/.test(sinComent(TS)) || !/botonPrincipal\(b\.cat, b\.pro, b\.tags, lang, piden\.has\(b\.id\), b\.phone \? b\.perfilSub\?\.cta : undefined\)/.test(sinComent(TS))) no(TS, "la tarjeta «Ordenar» pasa por recibenPedidos");
  const ta = sinComent(TA);
  if (!/pide \? ordenar : \{ label: E2\("Ver productos"/.test(ta) || !/return pide \? ordenar : \{ label: E2\("Ver menú"/.test(ta)) no(TA, "sin recibir pedidos, la tarjeta no dice «Ordenar»");
}
