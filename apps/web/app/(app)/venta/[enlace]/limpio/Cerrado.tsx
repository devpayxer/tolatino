"use client";
/* 30 dic (LV, MG) · La venta que ya cerró, que el negocio canceló o que ahora no recibe, con el dibujo aprobado. Solo pinta lo que le da Cerrado.tsx. */
import { volverA } from "@/lib/volver-atras";
import { Foto } from "@tolatino/ui";
import { SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, EstadoLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { VentaV } from "@/lib/fogon-cliente";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { AvisoCorto, Quien } from "./Vista";
import "./venta.css";

export function CerradoLimpio({ v, es, sigue, ocupado, msg, onSeguir, cara }: { v: VentaV; es: boolean; sigue: boolean; ocupado: boolean; msg: string | null; onSeguir: () => void; cara: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), k = v.estado === "cancelada" ? "canc" : v.estado === "cerrada" ? "cerr" : "paus";
  return (
    <div data-lc="" data-pantalla="FOGON-CERRADO" data-venta-cerrada={k === "paus" ? "" : undefined} className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t="Fogón" atrasL={E2("Volver", "Back")} onAtras={() => volverA(router, `/n/${v.negocio.id}`)} />
      <div className="es-fcab">
        <div className="es-port">{v.foto ? <Foto src={v.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
        <div className="es-fdat">
          <EstadoLf>{k === "canc" ? E2("Cancelado", "Cancelled") : k === "cerr" ? E2("Ya cerró", "Closed") : E2("En pausa", "Paused")}</EstadoLf>
          <h2>{es ? v.titulo.es : v.titulo.en || v.titulo.es}</h2>
          <p>{k === "canc" ? E2("El negocio canceló esta venta. Si habías pagado, te devolvimos todo.", "The business cancelled this sale. If you had paid, we refunded everything.") : k === "cerr" ? E2("Ya no recibe pedidos.", "It no longer takes orders.") : E2("Ahora mismo no está recibiendo pedidos.", "It isn’t taking orders right now.")}</p>
          <Quien v={v} es={es} cara={cara} />
          <div className="es-cbot">
            <button type="button" className={sigue ? "lc-b2" : "lc-gde"} aria-pressed={sigue} disabled={ocupado} onClick={onSeguir}>{sigue ? E2("Te avisamos del próximo", "We’ll tell you about the next one") : E2("Avísame del próximo", "Tell me about the next one")}</button>
            <button type="button" className="lc-b2" onClick={() => router.push(`/n/${v.negocio.id}?tab=menu`)}>{E2("Ver su menú", "See their menu")}</button>
          </div>
        </div>
      </div>
    </div><AvisoCorto msg={msg} /></div>);
}
