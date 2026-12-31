"use client";
/* 30 dic (LV, MF) · El pie de la web en la app nueva del cliente: los mismos enlaces de siempre (los arma PieLegal), con el estilo «Limpio». En el teléfono cada grupo se abre. */
import { enFrase, Ic } from "@tolatino/ui/limpio-cliente";
import type { MouseEvent } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Enlace = { label: string; href: string; onClick: () => void; tag?: { label: string; tone: string } };
const alTocar = (l: Enlace) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); l.onClick(); };

export function PieNuevo(p: { es: boolean; desk: boolean; nombre: string; ciudad: string; verificados: number; secciones: { title: string; links: Enlace[] }[]; legal: Enlace[]; onIdioma: () => void; onCiudad: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b);
  const Lista = ({ L }: { L: Enlace[] }) => <ul>{L.map((l) => <li key={l.label}><a href={l.href} onClick={alTocar(l)}>{l.label}{l.tag ? <small data-tono={l.tag.tone}>{enFrase(l.tag.label)}</small> : null}</a></li>)}</ul>;
  return (
    <footer data-pie-legal data-screen-label="Web · pie" data-lc="" className="lc-pie"><div>
      <div className="lc-piem"><b className="lc-pien">To&apos;Latino</b><p>{E2(`Negocios, eventos y comunidad latina de ${p.nombre}, en un solo lugar. En español y en inglés.`, `Businesses, events and Latino community in ${p.nombre}, in one place. In Spanish and English.`)}</p>
        {p.verificados > 0 ? <p><b>{p.verificados}</b> {E2(`negocios verificados en ${p.nombre}`, `verified businesses in ${p.nombre}`)}</p> : null}</div>
      <div className="lc-pieg">{p.secciones.map((s) => (p.desk ? <div key={s.title}><h2>{s.title}</h2><Lista L={s.links} /></div> : <details key={s.title}><summary>{s.title}<Ic n="abajo" s={18} /></summary><Lista L={s.links} /></details>))}</div>
      <div className="lc-pieb"><Lista L={[...p.legal]} /><span><button type="button" className="lc-b2" onClick={p.onIdioma}>{E2("Read in English", "Ver en español")}</button><button type="button" className="lc-b2" onClick={p.onCiudad}><Ic n="pin" s={17} />{p.ciudad}</button></span></div>
      <p className="lc-gris">© {new Date().getFullYear()} To&apos;Latino</p>
    </div></footer>);
}
