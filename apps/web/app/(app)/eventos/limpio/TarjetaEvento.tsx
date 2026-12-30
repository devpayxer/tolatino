"use client";
/* 30 dic (MF) · La tarjeta de un evento en la app nueva (cliente.limpio): afiche 4:5, el día, el corazón (el mismo guardar de Eventos), dónde, a qué hora y el precio que dice el servidor.
   `AficheE` es el ÚNICO lugar que pinta el afiche de un evento (con o sin foto): la solución común de afiches se cambia aquí. */
import { Foto } from "@tolatino/ui";
import { Ic, mayu, salta } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import Link from "next/link";
import { diaCorto, hora } from "@/lib/evt-comun";
import type { TarjetaEvt } from "@/lib/evt-publico";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function AficheE({ src, ancho = 240, urgente, alt = "" }: { src: string | null; ancho?: number; urgente?: boolean; alt?: string }) {
  return src ? <Foto src={src} alt={alt} ancho={ancho} urgente={urgente} className="lc-afimg" /> : <span className="lc-sinf lc-afsin" aria-hidden="true"><Ic n="cal" s={34} /></span>;
}

/* «Hoy» o «Vie 1», en el idioma de quien mira (nunca un día que ya pasó: ldate viene acotado por el servidor). */
export const diaPildora = (ldate: string, hoy: string, es: boolean) => { if (ldate === hoy) return es ? "Hoy" : "Today"; const t = diaCorto(ldate, es).split(" "); return mayu(`${t[0]} ${es ? t[1] : t[2]}`); };

export function Corazon({ on, al, titulo, es, className = "lc-cora" }: { on: boolean; al: () => void; titulo: string; es: boolean; className?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <button type="button" className={`${className}${on ? " lc-si" : ""}`} aria-label={on ? E2(`Quitar de guardados ${titulo}`, `Remove ${titulo} from saved`) : E2(`Guardar ${titulo}`, `Save ${titulo}`)} aria-pressed={on}
    onClick={(e) => { salta(e.currentTarget); al(); }}><Ic n="cor" s={21} lleno={on} /></button>;
}

export function TarjetaEvento({ k, es, hoy, on, alGuardar }: { k: TarjetaEvt; es: boolean; hoy: string; on: boolean; alGuardar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const quedan = k.tag?.k === "quedan", van = k.van > 0 ? E2(`${k.van} van`, `${k.van} going`) : "";
  return (
    <article className="lc-crt" data-evento={k.id} data-tl="FlyerEvento">
      <Link href={k.href} prefetch={false}>
        <span className="lc-afo"><AficheE src={k.img} /><em>{diaPildora(k.ldate, k.g === "hoy" ? k.ldate : hoy, es)}</em>{k.going ? <u><Ic n="ok" s={14} />{E2("Vas", "Going")}</u> : null}</span>
        <b>{k.title}</b>
        <small>{k.venue}{k.mi != null ? E2(`, a ${k.mi} mi`, `, ${k.mi} mi away`) : ""}</small>
        <small>{hora(k.h0)}. <span className={k.free ? "lc-abi" : "lc-prc"}>{k.price}</span></small>
        {quedan ? <small className="lc-cer">{enFrase(k.tag!.t)}</small> : null}
        {k.edad || van ? <small>{[k.edad ? `${k.edad}+` : "", van].filter(Boolean).join(", ")}</small> : null}
        {k.serie ? <small className="lc-evser">{enFrase(k.serie)}</small> : null}
      </Link>
      <Corazon on={on} al={alGuardar} titulo={k.title} es={es} />
    </article>);
}
