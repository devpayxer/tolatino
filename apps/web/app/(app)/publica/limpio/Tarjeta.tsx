"use client";
/* «Así te ven los vecinos» (dibujo aprobado): la tarjeta simple con lo que ya trae el borrador: foto, nombre, qué haces y ciudad, y horario. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { createContext, useContext } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Borrador } from "../logica";
import type { vista } from "../vista";
import { Dibujos } from "./dib";

export const Ciudad = createContext("");

/* Los días seguidos con el mismo horario se dicen juntos: «Lun a vie, 9 AM a 6 PM». */
function horario(dias: { d: string; hp: string }[], es: boolean) {
  const cerrado = dosIdiomas(es, "Cerrado", "Closed"), a = dosIdiomas(es, " a ", " to ");
  const g: { de: string; al: string; h: string; i: number }[] = [];
  dias.forEach((x, i) => {
    if (x.hp === cerrado) return;
    const u = g[g.length - 1], d = x.d.slice(0, 3);
    if (u && u.h === x.hp && u.i === i - 1) { u.al = d; u.i = i; } else g.push({ de: d, al: d, h: x.hp, i });
  });
  return g.map((x) => `${x.de}${x.al === x.de ? "" : a + x.al.toLowerCase()}, ${x.h.replace(" – ", a).replace(/ · /g, ", ")}`).join("; ");
}

export function Tarjeta({ pv, d, es }: { pv: ReturnType<typeof vista>; d: Borrador; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dib = useContext(Dibujos), ciudad = useContext(Ciudad);
  const que = d.cat || d.subs?.length ? pv.subsLine.replace(/ · /g, ", ") : E2("Lo que haces", "What you do");
  const h = horario(pv.hours, es), v = d.sel && !Object.keys(d.sel).length && !(d.cust || []).length ? [] : pv.items;
  return (
    <div className="lc-p8tar">
      <div style={pv.cover ? { background: `${pv.cover} center/cover, var(--s)` } : undefined}>
        {pv.cover ? null : <>{(d.cat ? dib[d.cat] : null) ?? <Ic n="img" s={28} />}<small>{E2("Aquí va tu foto", "Your photo goes here")}</small></>}
      </div>
      <b>{pv.name || E2("El nombre de tu negocio", "Your business name")}</b>
      <p>{que.charAt(0).toUpperCase() + que.slice(1)}, {ciudad}</p>
      {h ? <p>{h}</p> : null}
      {v.length ? <ul>{v.slice(0, 4).map((x, i) => <li key={i}><span>{x.name}</span><b>{x.price}</b></li>)}</ul> : null}
      {v.length > 4 ? <p>{E2(`y ${v.length - 4} más`, `and ${v.length - 4} more`)}</p> : null}
    </div>);
}
