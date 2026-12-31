"use client";
/* 30 dic (LV, MF) · El Inicio nuevo del cliente, del dibujo aprobado. Los mismos datos, bloques y orden que Inicio.tsx (los manda el Super Admin); un bloque apagado no sale. */
import { Foto } from "@tolatino/ui";
import { enFrase, Ic, Riel, Seccion, useAvisoCorto } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import type { Anuncio, BloqueHome } from "@/lib/cms-home";
import type { BarrioHablando } from "@/lib/comunidad-inicio";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { SemanaDatos } from "@/lib/evt-publico";
import { finHoy, tarjetaHoy, type Historia } from "@/lib/hoy-comun";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { BarrioLimpio } from "./Barrio";
import { CercaMapa, type MapaDatos } from "./Cerca";
import { SemanaLimpia } from "./Semana";
import { TarjetaLimpia } from "./Tarjeta";

export type CatNueva = { id: string; label: string; slug: string; icono: ReactNode };
type T = { allCats: string; openNow: string; seeAll: string; publishTitle: string; publishBody: string; publishCta: string };
export type InicioNuevoProps = { h: Record<string, string>; t: T; es: boolean; bloques: { key: BloqueHome; on: boolean }[]; aviso: string | null; anuncios: Anuncio[]; semana: SemanaDatos | null; cats: CatNueva[]; abierto: TarjetaL[]; hoy: Historia[]; hoySemana: boolean;
  barrio: BarrioHablando | null; abrir: string | null; conSesion: boolean; mapa: MapaDatos | null; iconoPublica: ReactNode; enMarcha?: ReactNode /* «Tu pedido en marcha» (limpio/OtroDia.tsx) */ };

export function PublicaLimpia({ t, icono, fila }: { t: T; icono: ReactNode; fila?: boolean }) {
  const router = useRouter();
  return <section className="lc-publi" data-bloque="publica" data-fila={fila ? "" : undefined}><span aria-hidden="true">{icono}</span><div><h2>{t.publishTitle}</h2><p>{t.publishBody}</p><button type="button" className="lc-b1" onClick={() => router.push("/publica")}>{t.publishCta}</button></div></section>;
}
/* «Hoy en el barrio»: una tarjeta vertical por novedad, un negocio detrás de otro (primero la de cada uno, luego sus demás). Tocarla abre la página del negocio, como en el modelo; una detrás de otra se ven en «Ver todo». */
export function HoyLimpio({ L, es }: { L: Historia[]; es: boolean }) {
  const router = useRouter();
  const N = L.flatMap((h) => h.avisos.map((_, k) => ({ h, k }))).sort((a, b) => a.k - b.k).slice(0, 10), vistas = new Set<string>();
  return <Riel className="lc-hoyr" antes={dosIdiomas(es, "Anterior", "Previous")} despues={dosIdiomas(es, "Siguiente", "Next")}>{N.map(({ h: x, k }) => { const p = tarjetaHoy(x, es).posts[k]!, cand = p.image ?? x.logo, foto = cand && !vistas.has(cand) ? cand : null; if (foto) vistas.add(foto); return (
    <button key={x.avisos[k]!.id} type="button" className="lc-hoy" data-hoy={x.id} data-aviso={x.avisos[k]!.id} data-fin={finHoy(x)} data-lisa={foto ? undefined : ""} onClick={() => router.push(`/n/${x.id}`)}>
      {foto ? <Foto src={foto} alt="" ancho={N.length < 2 ? 1200 : 240} /> : <Ic n="camp" s={52} />}
      <span><small>{x.nombre}</small><b>{p.text}</b><small>{p.ago ? enFrase(p.ago) : enFrase(p.type.split(" · ")[0])}</small></span></button>); })}</Riel>;
}

