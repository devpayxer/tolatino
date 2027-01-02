"use client";
/* 30 dic (LV, MF) · La cabecera y la barra de abajo de la app nueva (interruptor cliente.limpio). Solo pinta: a dónde lleva cada cosa, la campana en vivo, el idioma, la ciudad y
   «Mi negocio» los sigue decidiendo AppShell.tsx (`rutas`). 2 ene · Lo que solo lleva a otra pantalla es un enlace de verdad: abre aunque se toque antes de que la app termine de arrancar (un botón, ahí, no hace nada). El logo es el del sitio (31 dic, fundador): el globo y «To’Latino» en Sora, no solo el nombre. En el teléfono, el buscador lleva la ciudad dentro; en la computadora va en la misma línea, con el menú a la derecha. */
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { sinPaso } from "./Pasos";
import { dosIdiomas } from "@/lib/dos-idiomas";

export type CabeceraProps = {
  es: boolean; desk: boolean; compacto: boolean; activo: string; ciudad: string; corto: string; radio: string; ph: string; entrar: string; vuelta: string | null; /* en su propia página: «Volver al panel» */ tabs: readonly string[];
  iniciales?: string; miembro: boolean; avisos: number; rutas: Record<string, string>; /* inicio y secciones, buscar, entrar, campana y vuelta */
  onBuscar: () => void; onCiudad: (r: DOMRect) => void; onIdioma: () => void; onAvatar: () => void;
};
const frase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const IDS = ["home", "neg", "com", "evt"] as const;

export function Cabecera(p: CabeceraProps) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b);
  return (
    <div data-lc="" data-cabecera-nueva="" className="lc-top"><div className="lc-topd">
      <Link href={p.rutas.home!} prefetch={false} className="lc-logo" aria-label={E2("To'Latino, ir al inicio", "To'Latino, go home")} onClick={sinPaso}><img src="/assets/logo-tolatino.svg" alt="" width={28} height={28} /><span data-marca="">To<i>&rsquo;</i>Latino</span></Link>
      {p.compacto ? null : (
        <div className="lc-busq">
          <Link href={p.rutas.buscar!} prefetch={false} className="lc-bus" data-abre-buscar="" aria-label={/^(Buscar|Search)/.test(p.ph) ? undefined : `${E2("Buscar", "Search")}: ${p.ph}`} onClick={(e) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey)) p.onBuscar(); }}><Ic n="lupa" s={20} /><span>{p.ph}</span></Link>
          <button type="button" className="lc-ciu" data-abre-ciudad="" aria-label={`${E2("Cambiar dónde buscas", "Change where you search")}: ${p.ciudad}, ${p.radio}`} onClick={(e) => p.onCiudad(e.currentTarget.getBoundingClientRect())}>
            <Ic n="pin" s={17} /><b>{p.corto}</b>{p.desk && p.radio ? <span>{p.radio}</span> : null}<Ic n="abajo" s={15} /></button>
        </div>)}
      {p.desk ? <nav className="lc-men" aria-label={E2("Secciones", "Sections")}>{IDS.slice(1).map((id, i) => <Link key={id} href={p.rutas[id]!} prefetch={false} aria-current={p.activo === id ? "page" : undefined} onClick={sinPaso}>{frase(p.tabs[i + 1] ?? "")}</Link>)}</nav> : null}
      {p.desk && p.vuelta ? <Link href={p.rutas.vuelta!} prefetch={false} className="lc-b1" data-publica-arriba="">{p.vuelta}</Link> : null}
      <button type="button" className="lc-red lc-idi" aria-label={E2("Idioma", "Language")} aria-haspopup="dialog" onClick={p.onIdioma}>{p.es ? "ES" : "EN"}</button>
      <Link href={p.rutas.campana!} prefetch={false} className="lc-red" aria-label={p.avisos ? E2(`Avisos, ${p.avisos} sin leer`, `Notifications, ${p.avisos} unread`) : E2("Avisos", "Notifications")}><Ic n="camp" />{p.avisos > 0 ? <span className="lc-num" data-sin-leer={p.avisos}>{p.avisos > 99 ? "99+" : p.avisos}</span> : null}</Link>
      {p.miembro ? <button type="button" className="lc-inic" aria-label={E2("Tu cuenta", "Your account")} aria-haspopup="dialog" onClick={p.onAvatar}><span>{p.iniciales}</span></button>
        : <Link href="/entrar" prefetch={false} className="lc-b1">{p.entrar}</Link>}
    </div></div>);
}

const ICONOS: TrazoLc[] = ["casa", "tienda", "gente", "cal", "yo"], NAV = ["home", "neg", "com", "evt", "me"];
export function Barra({ es, items, activo, rutas }: { es: boolean; items: readonly string[]; activo: string; rutas: Record<string, string> }) {
  return (
    <div data-lc=""><nav className="lc-nav" data-barra-nueva="" aria-label={dosIdiomas(es, "Principal", "Main")}>
      {items.map((l, i) => { const id = NAV[i]!; return <Link key={id} href={rutas[id]!} prefetch={false} aria-current={activo === id ? "page" : undefined} onClick={sinPaso}><Ic n={ICONOS[i]!} />{frase(l)}</Link>; })}
    </nav></div>);
}

/* Mientras llega la pantalla: la misma forma (título, botones y tarjetas con foto), en gris. */
export function EsqueletoNuevo() {
  return <div data-lc="" className="lc-pag lc-esqz" role="status" aria-busy="true"><i style={{ width: "46%", height: 30 }} /><div className="lc-chips">{[104, 92, 120, 88].map((w) => <i key={w} style={{ width: w, height: 44, borderRadius: 22, flex: "none" }} />)}</div>
    <div className="lc-esqg">{[1, 2, 3, 4, 5, 6].map((k) => <span key={k}><i style={{ aspectRatio: "12/7", borderRadius: 18 }} /><i style={{ width: "62%", height: 17 }} /><i style={{ width: "84%", height: 14 }} /></span>)}</div></div>;
}
