"use client";
/* 30 dic (MG), 31 dic (MJ) · Apartar una pieza en su hoja, igual que el modelo aprobado: la pieza, qué día y a qué hora pasas, y listo. Como AutoZone y O'Reilly (se aparta en la app y se paga en la
   caja). Solo pinta: los días, las horas, el precio y lo que se manda salen de ApartarPieza.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../../../limpio/pedir.css";
import "../../limpio/pre.css";
import type { ReactNode } from "react";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiasLf, HorasLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { CampoOpc } from "../../../../limpio/Pedir";

export function ApartarL(p: { es: boolean; volver: () => void; pieza: string; negocio: string; sub: string; dias: { id: string; dow: string; num: string; off?: boolean }[]; dia: string; onDia: (id: string) => void; espera: number; horas: string[]; hora: string | null; onHora: (t: string) => void; guarda: number; donde: string;
  nota: string; onNota: (x: string) => void; sms: boolean; onSms: () => void; precio: string; cada: string | null; error: string | null; ocupado: boolean; enviar: () => void; capas: ReactNode }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <><Hoja t={E2(`Apartar en ${p.negocio}`, `Hold at ${p.negocio}`)} cerrarL={E2("Cerrar", "Close")} onCerrar={p.volver} data-screen-label="APP-NEG-AUTO-PIEZA-APARTAR"
    pie={<button type="button" className="lc-gde ap-bar" disabled={!p.hora || p.ocupado} onClick={p.enviar}><span>{p.ocupado ? E2("Apartando", "Holding") : p.hora ? E2("Apartar", "Hold") : E2("Escoge una hora", "Choose a time")}</span><span>{p.precio}</span></button>}>
    <p className="ap-que"><b>{p.pieza}</b><small>{p.sub}</small>{p.cada ? <small data-por-llanta="">{p.cada}</small> : null}</p>
    <h3>{E2("¿Qué día pasas?", "Which day will you come?")}</h3><DiasLf l={E2("¿Qué día pasas?", "Which day will you come?")} dias={p.dias} sel={p.dia} onSel={p.onDia} />
    {p.espera > 0 ? <p className="pd-no">{E2(`Les llega en ${p.espera} ${p.espera === 1 ? "día" : "días"}.`, `It reaches them in ${p.espera} ${p.espera === 1 ? "day" : "days"}.`)}</p> : null}
    <h3>{E2("¿A qué hora?", "What time?")}</h3>{p.horas.length ? <HorasLf l={E2("¿A qué hora?", "What time?")} horas={p.horas.map((t) => ({ id: t, t }))} sel={p.hora} onSel={p.onHora} /> : <AvisoLf t={E2("Cerrado ese día.", "Closed that day.")} />}
    <CampoOpc es={es} l={E2("Nota", "Note")} value={p.nota} onChange={(x) => p.onNota(x.slice(0, 200))} placeholder={E2("Pasa mi hermano", "My brother will pick it up")} />
    <SwitchLf t={E2("Avisos por mensaje", "Text updates")} on={p.sms} onCambio={p.onSms} />
    <p className="pd-no">{E2(`Te la guardan ${p.guarda} horas desde esa hora. Pagas en la caja, hoy no se cobra nada.`, `They hold it ${p.guarda} hours from that time. You pay at the counter, nothing is charged today.`)} {E2("El negocio confirma, propone otra hora o te dice que no.", "The business confirms, proposes another time or tells you no.")}</p>
    <p className="pd-no">{p.donde}</p>
    {p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
  </Hoja>{p.capas}</>;
}
