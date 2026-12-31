"use client";
/* 30 dic (MG) · Cambiar los platos de una semana, y tarde, con el dibujo aprobado (interruptor cliente.limpio). Solo pinta: lo que se guarda y lo que está abierto llega de p/[id]/menu/[caja]/Platos.tsx. */
import { AvisoLf, Kv } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AlergiaEscrita } from "../../n/[id]/pagar/AlergiaPedido";
import { Alergias, Escoger, Lista, Raiz, Titulo } from "./Comun";
import { CabPlan } from "./Plan";

type Bi = { es: string; en: string };
type Plato = { id: string; nombre: Bi; descr: Bi; foto: string | null; alergenos: string[] };

export function Tarde({ es, titulo, volver, atras, k, t, s, de, foto, platos, ver }: { es: boolean; titulo: string; volver: () => void; atras: string; k: string; t: string; s: string; de: string; foto: string; platos: { nombre: Bi; foto: string | null; n: number }[]; ver: () => void }) {
  const b = <button type="button" className="lc-gde" onClick={ver}>{dosIdiomas(es, "Ver mi plan", "See my plan")}</button>;
  return (
    <Raiz es={es} pantalla="SEMANA-TARDE" titulo={titulo} volver={volver} atras={atras} aviso={null}>
      <CabPlan k={k} t={t} s={s} de={de} foto={foto} />
      <div className="sm-deci">{b}</div>
      {platos.length ? <section><h2>{dosIdiomas(es, "Lo que llevabas", "What you had")}</h2><Lista es={es} platos={platos} /></section> : null}
    </Raiz>);
}

export function PlatosLimpios(p: {
  es: boolean; titulo: string; negocio: string; volver: () => void; atras: string; semana: string; corte: string; suma: number; dias: number; platos: Plato[]; cuantos: Record<string, number>; onCuantos: (x: Record<string, number>) => void; onLleno: () => void;
  al: AlergiaEscrita; setAl: (a: AlergiaEscrita) => void; atiende: boolean; falta: { k: string; t: string; s: string } | null; avisoAlergia: string | null; boton: { t: string; off: boolean; on: () => void }; saltar: () => void; ocupado: boolean; aviso: string | null;
}) {
  const { es, dias } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), escogidos = p.platos.filter((x) => p.cuantos[x.id]);
  const barra = <button type="button" className="lc-gde" disabled={p.boton.off} onClick={p.boton.on}>{p.boton.t}</button>;
  return (
    <Raiz es={es} pantalla="SEMANA-PLATOS" titulo={p.titulo} volver={p.volver} atras={p.atras} aviso={p.aviso} barra={barra}
      lado={<><h2>{E2("Tu semana", "Your week")}</h2>{escogidos.length ? escogidos.map((x) => <Kv key={x.id} k={`${p.cuantos[x.id]} ${es ? x.nombre.es : x.nombre.en}`} v="" />) : <p className="lc-gris">{E2("El menú de la cocina.", "The kitchen’s menu.")}</p>}
        <div className="sm-deci"><button type="button" className="lc-b2" disabled={p.ocupado} onClick={p.saltar}>{E2("Saltar esta semana", "Skip this week")}</button></div></>}>
      {p.falta ? <AvisoLf tono="av" t={p.falta.t} d={p.falta.s} /> : null}
      {p.avisoAlergia ? <AvisoLf tono="av" t={p.avisoAlergia} d={E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")} /> : null}
      <Titulo t={p.semana} cuenta={E2(`${p.suma} de ${dias}`, `${p.suma} of ${dias}`)} lleno={p.suma === dias} />
      <p className="lc-gris">{p.corte}</p>
      <Escoger es={es} platos={p.platos} dias={dias} cuantos={p.cuantos} alergenos={p.al.alergenos} onCambio={p.onCuantos} onLleno={p.onLleno} />
      <Alergias es={es} negocio={p.negocio} atiende={p.atiende} al={p.al} onCambio={p.setAl} />
    </Raiz>);
}
