// 27 dic (HGR-65; dinero: nace con su «al revés») · Guardián comisionQuedaUna: la comisión que queda de un cobro con tarjeta la dice UNA regla (lib/cobros.ts › QUEDA) y cada clase de cobro dice
// lo mismo que SU liquidación. Se vio: un boleto que cancela el comprador deja su cargo entero a To'Latino y el equipo leía la parte proporcional. Afirma:
//   (1) las tres clases: la de siempre en proporción; boletos (evt-) con lo perdonado y la disputa perdida, como evt_tramo_calc; ventas con fecha (fog-) por fogon_dinero, y con el cargo al cliente aparte;
//   (2) nadie más hace la cuenta: fuera de la regla (y de la pasarela, que simula la de Stripe) ninguna consulta ni pantalla multiplica la comisión o el cargo por lo que queda del cobro;
//   (3) nadie enseña la comisión original de un cobro como «comisión»;
//   (4) cada sitio que enseña comisión o lo que le llega al negocio sale de la regla: panel del negocio (semana, lista, arrastre, eventos privados) y Super Admin (ficha, Transacciones, Ingresos, la orden de
//       boletos), también de lo devuelto entero, que puede dejar comisión.
// Al revés: pruebas/alreves/alrevesComisionQueda.cjs. Contra las liquidaciones, al centavo: pruebas/e2e/comision-queda.cjs.
export const NOMBRE = "comisionQuedaUna";

export function comisionQuedaUna({ existsSync, falla, sinComent, codigo }) {
  const G = NOMBRE, W = "apps/web", Q = `${W}/lib/cobros.ts`, junto = (x) => x.replace(/\s+/g, " ");
  if (!existsSync(Q)) return falla(G, Q, 0, "falta la regla única de la comisión que queda");
  const q = junto(sinComent(Q)), ini = q.indexOf("export const DEV_NEGOCIO = "), fin = q.indexOf("export async function vendidoHoy(", ini), regla = q.slice(ini, fin);
  if (ini < 0 || fin < ini) return falla(G, Q, 0, "falta la regla única de la comisión que queda");
  // (1)
  const pide = (t, m) => { for (const x of [t].flat()) if (!regla.includes(x)) return falla(G, Q, 0, m); };
  pide(["when ${p}.status in ('released', 'failed') then 0 else ${p}.fee_cents::bigint * (${p}.amount_cents - d.dev) / nullif(${p}.amount_cents, 0) end as tot", "coalesce(${p}.service_cents, 0)::bigint * (${p}.amount_cents - d.dev) / nullif(${p}.amount_cents, 0) end as ser", "(select ${DEV_NEGOCIO(p)}::bigint as dev) d", "coalesce(f.neto, e.neto, case when ${p}.status in ('released', 'failed') then 0 else ${p}.amount_cents - d.dev - coalesce(n.tot, 0) end)::int as neto"],
    "un cobro de siempre: la comisión baja en la proporción de lo devuelto por cuenta del negocio, y uno soltado o que no salió no deja comisión ni dinero al negocio");
  pide(["case when y.lost > 0 then 0 else least(greatest(0, ${p}.fee_cents - y.waived), greatest(0, ${p}.amount_cents - y.dev)) end as com", "select sum(l.fee_waived_cents) from ticket_refund_lines l", "l.fee_kept_cents", "d.status in ('lost', 'accepted')", "${p}.transfer_group like 'evt-%'", "left join lateral (${COBRO_BOLETOS(p)}) e on true"],
    "un cobro de boletos: queda la comisión entera menos lo que se perdonó, y nada si se perdió la disputa, como evt_tramo_calc");
  pide(["m.comision as com, m.cargos as ser, m.devuelto as dev, m.neto from fogon_dinero(${p}.operation_id) m where ${p}.transfer_group like 'fog-%'", "coalesce(f.com, e.com, n.tot - n.ser, 0)::int as com", "coalesce(f.ser, case when e.com is null then n.ser else 0 end, 0)::int as serv", "coalesce(f.neto, e.neto,"],
    "una venta con fecha sale de su liquidación (fogon_dinero), con la comisión y el cargo al cliente por separado");
  // (2) y (3)
  const PASARELA = `${W}/lib/pagos/pasarela.ts`;
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) ) continue;
    const t = f === Q ? q.slice(0, ini) + q.slice(fin) : junto(sinComent(f));
    if (f !== PASARELA && (/\b(fee_cents|service_cents)(, 0\))?(::\w+)? \* \(/.test(t) || /\bcomision \* \(/.test(t))) falla(G, f, 0, "la comisión que queda se pide a lib/cobros.ts (QUEDA): aquí se vuelve a calcular");
    for (const s of t.match(/`[^`]*`/g) ?? []) if (/\b(from|join) payments\b/.test(s) && /\b(\w+\.)?fee_cents\)?(, 0\))?(::int)? as "?comision\b/.test(s)) falla(G, f, 0, "se enseña como comisión la original del cobro, no la que queda (QUEDA)");
  }
  // (4)
  const TODOS = "in ('captured', 'partially_refunded', 'refunded')";
  const SITIOS = [
    ["lib/cobros.ts", ["sum(kt.com + kt.serv)::bigint as com", "coalesce(sum(kt.com + kt.serv), 0)::int as comision", "coalesce(sum(kt.serv), 0)::int as servicio", "kq.com as comision, kq.serv as servicio"], "Cobros del panel"],
    ["lib/evento-privado.ts", ['select k.neto from payments p cross join ${QUEDA("p")} k', "neto: P.rows[0]?.neto ?? 0"], "lo que le llega de un evento privado"],
    ["lib/admin-dinero.ts", [`sum(k.com) filter (where status ${TODOS})`, `sum(k.serv) filter (where status ${TODOS})`, "sum(k.neto)::int as neto", "k.com as comision"], "la ficha del negocio"],
    ["lib/admin-tx.ts", ["coalesce(sum(kq.com), 0)::int as comision", "coalesce(kq.com, 0)::int as comision", `sum(kq.com), 0)::int from payments p cross join \${QUEDA("p")} kq where p.status ${TODOS}`, `sum(kq.serv), 0)::int from payments p cross join \${QUEDA("p")} kq where p.status ${TODOS}`], "Transacciones"],
    ["lib/admin-planes.ts", ["coalesce(sum(k.com + k.serv), 0)::int as fee", "sum(k.com + k.serv)::int as fee", `on p.status ${TODOS}`, `and p.status ${TODOS}`], "Ingresos"],
    ["lib/boletos-admin.ts", ["k.com + k.serv as comision"], "la orden de boletos"],
  ];
  for (const [f, xs, que] of SITIOS) {
    const p = `${W}/${f}`, t = existsSync(p) ? junto(sinComent(p)) : "";
    if ((p !== Q && !/import \{[^}]*\bQUEDA\b[^}]*\} from "\.\/cobros";/.test(t)) || xs.some((x) => !t.includes(x))) falla(G, p, 0, `${que}: la comisión que se enseña es la que queda (QUEDA), también la de lo devuelto entero`);
  }
  if (!sinComent(`${W}/app/panel/EventoPrivado.tsx`).includes("v: dinero(Math.max(0, x.pago.neto))")) falla(G, `${W}/app/panel/EventoPrivado.tsx`, 0, "«Te llega» es lo del negocio según la regla, no una cuenta en la pantalla");
}
