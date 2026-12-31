"use client";
/* 30 dic (MF) · «El barrio está hablando» en el Inicio nuevo. Mismos datos y acciones que ComunidadViva.tsx: tocar una conversación la abre aquí; sin cuenta se lee la más votada y se
   entra (al volver, ?com= la deja abierta); con cuenta se lee todo, se vota y se responde. El servidor decide cada paso. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAhora } from "@/lib/ahora";
import { hace, marcaAnfitrion } from "@/lib/comunidad-comun";
import type { Cm } from "@/lib/comunidad-hilo";
import type { AutorBarrio, BarrioHablando, HiloBarrio } from "@/lib/comunidad-inicio";
import { bajito, enFrase, mayu } from "@tolatino/ui/limpio-frase";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { comComentar, comHilo, comVotarCm } from "../comunidad/acciones";
import { Avatar } from "../comunidad/Marco";
import { HojaEntrar } from "../HojaEntrar";

const con = (s: string | undefined, v: Record<string, string | number>) => Object.entries(v).reduce((a, [k, x]) => a.split(`{${k}}`).join(String(x)), s ?? "");

export function BarrioLimpio({ d, h, es, conSesion, abrir, irCom, ver: verL }: { d: BarrioHablando; h: Record<string, string>; es: boolean; conSesion: boolean; abrir: string | null; irCom: string; ver: string }) {
  const router = useRouter(), ahora = useAhora(), num = (n: number) => n.toLocaleString(es ? "es-US" : "en-US");
  const [ver, setVer] = useState<string | null>(abrir && d.hilos.some((x) => x.id === abrir) ? abrir : null), [hoja, setHoja] = useState<string | null>(null);
  const activos = d.activosSemana ? (d.activos === 1 ? h.barrioActivoSem1 : con(h.barrioActivosSem, { n: num(d.activos) })) : d.activos === 1 ? h.barrioActivo1 : con(h.barrioActivos, { n: num(d.activos) });
  const resp = d.respSemana ? (d.respHoy === 1 ? h.barrioRespSem1 : con(h.barrioRespSem, { n: num(d.respHoy) })) : d.respHoy === 1 ? h.barrioRespHoy1 : con(h.barrioRespHoy, { n: num(d.respHoy) });
  const r0 = d.rangos[0]!, bienvenida = con(d.monedas > 0 ? h.barrioBienvenida : h.barrioBienvenidaSin, { n: d.monedas, r: "{r}" });
  const haceRato = (at: string) => { const t = hace(at, es, ahora); return /^\d/.test(t) ? (es ? `hace ${t}` : `${t} ago`) : bajito(t); };
  const cerrar = () => { setVer(null); if (window.location.search.includes("com=")) window.history.replaceState(null, "", window.location.pathname); };
  const hilo = d.hilos.find((x) => x.id === ver) ?? null;
  return (
    <section className="lc-sec" data-screen-label="APP-HOME · El barrio está hablando">
      <div className="lc-st"><h2>{h.barrioTitulo}</h2><button type="button" className="lc-lnk" aria-label={`${verL}: ${h.barrioTitulo}`} onClick={() => router.push("/comunidad")}>{verL}</button></div>
      <div className="lc-envi">{d.caras.length ? <span className="lc-caras">{d.caras.slice(0, 4).map((c, i) => <Avatar key={i} foto={c.foto} ini={c.ini} size={36} />)}</span> : null}
        <p><b data-activos={d.activos}>{activos}</b><small data-resp-hoy={d.respHoy}><i className="lc-pto" />{enFrase(h.barrioVivo)}, {bajito(resp ?? "")}</small></p></div>
      {d.hilos.length ? <div className="lc-convs">{d.hilos.map((x) => (
        <button key={x.id} type="button" className="lc-conv" data-hilo={x.id} aria-haspopup="dialog" onClick={() => setVer(x.id)}>
          <span className="lc-cvq"><Avatar foto={x.autor.foto} ini={x.autor.ini} size={40} /><span><small>{x.autor.nombre}, {haceRato(x.at)}</small><b>{x.texto}</b></span></span>
          <span className="lc-cvr">{x.top ? <><small>{enFrase(con(x.top.votos === 1 ? h.barrioMasVotada1 : h.barrioMasVotada, { n: x.top.votos }))}</small><span><Avatar foto={x.top.foto} ini={x.top.ini} size={26} /><em><b>{x.top.nombre.split(" ")[0]}:</b> {x.top.texto}</em></span></> : <small>{h.barrioSinResp}</small>}</span>
        </button>))}</div> : <p className="lc-gris" data-barrio-vacio="">{h.barrioVacio}</p>}
      <div className="lc-unete">{conSesion ? <button type="button" className="lc-b1" onClick={() => router.push("/comunidad/nuevo")}>{h.barrioPreguntar}</button>
        : <><p><b>{h.barrioUnete}</b><small>{d.monedas > 0 ? dosIdiomas(es, `Te damos ${d.monedas} monedas de bienvenida.`, `You get ${d.monedas} welcome coins.`) : enFrase(bienvenida).split(", ")[0]!.replace("{r}", es ? r0.es : r0.en)}</small></p><button type="button" className="lc-b1" onClick={() => setHoja("/")}>{dosIdiomas(es, "Unirme", "Join")}</button></>}</div>
      {hilo && !hoja ? <Conversacion x={hilo} d={d} h={h} es={es} conSesion={conSesion} irCom={irCom} onCerrar={cerrar} onEntrar={() => setHoja(`/?com=${hilo.id}`)} /> : null}
      {hoja ? <HojaEntrar es={es} destino={hoja} titulo={h.barrioUnete} sub={h.barrioHojaSub} onClose={() => setHoja(null)} /> : null}
    </section>);
}

function Resp({ a, texto, pie }: { a: { nombre: string; ini: string; foto: string | null; r: string }; texto: string; pie?: ReactNode }) {
  return <div className="lc-cvx"><Avatar foto={a.foto} ini={a.ini} size={38} /><div><header><b>{a.nombre}</b><small>{a.r}</small></header><p>{texto}</p>{pie}</div></div>;
}
function Conversacion({ x, d, h, es, conSesion, irCom, onCerrar, onEntrar }: { x: HiloBarrio; d: BarrioHablando; h: Record<string, string>; es: boolean; conSesion: boolean; irCom: string; onCerrar: () => void; onEntrar: () => void }) {
  const router = useRouter(), ahora = useAhora();
  const [cms, setCms] = useState<Cm[] | null>(null), [error, setError] = useState<string | null>(null), [borrador, setBorrador] = useState(""), [ocupado, setOcupado] = useState(false);
  const msg = (m?: { es: string; en: string }) => (m ? (es ? m.es : m.en) : h.barrioFalla ?? "");
  const cargar = useCallback(async () => {
    const r = await comHilo(x.id, "top", null).catch(() => null);
    if (r && r.ok) { setCms([...(r.h.destacada ? [r.h.destacada] : []), ...r.h.raices].filter((c) => c.estado === "visible")); setError(null); } else setError(msg(r && "msg" in r ? r.msg : undefined));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x.id]);
  useEffect(() => { if (conSesion) void cargar(); }, [conSesion, cargar]);
  const votar = async (c: Cm) => { setError(null); const r = await comVotarCm(c.id, 1).catch(() => null); if (r && r.ok) setCms((L) => (L ?? []).map((y) => (y.id === c.id ? { ...y, up: r.up, miVoto: r.miVoto } : y))); else setError(msg(r && "msg" in r ? r.msg : undefined)); };
  const responder = async () => { const b = borrador.trim(); if (!b || ocupado) return; setOcupado(true); setError(null); const r = await comComentar(x.id, { body: b }).catch(() => null); setOcupado(false); if (r && r.ok) { setBorrador(""); await cargar(); } else setError(msg(r && "msg" in r ? r.msg : undefined)); };
  const rango = (n: number) => { const r = d.rangos[Math.min(10, Math.max(1, n)) - 1]!; return es ? r.es : r.en; }, marca = (a: AutorBarrio) => marcaAnfitrion(a.anf, es) ?? (es ? a.rango.es : a.rango.en), faltan = Math.max(0, x.respuestas - 1);
  const de = (a: AutorBarrio) => ({ nombre: a.nombre, ini: a.ini, foto: a.foto, r: marca(a) });
  return (
    <Hoja t={mayu(x.respuestas === 1 ? h.barrioResp1 ?? "" : con(h.barrioResp, { n: x.respuestas }))} cerrarL={h.barrioCerrar ?? ""} onCerrar={onCerrar} data-pieza="conversacion-inicio"
      pie={conSesion && (!error || cms) ? <form className="lc-fcom" onSubmit={(e) => { e.preventDefault(); void responder(); }}><input value={borrador} onChange={(e) => setBorrador(e.target.value)} maxLength={600} placeholder={h.barrioEscribe} aria-label={h.barrioEscribe} /><button type="submit" className="lc-b1" style={{ minHeight: 48 }} disabled={!borrador.trim() || ocupado}>{h.barrioResponder}</button></form> : undefined}>
      <div className="lc-cvq"><Avatar foto={x.autor.foto} ini={x.autor.ini} size={42} /><span><small>{x.autor.nombre}, {marca(x.autor)}, {hace(x.at, es, ahora)}</small></span></div>
      <h2 style={{ margin: "10px 0 14px" }}>{x.texto}</h2>
      {conSesion ? <p className="lc-gris" style={{ paddingBottom: 6 }}>{enFrase(h.barrioOrdenVotos)}</p> : null}
      {!conSesion ? (x.top ? <Resp a={de(x.top)} texto={x.top.texto} /> : <p className="lc-gris">{h.barrioSinResp}</p>) : null}
      {!conSesion ? <div className="lc-candado"><b>{faltan > 0 ? (faltan === 1 ? h.barrioFalta1 : con(h.barrioFaltan, { n: faltan })) : h.barrioSoloCuenta}</b>{faltan > 0 ? <small>{h.barrioSoloCuenta}</small> : null}<button type="button" className="lc-gde" onClick={onEntrar}>{h.barrioEntrarLeer}</button></div> : null}
      {conSesion && cms === null && !error ? <p className="lc-gris">{h.barrioCargando}</p> : null}
      {conSesion && error ? <div role="alert" ref={verAviso} className="lc-candado"><span>{error}</span><button type="button" className="lc-b2" onClick={() => router.push(`/comunidad/p/${x.id}`)}>{irCom}</button></div> : null}
      {conSesion ? cms?.map((c) => <Resp key={c.id} a={{ nombre: c.autor.nombre, ini: c.autor.ini, foto: c.autor.foto, r: marcaAnfitrion(c.autor.anfitrion, es) ?? rango(c.autor.rango) }} texto={c.body} pie={<>
        {c.negocio ? <button type="button" className="lc-b2" style={{ marginTop: 8, maxWidth: "100%" }} aria-label={`${h.barrioVerNegocio} ${c.negocio.nombre}`} onClick={() => router.push(`/n/${c.negocio!.id}`)}><Ic n="tienda" s={18} />{c.negocio.nombre}</button> : null}
        {!c.mia ? <div><button type="button" className="lc-util" aria-pressed={c.miVoto === 1} onClick={() => void votar(c)}><Ic n="gus" s={19} lleno={c.miVoto === 1} />{h.barrioMeSirvio} ({c.up})</button></div> : null}</>} />) : null}
    </Hoja>);
}
