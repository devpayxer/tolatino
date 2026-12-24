// 23 dic · Guardián unPedidoPorEnvio (dinero): con la señal caída, el primer envío pudo ser un pedido sin que la pantalla lo supiera; al cambiar el monto la pantalla
// manda otra clave (regla 13b, 9dd-10) y nacía un segundo pedido con otra retención. La clase: una clave nueva sin mirar qué fue de la anterior.
//   (1) comida y mercado, con el candado del negocio puesto y antes de retener, miran si un envío sin respuesta ya es un pedido, y van a ese;
//   (2) las dos pantallas mandan las claves que nadie contestó y solo las olvidan cuando el servidor contesta;
//   (3) pedidoDeOtroIntento mira solo los pedidos de quien pide.
// Al revés: pruebas/alreves/alrevesUnPedidoPorEnvio.cjs. De punta a punta: pruebas/e2e/din9dd10.cjs.
const G = "unPedidoPorEnvio";
export const NOMBRE = G;
const L = "apps/web/lib/", N = "apps/web/app/(app)/n/[id]/", P = `${N}pagar/Pagar.tsx`, M = `${N}mercado/PedidoMercado.tsx`;
const u = (t) => t.replace(/\s+/g, " ");

export function unPedidoPorEnvio({ existsSync, falla, sinComent }) {
  for (const f of [`${L}pedir.ts`, `${L}mercado.ts`, `${L}cobros.ts`, P, M]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  for (const [f, fn] of [[`${L}pedir.ts`, "crearPedido"], [`${L}mercado.ts`, "crearPedidoMercado"]]) {
    const t = u(sinComent(f)), t0 = t.slice(t.indexOf(`export async function ${fn}(`)), can = t0.indexOf("pg_advisory_xact_lock(hashtext('pedido:' || $1))"),
      mira = t0.indexOf('const antes = await pedidoDeOtroIntento(c, userId, p.clave, p.anteriores); if (antes) { await c.query("rollback"); return { ok: true, numero: antes }; }'), ret = t0.indexOf("retenerPedido(");
    if (can < 0 || mira < can || (ret >= 0 && ret < mira)) falla(G, f, 0, "no mira, con el candado puesto y antes de retener, si un envío sin respuesta ya es un pedido");
  }
  for (const [f, limpia] of [[P, "sinRespuesta.current = []; if (r.ok || !r.verificar) olvidarIntento"], [M, ".then((x) => { sinRespuesta.current = []; if (x.ok || "]]) {
    const t = u(sinComent(f));
    if (!t.includes("anteriores = sinRespuesta.current.filter((x) => x !== clave).slice(-5); sinRespuesta.current = [...anteriores, clave];") || !t.includes("...(anteriores.length ? { anteriores } : {})")) falla(G, f, 0, "no manda las claves de los envíos sin respuesta");
    if (!t.includes(limpia) || (t.match(/sinRespuesta\.current = \[\]/g) ?? []).length !== 1) falla(G, f, 0, "olvida una clave antes de que el servidor conteste");
  }
  const c = u(sinComent(`${L}cobros.ts`)), i = c.indexOf("export async function pedidoDeOtroIntento("), b = c.slice(i, c.indexOf("export ", i + 10));
  if (i < 0 || !b.includes("where user_id = $1::uuid and client_key = any($2::uuid[])")) falla(G, `${L}cobros.ts`, 0, "pedidoDeOtroIntento no se limita a los pedidos de quien pide");
}
