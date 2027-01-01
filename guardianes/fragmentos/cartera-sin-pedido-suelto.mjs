/* C-7b (W1 y W2; 1509) · Apple Pay, Google Pay y Cash App: cada una con su interruptor, solo la que dice la pasarela, el mismo cobro de la tarjeta, y cerrar a mitad no deja ni pedido ni dinero
   retenido. Al revés: pruebas/alreves/alrevesCarteraSinPedidoSuelto.cjs. */
const G = "carteraSinPedidoSuelto";
export const NOMBRE = G;
const CA = "apps/web/lib/pagos/carteras.ts", PA = "apps/web/lib/pagos/pasarela.ts", PE = "apps/web/lib/pedir.ts", CO = "apps/web/lib/cobros.ts", VE = "apps/web/lib/pagos/verificacion.ts", M = "packages/db/migrations/1509_carteras.sql", GU = "apps/web/app/(app)/pago/acciones.ts";
export function carteraSinPedidoSuelto({ existsSync, readFileSync, falla, sinComent }) {
  for (const f of [CA, PA, PE, CO, VE, M, GU]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), ca = sinComent(CA), pa = sinComent(PA), pe = sinComent(PE), co = sinComent(CO);
  for (const k of ["pagos.apple_pay", "pagos.google_pay", "pagos.cash_app"]) if (!ca.includes(`flag_en_ciudad('${k}', b.city_id)`)) no(CA, `${k}: ya no mira su interruptor en la ciudad del negocio`);
  if (!ca.includes(`k !== "cashapp" || (p.hoy && !p.alcohol)`)) no(CA, "Cash App retiene 7 días: solo para un pedido de hoy y sin alcohol");
  const vale = ca.slice(ca.indexOf("export async function carteraVale"));
  if (!/carterasDe\(negocio, p\)\)\.some\(/.test(vale) || !vale.includes("await pasarela.carteraDe(pm)") || !vale.includes("if (real !== dicha) return no(")) no(CA, "la cartera vale si se ofrece para ese pedido y la pasarela dice que es esa (nunca la pantalla)");
  const i = pe.indexOf("await carteraVale(b.id,"), r = pe.indexOf("await retenerPedido("), a = pe.indexOf(`if (ret.estado === "accion")`), g = pe.indexOf("insert into operations (");
  if (i < 0 || r < i) no(PE, "la cartera se comprueba antes de retener");
  if (!pe.includes("hoy: !E && !AP && !PCM, alcohol: conAlcohol")) no(PE, "un pedido para otro día no puede pagar con Cash App");
  if (a < r || g < a || !/^if \(ret\.estado === "accion"\) \{\s*await c\.query\("rollback"\);/.test(pe.slice(a))) no(PE, "si falta aprobar el pago, el pedido se deshace antes de guardarse");
  if (!pa.includes("m.cartera !== (x.cartera ?? null)")) no(PA, "el simulador solo acepta una cartera en el pago que la declara");
  if (!pa.includes(`m.cartera === "cashapp"`)) no(PA, "Cash App siempre se aprueba en su app, también en el simulador");
  if (!pa.includes(`x.cartera === "cashapp" ? { payment_method_types: ["cashapp"], return_url: VOLVER() }`)) no(PA, "hacia Stripe, Cash App va con su método y a dónde volver");
  if (!co.includes("...(x.cartera ? { cartera: x.cartera } : {}),\n    ...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio }")) no(CO, "el pago con cartera va a nombre de quien paga: sin eso, lo que no se termina no se suelta solo");
  if (!co.includes("update payments set cartera = $2")) no(CO, "con cuál se pagó queda en el cobro");
  if (!/a\.status = 'verificada' and a\.kind = 'en_sesion'/.test(sinComent(VE))) no(VE, "el barrido ya no suelta lo aprobado que nunca llegó a pedido");
  const gu = sinComent(GU), g0 = gu.indexOf("export async function guardarTarjeta("), gt = gu.slice(g0, gu.indexOf("\nexport ", g0 + 1)), pc = gt.indexOf("const cartera = await pasarela.carteraDe(String(pm ?? \"\"));");
  const s1 = gt.indexOf(`if (cartera === "sin_respuesta") return no(`), s2 = gt.indexOf("if (cartera) return no("), t = Math.min(...["pasarela.cliente(", "/attach", "insert into payment_methods"].map((x) => gt.indexOf(x)));
  if (g0 < 0 || pc < 0 || s1 < pc || s2 < pc || t < Math.max(s1, s2)) no(GU, "una cartera no se guarda: lo comprueba el servidor con la pasarela antes de adjuntar o guardar nada");
  if (/\('pagos\.(apple_pay|google_pay|cash_app)', true/.test(readFileSync(M, "utf8"))) no(M, "las carteras nacen apagadas");
}
