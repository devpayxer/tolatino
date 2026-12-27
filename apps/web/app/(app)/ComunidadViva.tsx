"use client";
/* Inicio › «El barrio está hablando» (C-015: variante A de «Comunidad en Inicio»; el prototipo manda). La tarjeta muestra lo que el servidor ya filtró
   (lib/comunidad-inicio.ts): vecinos y respuestas de hoy y las 3 conversaciones con más votos, cada una con su respuesta más votada. Tocar una conversación
   NO navega: la abre aquí (hoja desde abajo en el teléfono, ventana en computadora).
   Sin cuenta: la pregunta, la respuesta más votada, «faltan N respuestas» y «Entrar y leer todo» (HojaEntrar; al volver, `?com=` la deja abierta).
   Con cuenta: todas las respuestas (acción comHilo de la Comunidad), «Me sirvió» (comVotarCm), responder (comComentar) y abrir el negocio recomendado. */
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import type { AutorBarrio, BarrioHablando, HiloBarrio } from "@/lib/comunidad-inicio";
import type { Cm } from "@/lib/comunidad-hilo";
import { hace, marcaAnfitrion } from "@/lib/comunidad-comun";
import { Avatar } from "./comunidad/Marco";
import { useAhora } from "@/lib/ahora";
import { comComentar, comHilo, comVotarCm } from "./comunidad/acciones";
import { HojaEntrar } from "./HojaEntrar";

type N = "Button" | "Icon";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Icon } = UI as unknown as Record<N, ComponentType<any>>;
const Cara = ({ ini, foto, t }: { ini: string; foto: string | null; t: number }) => <Avatar foto={foto} ini={ini} size={t} />;
const con = (s: string | undefined, v: Record<string, string | number>) => Object.entries(v).reduce((a, [k, x]) => a.split(`{${k}}`).join(String(x)), s ?? "");
const num = (n: number, es: boolean) => n.toLocaleString(es ? "es-US" : "en-US");

