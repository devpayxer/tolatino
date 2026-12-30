"use client";
/* 30 dic (MF) · Monedas en la app nueva: saldo, tus cupones, los cupones del barrio con sus hojas, cómo se ganan y movimientos. El saldo, el canje y «Ver más» son los de ../monedas/Monedas.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import * as UI from "@tolatino/ui";
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Pildora, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { matrizTexto } from "@/lib/qr/matriz";
import { LINEA_MONEDAS, NOTA_CANJE, REGLAS_MONEDAS, SIN_VALOR, type CuponVecino } from "@/lib/monedas-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxMonedas, VerCodigo } from "../monedas/Monedas";
import { haceL, Marco, numL } from "./Marco";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { QrCode } = UI as unknown as Record<"QrCode", ComponentType<any>>;
const dia = (iso: string, es: boolean, tz: string) => new Date(iso).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: tz });

export function MonedasVista({ es, yo, d, ahora, ui, saldo, cups, mios, log, canjear, mas, dib }: CtxMonedas) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), t = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const codigo: VerCodigo = (c, m) => {
    const usado = m.estado === "used";
    ui.setHoja({ title: t(c.titulo), sub: c.negocio.nombre, listo: E2("Listo", "Done"), extra: (
      <>
        <div className="lc-listo" data-screen-label="Monedas · tu código">
          <p className="lc-gris">{usado ? E2("Código usado", "Code used") : E2("Tu código", "Your code")}</p>
          {usado ? null : <div data-qr-cupon={m.codigo}><QrCode matrix={matrizTexto(m.codigo)} size={176} label={E2(`Código QR del cupón ${m.codigo}`, `QR code for coupon ${m.codigo}`)} /></div>}
          <h2 data-codigo={m.codigo} className={usado ? "lc-tach" : "lc-cod"}>{m.codigo}</h2>
          <p>{usado ? E2(`Ya lo usaste en ${c.negocio.nombre}.`, `You already used it at ${c.negocio.nombre}.`) : E2(`Muéstralo en el local de ${c.negocio.nombre}. Lo validan desde su panel y queda usado.`, `Show it in store at ${c.negocio.nombre}. They validate it from their dashboard and it is used.`)}</p>
          {usado ? null : <p><b>{E2(`Vence el ${dia(m.vence, true, yo.tz)}`, `Expires ${dia(m.vence, false, yo.tz)}`)}</b></p>}
          <p className="lc-gris">{E2("Si vence sin usarse, te devolvemos las monedas. Sin valor en dinero.", "If it expires unused, we return your coins. No cash value.")}</p>
        </div>
        <button type="button" className="lc-b2 lc-anc" onClick={() => { ui.setHoja(null); router.push(`/n/${c.negocio.id}`); }}>{E2("Ver el negocio", "See the business")}</button>
      </>) });
  };
  const abrir = (c: CuponVecino) => {
    if (c.mio) return codigo(c, c.mio);
    const puede = saldo >= c.costo && !c.agotado;
    ui.setHoja({
      title: t(c.titulo), sub: c.negocio.nombre, yes: puede ? E2(`Canjear por ${c.costo} monedas`, `Redeem for ${c.costo} coins`) : undefined, onYes: puede ? () => canjear(c, codigo) : undefined, listo: puede ? E2("Cancelar", "Cancel") : E2("Entendido", "Got it"),
      extra: (
        <>
          <div data-screen-label="Monedas · cuesta"><div className="lc-kv"><span>{E2("Cuesta", "Costs")}</span><b>{E2(`${c.costo} monedas`, `${c.costo} coins`)}</b></div><p className="lc-gris">{E2(`Tienes ${numL(saldo, es)} monedas.`, `You have ${numL(saldo, es)} coins.`)}</p></div>
          {t(c.condiciones) ? <p className="lc-mt">{t(c.condiciones)}</p> : null}
          <p className={c.agotado || saldo < c.costo ? "lc-sal9" : "lc-gris lc-mt"}>{c.agotado ? E2("Se acabaron los de este mes. Vuelve el mes que viene.", "This month's are gone. Come back next month.")
            : saldo < c.costo ? E2(`Te faltan ${c.costo - saldo} monedas. ${t(NOTA_CANJE(c.dias))}`, `You need ${c.costo - saldo} more coins. ${t(NOTA_CANJE(c.dias))}`) : t(NOTA_CANJE(c.dias))}</p>
        </>),
    });
  };
  const vermas = (k: "cup" | "mios" | "log", l: string) => <button type="button" className="lc-b2 lc-anc" onClick={() => mas(k)}>{l}</button>;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-GAM-MONEDAS" titulo={E2("Monedas", "Coins")} back="/comunidad/rango">
      <div data-screen-label="APP-GAM-MONEDAS · monedas">
        <div data-screen-label="Monedas · saldo">
          <div className="lc-mnh"><div><small>{E2("Tienes", "You have")}</small><b data-saldo={saldo}>{numL(saldo, es)}</b><span>{E2("monedas", "coins")}</span> <span data-screen-label="Monedas · sin valor"><Pildora c="vi">{t(SIN_VALOR)}</Pildora></span></div><span aria-hidden="true">{dib}</span></div>
          <p className="lc-gris lc-mt">{t(LINEA_MONEDAS)}</p>
        </div>
        {mios.filas.length > 0 ? <Grupo t={E2("Tus cupones", "Your coupons")} data-screen-label="Monedas · tus cupones">
          {mios.filas.map((x) => { const vivo = x.estado === "issued"; return (
            <button key={x.id} type="button" className={`lc-fcon${vivo ? " lc-neo" : " lc-muerto"}`} onClick={() => codigo({ titulo: x.titulo, negocio: x.negocio }, { codigo: x.codigo, vence: x.vence, estado: x.estado })}>
              <span className="lc-cir"><Ic n="bol" /></span><span><b>{t(x.titulo)}</b><small>{x.negocio.nombre}, {vivo ? E2(`vence el ${dia(x.vence, true, yo.tz)}`, `expires ${dia(x.vence, false, yo.tz)}`) : x.estado === "used" ? E2("usado", "used") : E2("venció, monedas devueltas", "expired, coins returned")}</small></span>
              <span className={vivo ? "lc-cdg" : "lc-cdg lc-tach"}>{x.codigo}</span></button>); })}
          {mios.mas ? vermas("mios", E2("Ver más", "See more")) : null}
        </Grupo> : null}
        <Grupo t={E2("Cámbialas por cupones", "Trade them for coupons")}>
          <p className="lc-gris lc-mb">{E2(`Los pone cada negocio de ${d.ciudad}. Lo canjeas en el local con tu código.`, `Each ${d.ciudad} business sets them. Redeem in store with your code.`)}</p>
          {cups.filas.length ? <div className="lc-cupg">{cups.filas.map((c) => {
            const falta = c.costo - saldo, l = c.mio ? E2("Ver mi código", "See my code") : c.agotado ? E2("Agotado este mes", "Gone this month") : falta > 0 ? E2(`Te faltan ${falta}`, `Need ${falta}`) : E2("Canjear", "Redeem");
            const si = !c.mio && !c.agotado && falta <= 0, ve = c.mio ? (c.mio.estado === "used" ? E2("Usado", "Used") : l) : si ? E2(`${c.costo} monedas`, `${c.costo} coins`) : l;
            return (
              <div key={c.id} data-screen-label="Monedas · cupón" data-cupon={c.id}>
                <button type="button" className={`lc-cupc${c.agotado && !c.mio ? " lc-ag" : ""}`} aria-label={`${l}: ${t(c.titulo)}, ${c.negocio.nombre}, ${E2(`${c.costo} monedas`, `${c.costo} coins`)}`} onClick={() => abrir(c)}>
                  {c.negocio.foto ? <Foto src={c.negocio.foto} alt="" ancho={160} /> : <span className="lc-cir"><Ic n="tienda" /></span>}
                  <span><b>{t(c.titulo)}</b><small className="lc-gris">{c.negocio.nombre}</small>{si ? null : <small className="lc-gris">{E2(`${numL(c.costo, es)} monedas`, `${numL(c.costo, es)} coins`)}{c.mio && c.mio.estado !== "used" ? E2(", canjeado", ", redeemed") : ""}</small>}</span><em className={si ? "lc-si" : undefined}>{ve}</em>
                </button>
              </div>); })}</div>
            : <Vacio t={E2(`Todavía no hay cupones en ${d.ciudad}`, `No coupons in ${d.ciudad} yet`)} d={E2("Cuando un negocio del barrio ofrezca uno, sale aquí. Tus monedas te esperan: no vencen.", "When a neighborhood business offers one, it shows here. Your coins wait for you: they don't expire.")} />}
          {cups.mas ? vermas("cup", E2("Ver más cupones", "See more coupons")) : null}
        </Grupo>
        <Grupo t={E2("Cómo se ganan", "How to earn")} data-screen-label="Monedas · cómo se ganan">
          {d.reglas.map((x) => <div className="lc-kv lc-ry" key={x.key}><span>{t(x.label)}</span><b>+{x.v}</b></div>)}
          <ul className="lc-regl lc-pun lc-mt">{REGLAS_MONEDAS.map((x) => <li key={x.es}>{t(x)}</li>)}</ul>
        </Grupo>
        {log.filas.length > 0 ? <Grupo t={E2("Movimientos", "Activity")} data-screen-label="Monedas · movimientos">
          {log.filas.map((x) => <div className="lc-kvb" key={x.id}><span><b>{t(x.t)}</b><small className="lc-gris">{haceL(x.at, es, ahora)}</small></span><b className={x.v < 0 ? "lc-rojo" : undefined}>{x.v > 0 ? `+${x.v}` : `−${Math.abs(x.v)}`}</b></div>)}
          {log.mas ? vermas("log", E2("Ver más", "See more")) : null}
        </Grupo> : null}
      </div>
    </Marco>);
}
