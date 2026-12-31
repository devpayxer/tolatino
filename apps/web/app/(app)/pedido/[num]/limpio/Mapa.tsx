"use client";
/* 30 dic (MG) · El mapa en vivo del pedido, a lo ancho como en el dibujo. La posición, quién la ve y cuándo termina siguen en app/_ruta/MapaVivo.tsx (useRutaVivo): sin hora de llegada inventada. */
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAhora, useRutaVivo } from "@/app/_ruta/MapaVivo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { punto, teselas, type LL } from "@/lib/mapa-geo";
import { haceCuanto, horaCorta } from "@/lib/mapa-ruta";
import { refrescar } from "@/lib/nativo/senal";

const W = 1024, H = 380, Z = 16;
/* si: lo que va mientras no hay mapa (la ilustración). */
export function MapaLimpio({ pedido, es, repartidor, si }: { pedido: string; es: boolean; repartidor: string | null; si: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), { v, fin } = useRutaVivo(pedido), ahora = useAhora();
  useEffect(() => { if (fin) refrescar(router); }, [fin, router]);
  if (!v || fin) return <>{si}</>;
  const quien = repartidor ?? E2("El repartidor", "The driver");
  if (!v.pos) return <div data-pantalla="APP-PEDIDO-MAPA">{si}<p className="lc-gris lp-mapal">{E2(`${quien} ya va en camino. El mapa aparece con su primera posición.`, `${quien} is on the way. The map shows up with their first position.`)}</p></div>;
  const c: LL = [v.pos.lat, v.pos.lng], vieja = ahora - Date.parse(v.pos.at) > v.viejaS * 1000, casa = v.destino ? punto(c, v.destino, Z, 1) : null, h = horaCorta(v.pos.at, es);
  return (
    <div data-pantalla="APP-PEDIDO-MAPA" data-vieja={vieja ? "1" : "0"}>
      <div className="lp-mapa" role="img" aria-label={E2(`Mapa en vivo: el punto morado es ${quien} y el negro, tu dirección.`, `Live map: the purple dot is ${quien} and the black one, your address.`)}><div>
        {teselas(c, Z, W, H, 1).map((x) => <span key={x.src} className="lp-tes" style={{ left: Math.round(x.left), top: Math.round(x.top), backgroundImage: fotoFondo(x.src) }} />)}
        {casa ? <i data-casa="" style={{ left: Math.round(casa.left), top: Math.round(casa.top) }} /> : null}<i style={{ left: 0, top: 0 }} /></div></div>
      <p className="lc-gris lp-mapal">{vieja ? E2(`Última posición ${haceCuanto(v.pos.at, true, ahora)}. No llega una nueva desde las ${h}: puede que ${quien} no tenga señal. Se actualiza sola.`, `Last position ${haceCuanto(v.pos.at, false, ahora)}. No new one since ${h}: ${quien} may have no signal. It updates on its own.`)
        : E2(`En vivo, ${h}. El punto morado es ${quien}; el negro, tu dirección.`, `Live, ${h}. The purple dot is ${quien}; the black one, your address.`)}</p>
    </div>);
}
