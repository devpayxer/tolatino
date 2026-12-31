"use client";
/* 30 dic (MG) · Tu solicitud de empleo con el estilo nuevo: en qué va, la entrevista para confirmar, lo que mandaste y vacantes parecidas. Como Indeed (el estado de cada solicitud en una línea)
   y Snagajob (confirmar la entrevista con un toque). Solo pinta: los textos y las acciones salen de Solicitud.tsx. */
import type { ReactNode } from "react";
import { AvisoLf, BarraLf, FilaLf, PasosLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { CabEstado, comas, DatosL, SeguroL } from "../../../limpio/Estado";

export function EmpleoLimpio(p: { es: boolean; volver: () => void; numero: string; negocio: string; titulo: string; dibujo: ReactNode; flash: string; error: string; estado: string; color: string; h1: string; d: string; pasos: { t: string; h: string }[]; ya: number; fin: boolean;
  cita: { cuando: string; confirmar: () => void } | null; llamar: (() => void) | null; filas: [string, string][]; parecidas: { id: string; foto: string | null; t: string; d: string; pago: string; href: string }[]; abierta: boolean; seguro: boolean; onSeguro: (x: boolean) => void; retirar: () => void; ocupado: boolean }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-lc="" data-pantalla="APP-NEG-JOB-ESTADO" data-screen-label="APP-NEG-JOB-ESTADO" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={`${E2("Solicitud", "Application")} ${p.numero}`} atrasL={E2("Volver a la vacante", "Back to the job")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        {p.flash ? <AvisoLf tono="ok" t={p.flash} /> : null}{p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
        <CabEstado dibujo={p.dibujo} sup={`${p.titulo}, ${p.negocio}`} h1={p.h1} d={p.d} estado={p.estado} color={p.color} />
        <PasosLf l={E2("Cómo va", "Progress")} pasos={p.pasos.map((x) => x.t)} horas={p.pasos.map((x) => x.h)} ya={p.ya} avance={p.fin ? 1 : 0.5} />
        {p.cita ? <div className="lf-caja"><b>{comas(p.cita.cuando)}</b><p className="lc-gris">{E2(`En el local de ${p.negocio}`, `At ${p.negocio}`)}</p><div className="sl-hace"><button type="button" className="lc-gde" disabled={p.ocupado} onClick={p.cita.confirmar}>{E2("Confirmar", "Confirm")}</button>{p.llamar ? <button type="button" className="lc-b2" onClick={p.llamar}>{E2("Llamar", "Call")}</button> : null}</div></div> : null}
        {p.parecidas.length ? <section><h2>{E2("Vacantes parecidas", "Similar jobs")}</h2><div className="lf-gru">{p.parecidas.map((x) => <FilaLf key={x.id} foto={x.foto} i="tienda" t={x.t} d={x.d} der={x.pago} href={x.href} />)}</div></section> : null}
        {p.abierta && p.seguro ? <SeguroL t={E2("¿Retirar tu solicitud?", "Withdraw your application?")} d={E2(`${p.negocio} ya no la verá. Puedes volver a aplicar mientras la vacante siga abierta.`, `${p.negocio} will no longer see it. You can apply again while the job is open.`)} no="No" si={E2("Retirar", "Withdraw")} ocupado={p.ocupado} alNo={() => p.onSeguro(false)} alSi={p.retirar} /> : null}
        <div className="lf-gru sl-filas"><FilaLf i="tienda" t={E2("Ver la vacante", "See the job")} onClick={p.volver} /><FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />{p.abierta && !p.seguro ? <FilaLf i="x" t={E2("Retirar solicitud", "Withdraw application")} onClick={() => p.onSeguro(true)} /> : null}</div>
      </div><aside className="lf-lado"><h2>{E2("Lo que mandaste", "What you sent")}</h2><DatosL L={p.filas} /></aside></div>
    </div></div>
  );
}
