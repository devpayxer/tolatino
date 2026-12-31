"use client";
/* 30 dic (MG) · «Dónde está tu carro» y «A dónde van» en el estilo nuevo, con las MISMAS props de LugarCarro. Lo que se elige, la zona y lo que se entrega salen de useLugarCarro, y el buscador
   de useDireccion: aquí solo se pinta. Como Uber y DoorDash: tus direcciones primero, luego otra con sugerencias, tu ubicación y el pin. */
import "./flujo.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, OpcionLf } from "@tolatino/ui/limpio-formas";
import { useId } from "react";
import { useDireccion, type ValorDir } from "@/app/_dir/DireccionCampo";
import { OTRA, REF_MAX, useLugarCarro, type PropsLugar } from "@/app/_dir/LugarCarro";
import { MapaPin } from "@/app/_dir/MapaPin";
import type { LL } from "@/lib/mapa-geo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { enFrase } from "./Comun";
import { NotaL } from "./Flujo";

function DireccionL({ es, v, onV, err, centro, etiqueta, marco }: { es: boolean; v: ValorDir; onV: (v: ValorDir) => void; err?: string; centro?: LL | null; etiqueta: string; marco: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), d = useDireccion({ v, onV, centro }), lista = `${d.id}-lista`;
  return <div data-pieza="direccion" data-screen-label={marco}>
    <div className="lcf-dir"><CampoLf l={etiqueta} role="combobox" aria-autocomplete="list" aria-expanded={d.verLista} aria-controls={lista} aria-activedescendant={d.act >= 0 ? `${d.id}-s${d.act}` : undefined} autoComplete="off" value={v.calle} placeholder="123 N Wyoming St" maxLength={120} onChange={d.escribir} onFocus={d.entra} onBlur={d.sale} onKeyDown={d.tecla} />
      {d.verLista ? <ul id={lista} role="listbox" aria-label={E2("Direcciones sugeridas", "Suggested addresses")} data-pieza="sugerencias">{d.items.map((s, i) => <li key={`${s.linea}|${s.zip}`} id={`${d.id}-s${i}`} role="option" aria-selected={d.act === i} onMouseDown={(e) => { e.preventDefault(); d.elegir(s); }} onMouseEnter={() => d.setAct(i)}><Ic n="pin" s={20} /><span><b>{s.linea}</b><small>{s.sub.replace(/ · /g, ", ")}{s.calidad === "calle" ? E2(", falta el número", ", number missing") : ""}</small></span></li>)}</ul> : null}</div>
    {d.sinNada ? <p role="status" className="lf-leg">{E2("No la encontramos así. Revisa el número y la calle, o escríbela completa con el código postal.", "We could not find it like that. Check the number and street, or type it in full with the ZIP code.")}</p> : null}
    {err ? <p role="alert" ref={verAviso} className="lf-err">{err}</p> : null}
    <button type="button" className="lc-lnk" disabled={d.gps === "buscando"} data-accion="mi-ubicacion" onClick={d.miUbicacion}><Ic n="mira" s={20} />{d.gps === "buscando" ? E2("Buscando dónde estás…", "Finding where you are…") : E2("Usar mi ubicación", "Use my location")}</button>
    {d.gps === "negado" ? <p role="status" className="lf-leg">{E2("Sin permiso de ubicación: escríbela arriba. Puedes darlo en los ajustes del teléfono.", "No location permission: type it above. You can allow it in your phone settings.")}</p> : null}
    {d.gps === "nada" ? <p role="status" className="lf-leg">{E2("No encontramos una dirección donde estás. Escríbela arriba.", "We could not find an address where you are. Type it above.")}</p> : null}
    <CampoLf l={E2("Código postal", "ZIP code")} inputMode="numeric" value={v.zip} maxLength={5} placeholder="18201" onChange={d.zip} ayuda={[v.lugar, v.estado].filter(Boolean).join(", ") || undefined} />
    {v.origen ? <div className="lf-aire"><MapaPin es={es} origen={v.origen} pin={v.pin} onPin={d.pon} /></div> : null}</div>;
}

