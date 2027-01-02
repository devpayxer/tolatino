/* 1 ene · Comida, pasar a recoger (docs/diseno/plan/comida-ayuda-motor.md, E1 a E6; 1517): se decide con los cobros y el pedido tomados, por el monto que la persona vio; lo que ya no se paga
   vuelve una vez y con su llave; el pedido conserva sus montos; no vuelve a domicilio; y todo el que dice cuánto se paga lee la misma resta. Al revés: pruebas/alreves/alrevesPasarARecoger.cjs.
   Prueba: pruebas/e2e/pasar-a-recoger.cjs. */
const G = "pasarARecoger";
export const NOMBRE = G;
const W = "apps/web/lib/", M = `${W}pasar-a-recoger.ts`, R = `${W}reparto-comun.ts`, S = "packages/db/migrations/1517_pasar_a_recoger.sql";
const Q = '${recogerQuitaSql("o")}';
/* Cada sitio que arma el total sin totalPagaSql resta lo que no se cobró. */
const LEEN = [["cierre-dia.ts", `greatest(0, o.total_cents - \${CARGOS} - ${Q})`, 2], ["cierre-dia.ts", 'o.delivery_cents - ${recogerQuitaSql("o", "envio")}', 1], ["cierre-dia.ts", 'o.tip_cents - ${recogerQuitaSql("o", "propina")}', 1],
  ["vendido-hoy.ts", `greatest(o.total_cents - ${Q}, p.pagado)`, 1], ["clientes-comida.ts", `o.small_order_fee_cents - ${Q} - coalesce(`, 3], ["pedido-sin-cobro.ts", `o.small_order_fee_cents - ${Q} as "enPersona"`, 1],
  ["otra-tarjeta.ts", "v.total -= v.quita;", 1], ["otra-tarjeta.ts", `${Q} as quita,`, 1], ["disputas.ts", `else o.total_cents end - ${Q} as total`, 1],
  ["pedidos.ts", 'o.delivery_cents - ${recogerQuitaSql("o", "envio")} as delivery_cents, o.tip_cents - ${recogerQuitaSql("o", "propina")} as tip_cents', 1], ["pedir.ts", "o.tip_cents -= o.rec_propina; o.total_cents -= o.rec_vuelve;", 1]];
