"use client";
/* C-9 (dibujo camion-hoy) · «Camiones hoy»: el mapa y la lista. Comparado (BU): StreetFoodFinder y Roaming Hunger, que abren con el mapa del día y dicen quién está abierto ahora. */
import { volverA } from "@/lib/volver-atras";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import type { CamionHoy } from "@/lib/camion";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaPared } from "@/lib/encargos-comun";
import type { LL } from "@/lib/mapa-geo";
import { Marco } from "../venta/[enlace]/Marco";
import { caja, Donde, Foto, Tag } from "../venta/[enlace]/piezas";

const CamionesLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.CamionesLimpio));

export function Camiones({ L, yo, sub, es, limpio, pin, vacio }: { L: (CamionHoy & { mi: number })[]; yo: LL; sub: string; es: boolean; limpio?: boolean; pin?: ReactNode; vacio?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), desk = useAncho() >= 1024;
  const lista = <div className={caja}>{!L.length ? <Donde t={E2("Hoy no hay camiones", "No food trucks today")} s={E2("Vuelve mañana: aquí sale dónde están y a qué hora llegan.", "Come back tomorrow: you’ll see where they are and when they arrive.")} />
    : L.map((x, i) => (
      <Link key={x.negocio} href={`/n/${x.negocio}`} prefetch={false} data-camion={x.negocio} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : "pt-0"} last:pb-0`}>
        <Foto src={x.foto} w={160} className="size-[56px] flex-none rounded-[13px]" />
        <div className="min-w-0 flex-1"><div className="break-words text-[14px] font-bold leading-[1.3]">{x.nombre}</div>
          <div className="mt-0.5 break-words text-[12px] font-medium leading-[1.4] text-ink/60">{x.lugar} · {x.estado === "aqui" ? E2(`hasta las ${horaPared(x.hasta)}`, `until ${horaPared(x.hasta)}`) : x.tarde ? E2("todavía no llega", "not there yet") : E2(`llega a las ${horaPared(x.desde)}`, `arrives at ${horaPared(x.desde)}`)}</div>
          <div className="mt-1 font-mono text-[11px] font-bold text-ink/60">{x.mi} mi</div></div>
        {x.estado === "aqui" ? <Tag tone="signal">{E2("AHORA", "NOW")}</Tag> : <Tag tone="neutral">{E2("LUEGO", "LATER")}</Tag>}
      </Link>))}</div>;
  const lejos = Math.max(0.3, ...L.map((x) => x.mi)), z = Math.max(9, Math.min(15, Math.round(15 - Math.log2(lejos / 0.5))));
  const mapa = <div className={caja}><MiniMapa desk={desk} centro={yo} z={z} etiqueta={E2("CERCA DE TI", "NEAR YOU")} puntos={L.map((x) => ({ ll: [x.lat, x.lng] as LL, color: x.estado === "aqui" ? "var(--tl-open)" : "var(--tl-ink)" }))}
    pie={L.length ? E2("Violeta: tú. Verde: está ahora. Negro: llega hoy.", "Violet: you. Green: here now. Black: arrives today.") : undefined} /></div>;
  if (limpio) return <CamionesLimpio L={L} yo={yo} z={z} es={es} pin={pin} vacio={vacio} />;
  return <Marco es={es} pantalla="CAMIONES" titulo={E2("Camiones hoy", "Food trucks today")} sub={sub} volver={() => volverA(router, "/c/comida")} atras={E2("Comida", "Food")} izq={desk ? lista : <>{mapa}{lista}</>} der={desk ? mapa : null} />;
}
/* La entrada desde Comida. */
export function CamionesFila({ n, ahora, es }: { n: number; ahora: number; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), luego = n - ahora;
  const s = [ahora ? E2(ahora === 1 ? "1 está ahora" : `${ahora} están ahora`, `${ahora} here now`) : "", luego ? E2(luego === 1 ? "1 llega más tarde" : `${luego} llegan más tarde`, `${luego} arriving later`) : ""].filter(Boolean).join(" · ");
  return <div data-camiones-hoy className={`${caja} mx-5 lg:mx-0`}><Donde t={E2("Camiones hoy", "Food trucks today")} s={s} boton={E2("Ver mapa", "See map")} onBoton={() => router.push("/camiones")} /></div>;
}
