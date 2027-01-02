"use client";
/* Las piezas chicas de Tu cita con el dibujo aprobado: el recibo, tu próxima cita, otros consultorios, cambiar el día y «No me siento seguro». Cada una pinta lo que decide la de hoy. */
import { useTit } from "@/lib/sigla-hora";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiasLf, FilaLf, HorasLf, Kv } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ReciboCita as Recibo } from "@/lib/cita-recibo";
import { reciboCitaTxt, type ComoPago } from "@/lib/pago-local";
import type { DiasFija } from "@/lib/plan-botones";
import type { ProximaCliente } from "@/lib/salud-proxima-comun";
import type { OtroConsultorio } from "@/lib/salud-parada";
import { verAviso } from "@/lib/ver-aviso";
import { plata } from "../../../limpio/dinero";
import "./cita.css";

export function ReciboLimpio({ es, r, como, negocio, mas = "", nota = true, rebaja = 0 }: { es: boolean; r: Recibo; como: ComoPago | null; negocio: string; mas?: string; nota?: boolean; rebaja?: number }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-screen-label="Cita · lo que pagaste">
      {rebaja > 0 && <Kv k={E2("Rebaja acordada", "Agreed discount")} v={`−${plata(rebaja)}`} />}
      <Kv total k={E2("Total pagado", "Total paid")} v={plata(r.pagado)} />
      {!!r.porPagar && <Kv k={E2("Por pagar", "Left to pay")} v={plata(r.porPagar)} />}
      {nota && <p className="ci-nota">{`${reciboCitaTxt(es, r, como, negocio)}${mas}`}</p>}
    </div>);
}

export function ProximaLimpia({ es, volver, dia, error, ocupado, quitar, pedir }: { es: boolean; volver: ProximaCliente; dia: string; error: string | null; ocupado: boolean; quitar: () => void; pedir: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-pieza="proxima-cita" className="lf-caja ci-caja">
      <h3 className="ci-h3">{E2("Tu próxima cita", "Your next visit")}</h3>
      <p className="ci-nota">{E2(`Te piden volver alrededor del ${dia}.`, `They ask you to come back around ${dia}.`)}{volver.ya ? "" : volver.aviso ? E2(" Te avisamos cuando ya puedas pedirla.", " We let you know when you can request it.") : ""}</p>
      {error && <p role="alert" className="lf-err">{error}</p>}
      {volver.ya && <button type="button" className="lc-gde ci-gde" onClick={pedir}>{E2("Pedir la cita", "Request the visit")}</button>}
      <button type="button" className="lc-b2 ci-sec" disabled={ocupado} onClick={quitar}>{volver.aviso ? E2("No me avises", "Do not remind me") : E2("Quitar", "Remove")}</button>
    </div>);
}

