"use client";
/* C-016 · Inicio › Esta semana con flyers, variante C «Esta noche primero» (prototipo «To'Latino Esta semana (variantes)»). Arriba lo de hoy en grande
   (flyer + «ESTA NOCHE» + lugar, distancia y especiales con su cuenta regresiva; en computadora el flyer a la izquierda y los especiales a la derecha);
   debajo el resto de la semana en flyers 4:5 con su día, nombre, lugar y el especial más fuerte. Tocar un flyer lo abre COMPLETO, sin recortes, como una
   historia (tocar a los lados = anterior / siguiente) con el negocio, la dirección, cuándo, si se repite, los detalles, los especiales y Reservar, Guardar
   y Compartir. Los datos y la hora de la ciudad vienen del servidor (lib/evt-publico eventosSemana); el reloj del cliente solo cuenta minutos desde ahí.
   Guardar = el corazón de Eventos (evtGuardar → favorites; el barrido del día antes avisa), Compartir = la hoja del sistema (lib/nativo/compartir). */
import { Foto } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SemanaDatos, SemanaEvt } from "@/lib/evt-publico";
import { hora } from "@/lib/evt-comun";
import { quedan, type Especial } from "@/lib/eventos-especiales";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { evtCompartir } from "./eventos/acciones";
import { Icon, MONO, useGuardar, useToast } from "./eventos/comun";

type H = Record<"semanaNoche" | "semanaResto" | "semanaEsp" | "semanaQuedan" | "semanaHasta" | "semanaTermino" | "semanaMi" | "semanaReservar" | "semanaGuardar" | "semanaQuitar" | "semanaCompartir" | "semanaCerrar" | "semanaAnterior" | "semanaSiguiente" | "semanaLlama" | "semanaVerEvento" | "semanaCopiado", string>;
const MONO_S = (px: number, ls = ".08em", w = 700) => ({ font: `${w} ${px}px ${MONO}`, letterSpacing: ls });
const ini = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("");
const tel = (t: string) => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(t); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : t; };
const sub = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/* Lo que le queda a un especial: hoy cuenta («QUEDAN 1 H 20 MIN»); otro día dice hasta qué hora; sin hora, nada. `off` = ya se acabó. */
function estado(e: Especial, ev: SemanaEvt, ahora: number, h: H): { t: string; live: boolean; off: boolean } {
  if (e.hasta == null) return { t: "", live: false, off: false };
  if (!ev.hoy) return { t: sub(h.semanaHasta, { h: hora(e.hasta) }), live: false, off: false };
  const q = quedan(e, ahora, ev.h0, ev.ayer) ?? 0;
  if (q <= 0) return { t: h.semanaTermino, live: false, off: true };
  const hh = Math.floor(q / 60), mm = q % 60, t = `${hh ? `${hh} H ` : ""}${mm ? `${mm} MIN` : ""}`.trim();
  return { t: sub(h.semanaQuedan, { t }), live: true, off: false };
}

