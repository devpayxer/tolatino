"use client";
/* 30 dic (MG) · Pedir una urgencia (casa o carretera) con el dibujo aprobado: el 911 arriba con su botón, qué pasa en botones grandes con su dibujo, el precio de la salida y cuántos pueden ir
   antes de pedir, dónde, y lo que se cuenta. Como Honk y Urgent.ly (el precio cerrado antes de mandar) y AAA (los tipos de auxilio a un toque).
   Solo pinta: a quién le llega, el rango, lo que falta y lo que se manda se siguen decidiendo en Emergencia.tsx y EmergenciaAuto.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../n/[id]/limpio/flujo.css";
import "./urgencia.css";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AvisoLf, BarraLf, CampoLf, FilaLf, PildoraLf, UnaDeLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { FotosL } from "../../n/[id]/limpio/FotosL";
import type { ParaLlamar } from "@/lib/solicitudes";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import { verAviso } from "@/lib/ver-aviso";
import { ComoL, FaltaL, OpcL } from "../../limpio/Pedir";
import { Aviso911, CambioLimpio, ListaLlamar } from "./Piezas";

export type DatosUrgencia = {
  es: boolean; auto: boolean; pantalla: string; volver: () => void; linea911: string;
  tipos: { ek: string; t: string }[]; dibujos: Record<string, ReactNode>; ek: string | null; onEk: (k: string) => void;
  /* Lo que ya contestó el servidor para ese tipo y ese lugar. */
  rango: string; n: number; buscando?: boolean; errLugar?: string | null; nadie: boolean; sinNadie: string; llamarNegocio?: string | null;
  casa?: { t: string; hay: boolean; off?: boolean; al: () => void }; lugar?: ReactNode; preguntas?: ReactNode;
  vehiculos?: { id: string; t: string }[]; veh?: string | null; onVeh?: (id: string) => void; dest?: string; onDest?: (x: string) => void;
  nota: string; onNota: (x: string) => void; acceso?: string; onAcceso?: (x: string) => void;
  fotos: { id: string; url: string }[]; subiendo: boolean; subir: (f: File | undefined) => void; quitar: (id: string) => void;
  como: string[]; falta: string[]; error: string | null; llamar: ParaLlamar[]; tope: ParaLlamar[];
  cambio: PrecioCambio | null; onSi: () => void; onNo: () => void; ocupado: boolean; enviar: () => void; capas?: ReactNode;
};

