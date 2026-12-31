"use client";
/* 30 dic (MF) · «Esta semana» en el Inicio nuevo: lo de esta noche en grande, el resto en afiches y el visor a pantalla completa. Mismos datos y mismas reglas que EstaSemana.tsx: el
   reloj parte de la hora de la ciudad que da el servidor, guardar es el corazón de Eventos y compartir es la hoja del sistema. */
import { Foto } from "@tolatino/ui";
import { bajito, corto, enFrase, Ic, Riel, SinFoto } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { hora } from "@/lib/evt-comun";
import type { SemanaDatos, SemanaEvt } from "@/lib/evt-publico";
import { quedan, type Especial } from "@/lib/eventos-especiales";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { evtCompartir } from "../eventos/acciones";
import { useGuardar } from "../eventos/comun";

const pon = (s: string | undefined, v: Record<string, string>) => (s ?? "").replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
const tel = (t: string) => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(t); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : t; };
const LLENO: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };

export function SemanaLimpia({ d, h, es, avisar }: { d: SemanaDatos; h: Record<string, string>; es: boolean; avisar: (t: string) => void }) {
  const router = useRouter(), g = useGuardar(Object.fromEntries(d.items.map((x) => [x.id, x.saved])), avisar, es);
  const [ahora, setAhora] = useState(d.ahora), t0 = useRef(Date.now());
  useEffect(() => { const i = setInterval(() => setAhora(d.ahora + Math.floor((Date.now() - t0.current) / 60000)), 20000); return () => clearInterval(i); }, [d.ahora]);
  const [i, setI] = useState<number | null>(null), [llamar, setLlamar] = useState(false), cerrar = useRef<HTMLButtonElement>(null);
  const mover = (k: number) => { setLlamar(false); setI((x) => (x == null ? x : x + k < 0 ? 0 : x + k >= d.items.length ? null : x + k)); };
  useEffect(() => {
    if (i == null) return;
    const antes = document.activeElement as HTMLElement | null; cerrar.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setI(null); else if (e.key === "ArrowLeft") mover(-1); else if (e.key === "ArrowRight") mover(1); };
    addEventListener("keydown", k); const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = o; antes?.focus?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i == null]);
  const abrir = (k: number) => { setLlamar(false); setI(k); };
  /* Lo que le queda: «Quedan 1 h 20 min», «Hasta las 9 PM» (otro día) o «Terminó». */
  const queda = (e: Especial, x: SemanaEvt): { t: string; off: boolean } => {
    if (e.hasta == null) return { t: "", off: false };
    if (!x.hoy) return { t: enFrase(pon(h.semanaHasta, { h: hora(e.hasta) })), off: false };
    const q = quedan(e, ahora, x.h0, x.ayer) ?? 0; if (q <= 0) return { t: enFrase(h.semanaTermino), off: true };
    const H = Math.floor(q / 60), m = q % 60; return { t: enFrase(pon(h.semanaQuedan, { t: `${H ? `${H} H ` : ""}${m ? `${m} MIN` : ""}`.trim() })), off: false };
  };
  const primera = (x: SemanaEvt) => { const e = x.esp.find((y) => y.hasta != null), q = e ? queda(e, x) : null; return q?.t ? <em className="lc-queda">{q.t}</em> : null; };
  const esps = (x: SemanaEvt, cuantos = 9, solo = false) => x.esp.length ? <span className="lc-esps">{x.esp.slice(0, cuantos).map((e) => { const q = queda(e, x); return <i key={e.t.es + e.hasta} data-off={q.off ? "" : undefined}>{es ? e.t.es : e.t.en}{q.t && !(solo && e === x.esp.find((y) => y.hasta != null)) ? `. ${q.t}` : ""}</i>; })}</span> : null;
  const hoy = d.noche ? d.items[0] ?? null : null, base = hoy ? 1 : 0, x = i == null ? null : d.items[i] ?? null, on = !!(x && g.on[x.id]);
  const dia = (v: SemanaEvt) => (v.hoy ? enFrase(v.ayer ? v.dia : h.semanaNoche) : enFrase(v.dia));
  const compartir = async (v: SemanaEvt) => { void evtCompartir(v.id); if ((await compartirNativo({ titulo: v.title, texto: `${v.title}, ${enFrase(v.dia)}`, url: `${location.origin}${v.href}` })) === "copiado") avisar(h.semanaCopiado ?? ""); };
  return (<>
    <div className="lc-semn" data-sin={hoy ? undefined : ""}>
      {hoy ? <button type="button" className="lc-hoyn" data-evento={hoy.id} data-semana="noche" data-lisa={hoy.img ? undefined : ""} aria-haspopup="dialog" onClick={() => abrir(0)}>
        <SinFoto n="cal" s={56} />{hoy.img ? <Foto src={hoy.img} alt="" ancho={640} style={LLENO} /> : null}
        <span className="lc-hnt"><em className="lc-queda" data-cl="">{enFrase(h.semanaNoche)}</em>{primera(hoy)}</span>
        <span className="lc-hnb"><b>{hoy.title}</b><span>{hoy.venue}, {hora(hoy.h0)} {es ? "a" : "to"} {hora(hoy.h1)}</span>{esps(hoy, 3, true)}</span></button> : null}
      {d.items.length > base ? <div className="lc-resto"><Riel className="lc-afis" antes={h.semanaAnterior ?? ""} despues={h.semanaSiguiente ?? ""}>{d.items.slice(base).map((v, k) => (
        <button key={v.fecha} type="button" className="lc-afi" data-evento={v.id} aria-label={`${v.title}, ${v.venue}, ${dia(v)}, ${hora(v.h0)}`} aria-haspopup="dialog" onClick={() => abrir(base + k)}>
          <span className="lc-afo"><SinFoto n="cal" s={56} />{v.img ? <Foto src={v.img} alt="" ancho={240} style={LLENO} /> : null}<em>{dia(v)}</em>{g.on[v.id] ? <Ic n="cor" s={20} lleno /> : null}</span>
          <b>{corto(v.title, 38)}</b><span>{corto(v.venue, 21)}</span><span>{v.precio}</span>
        </button>))}</Riel></div> : null}
    </div>
    {x && i != null ? <div className="lc-visor" role="dialog" aria-modal="true" aria-label={x.title} data-visor-semana={x.id}><div className="lc-vic">
      <div className="lc-vib">{d.items.map((v, k) => <i key={v.fecha} data-si={k <= i ? "" : undefined} />)}</div>
      <button ref={cerrar} type="button" className="lc-red lc-vix" aria-label={h.semanaCerrar} onClick={() => setI(null)}><Ic n="x" /></button>
      <div className="lc-vifo" key={x.fecha}><SinFoto n="cal" s={96} />{x.img ? <Foto src={x.img} alt="" ancho={640} urgente /> : null}</div>
      <button type="button" className="lc-vz" data-iz="" aria-label={h.semanaAnterior} disabled={!i} onClick={() => mover(-1)} /><button type="button" className="lc-vz" data-de="" aria-label={h.semanaSiguiente} onClick={() => mover(1)} />
      <div className="lc-vip"><div className="lc-hnt"><em className="lc-queda" data-cl="">{dia(x)}</em>{x.rep ? <em className="lc-queda">{enFrase(x.rep)}</em> : null}</div>
        <h2>{x.title}</h2><p>{x.venue}, {hora(x.h0)} {es ? "a" : "to"} {hora(x.h1)}</p>
        <p className="lc-vig">{[x.addr, x.mi != null ? bajito(pon(h.semanaMi, { n: String(x.mi) })) : null].filter(Boolean).join(", ")}</p>
        {x.desc ? <p className="lc-vig">{x.desc}</p> : null}{esps(x)}
        {llamar && x.tel ? <p className="lc-llama"><b>{pon(h.semanaLlama, { n: x.venue })}</b> <a href={`tel:${x.tel}`} className="lc-lnk">{tel(x.tel)}</a></p> : null}
        <div className="lc-viac">
          <button type="button" className="lc-gde" onClick={() => router.push(x.href)}>{h.semanaVerEvento}</button>
          {x.tel ? <button type="button" className="lc-red" aria-label={h.semanaReservar} aria-expanded={llamar} onClick={() => setLlamar((v) => !v)}><Ic n="tel" /></button> : null}
          <button type="button" className="lc-red" aria-label={on ? h.semanaQuitar : h.semanaGuardar} aria-pressed={on} onClick={() => void g.toggle(x.id)}><Ic n="cor" lleno={on} /></button>
          <button type="button" className="lc-red" aria-label={h.semanaCompartir} onClick={() => void compartir(x)}><Ic n="comp" /></button></div>
      </div></div></div> : null}
  </>);
}