export function ComunidadViva({ d, h, es, conSesion, abrir = null, irCom = "" }: { d: BarrioHablando; h: Record<string, string>; es: boolean; conSesion: boolean; abrir?: string | null; irCom?: string }) {
  const router = useRouter(), ahora = useAhora();
  const [ver, setVer] = useState<string | null>(abrir && d.hilos.some((x) => x.id === abrir) ? abrir : null), [hoja, setHoja] = useState<string | null>(null);
  const rango = (n: number) => { const r = d.rangos[Math.min(10, Math.max(1, n)) - 1]!; return es ? r.es : r.en; };
  const rangoDe = (r: { es: string; en: string }) => (es ? r.es : r.en);
  const activos = d.activosSemana ? (d.activos === 1 ? h.barrioActivoSem1 : con(h.barrioActivosSem, { n: num(d.activos, es) })) : d.activos === 1 ? h.barrioActivo1 : con(h.barrioActivos, { n: num(d.activos, es) });
  const respHoy = d.respSemana ? (d.respHoy === 1 ? h.barrioRespSem1 : con(h.barrioRespSem, { n: num(d.respHoy, es) })) : d.respHoy === 1 ? h.barrioRespHoy1 : con(h.barrioRespHoy, { n: num(d.respHoy, es) });
  const unirse = () => setHoja("/");
  const preguntar = () => router.push("/comunidad/nuevo");
  const cerrar = () => { setVer(null); if (typeof window !== "undefined" && window.location.search.includes("com=")) window.history.replaceState(null, "", window.location.pathname); };
  const hilo = d.hilos.find((x) => x.id === ver) ?? null;
  const meta = (x: HiloBarrio) => [x.autor.nombre, (marcaAnfitrion(x.autor.anf, es) ?? rangoDe(x.autor.rango)), x.respuestas === 1 ? h.barrioResp1 : con(h.barrioResp, { n: x.respuestas }), hace(x.at, es, ahora)].join(" · ").toUpperCase();
  const bienvenida = con(d.monedas > 0 ? h.barrioBienvenida : h.barrioBienvenidaSin, { n: d.monedas, r: rangoDe(d.rangos[0]!).toUpperCase() });
  return (
    <section data-screen-label="APP-HOME · El barrio está hablando" className="px-5 lg:px-0">
      <h2 className="mb-4 flex items-center gap-2.5 font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink"><UI.IconoSeccion id="com" size={26} /><span>{h.barrioTitulo}</span></h2>
      <div className="overflow-hidden rounded-[22px] border border-line bg-white">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 pb-3 pt-4 lg:flex-nowrap lg:px-[18px] lg:py-4">
          {/* 16 dic · En el teléfono, 3 caras y «EN VIVO» arriba, y el conteo debajo a lo ancho (con 5 caras se partía en tres líneas en un iPhone SE);
              en el escritorio, en una fila: 3 caras y 5 desde 1400 px, y el conteo baja de línea antes que pisar «EN VIVO». */}
          {d.caras.length > 0 && <div className="flex flex-none">{d.caras.map((c, i) => <span key={`${c.ini}${i}`} className={`rounded-full border-2 border-white${i >= 3 ? " hidden min-[1400px]:inline-block" : ""}`} style={{ marginLeft: i ? -9 : 0 }}><Cara ini={c.ini} foto={c.foto} t={30} /></span>)}</div>}
          <div className="order-last min-w-0 basis-full lg:order-none lg:flex lg:flex-1 lg:basis-auto lg:flex-wrap lg:items-baseline lg:gap-x-3">
            <div data-activos={d.activos} className="font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink lg:text-[17px]">{activos}</div>
            <div data-resp-hoy={d.respHoy} className="mt-[3px] font-mono lg:whitespace-nowrap text-[9.5px] font-bold tracking-[0.1em] text-ink/60 lg:mt-0 lg:text-[10px]">{respHoy}</div>
          </div>
          <span className="ml-auto flex flex-none items-center gap-1.5 rounded-full bg-open/10 lg:ml-0 px-2 py-[5px] font-mono text-[9px] font-extrabold tracking-[0.1em] text-open-text"><span className="h-1.5 w-1.5 rounded-full bg-open" />{h.barrioVivo}</span>
          <div className="hidden flex-none lg:flex">{conSesion ? <Button variant="soft" size="md" icon="plus" onClick={preguntar}>{h.barrioPreguntar}</Button> : <Button size="md" onClick={unirse}>{h.barrioUnete}</Button>}</div>
        </div>
        {d.hilos.length === 0 && <div data-barrio-vacio className="border-t border-line px-4 py-4 text-pretty text-[13.5px] leading-[1.5] text-text-2">{h.barrioVacio}</div>}
        <div className={`lg:grid ${d.hilos.length >= 3 ? "lg:grid-cols-3" : d.hilos.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-1"}`}>
          {d.hilos.map((x) => (
            <button key={x.id} type="button" data-hilo={x.id} onClick={() => setVer(x.id)} aria-haspopup="dialog"
              className="flex w-full min-w-0 flex-col gap-2.5 border-t border-line bg-white px-4 py-[13px] text-left lg:border-r lg:px-[18px] lg:py-4 lg:last:border-r-0">
              <span className="flex items-start gap-3">
                <Cara ini={x.autor.ini} foto={x.autor.foto} t={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-pretty text-[14px] font-bold leading-[1.35] text-ink lg:font-display lg:text-[15px] lg:font-extrabold lg:leading-[1.3] lg:tracking-[-0.02em]">{x.texto}</span>
                  <span className="mt-[5px] block truncate font-mono text-[9.5px] font-bold tracking-[0.08em] text-ink/60">{meta(x)}</span>
                </span>
                <span className="mt-1 flex-none text-ink/60 lg:hidden"><Icon name="chevronRight" size={16} /></span>
              </span>
              <span className="mt-auto flex flex-col gap-1 rounded-[12px] bg-paper px-3 py-2.5">
                <span className="font-mono text-[9px] font-bold tracking-[0.1em] text-action">{x.top ? con(x.top.votos === 1 ? h.barrioMasVotada1 : h.barrioMasVotada, { n: x.top.votos }) : h.barrioSinResp}</span>
                {x.top && <span className="line-clamp-2 text-pretty text-[12.5px] leading-[1.45] text-ink/75">{x.top.texto}</span>}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 border-t border-line px-4 pb-4 pt-3.5 lg:hidden">
          {conSesion
            ? <div className="flex"><Button block variant="soft" size="md" icon="plus" onClick={preguntar}>{h.barrioPreguntar}</Button></div>
            : (<><div className="flex"><Button block onClick={unirse}>{h.barrioUnete}</Button></div><div className="text-center font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink/60">{bienvenida}</div></>)}
        </div>
        {!conSesion && <div className="hidden border-t border-line px-[18px] py-3 text-center font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink/60 lg:block">{bienvenida}</div>}
      </div>
      {hilo && <Conversacion x={hilo} d={d} h={h} es={es} conSesion={conSesion} rango={rango} irCom={irCom} onClose={cerrar} onEntrar={() => setHoja(`/?com=${hilo.id}`)} />}
      {hoja && <HojaEntrar es={es} destino={hoja} titulo={h.barrioUnete} sub={h.barrioHojaSub} onClose={() => setHoja(null)} />}
    </section>
  );
}

/* La conversación abierta en el sitio. Todo lo que escribe o vota pasa por las acciones de la Comunidad (el servidor decide: sesión, bienvenida, límites). */
function Conversacion({ x, d, h, es, conSesion, rango, irCom, onClose, onEntrar }: { irCom: string; x: HiloBarrio; d: BarrioHablando; h: Record<string, string>; es: boolean; conSesion: boolean; rango: (n: number) => string; onClose: () => void; onEntrar: () => void }) {
  const router = useRouter(), ahora = useAhora();
  const [cms, setCms] = useState<Cm[] | null>(null), [error, setError] = useState<string | null>(null), [borrador, setBorrador] = useState(""), [ocupado, setOcupado] = useState(false);
  const msg = (m?: { es: string; en: string }) => (m ? (es ? m.es : m.en) : h.barrioFalla ?? "");
  const cargar = useCallback(async () => {
    const r = await comHilo(x.id, "top", null).catch(() => null);
    if (r && r.ok) { setCms([...(r.h.destacada ? [r.h.destacada] : []), ...r.h.raices].filter((c) => c.estado === "visible")); setError(null); } else setError(msg(r && "msg" in r ? r.msg : undefined));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x.id]);
  useEffect(() => { if (conSesion) void cargar(); }, [conSesion, cargar]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const votar = async (c: Cm) => {
    setError(null);
    const r = await comVotarCm(c.id, 1).catch(() => null);
    if (r && r.ok) setCms((L) => (L ?? []).map((y) => (y.id === c.id ? { ...y, up: r.up, miVoto: r.miVoto } : y))); else setError(msg(r && "msg" in r ? r.msg : undefined));
  };
  const responder = async () => {
    const b = borrador.trim(); if (!b || ocupado) return; setOcupado(true); setError(null);
    const r = await comComentar(x.id, { body: b }).catch(() => null);
    setOcupado(false);
    if (r && r.ok) { setBorrador(""); await cargar(); } else setError(msg(r && "msg" in r ? r.msg : undefined));
  };
  const marca = (a: AutorBarrio) => marcaAnfitrion(a.anf, es) ?? (es ? a.rango.es : a.rango.en);
  const faltan = Math.max(0, x.respuestas - 1);
  const Resp = ({ nombre, ini, foto, r, texto, pie }: { nombre: string; ini: string; foto: string | null; r: string; texto: string; pie?: React.ReactNode }) => (
    <div className="flex flex-col gap-2 rounded-[17px] border border-line bg-white p-3.5">
      <div className="flex items-center gap-2.5"><Cara ini={ini} foto={foto} t={28} /><span className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink">{nombre}</span><span className="rounded-[5px] bg-ink/5 px-1.5 py-[3px] font-mono text-[8.5px] font-extrabold tracking-[0.1em] text-ink/60">{r.toUpperCase()}</span></div>
      <div className="whitespace-pre-line text-pretty text-[13.5px] leading-[1.55] text-ink">{texto}</div>{pie}
    </div>);
  return (
    <div data-pieza="conversacion-inicio" className="fixed inset-0 z-[80] flex flex-col justify-end lg:items-center lg:justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-ink/45" />
      <div role="dialog" aria-modal="true" aria-label={x.texto} data-escape="propio" className="relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[26px] bg-paper lg:h-[640px] lg:max-h-[86vh] lg:w-[600px] lg:rounded-[26px]">
        <div className="flex flex-none flex-col gap-3 rounded-t-[26px] border-b border-line bg-white px-5 pb-3 pt-2.5 lg:pt-5">
          <span className="h-1 w-[38px] self-center rounded-full bg-ink/20 lg:hidden" />
          <div className="flex items-center gap-2.5">
            <Cara ini={x.autor.ini} foto={x.autor.foto} t={34} />
            <div className="min-w-0 flex-1"><div className="truncate font-display text-[14px] font-bold text-ink">{x.autor.nombre}</div><div className="mt-[3px] font-mono text-[9.5px] font-bold tracking-[0.08em] text-ink/60">{marca(x.autor).toUpperCase()} · {hace(x.at, es, ahora).toUpperCase()}</div></div>
            <button type="button" aria-label={h.barrioCerrar} onClick={onClose} className="grid size-8 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="close" size={15} /></button>
          </div>
          <div className="text-pretty font-display text-[19px] font-extrabold leading-[1.25] tracking-[-0.03em] text-ink">{x.texto}</div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-3.5">
          <div className="font-mono text-[10px] font-bold tracking-[0.12em] text-ink/60">{((x.respuestas === 1 ? h.barrioResp1 : con(h.barrioResp, { n: x.respuestas })) ?? "").toUpperCase()}{conSesion ? ` · ${h.barrioOrdenVotos}` : ""}</div>
          {!conSesion && x.top && <Resp nombre={x.top.nombre} ini={x.top.ini} foto={x.top.foto} r={marca(x.top)} texto={x.top.texto} />}
          {!conSesion && !x.top && <div className="text-[13px] text-ink/60">{h.barrioSinResp}</div>}
          {!conSesion && (
            <div className="flex flex-col gap-3 rounded-[17px] bg-ink p-4 text-white">
              <div className="flex items-center gap-2.5"><Icon name="lock" size={18} color="var(--tl-signal)" /><span className="font-display text-[15px] font-extrabold leading-[1.3] tracking-[-0.02em]">{faltan > 0 ? (faltan === 1 ? h.barrioFalta1 : con(h.barrioFaltan, { n: faltan })) : h.barrioSoloCuenta}</span></div>
              <div className="text-pretty text-[13px] leading-[1.5] text-white/70">{h.barrioSoloCuenta}</div>
              <button type="button" onClick={onEntrar} className="h-12 rounded-[15px] bg-white text-[14.5px] font-bold text-ink">{h.barrioEntrarLeer}</button>
            </div>)}
          {conSesion && cms === null && !error && <div className="text-[13px] text-ink/60">{h.barrioCargando}</div>}
          {conSesion && error && (<div role="alert" ref={verAviso} className="flex flex-col gap-2 rounded-[14px] bg-white p-3.5 text-[13px] text-ink"><span>{error}</span><div className="flex"><Button variant="soft" size="md" onClick={() => router.push(`/comunidad/p/${x.id}`)}>{irCom}</Button></div></div>)}
          {conSesion && cms?.map((c) => (
            <Resp key={c.id} nombre={c.autor.nombre} ini={c.autor.ini} foto={c.autor.foto} r={marcaAnfitrion(c.autor.anfitrion, es) ?? rango(c.autor.rango)} texto={c.body} pie={<>
              {c.negocio && <button type="button" onClick={() => router.push(`/n/${c.negocio!.id}`)} className="flex items-center gap-2 rounded-[12px] bg-paper px-2.5 py-2 text-left"><span className="grid size-[26px] flex-none place-items-center rounded-[8px] bg-ink text-white"><Icon name="store" size={14} color="var(--tl-white)" /></span><span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-ink">{c.negocio.nombre}</span><span className="text-[12px] font-bold text-action">{h.barrioVerNegocio}</span></button>}
              {!c.mia && <div className="flex"><button type="button" aria-pressed={c.miVoto === 1} onClick={() => votar(c)} className={`flex h-8 items-center gap-1.5 rounded-full border-[1.5px] px-3 text-[12px] font-bold ${c.miVoto === 1 ? "border-action bg-action-tint text-action" : "border-line-strong bg-white text-ink"}`}><Icon name="like" size={14} />{h.barrioMeSirvio} · {c.up}</button></div>}
            </>} />))}
        </div>
        {conSesion && (!error || cms) && (
          <div className="flex flex-none items-center gap-2 border-t border-line bg-white px-4 pb-4 pt-2.5">
            <input value={borrador} onChange={(e) => setBorrador(e.target.value)} maxLength={600} placeholder={h.barrioEscribe} aria-label={h.barrioEscribe} onKeyDown={(e) => { if (e.key === "Enter") void responder(); }}
              className="h-11 min-w-0 flex-1 rounded-[13px] border border-line-strong bg-white px-3.5 text-[14px] font-semibold text-ink outline-none" />
            <button type="button" disabled={!borrador.trim() || ocupado} onClick={responder} className="h-11 rounded-[13px] bg-action px-4 text-[13.5px] font-bold text-white disabled:opacity-40">{h.barrioResponder}</button>
          </div>)}
      </div>
    </div>
  );
}