export function UrgenciaLimpia(p: DatosUrgencia) {
  const { es, auto } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), si = <OpcL es={es} />;
  const lista = p.tope.length ? p.tope : p.llamar, verLista = () => document.querySelector('[data-screen-label="Emergencia · llama directo"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  const pie = p.cambio ? <CambioLimpio p={p.cambio} es={es} ocupado={p.ocupado} onSi={p.onSi} onNo={p.onNo} />
    : p.nadie && p.llamar.length && !p.tope.length ? <div data-pieza="barra-llamar"><button type="button" className="lc-gde" onClick={verLista}>{E2("Ver a quién llamar", "See who to call")}</button></div>
      : <div className="ur-pie"><FaltaL es={es} L={p.falta} />
        <button type="button" className="lc-gde ur-rojo" disabled={p.falta.length > 0 || p.ocupado} onClick={p.enviar}>{p.ocupado ? E2("Enviando…", "Sending…") : E2("Pedir ayuda ahora", "Get help now")}</button></div>;
  return (
    <div data-lc="" data-screen-label={p.pantalla} className="lf-raiz pd-raiz ur-raiz" data-cambio={p.cambio ? "" : undefined}>
      <div className="lf-pag lf-media">
        <BarraLf t={auto ? E2("Auxilio en carretera", "Roadside help") : E2("Emergencia en casa", "Home emergency")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
        <div className="lf-dosc">
          <div className="lf-izq">
            <Aviso911 t={p.linea911} es={es} />
            <div className="ur-donde"><UnaDeLf ancho l={E2("Dónde es la urgencia", "Where the emergency is")} ops={[{ k: "casa", t: E2("En casa", "At home"), on: !auto, onClick: () => { if (auto) router.replace("/emergencia"); } }, { k: "auto", t: E2("En la carretera", "On the road"), on: auto, onClick: () => { if (!auto) router.replace("/emergencia?r=auto"); } }]} /></div>
            <h2>{E2("¿Qué pasa?", "What is going on?")}</h2>
            <div className="ur-que" role="group" aria-label={E2("¿Qué pasa?", "What is going on?")}>{p.tipos.map((x) => <button key={x.ek} type="button" aria-pressed={p.ek === x.ek} onClick={() => p.onEk(x.ek)}>{p.dibujos[x.ek]}<span>{x.t}</span></button>)}</div>
            {p.ek && (p.n || p.nadie || p.buscando || p.errLugar) ? <div data-pieza="alcance" role="status" className="ur-alc">
              {p.errLugar ? <AvisoLf tono="ro" data-pieza="error-alcance" t={p.errLugar} /> : p.buscando ? <p className="lc-gris">{E2("Buscando quién llega…", "Finding who can reach you…")}</p>
                : p.n ? <div className="ur-sal"><span><b>{p.rango}</b><small>{E2("La salida, ya con el recargo de urgencia", "The call-out, emergency surcharge included")}</small></span><span><b>{p.n}</b><small>{p.n === 1 ? E2("puede ir ahora", "can come now") : E2("pueden ir ahora", "can come now")}</small></span></div>
                  : <AvisoLf tono="av" data-pieza="sin-alcance" t={p.sinNadie}>{p.llamarNegocio ? <a className="lc-b2" href={`tel:${p.llamarNegocio}`}>{E2("Llamar al negocio", "Call the business")}</a> : null}</AvisoLf>}
            </div> : null}
            {p.nadie && !p.errLugar && !p.buscando && !p.tope.length ? <ListaLlamar L={p.llamar} es={es} /> : null}
            {!p.nadie && p.preguntas ? <div className="ur-preg">{p.preguntas}</div> : null}
            {p.lugar}
            {p.casa ? <><h2>{E2("Tu casa", "Your home")}</h2><div className="lf-gru"><FilaLf i="pin" t={p.casa.t} d={p.casa.hay ? undefined : E2("Hace falta para saber quién llega", "Needed to know who can reach you")} onClick={p.casa.al} off={p.casa.off} der={<span className="lc-b2">{p.casa.hay ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></div></> : null}
            {p.vehiculos?.length ? <><h2>{E2("Tu vehículo", "Your vehicle")} {si}</h2><div className="lf-pils ur-aire">{p.vehiculos.map((x) => <PildoraLf key={x.id} on={p.veh === x.id} onClick={() => p.onVeh?.(x.id)}>{x.t}</PildoraLf>)}</div></> : null}
            {p.onDest ? <CampoLf l={E2("¿A dónde lo llevamos? (si quieres)", "Where do we take it? (optional)")} value={p.dest ?? ""} onChange={(e) => p.onDest!(e.target.value.slice(0, 120))} placeholder={E2("Ej.: Taller Hermanos Peña, calle 9", "E.g. Peña Brothers Auto, 9th St")} /> : null}
            {!p.nadie ? <CampoLf area rows={2} l={E2("Cuéntales (si quieres)", "Tell them (optional)")} value={p.nota} onChange={(e) => p.onNota(e.target.value.slice(0, 300))} ayuda={p.nota.length > 240 ? `${p.nota.length} / 300` : undefined}
              placeholder={auto ? E2("Ej.: no prende, se quedó en la esquina con las intermitentes puestas", "E.g. it will not start, it stopped at the corner with the hazards on") : E2("Ej.: se reventó un tubo en el sótano, ya cerré la llave principal", "E.g. a pipe burst in the basement, I already shut the main valve")} /> : null}
            {!p.nadie && p.onAcceso ? <CampoLf l={E2("Cómo entrar, si no estás (si quieres)", "How to get in, if you are not home (optional)")} value={p.acceso ?? ""} onChange={(e) => p.onAcceso!(e.target.value.slice(0, 80))} placeholder={E2("Ej.: puerta del lado, estoy en casa de la vecina", "E.g. side door, I am at the neighbor’s")} /> : null}
            <section><h2>{E2("Fotos", "Photos")} {si}</h2><p className="lc-gris">{E2("Si puedes, una foto ayuda a que traigan lo que hace falta.", "If you can, a photo helps them bring what is needed.")}</p>
              <FotosL es={es} fotos={p.fotos} max={3} subiendo={p.subiendo} subir={p.subir} quitar={p.quitar} /></section>
            {p.error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={p.error} /> : null}
            {p.tope.length ? <ListaLlamar L={lista} es={es} /> : null}
          </div>
          <aside className="lf-lado"><h2>{E2("Hoy no se cobra nada", "Nothing is charged now")}</h2>
            <ComoL L={p.como} />
            {p.rango && !p.cambio ? <div className="lf-caja ur-caja"><div className="lf-kv"><span>{E2("La salida", "The call-out")}</span><b>{p.rango}</b></div><div className="lf-kv"><span>{E2("Se paga", "You pay")}</span><b>{E2("Al terminar", "When done")}</b></div></div> : null}
            <div className="lf-solo-c">{pie}</div></aside>
        </div>
      </div>
      <div data-screen-label="Emergencia · barra" className="lf-barra">{pie}</div>
      {p.capas}
    </div>
  );
}
