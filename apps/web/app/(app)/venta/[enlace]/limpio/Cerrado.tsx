"use client";
/* 30 dic (LV, MG) · La venta que ya cerró o que el negocio canceló, con el dibujo aprobado. Solo pinta lo que le da Cerrado.tsx. */
import { Foto } from "@tolatino/ui";
import { Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, EstadoLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { VentaV } from "@/lib/fogon-cliente";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { AvisoCorto } from "./Vista";
import "./venta.css";

export function CerradoLimpio({ v, es, sigue, ocupado, msg, onSeguir }: { v: VentaV; es: boolean; sigue: boolean; ocupado: boolean; msg: string | null; onSeguir: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), n = v.negocio.nombre, cancelada = v.estado === "cancelada";
  return (
    <div data-lc="" data-pantalla="FOGON-CERRADO" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t="Fogón" atrasL={E2("Volver", "Back")} onAtras={() => router.push(`/n/${v.negocio.id}`)} />
      <div className="es-fcab">
        <div className="es-port">{v.foto ? <Foto src={v.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
        <div className="es-fdat">
          <EstadoLf>{cancelada ? E2("Cancelada", "Cancelled") : E2("Ya cerró", "Closed")}</EstadoLf>
          <h1>{es ? v.titulo.es : v.titulo.en || v.titulo.es}</h1>
          <p>{cancelada ? E2(`El negocio canceló esta venta. Sigue a ${n} y te avisamos de la próxima.`, `The business cancelled this sale. Follow ${n} and we’ll tell you about the next one.`) : E2(`Esta venta ya no recibe pedidos. Sigue a ${n} y te avisamos de la próxima.`, `This sale no longer takes orders. Follow ${n} and we’ll tell you about the next one.`)}</p>
          <button type="button" className="es-quien" onClick={() => router.push(`/n/${v.negocio.id}`)}><span className="es-av"><SinFoto s={26} /></span><span><b>{n}</b><small>{v.negocio.casa ? E2("Cocina en casa", "Home kitchen") : v.negocio.zona}</small></span><Ic n="sig" s={20} /></button>
          <div className="es-cbot">
            <button type="button" className={sigue ? "lc-b2" : "lc-gde"} aria-pressed={sigue} disabled={ocupado} onClick={onSeguir}>{sigue ? E2(`Sigues a ${n}`, `Following ${n}`) : E2(`Seguir a ${n}`, `Follow ${n}`)}</button>
            <button type="button" className="lc-b2" onClick={() => router.push(`/n/${v.negocio.id}?tab=menu`)}>{E2("Ver su menú", "See their menu")}</button>
          </div>
        </div>
      </div>
    </div><AvisoCorto msg={msg} /></div>);
}
