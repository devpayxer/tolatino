"use client";
/* 30 dic (MG) · Pedir una urgencia (casa o carretera) con el dibujo aprobado: el 911 arriba con su botón, qué pasa en botones grandes con su dibujo, el precio de la salida y cuántos pueden ir
   antes de pedir, dónde, y lo que se cuenta. Como Honk y Urgent.ly (el precio cerrado antes de mandar) y AAA (los tipos de auxilio a un toque).
   Solo pinta: a quién le llega, el rango, lo que falta y lo que se manda se siguen decidiendo en Emergencia.tsx y EmergenciaAuto.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../n/[id]/limpio/flujo.css";
import "./urgencia.css";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AvisoLf, BarraLf, FilaLf, Ico, PildoraLf, UnaDeLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { FotosL } from "../../n/[id]/limpio/FotosL";
import type { ParaLlamar } from "@/lib/solicitudes";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import { verAviso } from "@/lib/ver-aviso";
import { CampoOpc, OpcL, YaL } from "../../limpio/Pedir";
import { TEL_NOTA } from "../../limpio/pedir-comun";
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
  abierta?: { numero: string; svc: { es: string; en: string }; va: boolean } | null; falta: string[]; error: string | null; llamar: ParaLlamar[]; tope: ParaLlamar[];
  cambio: PrecioCambio | null; onSi: () => void; onNo: () => void; ocupado: boolean; enviar: () => void; capas?: ReactNode;
};

export function UrgenciaLimpia(p: DatosUrgencia) {
  const { es, auto } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), si = <OpcL es={es} />;
  const tel = TEL_NOTA.test(`${p.nota} ${p.dest ?? ""} ${p.acceso ?? ""}`), [calle, ...resto] = (p.casa?.t ?? "").split(/, (?=\d{5}|[^,]+, )/);
  const falta = !p.ek ? E2("Escoge qué pasa", "Choose what is going on") : p.nadie ? E2("Ahora no hay nadie en la app", "Nobody on the app right now") : p.casa && !p.casa.hay ? E2("Agrega tu casa", "Add your home") : tel ? E2("Quita el teléfono del texto", "Remove the phone number") : p.falta[0] ?? null;
  const lista = p.tope.length ? p.tope : p.llamar, verLista = () => document.querySelector('[data-screen-label="Emergencia · llama directo"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  const pie = p.cambio ? <CambioLimpio p={p.cambio} es={es} ocupado={p.ocupado} onSi={p.onSi} onNo={p.onNo} />
    : p.nadie && p.llamar.length && !p.tope.length ? <div data-pieza="barra-llamar"><button type="button" className="lc-gde" onClick={verLista}>{E2("Ver a quién llamar", "See who to call")}</button></div>
      : <button type="button" className="lc-gde ur-rojo" data-falta={falta ? "" : undefined} disabled={!!falta || p.ocupado} onClick={p.enviar}>{p.ocupado ? E2("Buscando", "Looking") : falta || E2("Pedir ayuda ahora", "Get help now")}</button>;
  return (
    <div data-lc="" data-screen-label={p.pantalla} className="lf-raiz pd-raiz ur-raiz" data-cambio={p.cambio ? "" : undefined}>
      <div className="lf-pag lf-media">
        <BarraLf t={auto ? E2("Auxilio en carretera", "Roadside help") : E2("Emergencia en casa", "Home emergency")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
        <div className="lf-dosc">
          <div className="lf-izq">
            <Aviso911 t={p.linea911} es={es} />
            {p.abierta ? <YaL es={es} ya={p.abierta} t={p.abierta.va ? E2("Ya tienes una en camino", "You already have one on the way") : E2("Ya tienes una pedida", "You already asked for one")} i="rayo" /> : null}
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
            {p.casa ? <><h2>{E2("Tu casa", "Your home")}</h2><div className="lf-gru"><FilaLf i="pin" t={calle} d={resto.join(", ") || undefined} onClick={p.casa.al} off={p.casa.off} der={<span className="lc-b2">{p.casa.hay ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></div></> : null}
            {!p.nadie && p.vehiculos ? <><h2>{E2("Tu carro", "Your car")} {si}</h2><div className="lf-pils ur-aire" role="group" aria-label={E2("Tu carro", "Your car")}>{p.vehiculos.map((x) => <PildoraLf key={x.id} on={p.veh === x.id} onClick={() => p.onVeh?.(x.id)}>{x.t}</PildoraLf>)}<PildoraLf on={false} onClick={() => router.push(`/cuenta/vehiculos?volver=${encodeURIComponent("/emergencia?r=auto")}`)}><Ico n="mas" s={17} />{p.vehiculos.length ? E2("Otro", "Another") : E2("Agregar", "Add")}</PildoraLf></div></> : null}
            {!p.nadie && p.onDest ? <CampoOpc es={es} l={E2("¿A dónde lo llevan?", "Where are they taking it?")} value={p.dest ?? ""} onChange={(x) => p.onDest!(x.slice(0, 120))} placeholder={E2("Taller Hermanos Peña", "Peña Brothers Auto")} /> : null}
            {!p.nadie ? <CampoOpc es={es} area l={E2("Cuéntales", "Tell them")} value={p.nota} onChange={(x) => p.onNota(x.slice(0, 300))} ayuda={p.nota.length > 240 ? `${p.nota.length} / 300` : undefined} placeholder={auto ? E2("Estoy en la esquina con las luces puestas", "I am at the corner with my lights on") : E2("Se reventó un tubo en el sótano", "A pipe burst in the basement")} /> : null}
            {tel ? <p className="lf-err" role="alert">{E2("Sin teléfonos. El que vaya ve el tuyo.", "No phone numbers. The one who comes sees yours.")}</p> : null}
            {!p.nadie && p.onAcceso ? <CampoOpc es={es} l={E2("Cómo entrar", "How to get in")} value={p.acceso ?? ""} onChange={(x) => p.onAcceso!(x.slice(0, 80))} placeholder={E2("Puerta del lado", "Side door")} /> : null}
            {!p.nadie ? <><h2>{E2("Fotos", "Photos")} {si}</h2><FotosL es={es} fotos={p.fotos} max={3} subiendo={p.subiendo} subir={p.subir} quitar={p.quitar} boton={E2("Agregar foto", "Add photo")} /><p className="pd-no">{E2("Ayuda a que traigan lo que hace falta.", "It helps them bring what is needed.")}</p></> : null}
            {p.error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={p.error} /> : null}
            {p.tope.length ? <ListaLlamar L={lista} es={es} /> : null}
          </div>
          <aside className="lf-lado"><h2>{E2("Hoy no se cobra nada", "Nothing is charged now")}</h2>
            <p className="lc-gris">{E2("El primero que acepta, va. Ves su nombre, su precio y cuándo llega.", "The first to accept comes. You see their name, price and arrival time.")}</p>
            {p.rango && !p.cambio ? <div className="lf-caja ur-caja"><div className="lf-kv"><span>{E2("La salida", "The call-out")}</span><b>{p.rango}</b></div><div className="lf-kv"><span>{E2("Se paga", "You pay")}</span><b>{E2("Al terminar", "When done")}</b></div></div> : null}
            <p className="lf-leg">{E2("Si hace falta más trabajo, te dan el precio antes.", "If more work is needed, they give you the price first.")}</p>
            <div className="lf-solo-c">{pie}</div></aside>
        </div>
      </div>
      <div data-screen-label="Emergencia · barra" className="lf-barra">{pie}</div>
      {p.capas}
    </div>
  );
}
