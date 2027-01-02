"use client";
import { Ico, Kv } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PedidoVista } from "@/lib/pedir";
import { conCentavos, plata, sinPuntos } from "../../../limpio/dinero";
import type { PropinaPedido } from "./tipos";

/* Las líneas y los cargos: los mismos en la columna, en el recibo y al cancelar. */
export function CuentaPedido({ p, es, lineas = true }: { p: PedidoVista; es: boolean; lineas?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [ver, setVer] = useState(false), m = conCentavos;
  const cargo = (l: string) => <button type="button" className="lf-kvb" aria-expanded={ver} onClick={() => setVer((x) => !x)}>{l}<Ico n="ayu" s={16} /></button>;
  return (<>
    {lineas ? <>{p.lineas.map((l, i) => <Kv key={i} data-linea="" k={<>{p.encargo?.clase === "semana" ? null : `${l.q} `}{l.name}{l.sum ? <small>{(es ? l.sum.replace(/“([^”]*)”/g, "«$1»") : l.sum).replaceAll(" · ", ", ")}</small> : null}</>} v={m(l.price)} />)}<hr className="lf-kvl" /></> : null}
    <Kv k={E2("Comida", "Food")} v={m(p.sub)} />{p.envio ? <Kv k="Delivery" v={p.envio === usd(0) ? E2("Gratis", "Free") : m(p.envio)} /> : null}
    {p.servicio ? <Kv data-cargo-servicio="" k={cargo(E2("Servicio", "Service"))} v={m(p.servicio)} /> : null}{p.pequeno ? <Kv data-pedido-pequeno="" k={cargo(E2("Pedido pequeño", "Small order fee"))} v={m(p.pequeno)} /> : null}<Kv k={E2("Impuesto", "Tax")} v={m(p.tax)} />
    {p.propina ? <Kv k={E2("Propina", "Tip")} v={m(p.propina)} /> : null}{p.cupon ? <Kv data-cupon-linea="" verde k={E2(`Cupón ${p.cupon.code}`, `Coupon ${p.cupon.code}`)} v={`−${m(p.cupon.monto)}`} /> : null}
    {ver && (p.servicio || p.pequeno) ? <p data-cargos-info className="lf-leg">{E2("El cargo de servicio y el de pedido pequeño son de To’Latino (no del negocio): pagan el cobro seguro con tarjeta, la app y la ayuda. Solo se cobran con tarjeta. Si te devolvemos todo el pedido, también se devuelven.",
      "The service fee and the small order fee are To’Latino’s (not the business’s): they pay for secure card payments, the app and support. They are only charged when you pay by card. If we refund the whole order, they are refunded too.")}</p> : null}
    <Kv total k="Total" v={m(p.total)} /></>);
}
/* La propina de después, debajo del total: es otro cobro, con su tarjeta. */
export function TrasPropina({ x, es }: { x: PropinaPedido | null; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return x?.dejada == null ? null : <><hr className="lf-kvl" /><Kv data-propina-despues="" k={<>{x.devuelta ? E2("Propina después, devuelta", "Tip afterwards, refunded") : E2("Propina después", "Tip afterwards")}{x.tarjeta ? <small>{E2(`${sinPuntos(x.tarjeta)}, cobro aparte`, `${sinPuntos(x.tarjeta)}, separate charge`)}</small> : null}</>} v={plata(x.dejada)} /></>;
}
