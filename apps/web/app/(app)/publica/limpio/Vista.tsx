"use client";
/* «Publica tu negocio» en la app nueva (cliente.limpio). Solo pinta lo que decide ../Publica.tsx. Cómo se añade un paso: ver el reparto en `cuerpo`. */
import "@tolatino/ui/limpio-publica.css";
import type { ReactNode } from "react";
import { PasoB1, PasoC1 } from "../PasosBC";
import { PreguntasAuto, PasoD1Auto } from "../PasosAuto";
import { PasoD1, PasoE1 } from "../PasosDE";
import type { CtxPublica } from "../Publica";
import { Entrada } from "./Entrada";
import { Marco } from "./Marco";
import { Paso1 } from "./Paso1";
import { Paso2, Paso2Auto } from "./Paso2";

export function PublicaVista(c: CtxPublica) {
  if (c.st === "A1") return <Entrada c={c} />;
  const { d, up, ui, setUi, es, desk, st, v } = c;
  let cuerpo: ReactNode = null;
  if (st === "B1") cuerpo = <PasoB1 d={d} up={up} ui={ui} setUi={setUi} es={es} desk={desk} dup={c.dup} toast={c.toast} off={v.catsOff} onClaim={c.onClaim} Vista={Paso1} />;
  if (st === "C1") cuerpo = <div className="lc-p8c1"><PasoC1 d={d} up={up} es={es} Vista={Paso2} />{d.cat === "NEG-AUTO" ? <PreguntasAuto d={d} up={up} es={es} auto={c.auto} Vista={Paso2Auto} /> : null}</div>;
  /* D1, E1, F1 y H1: todavía el paso de hoy dentro del marco nuevo. Para vestirlos: prop Vista en su componente y pasarla aquí. */
  if (st === "D1") cuerpo = c.conCat ? <PasoD1Auto d={d} up={up} es={es} auto={c.auto} /> : <PasoD1 d={d} up={up} es={es} />;
  if (st === "E1") cuerpo = <PasoE1 d={d} up={up} es={es} ciudad={v.ciudad} tz={v.tz} irA={c.go} onSinPunto={c.setSinPunto} />;
  return <Marco c={c}>{cuerpo}{c.cuerpoF1}{c.cuerpoH1}</Marco>;
}