export function pasarARecoger({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [M, R, S]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), m = sinComent(M), r = sinComent(R), de = (a, b) => { const i = m.indexOf(a), j = m.indexOf(b, i + 1); return i < 0 || j < 0 ? "" : m.slice(i, j); };
  const por = de("function porQueNo(", "const cuenta = "), pasa = de("export async function pasarARecoger(", "class Deshacer "), ve = de("export async function recogerDelCliente(", "export async function pasarARecoger("), dev = de("export async function devolverLoDeRecoger(", "const DE_MAS");
  for (const [x, q] of [["if (o.drive) return no(", "con DoorDash pedido o fijado no se puede"], ["if (o.conductor || o.salio ||", "con repartidor o ya en camino no se puede"], ["if (o.alcohol) return no(", "con alcohol no se puede"], ["if (!o.recoge) return no(", "el negocio tiene que entregar en el local"],
    ["o.duda || o.fallo !== null || o.monto !== o.antes ||", "el cobro tiene que estar entero y sin nada pendiente"]]) if (!por.includes(x)) no(M, q);
  if (!m.includes("and not o.mayoreo and exists (select 1 from businesses bc where bc.id = o.business_id and bc.category_id = 'NEG-FOOD') as on")) no(M, "solo pedidos de comida del día, nunca al por mayor");
  const o = ["for update of p`", "for update of o`", "const m = porQueNo(o);", "await cobroPorAclarar(c, id)", "if (visto?.paga !== k.paga) return", "insert into pickup_switches", "await bajarLoRetenido(c, id, k.paga, o.fee!, o.servicio ?? 0)", "idem: llaveRecoger(id, o.pago!)", "set mode = 'pickup'", "delete from delivery_codes", "await ejecutarDevolucionPago(r.dev"].map((x) => pasa.indexOf(x));
  if (o.some((x, i) => x < 0 || (i && x < o[i - 1]))) no(M, "los cobros, el pedido, mirar otra vez, el monto que vio, anotar, mover el dinero, cambiar el pedido y, después del commit, mandar");
  if (!/o\.number = \$1 and o\.user_id = \$2::uuid and o\.kind = 'order'/.test(ve) || !/number = \$1 and user_id = \$2::uuid and kind = 'order'/.test(pasa) || !ve.includes("!o.on ||") || !pasa.includes("if (!o || !o.on) return nada;")) no(M, "solo quien lo pidió, y con el interruptor de su ciudad encendido");
  if (!pasa.includes("array['to', 'drop', 'ext', 'tracking'")) no(M, "la dirección sale del pedido");
  if (!dev.includes("and how = 'retenido'") || !dev.includes("idem: llaveRecoger(op, x.pago)") || !/p\.amount_cents = s\.before_cents and s\.before_cents > s\.pays_cents/.test(m)) no(M, "si se cobró el total de antes, lo de más vuelve una vez y con la misma llave");
  const c = sinComent(`${W}cobros.ts`), i = c.indexOf(".alertarOtroMontoPago(p.id, p.amount, r.cobrado);");
  if (i < 0 || !c.slice(i, i + 250).includes(".devolverLoDeRecoger(opId)") || !sinComent(`${W}barrido.ts`).includes('["recoger", async () => (await import("./pasar-a-recoger")).barrerRecoger()]')) no(`${W}cobros.ts`, "el cobro que se cruzó con el cambio se mira al cobrar y en el barrido");
  if (!r.includes("recoger_quita(${a}.id, 'nunca', '${parte}')") || !r.includes("export const totalPagaSql = (a = \"o\") => `(${totalSinCargosSql(a)} - ${recogerQuitaSql(a)})`;") || !r.includes("- ${cargosAppSql(a)} + ${recogerQuitaSql(a)})`;")) no(R, "lo que se paga va sin lo que nunca se cobró");
  for (const [f, x, n] of LEEN) if (sinComent(W + f).split(x).length - 1 !== n) no(W + f, "dice cuánto se paga sin restar lo de un pedido que pasó a recoger");
  const of = sinComent(`${W}repartidor-ofertas.ts`), a = of.slice(of.indexOf("export async function aceptarOferta("), of.indexOf("export async function rechazarOferta(")), k = a.indexOf("if (o?.recoge) {");
  if (k < 0 || k > a.indexOf("set driver_id = ")) no(`${W}repartidor-ofertas.ts`, "nadie toma un pedido que ahora se recoge");
  const t = String(ultimaFn("pickup_switches_antes") ?? ""), q = String(ultimaFn("recoger_quita") ?? ""), s = readFileSync(S, "utf8");
  for (const [x, z] of [["o.mode is distinct from 'delivery'", "solo un pedido a domicilio"], ["o.driver_id is not null", "sin repartidor"], ["from drive_deliveries d", "sin DoorDash"], ["o.delivery_cents <> new.delivery_cents or o.tip_cents <> new.tip_cents", "los montos de ese pedido"], ["old.how = 'retenido' and new.how = 'cobrado'", "lo anotado no cambia"]]) if (!t.includes(x)) no(S, `la base también lo exige: ${z}`);
  if (!q.includes("que = 'todo' or s.how <> 'cobrado'")) no(S, "lo ya cobrado no se resta dos veces: lo explica su devolución");
  if (!/before update of mode, driver_id on operations/.test(s) || !String(ultimaFn("operations_ya_recoge") ?? "").includes("recoger_sin_vuelta")) no(S, "un pedido que pasó a recoger no vuelve a domicilio ni toma repartidor");
  if (!s.includes("create policy acceso on pickup_switches to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));")) no(S, "solo el equipo y el sistema leen esta tabla");
}
