"use client";
/* 30 dic (MG) · El marco de pedir un precio, igual para la casa, el taller, el traslado, la flota y la pieza: lo tuyo a la izquierda, «Es gratis» con los pasos a la derecha y un solo botón.
   Como Thumbtack (una pregunta detrás de otra y a quién se lo mandas) y uShip (la misma solicitud a varios). Solo pinta. */
import "@tolatino/ui/limpio-formas";
import "../n/[id]/limpio/flujo.css";
import "./pedir.css";
import type { ReactNode } from "react";
import { AvisoLf, BarraLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { fotoFondo } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

export const OpcL = ({ es }: { es: boolean }) => <em className="pd-op">{dosIdiomas(es, "si quieres", "optional")}</em>;
export const ComoL = ({ L }: { L: string[] }) => <ol className="pd-como">{L.map((t, i) => <li key={t}><i aria-hidden="true">{i + 1}</i><span>{t}</span></li>)}</ol>;
/* Lo que falta, en una frase: la primera con mayúscula y las demás seguidas. */
export const FaltaL = ({ es, L }: { es: boolean; L: string[] }) => (L.length ? <p data-pieza="falta" className="pd-falta">{dosIdiomas(es, "Te falta: ", "Still needed: ")}{L.map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(", ")}.</p> : null);
export const SiNoL = ({ es, t, v, al }: { es: boolean; t: string; v: boolean | null; al: (x: boolean) => void }) => <div className="pd-sn" role="group" aria-label={t}><b>{t}</b><div className="lf-pils"><PildoraLf on={v === true} onClick={() => al(true)}>{dosIdiomas(es, "Sí", "Yes")}</PildoraLf><PildoraLf on={v === false} onClick={() => al(false)}>No</PildoraLf></div></div>;
export const PilsPd = ({ l, ops }: { l: string; ops: { k: string; t: string; on: boolean; al: () => void }[] }) => <div className="lf-pils pd-pils" role="group" aria-label={l}>{ops.map((x) => <PildoraLf key={x.k} on={x.on} onClick={x.al}>{x.t}</PildoraLf>)}</div>;
export type QuienPd = { id: string; nombre: string; foto?: string | null; d: string; on: boolean; off: boolean; al: () => void };
export const QuienesL = ({ l, L }: { l: string; L: QuienPd[] }) => <div role="group" aria-label={l}>{L.map((c) => <OpcionLf key={c.id} tipo="checkbox" on={c.on} off={c.off} onCambio={() => { if (!c.off) c.al(); }} foto={c.foto ?? undefined} icono={c.foto ? undefined : "tienda"} t={c.nombre} d={c.d} />)}</div>;

export function MarcoPedir({ es, pantalla, etqBarra, t, volver, svc, children, gratis, como, nota, falta, error, boton, ocupado, off, enviar, capas, cuenta, yendo }: { es: boolean; pantalla: string; etqBarra: string; t: string; volver: () => void; svc?: { t: string; d: string; foto: string | null }; children: ReactNode;
  gratis: { t: string; d: string }; como: string[]; nota?: string; falta: string[]; error: string | null; boton: string; ocupado: boolean; off?: boolean; enviar: () => void; capas?: ReactNode; cuenta?: ReactNode; yendo?: string }) {
  const pie = <><FaltaL es={es} L={falta} /><button type="button" className="lc-gde" disabled={falta.length > 0 || ocupado || off} onClick={enviar}>{ocupado ? yendo ?? dosIdiomas(es, "Enviando…", "Sending…") : boton}</button></>;
  return (
    <div data-lc="" data-screen-label={pantalla} className="lf-raiz pd-raiz">
      <div className="lf-pag lf-media">
        <BarraLf t={t} atrasL={dosIdiomas(es, "Volver", "Back")} onAtras={volver} />
        <div className="lf-dosc">
          <div className="lf-izq">
            {svc ? <div className="pd-svc">{svc.foto ? <span style={{ backgroundImage: fotoFondo(svc.foto, 64) }} /> : null}<div><b>{svc.t}</b><small>{svc.d}</small></div></div> : null}
            {children}
            {error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={error} /> : null}
          </div>
          <aside className="lf-lado"><h2>{gratis.t}</h2><p className="lc-gris">{gratis.d}</p>{como.length ? <ComoL L={como} /> : null}{cuenta}{nota ? <p className="lc-gris">{nota}</p> : null}<div className="lf-solo-c">{pie}</div></aside>
        </div>
      </div>
      <div data-screen-label={etqBarra} className="lf-barra">{pie}</div>
      {capas}
    </div>
  );
}
