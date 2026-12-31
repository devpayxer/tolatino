"use client";
/* 30 dic (LV, MG) · Pedir precio de un pastel, con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Pedir.tsx: lo que se puede pedir, los días, lo que falta y lo que se manda
   no viven aquí. Como Etsy (se cuenta la idea y llega un precio) y DoorDash (opciones y un solo botón con lo que sigue). */
import { Foto, fotoFondo } from "@tolatino/ui";
import { Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CantidadLf, DiasLf, HorasLf, Kv, PildoraLf, UnaDeLf, VacioLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode, RefObject } from "react";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo } from "@/lib/encargos-comun";
import type { HojaPastel } from "@/lib/medida";
import { conCentavos, plata } from "../../../limpio/dinero";
import { urlFotoPrivada } from "../../../n/[id]/encargo";
import { AlergiaPedido, type AlergiaEscrita } from "../../../n/[id]/pagar/AlergiaPedido";
import { AvisoCorto } from "../../../venta/[enlace]/limpio/Vista";
import "../../../venta/[enlace]/limpio/venta.css";
import "../../limpio/pastel.css";

type Bi = { es: string; en: string };
const tx = (b: Bi | null | undefined, es: boolean) => (b ? (es ? b.es : b.en || b.es) : "");
export type PedirLimpioDatos = {
  h: HojaPastel; es: boolean; soloFecha: boolean; precio: string | null; volver: () => void; resumen: [string, string][];
  por: number; porciones: (d: number) => void; sabor: number | null; setSabor: (i: number) => void; relleno: number | null; setRelleno: (i: number) => void; idea: string; setIdea: (t: string) => void;
  fotos: string[]; quitarFoto: (f: string) => void; subir: (f: File | undefined) => void; agregarFoto: () => void; input: RefObject<HTMLInputElement | null>; subiendo: boolean;
  al: AlergiaEscrita; setAl: (a: AlergiaEscrita) => void; marcar: (k: (typeof NUEVE)[number]) => void; otra: boolean; ponOtra: () => void; frente: readonly (typeof NUEVE)[number][];
  modo: "pickup" | "delivery"; hayModos: boolean; setModo: (m: "pickup" | "delivery") => void; dias: HojaPastel["dias"]["pickup"]; fecha: string; setFecha: (f: string) => void; horas: { id: string; t: string }[]; hora: string; setHora: (h: string) => void;
  ocupado: boolean; aviso: string | null; mandar: () => void;
};

