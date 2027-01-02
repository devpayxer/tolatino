"use client";
/* 30 dic (MF) · Monedas en la app nueva: saldo, tus cupones, los cupones del barrio con sus hojas, cómo se ganan y movimientos. El saldo, el canje y «Ver más» son los de ../monedas/Monedas.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import * as UI from "@tolatino/ui";
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Vacio } from "@tolatino/ui/limpio-mas";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { matrizTexto } from "@/lib/qr/matriz";
import type { CuponVecino } from "@/lib/monedas-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxMonedas, VerCodigo } from "../monedas/Monedas";
import { haceL, Marco, numL } from "./Marco";
import { delDibujo } from "./textos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { QrCode } = UI as unknown as Record<"QrCode", ComponentType<any>>;
const dia = (iso: string, es: boolean, tz: string) => new Date(iso).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: tz });

export function MonedasVista({ es, yo, d, ahora, ui, saldo, cups, mios, log, canjear, mas, dib }: CtxMonedas) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), t = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const codigo: VerCodigo = (c, m) => {
    const usado = m.estado === "used";
    ui.setHoja({ title: E2("Tu cupón", "Your coupon"), extra: (
      <>
        <div className="lc-listo" data-screen-label="Monedas · tu código">
          {usado ? null : <div data-qr-cupon={m.codigo}><QrCode matrix={matrizTexto(m.codigo)} size={176} label={E2(`Código QR del cupón ${m.codigo}`, `QR code for coupon ${m.codigo}`)} /></div>}
          <h2>{t(c.titulo)}</h2>
          <p>{c.negocio.nombre}</p>
          <p className="lc-gris">{E2("Código", "Code")} <b data-codigo={m.codigo} className={usado ? "lc-tach" : "lc-cod"}>{m.codigo}</b>. {usado ? E2("Ya lo usaste.", "You already used it.")
            : E2(`Muéstralo en el local antes del ${dia(m.vence, true, yo.tz)}. Si vence, te devolvemos las monedas.`, `Show it in store before ${dia(m.vence, false, yo.tz)}. If it expires, we return your coins.`)}</p>
        </div>
        <Link href={`/n/${c.negocio.id}`} prefetch={false} className="lc-gde" onClick={() => ui.setHoja(null)}>{E2("Ver el negocio", "See the business")}</Link>
      </>) });
  };
  const abrir = (c: CuponVecino) => {
    if (c.mio) return codigo(c, c.mio);
    const cuenta = <div className="lc-caja" data-screen-label="Monedas · cuesta">{([[E2("Dónde", "Where"), c.negocio.nombre], [E2("Cuesta", "Costs"), E2(`${c.costo} monedas`, `${c.costo} coins`)], [E2("Tienes", "You have"), numL(saldo, es)]] as const).map(([k, v]) => <div className="lc-kv" key={k}><span>{k}</span><b>{v}</b></div>)}</div>;
    if (saldo < c.costo) return ui.setHoja({
      title: E2(`Te ${c.costo - saldo === 1 ? "falta 1 moneda" : `faltan ${c.costo - saldo} monedas`}`, `You need ${c.costo - saldo} more ${c.costo - saldo === 1 ? "coin" : "coins"}`), sub: E2("Las monedas se ganan participando. Nunca se compran.", "Coins are earned by taking part. They are never bought."),
      yes: E2("Cómo se ganan", "How to earn them"), onYes: () => router.push("/comunidad/rango"), listo: E2("Cerrar", "Close"), extra: cuenta });
    ui.setHoja({ title: t(c.titulo), yes: E2("Canjear", "Redeem"), onYes: () => canjear(c, codigo), listo: E2("Volver", "Back"), extra: (
      <>
        {t(c.condiciones) ? <p className="lc-pcam">{t(c.condiciones)}</p> : null}{cuenta}
        <p className="lc-gris lc-baj">{E2(`Uno por persona. Vence en ${c.dias} días. No se cambia por dinero.`, `One per person. Expires in ${c.dias} days. Not exchangeable for cash.`)}</p>
      </>) });
  };
  const vermas = (k: "cup" | "mios" | "log", l: string) => <button type="button" className="lc-b2 lc-anc" onClick={() => mas(k)}>{l}</button>;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-GAM-MONEDAS" titulo={E2("Monedas", "Coins")} back="/comunidad/rango">
      <div data-screen-label="APP-GAM-MONEDAS · monedas">
        <div data-screen-label="Monedas · saldo">
          <div className="lc-mnh"><div><small>{E2("Tienes", "You have")}</small><b data-saldo={saldo}>{numL(saldo, es)}</b><span>{E2("monedas", "coins")}</span></div><span aria-hidden="true">{dib}</span></div>
          {/* La primera frase es la del dibujo; lo demás es el aviso de siempre (LINEA_MONEDAS y REGLAS_MONEDAS): no se quita. */}
          <p className="lc-gris lc-mt">{E2("Se ganan, nunca se compran. No tienen valor en dinero. No se venden, no se pasan a otra persona y no vencen. Aquí no se juega dinero.", "Earned, never bought. They have no cash value. They can’t be sold or passed to someone else, and they don’t expire. No money is played here.")}</p>
        </div>
        {mios.filas.length > 0 ? <Grupo t={E2("Tus cupones", "Your coupons")} data-screen-label="Monedas · tus cupones">
          {mios.filas.map((x) => { const vivo = x.estado === "issued"; return (
            <button key={x.id} type="button" className={`lc-fcon${vivo ? " lc-neo" : " lc-muerto"}`} onClick={() => codigo({ titulo: x.titulo, negocio: x.negocio }, { codigo: x.codigo, vence: x.vence, estado: x.estado })}>
              <span className="lc-cir"><Ic n="bol" /></span><span><b>{t(x.titulo)}</b><small>{x.negocio.nombre}, {vivo ? E2(`vence el ${dia(x.vence, true, yo.tz)}`, `expires ${dia(x.vence, false, yo.tz)}`) : x.estado === "used" ? E2("usado", "used") : E2("venció, monedas devueltas", "expired, coins returned")}</small></span>
              {vivo ? <span className="lc-b2">{E2("Ver código", "See code")}</span> : null}</button>); })}
          {mios.mas ? vermas("mios", E2("Ver más", "See more")) : null}
        </Grupo> : null}
        <Grupo t={E2("Cámbialas por cupones", "Trade them for coupons")}>
          {cups.filas.length ? <div className="lc-cupg">{cups.filas.map((c) => {
            const falta = c.costo - saldo, l = c.mio ? E2("Ver mi código", "See my code") : c.agotado ? E2("Agotado este mes", "Gone this month") : falta > 0 ? E2(`Te faltan ${falta}`, `Need ${falta}`) : E2("Canjear", "Redeem");
            const si = !c.mio && !c.agotado && falta <= 0, ve = c.mio ? E2("Canjeado", "Redeemed") : si ? E2(`${c.costo} monedas`, `${c.costo} coins`) : l;
            return (
              <div key={c.id} data-screen-label="Monedas · cupón" data-cupon={c.id}>
                <button type="button" className={`lc-cupc${c.agotado && !c.mio ? " lc-ag" : ""}`} disabled={c.agotado && !c.mio} aria-label={`${l}: ${t(c.titulo)}, ${c.negocio.nombre}, ${E2(`${c.costo} monedas`, `${c.costo} coins`)}`} onClick={() => abrir(c)}>
                  {c.negocio.foto ? <Foto src={c.negocio.foto} alt="" ancho={160} /> : <span className="lc-cir"><Ic n="tienda" /></span>}
                  <span><b>{t(c.titulo)}</b><small className="lc-gris">{c.negocio.nombre}</small></span><em className={si ? "lc-si" : undefined}>{ve}</em>
                </button>
              </div>); })}</div>
            : <Vacio t={E2(`Todavía no hay cupones en ${d.ciudad}`, `No coupons in ${d.ciudad} yet`)} d={E2("Cuando un negocio del barrio ofrezca uno, sale aquí. Tus monedas te esperan: no vencen.", "When a neighborhood business offers one, it shows here. Your coins wait for you: they don't expire.")} />}
          {cups.mas ? vermas("cup", E2("Ver más cupones", "See more coupons")) : null}
        </Grupo>
        <Grupo t={E2("Cómo se ganan", "How to earn")} data-screen-label="Monedas · cómo se ganan">
          {d.reglas.map((x) => <div className="lc-kv lc-ry" key={x.key}><span>{delDibujo(t(x.label))}</span><b>+{x.v}</b></div>)}
        </Grupo>
        {log.filas.length > 0 ? <Grupo t={E2("Movimientos", "Activity")} data-screen-label="Monedas · movimientos">
          {log.filas.map((x) => <div className="lc-kvb" key={x.id}><span><b>{t(x.t)}</b><small className="lc-gris">{haceL(x.at, es, ahora)}</small></span><b>{x.v > 0 ? `+${x.v}` : `-${Math.abs(x.v)}`}</b></div>)}
          {log.mas ? vermas("log", E2("Ver más", "See more")) : null}
        </Grupo> : null}
      </div>
    </Marco>);
}
