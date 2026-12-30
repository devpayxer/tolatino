"use client";
/* 30 dic (MG) · Pedir una mesa o anotarse en la lista de un local de noche con el diseño nuevo. Como Discotech y TablelistPro: cuántos, qué noche, y lo que se paga hoy y en la puerta. Todo sale de useReservarNoche. */
import { AvisoLf, CampoLf, DiasLf, HorasLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { hNoche, usdN as dolar } from "@/lib/noche-comun";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, PagoL, QueEs, ResumenL, SalidasL, Tramo } from "../limpio/Flujo";
import { OCC, useReservarNoche, type PropsReservarNoche } from "./Reservar";

export function NocheL(pr: PropsReservarNoche) {
  const v = useReservarNoche(pr), { b, es, E2, s, lista, N, dep, pago, nota, cuentaN } = v;
  const linea = <AvisoLf t={v.linea} />;
  const que = <QueEs foto={s.foto} t={v.nm(s.name)} d={[v.P.l, v.P.s].filter(Boolean).map((x) => enFrase(x)).join(", ")} l={dep ? `${E2("Depósito", "Deposit")} ${v.usdN(dep)}` : undefined} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic="cal" />;
  const noche = <><Tramo t={E2("¿Cuántos van?", "How many are going?")}><div className="lf-pils" role="radiogroup" aria-label={E2("Cuántos van", "How many are going")}>{Array.from({ length: v.maxP }, (_, i) => i + 1).map((n) => <button key={n} type="button" role="radio" aria-checked={v.pax === n} aria-label={String(n)} className="lcf-num" onClick={() => v.setPax(n)}>{n}</button>)}</div>{v.puertaT ? <p className="lf-leg">{v.puertaT}</p> : null}</Tramo>
    <Tramo t={E2("Ocasión, si quieres", "Occasion, if you want")}><div className="lf-pils">{OCC(es).map(([k, t]) => <PildoraLf key={k} on={v.occ === k} onClick={() => v.setOcc(v.occ === k ? "" : k)}>{t}</PildoraLf>)}</div><p className="lf-leg">{E2("Si es cumpleaños, algunos locales traen algo a la mesa.", "If it is a birthday, some venues bring something to the table.")}</p></Tramo>
    <CampoLf area l={E2("Nota", "Note")} value={nota} onChange={(e) => v.setNota(e.target.value.slice(0, 200))} ayuda={`${nota.length}/200`} placeholder={E2("Ej.: somos 6, llegamos juntos…", "E.g. there are 6 of us, arriving together…")} /></>;
  const hora = <Tramo t={E2("Qué noche", "Which night")} d={E2("Hoy y las próximas 6", "Tonight and the next 6")}><DiasLf l={E2("Qué noche", "Which night")} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow) }))} sel={v.noche} onSel={(id) => { v.setNoche(id); v.setLlega(null); }} />
    {N && v.elegible(N) ? <><AvisoLf t={`${v.nocheL(v.noche)}: ${v.coverT}, ${b.edad}+`} d={v.quedaT || undefined} /><h3>{E2("¿A qué hora llegan?", "What time do you arrive?")}</h3><HorasLf l={E2("A qué hora llegan", "What time you arrive")} horas={N.slots.map((m) => ({ id: String(m), t: hNoche(m) }))} sel={v.llega != null ? String(v.llega) : null} onSel={(m) => v.setLlega(Number(m))} />
      {!lista ? <p className="lf-leg">{E2(`La mesa se guarda ${b.hold} minutos después de tu hora.`, `The table is held ${b.hold} minutes after your time.`)}</p> : null}</> : <AvisoLf tono="av" t={v.noHayT} />}</Tramo>;
  const resumen = <Tramo t={lista ? E2("Tu lista", "Your list") : E2("Tu reserva", "Your booking")} d={b.negocio.nombre}><ResumenL filas={v.filas} /></Tramo>;
  const cuenta = cuentaN?.filas.length ? <Tramo t={E2("En el local, aproximado", "At the venue, approximate")} data-screen-label="Noche · total esperado"><ResumenL filas={[...cuentaN.filas.map((f) => [es ? f.k.es : f.k.en, f.v] as [string, string]), ...(cuentaN.resta != null ? [[E2("Te queda por pagar", "Left to pay"), dolar(cuentaN.resta)] as [string, string]] : [])]} /><p className="lf-leg">{es ? cuentaN.pie.es : cuentaN.pie.en}</p></Tramo> : null;
  const sal = v.salidas ? <SalidasL {...v.salidas} /> : null, bueno = <NotasL titulo={E2("Bueno saber", "Good to know")} data-screen-label="Reserva · bueno saber" l={v.buenoL.map((t) => ["ok", t])} />;
  const avisos = <SwitchLf t={E2("Avisos", "Alerts")} d={E2("Si sube el cover de esa noche, te avisamos en Avisos. La fila la ves en la página del local.", "If that night's cover goes up, we let you know in Alerts. The line shows on the venue page.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} />;
  const fin = v.paso === 2, st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando…", "Sending…") : st ? v.tarjetaL2 : v.enviarL, abre = () => v.setHoja(true);
  return <Flujo es={es} pantalla="APP-NEG-NOCHE-RESERVA" etiqueta="APP-NEG-NOCHE-RESERVA" barraEtiqueta="Reserva · barra" titulo={lista ? E2("Anotarme en la lista", "Join the list") : E2("Pedir la mesa", "Request the table")} sub={`${b.negocio.nombre}, ${v.nm(s.name)}`} volver={v.volver} paso={v.paso} irA={v.setPaso} error={v.error}
    pasos={[{ t: v.TT[0]!, c: <>{que}{noche}{linea}</> }, { t: v.TT[1]!, c: <>{hora}{linea}</> }, { t: v.TT[2]!, c: <>{resumen}{cuenta}<PagoL {...v.pay} />{sal}{bueno}{avisos}</> }]}
    izq={<>{que}{noche}{hora}{linea}{sal}{bueno}{avisos}</>} lado={<>{resumen}{cuenta}<PagoL {...v.pay} /></>}
    barra={{ k: v.payK, v: v.usdN(dep), cta: fin ? cta : E2("Continuar", "Continue"), al: fin && st ? abre : v.sigue, off: (!v.okPaso && !(fin && st)) || v.ocupado, nota: v.barFrase, falta: !v.okPaso && !(fin && st) ? v.falta : null }}
    barraLado={{ k: v.payK, v: v.usdN(dep), cta, al: () => (st ? abre() : void v.enviar()), off: (!v.listo && !st) || v.ocupado, nota: v.barFrase, falta: !v.listo && !st ? v.falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={`${E2("Para tu depósito de ", "For your ")}${v.usdN(dep)}${E2(". ", " deposit. ")}${E2("Se retiene al enviar y se cobra cuando el negocio confirma.", "Held when you send and charged when the business confirms.")}`}
      onClose={() => v.setHoja(false)} onUsar={(t, nueva) => { if (nueva && !v.tarjetas.some((x) => x.pm === nueva.pm)) v.setTarjetas((L) => [nueva, ...L]); v.setTarjeta(t); v.setHoja(false); if (t.pm !== v.tarjeta?.pm) v.setError(null); }} /> : null}</>} />;
}
