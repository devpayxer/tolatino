"use client";
/* 30 dic (MF) · La vista previa del desplegable nuevo: la tarjeta del negocio, el plato con su precio, la subcategoría, el evento o cuántos hay de cada cosa. */
import { enFrase, Ic } from "@tolatino/ui/limpio-cliente";
import { fotoFondo } from "@tolatino/ui";
import type { FilaSug, SugBuscar } from "@/app/api/buscar/route";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { EventoFila, llano } from "./BuscarFilas";
import { TarjetaLimpia } from "./Tarjeta";

export function VistaPrevia({ sug, fila, es, ir, onClose }: { sug: SugBuscar; fila: FilaSug | null; es: boolean; ir: (h: string) => void; onClose: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const pv = fila?.pv ?? null, C = sug.conteos;
  const conteos = C ? ([["tienda", E2("Negocios", "Businesses"), C.biz], ["bolsa", E2("Platos y servicios", "Dishes & services"), C.items], ["cal", E2("Eventos", "Events"), C.evts]] as const) : [];
  const biz = pv?.k === "biz" ? sug.tarjetas?.[pv.i] : null;
  return (
    <div data-vista-previa={pv?.k ?? "go"} className="lc-bq-pv">
      <h2 className="lc-bq-h2">{E2("Vista previa", "Preview")}</h2>
      {biz ? <div onClickCapture={onClose}><TarjetaLimpia es={es} b={{ ...biz, que: "" }} origen="buscar" /></div>
        : pv?.k === "item" ? (
          <button type="button" className="lc-bq-pvc" onClick={() => fila && ir(fila.href)}>
            <span className="lc-bq-pvf" style={pv.img ? { backgroundImage: fotoFondo(pv.img, 300) } : undefined} />
            <span>{pv.eb ? <small>{llano(pv.eb)}</small> : null}<b>{pv.t}</b>{pv.d ? <small>{pv.d}</small> : null}<b>{pv.price}</b><small className={pv.open ? "lc-abi" : "lc-cer"}>{enFrase(pv.st)}</small><small>{pv.biz2}</small></span>
          </button>
        ) : pv?.k === "sub" ? (
          <button type="button" className="lc-bq-pvc" onClick={() => fila && ir(fila.href)}>
            <span className="lc-bq-pvf" style={pv.img ? { backgroundImage: fotoFondo(pv.img, 300) } : undefined} />
            <span><small>{llano(pv.eb)}</small><b>{pv.t}</b><small className="lc-abi">{enFrase(pv.n)}</small>{pv.names.map((n) => <small key={n}>{n}</small>)}</span>
          </button>
        ) : pv?.k === "evt" ? <EventoFila x={pv.evt} es={es} onIr={ir} />
          : <>
            {conteos.map(([ic, l, n]) => <div key={ic} className="lc-bq-pvn"><Ic n={ic} s={18} /><span>{l}</span><b>{n >= 100 ? "100+" : n}</b></div>)}
            <p className="lc-bq-nota">{E2("Pulsa Enter para ver todo, o pasa el cursor por un resultado.", "Press Enter to see everything, or hover a result.")}</p>
          </>}
    </div>);
}
