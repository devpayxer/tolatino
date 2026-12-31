"use client";
/* 30 dic (MF, MJ) · La tarjeta de un negocio del modelo aprobado (foto con corazón, etiqueta blanca, nombre, nota, dónde queda y tipo) y la misma en fila (Buscar y el mapa). Toda la
   tarjeta abre la página del negocio, donde están su botón, sus fotos, llamar y su novedad de hoy; el corazón guarda (sin cuenta: entrar y volver). */
import { Foto } from "@tolatino/ui";
import { aMillas, bajito, deliveryPrimero, dosDatos, enFrase, enLinea, Etiqueta, Ic, Nota, recoger, salta, seguido, SinFoto, Verificado } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dejarGuardar, useGuardarAlVolver } from "@/lib/guardar-al-volver";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { guardarNegocio } from "../acciones";
import { useAvisoFallo } from "../AvisoFallo";
import { VideoTarjeta } from "../VideoNegocio";

/* El dato de la última línea y dónde queda, dichos como frase. */
const dondeDe = (b: TarjetaL, es: boolean) => (b.donde ? seguido(aMillas(bajito(b.donde).replace(/ · /g, ", "), es), es) : "");
export const FotoFila = ({ src }: { src: string | null }) => <span className="lc-rf0"><SinFoto s={30} />{src ? <Foto src={src} alt="" ancho={192} /> : null}</span>;
export function FilaLimpia({ b, es }: { b: TarjetaL; es: boolean }) {
  const dato = recoger(dosDatos(deliveryPrimero(b.chips.map((c) => enLinea(c.label))), es), es), d = dondeDe(b, es);
  return <Link className="lc-filn" href={`/n/${b.id}`} prefetch={false} data-negocio={b.id} data-plan={b.plan}><FotoFila src={b.photo ?? b.video?.poster ?? null} />
    <span><span className="lc-tn"><b>{b.name}</b>{b.verified ? <Verificado l={dosIdiomas(es, "Verificado", "Verified")} /> : null}</span><small><Nota r={b.rating} n={b.reviews} />{d ? `, ${d}` : ""}</small>{dato ? <small className="lc-una">{dato}</small> : null}<small className={b.open ? "lc-abi" : "lc-cer"}>{enFrase(b.status).replace(/^Abierto, hasta (?:la[s]? )?(1(?::\d\d)? .M)$/, "Cierra a la $1").replace(/^Abierto, hasta (?:las )?(\d.*M)$/, "Cierra a las $1").replace(/^Open, until (\d.*M)$/, "Closes at $1")}</small></span></Link>;
}

export function TarjetaLimpia({ b, es, urgente = false, quitaDe, linea, patrocinada, alEntrar }: { b: TarjetaL; origen: string; es: boolean; urgente?: boolean; quitaDe?: string;
  /* La lista de una categoría trae su línea ya decidida; un patrocinado cuenta la entrada antes de abrir. */ linea?: string; patrocinada?: string; alEntrar?: () => void }) {
  const E2 = (a: string, c: string) => dosIdiomas(es, a, c), router = useRouter();
  const [si, setSi] = useState(b.saved), [fallo, decir] = useAvisoFallo();
  const avisos = b.historia?.avisos ?? [], oferta = avisos.find((a) => a.t === "of")?.texto ?? b.offer ?? avisos[0]?.texto ?? null; // la oferta de hoy manda: así dice lo mismo en todas las pantallas
  const guardar = async (el: Element) => {
    const antes = si; setSi(!antes); salta(el.firstElementChild);
    const r = await conRed(() => guardarNegocio(b.id));
    if (r.ok) return setSi(!!r.on);
    setSi(antes);
    if ("entrar" in r && r.entrar) { dejarGuardar("negocio", b.id); router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`); }
    else decir(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };
  useGuardarAlVolver("negocio", b.id, async (id) => { const r = await guardarNegocio(id, true).catch(() => null); if (r?.ok) setSi(!!r.on); });
  /* Delivery, recoger o sin cita; la hora de cierre («Hasta 8 PM») solo si no hay nada de eso. */
  const dato = linea ?? recoger(dosDatos(b.chips.length ? deliveryPrimero(b.chips.map((c) => enLinea(c.label))) : b.open ? [enFrase(b.status.replace(/^(Abierto|Open) · /, ""))] : [], es), es);
  const donde = dondeDe(b, es);
  return (
    <article className="lc-tarj" data-negocio={b.id} data-plan={b.plan} data-patrocinada={patrocinada} data-tl={linea == null ? undefined : "TarjetaCategoria"} data-pro={b.plan === "pro" ? "1" : undefined}>
      <Link className="lc-tb" href={`/n/${b.id}`} prefetch={false} onClick={() => alEntrar?.()}>
        <span className="lc-tf" data-lisa={b.video || b.photo ? undefined : ""}>
          <SinFoto dibujo={b.dibujo} />{b.video ? <VideoTarjeta src={b.video.src} poster={b.video.poster} nombre={b.name} es={es} solo /> : b.photo ? <Foto src={b.photo} alt="" ancho={400} urgente={urgente} /> : null}
          {oferta ? <i><Etiqueta t={oferta} es={es} /></i> : null}{b.open ? null : <em>{enFrase(b.status)}</em>}
        </span>
        <span className="lc-tn"><b>{b.name}</b>{b.verified ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span>
        <span className="lc-td"><Nota r={b.rating} n={b.reviews} />{[donde, b.que === quitaDe ? "" : seguido(b.que, es)].filter(Boolean).map((x) => `, ${x}`).join("")}</span>
        {dato ? <span className="lc-td">{dato}</span> : null}
      </Link>
      <button type="button" className="lc-cora" aria-pressed={si} aria-label={`${si ? E2("Quitar de guardados", "Remove from saved") : E2("Guardar", "Save")}: ${b.name}`} onClick={(e) => void guardar(e.currentTarget)}><Ic n="cor" s={21} lleno={si} /></button>
      {fallo}
    </article>);
}