export function EstaSemana({ d, h: h0, es }: { d: SemanaDatos; h: Record<string, string>; es: boolean }) {
  const h = h0 as H;
  const router = useRouter(), { toast, el } = useToast();
  const g = useGuardar(Object.fromEntries(d.items.map((x) => [x.id, x.saved])), toast, es);
  // Reloj: parte de la hora de la ciudad que dio el servidor y suma los minutos que pasaron aquí; nunca la hora del teléfono.
  const [ahora, setAhora] = useState(d.ahora), t0 = useRef(Date.now());
  useEffect(() => { const i = setInterval(() => setAhora(d.ahora + Math.floor((Date.now() - t0.current) / 60000)), 60000); return () => clearInterval(i); }, [d.ahora]);
  const [abierto, setAbierto] = useState<number | null>(null), [llamar, setLlamar] = useState(false);
  const cerrarBtn = useRef<HTMLButtonElement>(null);
  const abrir = (i: number) => { setLlamar(false); setAbierto(i); };
  const mover = (dx: number) => setAbierto((i) => { if (i == null) return i; const n = i + dx; return n < 0 ? 0 : n >= d.items.length ? null : n; });
  useEffect(() => {
    if (abierto == null) return;
    cerrarBtn.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(null); else if (e.key === "ArrowLeft") { setLlamar(false); mover(-1); } else if (e.key === "ArrowRight") { setLlamar(false); mover(1); } };
    window.addEventListener("keydown", k); const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = o; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto == null]);

  const hero = d.noche ? d.items[0] ?? null : null, base = d.noche ? 1 : 0, resto = d.items.slice(base);
  const lugar = (x: SemanaEvt) => `${x.venue}${x.mi != null ? ` · ${sub(h.semanaMi, { n: String(x.mi) })}` : ""}`.toUpperCase();

  const chip = (e: Especial, x: SemanaEvt, oscuro: boolean) => {
    const s = estado(e, x, ahora, h);
    return (
      <span key={e.t.es + e.hasta} className="flex items-center gap-2.5 rounded-[12px] px-3 py-2" style={{ background: oscuro ? "var(--tl-white-tint)" : "var(--tl-fill-soft)", opacity: s.off ? 0.55 : 1 }}>
        <span className="min-w-0 flex-1 text-[12.5px] font-bold lg:text-[13px]" style={{ textDecoration: s.off ? "line-through" : "none" }}>{es ? e.t.es : e.t.en}</span>
        {s.t && <span className="flex-none" style={{ ...MONO_S(9.5, ".06em", 800), color: s.live ? (oscuro ? "var(--tl-signal)" : "var(--tl-open-text)") : oscuro ? "var(--tl-dark-text-3)" : "var(--tl-text-3)" }}>{s.t}</span>}
      </span>);
  };

  const heroEl = hero && (
    <div data-evento={hero.id} data-semana="noche" className="mx-5 lg:mx-0">
      <div role="button" tabIndex={0} aria-label={`${h.semanaNoche}: ${hero.title}`} onClick={() => abrir(0)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(0); } }}
        className="relative cursor-pointer overflow-hidden rounded-[22px] bg-dark-2 text-left text-white lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="relative h-[440px] lg:h-auto lg:min-h-[330px]">
          {hero.img && <Foto src={hero.img} alt="" ancho={520} urgente className="absolute inset-0 block h-full w-full object-cover object-top" />}
          <div className="absolute inset-0 lg:hidden" style={{ background: "linear-gradient(180deg,rgba(11,14,18,0) 40%,rgba(11,14,18,.92) 78%)" }} />
          <span className="absolute left-3 top-3 rounded-full px-[9px] py-[5px] lg:hidden" style={{ ...MONO_S(9.5, ".1em", 800), background: "var(--tl-mod-events)", color: "var(--tl-ink)" /* AA: blanco sobre este rosa se queda en 3,55 */ }}>{h.semanaNoche}</span>
          <div className="absolute inset-x-3.5 bottom-3.5 flex flex-col gap-[7px] lg:hidden">
            <span className="font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em]">{hero.title}</span>
            <span style={{ ...MONO_S(9.5), color: "var(--tl-dark-text-2)" }}>{lugar(hero)}</span>
            {hero.esp.slice(0, 3).map((e) => chip(e, hero, true))}
          </div>
        </div>
        <div className="hidden min-w-0 flex-col gap-2.5 p-5 lg:flex">
          <span style={{ ...MONO_S(10, ".12em", 800), color: "var(--tl-mod-events)" }}>{h.semanaNoche}</span>
          <span className="font-display text-[24px] font-extrabold leading-[1.15] tracking-[-0.03em]">{hero.title}</span>
          <span style={{ ...MONO_S(10), color: "var(--tl-dark-text-3)" }}>{lugar(hero)}</span>
          {hero.esp.length > 0 && <div className="mt-auto flex flex-col gap-[7px]"><span style={{ ...MONO_S(9.5, ".14em"), color: "var(--tl-dark-text-3)" }}>{h.semanaEsp}</span>{hero.esp.map((e) => chip(e, hero, true))}</div>}
        </div>
      </div>
    </div>);

  const carta = (x: SemanaEvt, i: number, desk: boolean) => {
    const e1 = x.esp[0], s = e1 ? estado(e1, x, ahora, h) : null, k = base + i;
    const hoy = x.hoy;
    return (
      <button key={x.fecha} type="button" data-evento={x.id} onClick={() => abrir(k)} className="flex min-w-0 flex-none cursor-pointer flex-col gap-2 bg-transparent p-0 text-left text-ink" style={desk ? undefined : { width: 140 }}>
        <span className="relative block w-full overflow-hidden rounded-[18px] bg-dark-2" style={{ aspectRatio: "4 / 5", boxShadow: "0 14px 28px -18px rgba(11,14,18,.55)" }}>
          {x.img && <Foto src={x.img} alt="" ancho={desk ? 320 : 140} className="absolute inset-0 block h-full w-full object-cover object-top" />}
          <span className="absolute left-[9px] top-[9px] rounded-full px-2 py-1" style={{ ...MONO_S(9, ".08em", 800), background: hoy ? "var(--tl-mod-events)" : "var(--tl-white)", color: "var(--tl-ink)" }}>{x.rep ?? x.dia}</span>
          <span className="absolute right-[9px] top-[9px] grid size-7 place-items-center rounded-full" style={{ background: "rgba(11,14,18,.55)", color: g.on[x.id] ? "var(--tl-mod-events)" : "var(--tl-white)" }}><Icon name="heart" size={14} fill={g.on[x.id] ? "var(--tl-mod-events)" : "none"} /></span>
        </span>
        <span className="flex w-full min-w-0 flex-col gap-[5px] px-0.5">
          <span className="truncate font-display text-[13.5px] font-extrabold leading-[1.25] tracking-[-0.02em]">{x.title}</span>
          <span className="truncate" style={{ ...MONO_S(9.5, ".06em"), color: "var(--tl-text-3)" }}>{`${x.venue} · ${hora(x.h0)}`.toUpperCase()}</span>
          {e1 && s && <span className="inline-flex max-w-full items-center gap-[5px] self-start overflow-hidden whitespace-nowrap rounded-full px-2 py-1" style={{ ...MONO_S(9, ".06em", 800), background: "var(--tl-fill)", color: "var(--tl-mod-events)" }}>
            <span className="truncate" style={{ color: "var(--tl-ink)" }}>{(es ? e1.t.es : e1.t.en).toUpperCase()}</span>{s.live && <span style={{ color: "var(--tl-open-text)" }}>· {s.t}</span>}</span>}
        </span>
      </button>);
  };

  // ── El visor (como una historia) ──
  const x = abierto != null ? d.items[abierto] ?? null : null;
  const compartir = async (v: SemanaEvt) => {
    void evtCompartir(v.id);
    if ((await compartirNativo({ titulo: v.title, texto: `${v.title} · ${v.dia}`, url: `${location.origin}${v.href}` })) === "copiado") toast(h.semanaCopiado);
  };
  const visor = x && abierto != null && (
    <div role="dialog" aria-modal="true" aria-label={x.title} data-visor-semana={x.id} className="fixed inset-0 z-[70] flex flex-col bg-ink lg:flex-row">
      <div className="relative min-h-0 flex-1">
        {x.img && <Foto src={x.img} alt={x.title} ancho={900} urgente className="absolute inset-x-0 bottom-0 top-[46px] block h-[calc(100%-46px)] w-full object-contain lg:top-0 lg:h-full" />}
        <div className="absolute inset-x-3 top-2.5 z-[2] flex gap-1">{d.items.map((v, n) => <span key={v.fecha} className="h-[3px] flex-1 rounded-full" style={{ background: n <= abierto ? "var(--tl-white)" : "rgba(255,255,255,.3)" }} />)}</div>
        <button ref={cerrarBtn} type="button" aria-label={h.semanaCerrar} onClick={() => setAbierto(null)} className="absolute right-3 top-[22px] z-[3] grid size-[34px] place-items-center rounded-[11px] text-white" style={{ background: "rgba(11,14,18,.6)" }}><Icon name="close" size={14} /></button>
        <button type="button" aria-label={h.semanaAnterior} onClick={() => { setLlamar(false); mover(-1); }} className="absolute inset-y-0 left-0 z-[1] w-[35%] cursor-pointer bg-transparent" />
        <button type="button" aria-label={h.semanaSiguiente} onClick={() => { setLlamar(false); mover(1); }} className="absolute inset-y-0 right-0 z-[1] w-[65%] cursor-pointer bg-transparent" />
      </div>
      <div className="hs relative z-[4] -mt-[26px] flex max-h-[50%] flex-none flex-col gap-[11px] overflow-y-auto rounded-t-[26px] bg-white px-5 pb-[22px] pt-4 lg:mt-0 lg:max-h-none lg:w-[420px] lg:rounded-none lg:px-7 lg:py-8">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 flex-none place-items-center rounded-full bg-ink font-display text-[12px] font-extrabold text-white">{ini(x.venue)}</span>
          <div className="min-w-0 flex-1"><div className="truncate text-[13.5px] font-bold">{x.venue}</div>
            <div className="mt-0.5 truncate" style={{ ...MONO_S(9.5, ".06em"), color: "var(--tl-text-3)" }}>{[x.addr?.toUpperCase(), x.mi != null ? sub(h.semanaMi, { n: String(x.mi) }) : null].filter(Boolean).join(" · ")}</div></div>
        </div>
        <div className="text-pretty font-display text-[21px] font-extrabold leading-[1.2] tracking-[-0.03em]">{x.title}</div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-ink px-[9px] py-[5px] text-white" style={MONO_S(9.5, ".08em", 800)}>{`${x.dia} · ${hora(x.h0)} – ${hora(x.h1)}`}</span>
          {x.rep && <span className="rounded-full px-[9px] py-[5px]" style={{ ...MONO_S(9.5, ".08em", 800), background: "var(--tl-fill)", color: "var(--tl-text-2)" }}>{x.rep}</span>}
        </div>
        {x.desc && <div className="text-pretty text-[13px] leading-[1.5]" style={{ color: "var(--tl-text-2)" }}>{x.desc}</div>}
        {x.esp.length > 0 && <div className="flex flex-col gap-1.5">{x.esp.map((e) => chip(e, x, false))}</div>}
        <div className="mt-0.5 flex gap-2">
          <button type="button" onClick={() => (x.tel ? setLlamar((v) => !v) : router.push(x.href))} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[15px] bg-ink text-[14px] font-bold text-white"><Icon name="phone" size={16} />{x.tel ? h.semanaReservar : h.semanaVerEvento}</button>
          <button type="button" aria-label={g.on[x.id] ? h.semanaQuitar : h.semanaGuardar} aria-pressed={!!g.on[x.id]} onClick={(ev) => g.toggle(x.id, ev as never)} className="grid size-12 place-items-center rounded-[15px]"
            style={{ border: "1.5px solid var(--tl-line-strong)", background: g.on[x.id] ? "var(--tl-mod-events)" : "var(--tl-white)", color: g.on[x.id] ? "var(--tl-white)" : "var(--tl-ink)" }}><Icon name="heart" size={18} fill={g.on[x.id] ? "var(--tl-white)" : "none"} /></button>
          <button type="button" aria-label={h.semanaCompartir} onClick={() => compartir(x)} className="grid size-12 place-items-center rounded-[15px] bg-white text-ink" style={{ border: "1.5px solid var(--tl-line-strong)" }}><Icon name="share" size={18} /></button>
        </div>
        {llamar && x.tel && <div className="flex flex-col gap-2 rounded-[14px] p-3" style={{ background: "var(--tl-action-tint)" }}>
          <div className="text-[13px] font-bold">{sub(h.semanaLlama, { n: x.venue })}</div>
          <a href={`tel:${x.tel}`} className="w-fit font-display text-[18px] font-extrabold" style={{ color: "var(--tl-action)" }}>{tel(x.tel)}</a>
          <button type="button" onClick={() => router.push(x.href)} className="w-fit text-left text-[12px] font-bold" style={{ color: "var(--tl-action)" }}>{h.semanaVerEvento}</button>
        </div>}
      </div>
      {el}
    </div>);

  return (
    <div className="flex flex-col gap-[18px]">
      {heroEl}
      {resto.length > 0 && <>
        {hero && <div className="px-5 lg:px-0" style={{ ...MONO_S(10, ".14em"), color: "var(--tl-text-3)" }}>{h.semanaResto}</div>}
        <div className="hs flex gap-3 overflow-x-auto px-5 lg:hidden">{resto.map((v, i) => carta(v, i, false))}</div>
        <div className="hidden gap-x-4 gap-y-8 lg:grid lg:grid-cols-3">{resto.map((v, i) => carta(v, i, true))}</div>
      </>}
      {visor}
      {!x && el}
    </div>);
}
