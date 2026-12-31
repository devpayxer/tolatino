"use client";
/* 31 dic (MJ) · La calle, el código postal y el pin con el dibujo nuevo. Buscar, elegir una sugerencia, el GPS y las teclas son los de siempre (app/_dir › useDireccion). */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { CampoLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { MapaPin } from "@/app/_dir/MapaPin";
import { useDireccion, type ValorDir } from "@/app/_dir/DireccionCampo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

export function DirCampo({ es, v, onV, err, errZip, centro, entre }: { es: boolean; v: ValorDir; onV: (v: ValorDir) => void; err?: string; errZip?: string; centro?: [number, number] | null; entre: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), d = useDireccion({ v, onV, centro }), lista = `${d.id}-lista`;
  return <div data-pieza="direccion" data-screen-label="Mi cuenta · formulario">
    <div className="cl-sug"><CampoLf l={E2("Calle y número", "Street and number")} role="combobox" aria-autocomplete="list" aria-expanded={d.verLista} aria-controls={lista} aria-activedescendant={d.act >= 0 ? `${d.id}-s${d.act}` : undefined} autoComplete="off" value={v.calle} placeholder="701 N Wyoming St" maxLength={120} error={err || undefined} onChange={d.escribir} onFocus={d.entra} onBlur={d.sale} onKeyDown={d.tecla} />
      {d.verLista ? <ul id={lista} role="listbox" aria-label={E2("Direcciones sugeridas", "Suggested addresses")} data-pieza="sugerencias">{d.items.map((s, i) => <li key={`${s.linea}|${s.zip}`} id={`${d.id}-s${i}`} role="option" aria-selected={d.act === i} onMouseDown={(e) => { e.preventDefault(); d.elegir(s); }} onMouseEnter={() => d.setAct(i)}><Ic n="pin" s={20} /><span><b>{s.linea}</b><small>{s.sub.replace(/ · /g, ", ")}{s.calidad === "calle" ? E2(", falta el número", ", number missing") : ""}</small></span></li>)}</ul> : null}</div>
    {d.sinNada ? <p role="status" className="cl-gris">{E2("No la encontramos así. Revisa el número y la calle.", "We could not find it like that. Check the number and street.")}</p> : null}
    <button type="button" className="lc-lnk" disabled={d.gps === "buscando"} data-accion="mi-ubicacion" onClick={d.miUbicacion}><Ic n="mira" s={20} />{d.gps === "buscando" ? E2("Buscando dónde estás…", "Finding where you are…") : E2("Usar mi ubicación", "Use my location")}</button>
    {d.gps === "negado" ? <p role="status" ref={verAviso} className="cl-gris">{E2("Sin permiso de ubicación: escríbela arriba. Puedes darlo en los ajustes del teléfono.", "No location permission: type it above. You can allow it in your phone settings.")}</p> : null}
    {d.gps === "nada" ? <p role="status" className="cl-gris">{E2("No encontramos una dirección donde estás. Escríbela arriba.", "We could not find an address where you are. Type it above.")}</p> : null}
    <div className="cl-form"><div data-medio="">{entre}</div><div data-medio=""><CampoLf l={E2("Código postal", "ZIP code")} inputMode="numeric" value={v.zip} maxLength={5} placeholder="18201" error={errZip || undefined} onChange={d.zip} /></div></div>
    {v.origen ? <div className="cl-mapa"><MapaPin es={es} origen={v.origen} pin={v.pin} onPin={d.pon} /></div> : null}</div>;
}