/* El aviso del día: la primera frase en fuerte y una X para quitarlo (vuelve al abrir la app otra vez, como en el modelo). */
const quitados = new Set<string>();
function Anun({ id, t, es, ...p }: { id: string; t: string; es: boolean; [k: `data-${string}`]: string }) {
  const [no, setNo] = useState(quitados.has(id)), m = /^(.+?[.!?])\s+(.+)$/s.exec(t); if (no) return null;
  return <div className="lc-anun" role="note" {...p}><Ic n="camp" s={20} /><p>{m ? <><b>{m[1]}</b> {m[2]}</> : t}</p><button type="button" className="lc-red" aria-label={dosIdiomas(es, "Quitar aviso", "Dismiss notice")} onClick={() => { quitados.add(id); setNo(true); }}><Ic n="x" s={18} /></button></div>;
}

export function InicioNuevo({ h, t, es, bloques, aviso, anuncios, semana, cats, abierto, hoy, hoySemana, barrio, abrir, conSesion, mapa, iconoPublica, enMarcha }: InicioNuevoProps) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), { avisar, aviso: corto } = useAvisoCorto();
  const on = (k: BloqueHome) => bloques.find((b) => b.key === k)?.on !== false;
  const B: Partial<Record<BloqueHome, ReactNode>> = {
    abierto: abierto.length ? <Seccion t={t.openNow} ver={t.seeAll} onVer={() => router.push("/abierto")} data-bloque="abierto"><Riel className="lc-reja" antes={E2("Anterior", "Previous")} despues={E2("Siguiente", "Next")}>{abierto.map((b, i) => <TarjetaLimpia key={b.id} b={b} es={es} origen="home" urgente={i < 2} />)}</Riel></Seccion> : null,
    hoy: <Seccion t={(hoy.length && !hoySemana ? h.hoy : h.hoySemana) ?? ""} ver={t.seeAll} onVer={() => router.push("/comunidad/hoy")} data-bloque="hoy" data-hoy-modo={hoy.length === 0 ? "vacio" : hoySemana ? "semana" : "hoy"}>
      {hoy.length ? <HoyLimpio L={hoy} es={es} /> : <p className="lc-gris" data-hoy-vacio="">{h.hoyVacio}</p>}</Seccion>,
    semana: semana?.items.length ? <Seccion t={h.semana ?? ""} ver={t.seeAll} onVer={() => router.push("/eventos")} data-bloque="semana"><SemanaLimpia d={semana} h={h} es={es} avisar={avisar} /></Seccion> : null,
    comunidad: barrio ? <div data-bloque="comunidad" data-bloque-nombre={h.comunidad}><BarrioLimpio d={barrio} h={h} es={es} conSesion={conSesion} abrir={abrir} irCom={h.irComunidad ?? ""} ver={t.seeAll} /></div> : null,
  };
  const publica = on("publica") ? <PublicaLimpia t={t} icono={iconoPublica} fila={!mapa} /> : null;
  return (
    <div data-lc="" data-pantalla="APP-HOME" className="lc-pag">
      <h1 className="lc-oculto">To&#39;Latino</h1>
      {anuncios.map((a) => <Anun key={a.id} id={`a${a.id}`} t={a.text} es={es} data-anuncio={String(a.id)} />)}
      {aviso ? <Anun id={`c${aviso}`} t={aviso} es={es} data-aviso-ciudad="" /> : null}
      {on("categorias") ? <nav className="lc-cats" data-bloque="categorias" aria-label={E2("Categorías", "Categories")}>{cats.map((c) => <Link key={c.id} href={`/c/${c.slug}`} prefetch={false}><span>{c.icono}</span>{c.label}</Link>)}<Link href="/negocios" prefetch={false}><span className="lc-mast"><Ic n="mas" s={26} /></span>{t.allCats}</Link></nav> : null}
      {enMarcha ?? null}
      {bloques.filter((b) => b.on).map((b) => <Fragment key={b.key}>{B[b.key]}</Fragment>)}
      {mapa ? <Seccion t={E2("Cerca de ti", "Near you")} ver={t.seeAll} onVer={() => router.push("/mapa")} data-bloque="cerca"><div className="lc-cerm" data-solo={publica ? undefined : ""}><CercaMapa es={es} m={mapa} />{publica}</div></Seccion> : publica ? <div className="lc-sec">{publica}</div> : null}
      {corto}
    </div>);
}
