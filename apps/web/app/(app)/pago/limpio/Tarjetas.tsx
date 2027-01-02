"use client";
/* 30 dic (LV, MG) · La hoja de las tarjetas, con el dibujo aprobado (interruptor cliente.limpio). Pinta lo que decide MetodoPago.tsx: los campos seguros de Stripe, guardar, quitar las que ya
   no están y qué falta siguen allí. La pantalla la trae puesta (Vista={TarjetasLimpias}): los campos de Stripe se montan en estas cajas, así que nunca se carga a medio abrir. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { CampoLf, OpcionLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import type { RefObject } from "react";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { sinPuntos } from "../../limpio/dinero";
import { tarjetaL as conPuntos, type Tarjeta } from "../MetodoPago";

const tarjetaL = (t: Tarjeta) => sinPuntos(conPuntos(t));

export type EfectivoHoja = { t: string; d: string; on: boolean; usar: () => void };
export type CarterasHoja = { ops: { k: string; t: string; d: string }[]; on: string | null; usar: (k: string) => void }; // Apple Pay, Google Pay y Cash App: valen para ese pago y no se guardan
type F = { n: string; e: string; c: string; z: string; nm: string; save: boolean };
export type VistaTarjetas = {
  es: boolean; paso: "list" | "add"; irA: (p: "list" | "add") => void; tarjetas: Tarjeta[]; elegida: string | null; elegir: (pm: string) => void; declinada: string | null; nota: string; efectivo?: EfectivoHoja; carteras?: CarterasHoja;
  f: F; uf: (o: Partial<F>) => void; escribeN: (v: string) => void; escribeE: (v: string) => void; soloNum: (v: string, n: number) => string;
  stripe: boolean; rN: RefObject<HTMLDivElement | null>; rE: RefObject<HTMLDivElement | null>; rC: RefObject<HTMLDivElement | null>; estado: "cargando" | "listo" | "fallo"; reintentar: () => void; conLlave: boolean;
  errBloque: string; error: string; ok: boolean; falta: string; ocupado: boolean; usarNueva: () => void; usar: (t: Tarjeta) => void; cerrar: () => void; guardarSiempre: boolean; prueba: "simulador" | "stripe" | null;
};
export function TarjetasLimpias(v: VistaTarjetas) {
  const { es, f } = v, E2 = (a: string, b: string) => dosIdiomas(es, a, b), [ef, setEf] = useState(!!v.efectivo?.on), [car, setCar] = useState(v.carteras?.on ?? null), t = ef || car ? null : v.tarjetas.find((x) => x.pm === v.elegida) ?? null;
  const cerrarL = E2("Cerrar", "Close"), noTajo = !!v.declinada && v.tarjetas.some((x) => x.pm === v.declinada);
  if (v.paso === "list" || ((v.efectivo || v.carteras?.ops.length) && !v.tarjetas.length && v.paso !== "add")) return (
    <Hoja data-screen-label="Método de pago" t={noTajo ? E2("Tu banco no la aprobó", "Your bank didn’t approve it") : E2("Cómo pagas", "How you pay")} cerrarL={cerrarL} onCerrar={v.cerrar}
      pie={<button type="button" className="lc-gde" disabled={!ef && !car && !t} onClick={() => (car ? v.carteras!.usar(car) : ef ? v.efectivo!.usar() : t && v.usar(t))}>{ef || car || t ? E2("Listo", "Done") : noTajo ? E2("Escoge otra", "Choose another") : E2("Escoge una", "Choose one")}</button>}>
      {noTajo ? <p role="alert" className="lf-err">{v.efectivo ? E2("No se cobró nada. Escoge otra tarjeta o paga en efectivo.", "Nothing was charged. Choose another card or pay in cash.") : E2("No se cobró nada. Escoge otra tarjeta.", "Nothing was charged. Choose another card.")}</p> : null}
      <div role="radiogroup" aria-label={E2("Cómo pagas", "How you pay")}>
        {!noTajo ? v.carteras?.ops.map((x) => <OpcionLf key={x.k} tipo="radio" nombre="tarjeta" icono="tarj" data-cartera-op={x.k} on={car === x.k} onCambio={() => { setEf(false); setCar(x.k); }} t={x.t} d={x.d} />) : null}
        {v.tarjetas.map((x) => <OpcionLf key={x.pm} tipo="radio" nombre="tarjeta" icono="tarj" data-tarjeta={x.pm} on={!ef && !car && v.elegida === x.pm} onCambio={() => { setEf(false); setCar(null); v.elegir(x.pm); }} t={tarjetaL(x)}
          d={v.declinada === x.pm ? <span className="lf-err">{E2("Rechazada hace un momento", "Declined a moment ago")}</span> : `${E2("Vence ", "Expires ")}${x.vence}${x.unaVez ? E2(". Solo para este pago", ". This payment only") : ""}`} />)}
        {v.efectivo ? <OpcionLf tipo="radio" nombre="tarjeta" icono="efec" data-pago="cash" on={ef} onCambio={() => { setCar(null); setEf(true); }} t={v.efectivo.t} d={v.efectivo.d} /> : null}</div>
      <button type="button" className="lc-lnk lf-agr" onClick={() => v.irA("add")}><Ic n="mas" s={18} />{E2("Agregar tarjeta", "Add a card")}</button>
      {v.nota && !ef ? <p data-nota className="lc-gris">{v.nota}</p> : null}
      <p className="lc-gris">{E2("Si hay una devolución, vuelve a la misma tarjeta en 3 a 5 días hábiles.", "Refunds go back to the same card in 3 to 5 business days.")}</p>
    </Hoja>);
  const seguro = (l: string, r: RefObject<HTMLDivElement | null>, k: string) => <div className="lf-campo"><b>{l}</b><div className="lf-seguro" data-mal={v.errBloque ? "" : undefined}><div ref={r} aria-label={l} data-stripe={k} /></div></div>;
  return (
    <Hoja data-screen-label="Método de pago" t={E2("Agregar tarjeta", "Add a card")} cerrarL={cerrarL} onCerrar={v.cerrar} {...(v.tarjetas.length || v.efectivo || v.carteras?.ops.length ? { atras: () => { if (!v.ocupado) v.irA("list"); }, atrasL: E2("Volver", "Back") } : {})}
      pie={<button type="button" className="lc-gde" disabled={!v.ok || v.ocupado} onClick={v.usarNueva}>{v.ocupado ? E2("Guardando…", "Saving…") : v.ok || (!v.stripe && !f.n && !f.e && !f.c && !f.z && !f.nm) ? E2("Usar esta tarjeta", "Use this card") : `${E2("Falta ", "Missing: ")}${v.falta}`}</button>}>
      {v.nota ? <p data-nota className="lc-gris">{v.nota}</p> : null}
      {v.stripe && v.estado === "fallo" ? <div role="alert" data-pago-fallo><p className="lf-err">{v.conLlave ? E2("No se pudo cargar el pago seguro. Revisa tu conexión y vuelve a intentarlo.", "Could not load secure payment. Check your connection and try again.") : E2("El pago con tarjeta no está disponible en este momento. Vuelve a intentarlo en unos minutos.", "Card payment is not available right now. Try again in a few minutes.")}</p>
        <button type="button" className="lc-b2" onClick={v.reintentar}>{E2("Reintentar", "Try again")}</button></div> : null}
      <div data-bloque-tarjeta>
        {v.stripe ? seguro(E2("Número de la tarjeta", "Card number"), v.rN, "numero") : <CampoLf l={E2("Número de la tarjeta", "Card number")} value={f.n} onChange={(e) => v.escribeN(e.target.value)} inputMode="numeric" autoComplete="cc-number" placeholder="4242 4242 4242 4242" />}
        <div className="lf-dosi">{v.stripe ? seguro(E2("Vence", "Expires"), v.rE, "vence") : <CampoLf l={E2("Vence", "Expires")} value={f.e} onChange={(e) => v.escribeE(e.target.value)} inputMode="numeric" autoComplete="cc-exp" placeholder={E2("MM/AA", "MM/YY")} />}
          {v.stripe ? seguro(E2("Código", "Code"), v.rC, "cvc") : <CampoLf l={E2("Código", "Code")} value={f.c} onChange={(e) => v.uf({ c: v.soloNum(e.target.value, 4) })} inputMode="numeric" autoComplete="cc-csc" placeholder="CVC" />}</div>
        {v.stripe && v.estado === "cargando" ? <p role="status" className="lf-leg">{E2("Cargando el pago seguro…", "Loading secure payment…")}</p> : null}{v.errBloque ? <p role="alert" className="lf-err">{v.errBloque}</p> : null}
        <div className="lf-dosi"><CampoLf l={E2("Código postal", "ZIP code")} value={f.z} onChange={(e) => v.uf({ z: v.soloNum(e.target.value, 5) })} inputMode="numeric" autoComplete="postal-code" placeholder="18201" />
          <CampoLf l={E2("Nombre", "Name")} value={f.nm} onChange={(e) => v.uf({ nm: e.target.value.replace(/[0-9]/g, "").slice(0, 40) })} autoComplete="cc-name" placeholder={E2("Como sale en ella", "As it appears on it")} /></div></div>
      {!v.guardarSiempre ? <SwitchLf t={E2("Guardar para la próxima", "Save for next time")} on={f.save} onCambio={() => v.uf({ save: !f.save })} /> : null}
      {v.error ? <p role="alert" className="lf-err">{v.error}</p> : null}
      {v.prueba === "simulador" ? <p className="lf-leg">{E2("Sandbox: usa 4242 4242 4242 4242 (aprobada), 4000 0000 0000 0002 (rechazada), 4000 0000 0000 9995 (sin fondos) o 4000 0027 6000 3184 (el banco pide confirmar). No se cobra nada real.", "Sandbox: use 4242 4242 4242 4242 (approved), 4000 0000 0000 0002 (declined), 4000 0000 0000 9995 (no funds) or 4000 0027 6000 3184 (the bank asks to confirm). Nothing real is charged.")}</p>
        : v.prueba === "stripe" ? <p data-nota-sandbox-stripe className="lf-leg">{E2("Sandbox de Stripe: usa 4242 4242 4242 4242, una fecha futura y cualquier CVC. No se cobra nada real.", "Stripe sandbox: use 4242 4242 4242 4242, any future date and any CVC. Nothing real is charged.")}</p> : null}
      <p className="lf-leg">{f.save || v.guardarSiempre ? E2("La guarda Stripe. To'Latino nunca ve el número completo.", "Stripe keeps it. To'Latino never sees the full number.") : E2("Va cifrada a Stripe. To'Latino nunca ve el número completo.", "It goes encrypted to Stripe. To'Latino never sees the full number.")}</p>
    </Hoja>);
}
