"use client";
/* 30 dic (MF) · La tarjeta de un negocio del dibujo aprobado (foto con corazón, etiqueta blanca, nombre, nota, dónde queda y tipo). Lo que pasa al tocar es lo de TarjetaNegocio.tsx:
   abrir, llamar, el botón que decide el servidor, el corazón (sin cuenta: entrar y volver), las fotos y «Hoy en el barrio». */
import { Foto } from "@tolatino/ui";
import { aMillas, bajito, dosDatos, enFrase, enLinea, Etiqueta, Ic, Nota, recoger, salta, seguido, SinFoto, Verificado } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { conRed, esFallo } from "@/lib/con-red";
import { contarToque } from "@/lib/contar-toque";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dejarGuardar, useGuardarAlVolver } from "@/lib/guardar-al-volver";
import type { Accion } from "@/lib/tarjeta";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { guardarNegocio } from "../acciones";
import { useAvisoFallo } from "../AvisoFallo";
import { VideoTarjeta, VisorHoy } from "../VideoNegocio";

export function TarjetaLimpia({ b, origen, es, urgente = false, acciones = false, fila = false, quitaDe, linea, patrocinada, alEntrar }: { b: TarjetaL; origen: string; es: boolean; urgente?: boolean; acciones?: boolean; /* Buscar: foto a la izquierda y sus acciones en una línea corta */ fila?: boolean; quitaDe?: string;
  /* La lista de una categoría trae su línea ya decidida; un patrocinado cuenta la entrada antes de abrir. */ linea?: string; patrocinada?: string; alEntrar?: () => void }) {
  const E2 = (a: string, c: string) => dosIdiomas(es, a, c), router = useRouter();
  const [si, setSi] = useState(b.saved), [hoy, setHoy] = useState(false), [fallo, decir] = useAvisoFallo();
  const h = b.historia?.avisos.length ? b.historia : null, oferta = b.offer ?? h?.avisos[0]?.texto ?? null;
  const hacer = (a: Accion) => {
    alEntrar?.();
    if (a === "ficha") router.push(`/n/${b.id}`);
    else if (a === "llamar" && b.phone) { contarToque(b.id, "call", origen); location.href = `tel:${b.phone}`; }
    else if (a === "llegar" && b.lat != null && b.lng != null) { contarToque(b.id, "directions", origen); abrirComoLlegar({ lat: b.lat, lng: b.lng }); }
  };
  const guardar = async (el: Element) => {
    const antes = si; setSi(!antes); salta(el.firstElementChild);
    const r = await conRed(() => guardarNegocio(b.id));
    if (r.ok) return setSi(!!r.on);
    setSi(antes);
    if ("entrar" in r && r.entrar) { dejarGuardar("negocio", b.id); router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`); }
    else decir(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };
  useGuardarAlVolver("negocio", b.id, async (id) => { const r = await guardarNegocio(id, true).catch(() => null); if (r?.ok) setSi(!!r.on); });
  /* «Abierto · hasta 8 PM» se dice corto: «Hasta 8 PM». */
  const dato = linea ?? recoger(dosDatos([...(b.open ? [enFrase(b.status.replace(/^(Abierto|Open) · /, ""))] : []), ...b.chips.map((c) => enLinea(c.label))], es), es);
  const donde = b.donde ? seguido(aMillas(bajito(b.donde).replace(/ · /g, ", "), es), es) : "";
  return (
    <article className="lc-tarj" data-fila={fila ? "" : undefined} data-negocio={b.id} data-plan={b.plan} data-patrocinada={patrocinada} data-tl={linea == null ? undefined : "TarjetaCategoria"} data-pro={b.plan === "pro" ? "1" : undefined}>
      <Link className="lc-tb" href={`/n/${b.id}`} prefetch={false} onClick={() => alEntrar?.()}>
        <span className="lc-tf" data-lisa={b.video || b.photo ? undefined : ""}>
          <SinFoto dibujo={b.dibujo} />{b.video ? <VideoTarjeta src={b.video.src} poster={b.video.poster} nombre={b.name} es={es} solo /> : b.photo ? <Foto src={b.photo} alt="" ancho={400} urgente={urgente} /> : null}
          {oferta && !h ? <i><Etiqueta t={oferta} es={es} /></i> : null}{b.open ? null : <em>{enFrase(b.status)}</em>}
        </span>
        <span className="lc-tn"><b>{b.name}</b>{b.verified ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span>
        <span className="lc-td"><Nota r={b.rating} n={b.reviews} />{[donde, b.que === quitaDe ? "" : seguido(b.que, es)].filter(Boolean).map((x) => `, ${x}`).join("")}</span>
        {dato ? <span className="lc-td">{dato}</span> : null}
      </Link>
      {h ? <button type="button" className="lc-hoyb" aria-label={`${E2("Hoy en el barrio", "Today nearby")}, ${b.name}: ${oferta ?? ""}`} onClick={() => { alEntrar?.(); setHoy(true); }}><span>{oferta ? <Etiqueta t={oferta} es={es} oculto={false} /> : null}</span></button> : null}
      <button type="button" className="lc-cora" aria-pressed={si} aria-label={`${si ? E2("Quitar de guardados", "Remove from saved") : E2("Guardar", "Save")}: ${b.name}`} onClick={(e) => void guardar(e.currentTarget)}><Ic n="cor" s={21} lleno={si} /></button>
      {fila ? <div className="lc-taf">
        <button type="button" className="lc-lnk" data-cta={b.accion} aria-label={`${b.cta}: ${b.name}`} onClick={() => hacer(b.accion)}>{b.cta}</button>
        {b.nfotos > 1 ? <button type="button" className="lc-lnk" aria-label={`${E2("Ver las fotos de", "See the photos of")} ${b.name} (${b.nfotos})`} onClick={() => router.push(`/n/${b.id}/fotos`)}>{E2("Fotos", "Photos")}</button> : null}
        {b.phone && b.accion !== "llamar" ? <button type="button" className="lc-lnk" aria-label={`${E2("Llamar a", "Call")} ${b.name}`} onClick={() => hacer("llamar")}>{E2("Llamar", "Call")}</button> : null}
      </div> : null}
      {acciones ? <div className="lc-tac">
        <button type="button" className="lc-b2" data-cta={b.accion} aria-label={`${b.cta}: ${b.name}`} onClick={() => hacer(b.accion)}>{b.cta}</button>
        {b.nfotos > 1 ? <button type="button" className="lc-red" aria-label={`${E2("Ver las fotos de", "See the photos of")} ${b.name} (${b.nfotos})`} onClick={() => router.push(`/n/${b.id}/fotos`)}><Ic n="img" s={20} /></button> : null}
        {b.phone && b.accion !== "llamar" ? <button type="button" className="lc-red" aria-label={`${E2("Llamar a", "Call")} ${b.name}`} onClick={() => hacer("llamar")}><Ic n="tel" s={20} /></button> : null}
      </div> : null}
      {fallo}{hoy && h ? <VisorHoy h={h} es={es} onClose={() => setHoy(false)} /> : null}
    </article>);
}
