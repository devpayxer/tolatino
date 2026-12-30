"use client";
/* 30 dic (LV, MF) · «Negocios» en la app nueva del cliente, del dibujo aprobado. Lo mismo que negocios/Negocios.tsx: los seis accesos, las 17 categorías con su línea y su número, Destacados, Hoy en el
   barrio, los recomendados por vecinos (el orden lo ponen sus votos), los nuevos y «Publica tu negocio». Una sección sin datos no sale. */
import { Foto } from "@tolatino/ui";
import { aMillas, bajito, enFrase, Ic, Riel, Seccion, seguido, Verificado, type TrazoLc, SinFoto } from "@tolatino/ui/limpio-cliente";
import "@tolatino/ui/limpio-lista.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { Recomendado } from "@/lib/comunidad-portada";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Historia } from "@/lib/hoy-comun";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { HoyLimpio, PublicaLimpia } from "./Inicio";
import { TarjetaLimpia } from "./Tarjeta";

export type RecLimpio = Recomendado & { foto: string | null; que: string; donde: string; verificado: boolean };
export type NegociosNuevoProps = { titulo: string; es: boolean; intenciones: { l: string; i: TrazoLc; href: string }[]; cats: { id: string; slug: string; l: string; linea: string; n: number; icono: ReactNode }[];
  destacados: TarjetaL[]; nuevos: TarjetaL[]; hoy: Historia[]; recs: RecLimpio[]; iconoPublica: ReactNode;
  t: { cats: string; dest: string; nuevos: string; seeAll: string; publica: { allCats: string; openNow: string; seeAll: string; publishTitle: string; publishBody: string; publishCta: string } } };

export function NegociosNuevo({ titulo, es, intenciones, cats, destacados, nuevos, hoy, recs, iconoPublica, t }: NegociosNuevoProps) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), antes = E2("Anterior", "Previous"), despues = E2("Siguiente", "Next");
  const fila = (T: string, L: TarjetaL[], k: string) => (L.length ? <Seccion t={T} data-bloque={k}><Riel className="lc-reja" antes={antes} despues={despues}>{L.map((b) => <TarjetaLimpia key={b.id} b={b} es={es} origen="negocios" acciones />)}</Riel></Seccion> : null);
  return (
    <div data-lc="" data-pantalla="APP-NEG-HOME" className="lc-pag lc-catp">
      <h1 className="lc-hola">{titulo}</h1>
      <nav className="lc-chips" aria-label={E2("Accesos", "Shortcuts")}>{intenciones.map((c) => <Link key={c.l} href={c.href} prefetch={false} className="lc-chip"><Ic n={c.i} s={18} />{c.l}</Link>)}</nav>
      <nav className="lc-catg" aria-label={t.cats}>{cats.map((c) => (
        <Link key={c.id} href={`/c/${c.slug}`} prefetch={false} data-cat={c.id}>{c.icono}<span><b>{c.l}</b>{c.linea ? <small>{enFrase(c.linea).split(", ").map((x, i) => (i ? seguido(x, es) : x)).join(", ")}</small> : null}{c.n > 0 ? <small className="lc-cun">{c.n} {c.n === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}</small> : null}</span></Link>))}</nav>
      {fila(t.dest, destacados, "destacados")}
      {hoy.length ? <Seccion t={E2("Hoy en el barrio", "Today nearby")} ver={t.seeAll} onVer={() => router.push("/comunidad/hoy")} data-bloque="hoy"><HoyLimpio L={hoy} es={es} /></Seccion> : null}
      {recs.length ? <Seccion t={E2("Recomendados por vecinos", "Recommended by neighbors")} data-screen-label="APP-NEG-HOME · Recomendados por vecinos">
        <p className="lc-gris">{E2("Aquí nada se compra: el orden lo ponen los votos de los vecinos.", "Nothing here is bought: neighbors’ votes set the order.")}</p>
        <ol className="lc-reco">{recs.map((x, i) => <li key={x.id}><button type="button" onClick={() => router.push(`/n/${x.id}`)}><i>{i + 1}</i><span className="lc-rf0"><SinFoto s={28} />{x.foto ? <Foto src={x.foto} alt="" ancho={160} /> : null}</span>
          <span><span className="lc-tn"><b>{x.nombre}</b>{x.verificado ? <Verificado l={E2("Verificado", "Verified")} /> : null}{x.destacada ? <span className="lc-sello">{E2("Destacada", "Featured")}</span> : null}</span>
            <small>{[x.rating && x.resenas ? `${x.rating.toFixed(1)} (${x.resenas})` : "", x.que, aMillas(bajito(x.donde), es)].filter(Boolean).join(", ")}</small>
            <small className="lc-vot">{x.vecinos} {x.vecinos === 1 ? E2("vecino lo recomienda", "neighbor recommends it") : E2("vecinos lo recomiendan", "neighbors recommend it")}</small></span></button></li>)}</ol></Seccion> : null}
      {fila(t.nuevos, nuevos, "nuevos")}
      <div className="lc-sec"><PublicaLimpia t={t.publica} icono={iconoPublica} fila /></div>
    </div>);
}