export function OtrosLimpio({ p, es, volver, ir }: { p: { activo: boolean; otros: OtroConsultorio[] }; es: boolean; volver: () => void; ir: (r: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-parada="1" className="ci-deci">
      {p.activo && <button type="button" className="lc-gde ci-gde" onClick={volver}>{E2("Pedirla otra vez", "Request it again")}</button>}
      {p.otros.length > 0 && <div className="lf-caja ci-caja">
        <h3 className="ci-h3">{E2("Cerca de ahí, con cita en la app", "Nearby, book in the app")}</h3>
        <div>{p.otros.map((o) => <FilaLf key={o.id} href={`/n/${o.id}`} t={o.nombre} d={o.mi != null ? (o.mi < 0.2 ? E2("Muy cerca", "Very close") : E2(`A ${o.mi} mi`, `${o.mi} mi`)) : undefined} />)}</div>
        <p className="ci-nota">{E2("Aceptan el seguro con el que pediste esta cita, o atienden sin seguro si la pediste así. Confírmalo al reservar.", "They take the insurance you booked with, or see patients without insurance if you booked that way. Confirm it when you book.")}</p>
      </div>}
      <button type="button" className="lc-b2 ci-sec" onClick={() => ir("/c/doctores")}>{E2("Buscar más", "Search more")}</button>
      <button type="button" className="lc-b2 ci-sec" onClick={() => ir("/ayuda")}>{E2("Ayuda", "Help")}</button>
    </div>);
}

export function DiaFijaLimpio({ es, D, G, dia, m, ocupado, error, sl, f, elegirDia, elegirHora, enviar, cerrar }: { es: boolean; D: DiasFija | null; G: Extract<DiasFija, { ok: true }> | null; dia: string | null; m: number | null; ocupado: boolean; error: string | null;
  sl: { t: string; taken: boolean; m: number }[]; f: (ymd: string, o: Intl.DateTimeFormatOptions) => string; elegirDia: (id: string) => void; elegirHora: (m: number) => void; enviar: () => void; cerrar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), tit = useTit(); // OA · la sigla en el título
  return (
    <div data-pieza="plan-dia-fija">
      <p className="lc-gris">{E2("En este plan no se salta la visita, porque la vas pagando cada mes: cámbiala de día, hasta 60 días después.", "On this plan a visit is not skipped, because you pay for it every month: change its day, up to 60 days later.")}{G ? ` ${E2(`Puede ser hasta el ${f(G.hasta, { day: "numeric", month: "long" })}.`, `It can be up to ${f(G.hasta, { day: "numeric", month: "long" })}.`)}` : ""}</p>
      {(error || (D && !D.ok)) && <p role="alert" className="lf-err">{error ?? (D && !D.ok ? (es ? D.msg.es : D.msg.en) : "")}</p>}
      {!D && <p className="lc-gris">{E2("Buscando los días…", "Loading days…")}</p>}
      {G && <><h3>{dia ? f(dia, { month: "long", year: "numeric" }) : E2("Día", "Day")}</h3>
        <DiasLf l={E2("Día", "Day")} sel={dia} onSel={elegirDia} dias={G.dias.map((d) => ({ id: d.ymd, dow: f(d.ymd, { weekday: "short" }).replace(".", ""), num: String(Number(d.ymd.slice(8))), off: !d.sl.some((h) => h.free) }))} /></>}
      {G && (dia ? <><h3>{tit(E2("Llega entre", "Arrives between"))}</h3><HorasLf l={E2("Llega entre", "Arrives between")} dos sel={sl.find((x) => x.m === m)?.t ?? null} onSel={(t) => { const x = sl.find((z) => z.t === t && !z.taken); if (x) elegirHora(x.m); }} horas={sl.map((x) => ({ id: x.t, t: x.t, off: x.taken }))} /></>
        : <AvisoLf t={E2("No quedan días libres en ese plazo. Escríbele al negocio.", "No open days left in that period. Message the business.")} />)}
      <div className="ci-deci">
        {G && dia && <button type="button" className="lc-gde ci-gde" disabled={m == null || ocupado} onClick={enviar}>{ocupado ? E2("Cambiando…", "Changing…") : E2("Cambiar a este día", "Move to this day")}</button>}
        <button type="button" className="lc-b2 ci-sec" onClick={cerrar}>{E2("Cerrar", "Close")}</button>
      </div>
    </div>);
}

export function SeguridadLimpia({ es, abierta, ocupado, caso, error, abrir, cerrar, avisar }: { es: boolean; abierta: boolean; ocupado: boolean; caso: unknown; error: string; abrir: () => void; cerrar: () => void; avisar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), t = E2("No me siento seguro", "I don’t feel safe");
  return (
    <>
      <FilaLf i="escu" rojo data-screen-label="Cita · no me siento seguro" onClick={abrir} t={t} d={E2("Ayuda durante la visita. La otra persona no se entera.", "Help during the visit. The other person is not told.")} />
      {abierta && (
        <Hoja t={t} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} data-screen-label="Cita · seguridad">
          <p>{E2("Si hay peligro, sal del lugar si puedes y llama al 911. To’Latino no reemplaza a la policía ni a una ambulancia.", "If there is danger, leave if you can and call 911. To’Latino does not replace the police or an ambulance.")}</p>
          <div className="ci-deci">
            <a href="tel:911" className="lc-gde ci-911">{E2("Llamar al 911", "Call 911")}</a>
            {caso ? <div role="status"><AvisoLf tono="ok" t={E2(`To’Latino ya lo sabe. Tu caso es el ${String(caso)} y lo sigues en Mi cuenta › Ayuda. No le avisamos a la otra persona.`, `To’Latino knows. Your case is ${String(caso)}; follow it in My account › Help. We did not tell the other person.`)} /></div>
              : <button type="button" className="lc-b2 ci-sec" disabled={ocupado} onClick={avisar}>{ocupado ? E2("Enviando…", "Sending…") : E2("Avisar a To’Latino", "Tell To’Latino")}</button>}
            {error && <p role="alert" ref={verAviso} className="lf-err">{error}</p>}
            {!caso && <p className="ci-nota">{E2("No tienes que escribir nada. Una persona del equipo revisa tu caso primero que los demás. Es confidencial: no le avisamos a la otra persona.", "You don’t have to write anything. Someone on the team reviews your case ahead of others. It is confidential: we do not tell the other person.")}</p>}
          </div>
        </Hoja>)}
    </>);
}