export function LugarL(p: PropsLugar) {
  const k = useLugarCarro(p), { es, E2, dirs, zona, sel, estado, kNueva, onEntrar } = k, nombre = useId();
  const op = (id: string, t: string, d: string, off = false) => <OpcionLf key={id} tipo="radio" nombre={nombre} data-lugar={id} on={sel === id} off={off} onCambio={() => k.elegir(id)} t={t} d={d} />;
  const mia = !!zona && sel === OTRA && !!kNueva && estado?.k === kNueva;
  return <section data-pieza="lugar-carro" className="lcf-tr"><h2>{k.tituloL}</h2>{p.ayuda ? <p className="lc-gris">{k.ayudaL}</p> : null}
    <div role="radiogroup" aria-label={k.tituloL}>{dirs.map((d) => { const fuera = k.fueraZona(d); return <div key={d.id}>{op(d.id, k.rotulo(d.label), `${d.street}${d.apt ? `, ${d.apt}` : ""}, ${d.zip}`, !d.conPunto || fuera)}
        {fuera && zona ? <p data-fuera-zona={d.id} className="lcf-dice" data-tono="ro"><Ic n="ale" s={18} />{E2(`Fuera de la zona de ${zona.negocio}`, `Outside ${zona.negocio}'s area`)}</p> : null}
        {!d.conPunto ? <p className="lcf-dice"><span>{E2("Falta ubicarla en el mapa.", "It still needs to be placed on the map.")}</span><a className="lc-lnk" href={`/cuenta/direcciones?volver=${k.volver}`}>{E2("Mis direcciones", "My addresses")}</a></p> : null}</div>; })}
      {zona && dirs.some((d) => k.fueraZona(d)) && k.usables === 0 && sel !== OTRA ? <div data-ninguna-zona=""><AvisoLf tono="av" t={k.ningunaL}><button type="button" className="lc-b2" onClick={() => k.elegir(OTRA)}>{E2("Escribir otra dirección", "Type another address")}</button></AvisoLf></div> : null}
      {op(OTRA, E2("Otra dirección", "Another address"), k.otraL)}</div>
    {sel === OTRA ? <DireccionL es={es} v={k.nueva} onV={(x) => { k.setNueva(x); k.emitir(OTRA, x, k.ref); }} centro={k.centro} marco={k.marcoL} etiqueta={enFrase(k.etiquetaL)} err={zona && estado?.e === "no" && estado.k === kNueva ? estado.msg : undefined} /> : null}
    {mia && estado?.e === "no" && estado.red ? <button type="button" data-zona-reintentar="" className="lc-b2 lf-aire" onClick={() => k.setOtraVez((x) => x + 1)}>{E2("Reintentar", "Try again")}</button> : null}
    {mia && zona && estado && estado.e !== "no" ? <p data-zona={estado.e} aria-live="polite" className="lcf-dice" data-tono={estado.e === "ok" ? "ok" : undefined}>{estado.e === "ok" ? <><Ic n="ok" s={18} />{E2(`Dentro de la zona de ${zona.negocio}`, `Inside ${zona.negocio}'s area`)}</> : E2("Comprobando la zona…", "Checking the area…")}</p> : null}
    <div onPointerDown={() => { if (onEntrar) onEntrar(); }}><NotaL l={E2("Referencia", "Reference")} es={es} value={k.ref} tope={REF_MAX} onCambio={(x) => { if (onEntrar) return onEntrar(); k.setRef(x); k.emitir(sel, k.nueva, x); }} ph={k.ejRef.replace(/^(Ej\.: |E\.g\. )(.)/, (_, _a: string, c: string) => c.toUpperCase())} /></div>
    {k.error ? <AvisoLf tono="ro" alerta t={k.error} /> : null}</section>;
}
