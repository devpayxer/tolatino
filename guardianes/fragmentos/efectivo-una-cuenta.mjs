// 24 dic (JW) · Guardián efectivoUnaCuenta (dinero: CE, nace con su «al revés»). El efectivo de un pedido lo reparte UNA cuenta (lib/reparto-comun.ts): al negocio, el total sin la propina;
// la propina, de quien lo lleva; lo que falta sale primero de la propina. Afirma:
//   (a) La cuenta y su gemela en SQL dicen lo mismo.
//   (b) «Entregado» guarda lo que el cliente DIO (no el total) y lo reparte el servidor.
//   (d) Lo que le faltó al negocio se sabe: en el historial del pedido y con un aviso.
//   (c) La pantalla de cobro, el corte del negocio, Ganancias y el Super Admin la usan: nadie más suma lo cobrado entero ni la propina escrita en el pedido.
// Al revés: pruebas/alreves/alrevesEfectivoUnaCuenta.cjs. En el navegador: pruebas/e2e/rep2l.cjs y c6-efectivo.cjs.
export const NOMBRE = "efectivoUnaCuenta";
export function efectivoUnaCuenta({ falla, sinComent, archivos }) {
  const G = NOMBRE, L = "apps/web/lib/", RC = L + "reparto-comun.ts", R = L + "repartidor.ts", GA = L + "repartidor-ganancias.ts", P = "apps/web/app/repartidor/Repartidor.tsx";
  const c = sinComent(RC).replace(/\s+/g, " ");
  if (!/const suyo = Math\.max\(0, total - propina\), negocio = Math\.min\(recibido, suyo\); return \{ negocio, propina: recibido - negocio, falta: suyo - negocio \};/.test(c)) falla(G, RC, 0, "la cuenta: al negocio el total sin la propina, y lo que falta sale primero de la propina");
  if (!/`greatest\(0, \$\{totalPagaSql\(a\)\} - \$\{a\}\.tip_cents\)`/.test(c) || !/`least\(\$\{a\}\.cash_collected_cents, \$\{suyoSql\(a\)\}\)`/.test(c)
    || !/pay_mode = 'entrega' and \$\{a\}\.cash_collected_cents is not null then \$\{a\}\.cash_collected_cents - \$\{efectivoNegocioSql\(a\)\} else \$\{a\}\.tip_cents end`/.test(c)) falla(G, RC, 0, "la gemela en SQL ya no dice lo mismo que la cuenta");
  const r = sinComent(R);
  if (!/repartirEfectivo\(dado, o\.total, o\.tip\)/.test(r) || !/cash_collected_cents = case when pay_mode = 'entrega' then \$2::int end/.test(r) || !/\[o\.id, dado\]/.test(r)) falla(G, R, 0, "«Entregado» guarda lo que el cliente dio y lo reparte la cuenta");
  if (!/!Number\.isSafeInteger\(n\) \|\| n < 0/.test(c) || !/n > total \+ PROPINA_EFECTIVO_MAX/.test(c) || !/efectivoMal\(efectivo, o\.total, money\);\s+if \(mal\) return no\(/.test(r)) falla(G, R, 0, "«Entregado» no acepta un monto vacío, negativo o muy por encima del pedido");
  for (const [f, q] of [[R, "efectivoNegocioSql()"], [R, "propinaRealSql()"], [GA, "propinaRealSql()"], [L + "repartidor-admin.ts", "efectivoNegocioSql()"]]) if (!sinComent(f).includes(`\${${q}}`)) falla(G, f, 0, `no usa la cuenta del efectivo (${q})`);
  if (!/repartirEfectivo\(dado, x\.efectivo!, x\.propina\)/.test(sinComent(P))) falla(G, P, 0, "la pantalla de cobro separa lo del negocio y la propina con la cuenta");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && x !== RC)) if (/sum\([^)]*cash_collected_cents/.test(sinComent(f))) falla(G, f, 0, "suma lo cobrado entero: el corte y las ganancias van sin la propina (efectivoNegocioSql)");
  // (d) Lo que faltó se sabe: el historial del pedido dice la cuenta y al negocio le llega un aviso con el número.
  if (!/e\.kind === "delivered" && !pago && e\.note \? e\.note/.test(sinComent(L + "pedidos.ts"))) falla(G, L + "pedidos.ts", 0, "el historial del pedido ya no dice cuánto se cobró en efectivo ni si faltó");
  if (!/avisarNegocio\(f\.negocio, "biz_dlv_falta"/.test(r)) falla(G, R, 0, "si al negocio le falta efectivo, se le avisa con el número del pedido");
}
