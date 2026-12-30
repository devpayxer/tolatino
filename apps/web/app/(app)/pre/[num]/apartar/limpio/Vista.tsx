"use client";
/* 30 dic (MG) · Apartar una pieza con el dibujo aprobado: la pieza y su precio, qué día y a qué hora pasas, y listo. Como AutoZone y O'Reilly (se aparta en la app y se paga en la caja).
   Solo pinta: los días, las horas, el precio y lo que se manda salen de ApartarPieza.tsx. */
import type { ReactNode } from "react";
import { AvisoLf, CampoLf, DiasLf, HorasLf, Kv, SwitchLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MarcoPedir } from "../../../../limpio/Pedir";

export function ApartarL(p: { es: boolean; volver: () => void; pieza: string; negocio: string; foto: string | null; dias: { id: string; dow: string; num: string; off?: boolean }[]; dia: string; onDia: (id: string) => void; ayuda: string | null; horas: string[]; hora: string | null; onHora: (t: string) => void; guarda: string;
  nota: string; onNota: (x: string) => void; sms: boolean; onSms: () => void; filas: [string, string][]; falta: string[]; error: string | null; ocupado: boolean; enviar: () => void; capas: ReactNode }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <MarcoPedir es={es} pantalla="APP-NEG-AUTO-PIEZA-APARTAR" etqBarra="Apartar pieza · barra" t={E2("Apartar la pieza", "Hold the part")} volver={p.volver} svc={{ t: p.pieza, d: p.negocio, foto: p.foto }}
    gratis={{ t: E2("Hoy no se cobra nada", "Nothing is charged today"), d: E2("El negocio confirma, propone otra hora o te dice que no.", "The business confirms, proposes another time or tells you no.") }} como={[]} cuenta={<div className="lf-caja">{p.filas.map(([k, v]) => <Kv key={k} k={k} v={v} />)}</div>}
    falta={p.falta} error={p.error} boton={E2("Apartar", "Hold")} yendo={E2("Apartando…", "Holding…")} ocupado={p.ocupado} enviar={p.enviar} capas={p.capas}>
    <h2>{E2("¿Qué día pasas?", "Which day are you coming?")}</h2>{p.ayuda ? <p className="pd-no">{p.ayuda}</p> : null}<DiasLf l={E2("Día", "Day")} dias={p.dias} sel={p.dia} onSel={p.onDia} />
    <h2>{E2("¿A qué hora?", "What time?")}</h2>{p.horas.length ? <HorasLf l={E2("Hora en que pasas", "Pickup time")} horas={p.horas.map((t) => ({ id: t, t }))} sel={p.hora} onSel={p.onHora} /> : <AvisoLf t={E2("Cerrado ese día.", "Closed that day.")} />}<p className="lf-leg">{p.guarda}</p>
    <CampoLf area rows={2} l={E2("Nota para el negocio (si quieres)", "Note for the business (optional)")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 200))} ayuda={p.nota.length > 150 ? `${p.nota.length} / 200` : undefined} placeholder={E2("Ej.: llego después del trabajo…", "E.g. I come after work…")} />
    <SwitchLf t={E2("Avisos por SMS", "Text updates")} d={E2("Cuando el negocio te la confirme. Antes de que venza te avisamos en la app.", "When the business confirms it. Before it expires we let you know in the app.")} on={p.sms} onCambio={p.onSms} />
  </MarcoPedir>;
}
