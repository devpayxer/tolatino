"use client";
/* 30 dic (MF) · «Recomienda un negocio»: la hoja con el buscador de la ciudad (la misma acción de siempre, comNegocios). La usan el comentario y Publicar. */
import { fotoFondo } from "@tolatino/ui";
import { enFrase, Ic, Verificado } from "@tolatino/ui/limpio-cliente";
import { Renglon } from "@tolatino/ui/limpio-mas";
import { useEffect, useState } from "react";
import type { NegocioRec } from "@/lib/comunidad";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { comNegocios } from "../acciones";

/* «SASTRERÍA Y ARREGLOS» → «Sastrería y arreglos» (enFrase deja las letras sueltas en mayúscula). */
export const metaDe = (s: string) => enFrase(s).replace(/ [YEOUA](?= )/g, (l) => l.toLowerCase());
export const CaraNegocio = ({ foto }: { foto: string | null }) => (foto ? <span className="lc-cir lc-fo" style={{ background: `${fotoFondo(foto, 46)} center/cover` }} /> : <span className="lc-cir"><Ic n="tienda" /></span>);

export function BuscaNegocio({ es, onPick }: { es: boolean; onPick: (b: NegocioRec) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [q, setQ] = useState(""), [L, setL] = useState<NegocioRec[]>([]), [listo, setListo] = useState(false);
  const [ancho] = useState(() => typeof window !== "undefined" && matchMedia("(min-width:1024px)").matches);
  useEffect(() => {
    const t = q.trim();
    setListo(false);
    if (t.length < 2) { setL([]); return; }
    let vivo = true;
    const x = setTimeout(async () => { const r = await comNegocios(t).catch(() => ({ ok: true as const, items: [] as NegocioRec[] })); if (vivo) { setL(r.items); setListo(true); } }, 220);
    return () => { vivo = false; clearTimeout(x); };
  }, [q]);
  return (
    <div data-screen-label="Comentario · buscar negocio">
      <label className="lc-cbus lc-hbus"><Ic n="lupa" s={20} /><input autoFocus={ancho} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder={E2("Nombre o qué hace", "Name or what they do")} aria-label={E2("Buscar negocio", "Search business")} /></label>
      <div role="listbox" aria-label={E2("Negocios", "Businesses")}>
        {L.map((b) => <button key={b.id} type="button" role="option" aria-selected={false} className="lc-fcon" onClick={() => onPick(b)}><CaraNegocio foto={b.foto} /><span><span className="lc-tn2"><b>{b.nombre}</b>{b.verificado ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span><small>{metaDe(es ? b.meta.es : b.meta.en)}</small></span><span className="lc-b2" aria-hidden="true">{E2("Escoger", "Choose")}</span></button>)}
      </div>
      <div aria-live="polite">{listo && !L.length ? <p className="lc-gris lc-mb">{E2("No lo encontramos en tu ciudad.", "Not found in your city.")}</p> : null}</div>
      <Renglon ic="mas" t={E2("No está en la lista", "Not on the list")} d={E2("Recomiéndalo y lo invitamos a publicar gratis", "Recommend it and we invite them to list for free")} href={`/recomendar?${new URLSearchParams(q.trim() ? { q: q.trim() } : {})}`} />
    </div>);
}