export function PedirLimpio(p: PedirLimpioDatos) {
  const { h, es, soloFecha } = p, P = h.pastel, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nombre = tx(P.nombre, es), foto = P.fotos[0] ?? null;
  const DOW = es ? ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], av = alergiaValida(p.al), opc = <span className="lf-junto">{E2("si quieres", "optional")}</span>;
  const lead = E2(P.lead === 1 ? "Piden 1 día de tiempo." : `Piden ${P.lead} días de tiempo.`, P.lead === 1 ? "They need 1 day notice." : `They need ${P.lead} days notice.`);
  const boton = <button type="button" className="lc-gde" disabled={p.ocupado || p.subiendo || !p.dias.length} onClick={p.mandar}>{p.ocupado ? E2("Enviando…", "Sending…") : soloFecha ? E2("Guardar la fecha", "Save the date") : E2("Pedir precio", "Ask for a price")}</button>;
  const cuando: ReactNode = (
    <section aria-label={E2("¿Para cuándo?", "For when?")}>
      <h2>{E2("¿Para cuándo?", "For when?")}</h2>
      {p.dias.length ? <>
        <DiasLf l={E2("Día", "Day")} sel={p.fecha} dias={p.dias.map((d) => ({ id: d.fecha, num: String(Number(d.fecha.slice(8))), dow: DOW[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()]!, off: d.lleno || !d.horas.length, nota: d.lleno ? E2("Lleno", "Full") : undefined }))} onSel={p.setFecha} />
        {p.fecha ? <p><b>{tx(diaLargo(p.fecha), es).replace(/^./, (c) => c.toUpperCase())}</b></p> : <p className="es-nota">{lead}</p>}
        {p.fecha ? <HorasLf l={E2("Hora", "Time")} horas={p.horas} sel={p.hora} onSel={p.setHora} /> : null}
      </> : <p className="es-nota">{E2("No hay días para pedir ahora.", "There are no days to order right now.")}</p>}
    </section>);
  return (
    <div data-lc="" data-pantalla="PASTEL-PEDIR" className="lf-raiz es-ped"><div className="lf-pag lf-media">
      <BarraLf t={soloFecha ? E2("Escoge otra fecha", "Pick another date") : E2("Pide tu pastel", "Order your cake")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
      <div className="lf-dosc">
        <div className="lf-izq">
          <div className="es-pel"><span className="es-pf">{foto ? <Foto src={foto} alt="" ancho={480} /> : <SinFoto n="img" />}</span><span><b>{nombre}</b><small>{soloFecha && p.precio ? p.precio : E2(`Desde ${plata(P.desde)}`, `From ${plata(P.desde)}`)}</small><small>{h.negocio.nombre}</small></span></div>
          {soloFecha ? <p className="lf-aviso" data-tono="av">{E2("Ese día se llenó. Tu precio sigue igual.", "That day filled up. Your price stays the same.")}</p> : <>
            <div className="es-por"><span><b>{E2("Porciones", "Servings")}</b><small>{E2(`De ${P.min} a ${P.max}`, `${P.min} to ${P.max}`)}</small></span><CantidadLf q={p.por} menosL={E2("Menos porciones", "Fewer servings")} masL={E2("Más porciones", "More servings")} onMenos={() => p.porciones(-1)} onMas={() => p.porciones(1)} /></div>
            {P.sabores.length ? <><h2>{E2("Sabor", "Flavor")}</h2><div role="group" aria-label={E2("Sabor", "Flavor")} className="lf-pils">{P.sabores.map((x, i) => <PildoraLf key={x.es} on={i === p.sabor} onClick={() => p.setSabor(i)}>{tx(x, es)}</PildoraLf>)}</div></> : null}
            {P.rellenos.length ? <><h2>{E2("Relleno", "Filling")}</h2><div role="group" aria-label={E2("Relleno", "Filling")} className="lf-pils">{P.rellenos.map((x, i) => <PildoraLf key={x.es} on={i === p.relleno} onClick={() => p.setRelleno(i)}>{tx(x, es)}</PildoraLf>)}</div></> : null}
            <h2>{E2("Cuenta tu idea", "Tell us your idea")}</h2>
            <div className="lf-campo"><textarea rows={3} aria-label={E2("Cuenta tu idea", "Tell us your idea")} value={p.idea} maxLength={300} onChange={(e) => p.setIdea(e.target.value)} /><small>{E2(`${p.idea.length} de 300`, `${p.idea.length} of 300`)}</small></div>
            <h2>{E2("Fotos de ejemplo", "Example photos")} {opc}</h2>
            <input ref={p.input} type="file" accept="image/*" className="lc-oculto" tabIndex={-1} aria-label={E2("Agregar foto", "Add photo")} onChange={(e) => { p.subir(e.target.files?.[0]); e.target.value = ""; }} />
            <div className="es-fotos">{p.fotos.map((f) => <span key={f} className="es-mini"><span style={{ backgroundImage: fotoFondo(urlFotoPrivada(f), 240) }} /><button type="button" aria-label={E2("Quitar la foto", "Remove the photo")} onClick={() => p.quitarFoto(f)}><Ic n="x" s={14} /></button></span>)}
              {p.fotos.length < 3 ? <button type="button" className="es-sube" data-hay={p.fotos.length ? "" : undefined} disabled={p.subiendo} aria-label={p.subiendo ? E2("Subiendo…", "Uploading…") : E2("Agregar foto", "Add photo")} onClick={p.agregarFoto}><Ic n="img" /><span>{p.subiendo ? E2("Subiendo…", "Uploading…") : p.fotos.length ? "" : E2("Agregar foto", "Add photo")}</span></button> : null}</div>
            <p className="es-nota">{E2("Hasta 3.", "Up to 3.")}</p>
            {h.alergias ? <>
              <h2>{E2("¿Alguna alergia?", "Any allergy?")} {opc}</h2>
              <div role="group" aria-label={E2("Alergias", "Allergies")} className="lf-pils">{(p.otra ? NUEVE : p.frente).map((k) => <PildoraLf key={k} on={p.al.alergenos.includes(k)} onClick={() => p.marcar(k)}>{tx(NOMBRES[k].n, es)}</PildoraLf>)}{p.otra ? null : <PildoraLf on={false} onClick={p.ponOtra}>{E2("Otra", "Other")}</PildoraLf>}</div>
              {p.otra ? <div className="lf-campo"><textarea rows={2} aria-label={E2("Nota de alergia para la cocina", "Allergy note for the kitchen")} aria-invalid={av.ok ? undefined : true} value={p.al.nota} autoComplete="off" placeholder={E2("Otra alergia o un detalle para la cocina", "Another allergy or a detail for the kitchen")} onChange={(e) => p.setAl({ ...p.al, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} />{av.ok ? null : <p role="alert" className="lf-err">{tx(av.msg, es)}</p>}</div> : null}
            </> : <div className="lf-aire"><AlergiaPedido es={es} negocio={h.negocio.nombre} atiende={false} valor={p.al} onCambio={p.setAl} /></div>}
            {p.hayModos ? <><h2>{E2("¿Cómo lo recibes?", "How do you get it?")}</h2><UnaDeLf ancho l={E2("¿Cómo lo recibes?", "How do you get it?")} ops={[{ k: "pickup", t: E2("Recoger", "Pickup"), on: p.modo === "pickup", onClick: () => p.setModo("pickup") }, { k: "delivery", t: E2("A domicilio", "Delivery"), on: p.modo === "delivery", onClick: () => p.setModo("delivery") }]} /></> : null}
          </>}
          {cuando}
        </div>
        <aside className="lf-lado">
          <div className="es-pgr">{foto ? <Foto src={foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
          <h2>{nombre}</h2>{p.resumen.map(([a, b]) => <Kv key={a} k={a} v={b} />)}
          {soloFecha ? (p.precio ? <Kv k={E2("Precio", "Price")} v={conCentavos(p.precio)} /> : null) : <><hr className="lf-kvl" /><p className="lf-leg">{E2(`Pedir es gratis. Si no responde en ${h.responderH === 1 ? "1 hora" : `${h.responderH} horas`}, se cierra solo.`, `Asking is free. If they don’t reply in ${h.responderH === 1 ? "1 hour" : `${h.responderH} hours`}, it closes on its own.`)}</p></>}
          <div className="lf-solo-c">{boton}</div>
        </aside>
      </div>
    </div><div className="lf-barra">{boton}</div><AvisoCorto msg={p.aviso} /></div>);
}

export function NoSeOfreceLimpio({ es, msg, dib, volver }: { es: boolean; msg: Bi; dib?: ReactNode; volver: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-lc="" data-pantalla="PASTEL-NO" className="lf-raiz"><div className="lf-pag lf-estrecha">
      <BarraLf t={E2("Pastel a la medida", "Custom cake")} atrasL={E2("Volver", "Back")} onAtras={volver} />
      <VacioLf dib={dib} t={E2("Este pastel no se puede pedir", "This cake can’t be ordered")} d={tx(msg, es)}><button type="button" className="lc-gde" onClick={volver}>{E2("Ver negocios", "See businesses")}</button></VacioLf>
    </div></div>);
}
