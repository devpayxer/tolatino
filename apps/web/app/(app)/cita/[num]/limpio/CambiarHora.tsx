"use client";
/* «Cambiar la hora» como en el dibujo: una hoja con los días, las horas libres y un botón. Las horas, si se puede y qué pasa con el depósito lo decide el servidor: Autos, Hogar y Doctores
   con su motor (useCambiarHora) y lo demás con las mismas acciones de su reserva (horasDeCita y pedirCita). Las páginas de antes siguen vivas. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiasLf, HorasLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { paginaCambiar } from "@/lib/cambio-cita";
import type { CitaVista, HorasCita } from "@/lib/citas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { vibrar } from "@/lib/nativo/haptica";
import { refrescar } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import { useLlave } from "../../../llave/useLlave";
import { horasDeCita, pedirCita } from "../../../n/[id]/acciones-cita";
import { useCambiarHora } from "../../../n/[id]/visita/CambiarHora";
import { dia12, franja12, hora12 } from "./comun";
import { conSg } from "@/lib/sigla-hora";

type P = { c: CitaVista; es: boolean; cerrar: () => void; enTz: string /* OA · « PST» tras cada hora, o nada */ };
type Hh = { m: number; t: string };
type V = { es: boolean; cerrar: () => void; label?: string; dias: { i: number; ymd: string }[] | null; i: number; onDia: (i: number) => void; espera: boolean; horas: Hh[]; h: number | null; onHora: (m: number) => void; dos?: boolean; libres: string; vacio: string; sig: { t: string; al: () => void } | null; no: string; nota: string; mas?: { t: string; al: () => void } | null; error: string | null; ocupado: boolean; enviar: () => void };

function Vista(v: V) {
  const { es } = v, E2 = (a: string, b: string) => dosIdiomas(es, a, b), dia = v.dias?.find((d) => d.i === v.i), t = v.horas.find((x) => x.m === v.h)?.t;
  const corto = (ymd: string) => { const s = new Date(`${ymd}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "short", timeZone: "UTC" }).replace(".", ""); return s.charAt(0).toUpperCase() + s.slice(1); };
  const dicho = dia ? dia12(dia.ymd, dia.i, es) : "", enFrase = es ? dicho.charAt(0).toLowerCase() + dicho.slice(1) : dicho;
  const tira = useRef<HTMLDivElement>(null), hay = !!v.dias; // el día escogido se ve al abrir, aunque caiga más allá del borde
  useEffect(() => { tira.current?.querySelector('[aria-pressed="true"],[aria-checked="true"],[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, [hay, v.i]);
  return (
    <Hoja t={E2("Cambiar la hora", "Change the time")} cerrarL={E2("Cerrar", "Close")} onCerrar={v.cerrar} data-screen-label="Cambiar la hora"
      pie={v.no ? undefined : <button type="button" className="lc-gde ci-gde" disabled={!t || v.ocupado} onClick={v.enviar}>{v.ocupado ? E2("Enviando…", "Sending…") : t ? E2(`Cambiar a ${enFrase}, ${t}`, `Move to ${enFrase}, ${t}`) : E2("Escoge una hora", "Choose a time")}</button>}>
      {v.error && <p role="alert" ref={verAviso} className="lf-err">{v.error}</p>}
      {v.no ? <><AvisoLf tono="av" data-pieza="no-cambia" t={v.no} />{v.mas && <button type="button" className="lc-lnk" onClick={v.mas.al}>{v.mas.t}</button>}</> : <>
        {v.dias ? <div ref={tira}><DiasLf l={E2("Día", "Day")} sel={`d${v.i}`} onSel={(id) => v.onDia(Number(id.slice(1)))} dias={v.dias.map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("Hoy", "Today") : corto(d.ymd), num: String(Number(d.ymd.slice(8))) }))} /></div> : <div className="ci-hueco" />}
        <h3>{v.libres}</h3>
        {v.espera ? <div className="ci-hueco" /> : v.horas.length ? <HorasLf l={v.libres} dos={v.dos} horas={v.horas.map((x) => ({ id: x.t, t: x.t }))} sel={t ?? null} onSel={(id) => { const x = v.horas.find((z) => z.t === id); if (x) v.onHora(x.m); }} />
          : <AvisoLf t={v.vacio}>{v.sig ? <button type="button" className="lc-b2" onClick={v.sig.al}>{v.sig.t}</button> : null}</AvisoLf>}
        <p className="lf-leg">{v.nota}</p>
        {v.mas && <button type="button" className="lc-lnk" onClick={v.mas.al}>{v.mas.t}</button>}</>}
    </Hoja>);
}

/* Enviado el cambio, la hoja se queda en «Enviando…» hasta que la cita de atrás ya dice la hora nueva (o que se pidió) y entonces se cierra: nunca se ve la hora vieja suelta. Si tarda, se cierra a los 8 s. */
function useCierraAlDia(c: CitaVista, enviado: boolean, cerrar: () => void) {
  const router = useRouter(), dice = JSON.stringify([c.numero, c.ymd, c.m, c.st, c.mid, c.chg]), antes = useRef(dice), fin = useRef(cerrar);
  useEffect(() => { fin.current = cerrar; });
  useEffect(() => { if (!enviado) return; refrescar(router); const t = setTimeout(() => fin.current(), 8000); return () => clearTimeout(t); }, [enviado, router]);
  useEffect(() => { if (enviado && dice !== antes.current) fin.current(); }, [enviado, dice]);
}

function DeVisita({ c, es, cerrar, enTz }: P) {
  const v = useCambiarHora({ c, es }), { E2 } = v, [volvio, setVolvio] = useState(false);
  useCierraAlDia(c, volvio && v.ocupado, cerrar); // el gancho solo se queda ocupado si el servidor dijo que sí
  const dias = v.G ? v.G.dias.filter((d) => !d.off) : null;
  return <Vista es={es} cerrar={cerrar} dias={dias} i={v.i} onDia={(k) => { v.setI(k); v.setH(null); }} espera={!v.G || v.cargando} horas={v.slots.filter((x) => !x.taken && !(v.G?.dias[v.i]?.ymd === c.ymd && x.m === c.m)).map((x) => ({ m: x.m, t: v.franja ? franja12(x.m, x.m + 120, es) : hora12(x.m) }))} h={v.hSel} onHora={v.setH} dos={v.franja}
    libres={conSg(v.franja ? E2("Llega entre", "Arrives between") : E2("Horas libres", "Open times"), enTz.trim())} vacio={v.vacioL} sig={v.G?.sig ? { t: E2("Ver el siguiente día libre", "See the next open day"), al: () => { v.setI(v.G!.sig!.i); v.setH(null); } } : null}
    no={v.alto ? v.nm(v.alto) : ""} nota={`${v.avisoD}${c.dep > 0 ? ` ${v.igualL}` : ""}`} error={v.error} ocupado={v.ocupado} enviar={() => { setVolvio(false); void v.enviar().then(() => setVolvio(true)); }} />;
}

function DeCita({ c, es, cerrar, enTz }: P) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), neg = c.negocio, con = c.mid ?? "any";
  const llave = useLlave("cita", `${neg.id}:${c.numero}`, es, true), [i, setI] = useState(Math.max(0, Math.min(13, c.i))), [h, setH] = useState<number | null>(null), [H, setHoras] = useState<HorasCita | null>(null), [cargando, setCargando] = useState(true), [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [enviado, setEnviado] = useState(false);
  useCierraAlDia(c, enviado, cerrar);
  const opts = Object.fromEntries(c.optIdx.split(",").flatMap((x) => { const m = /^([0-2])-([0-4])$/.exec(x); return m ? [[m[1]!, Number(m[2])]] : []; })), q = { svc: c.svcId ?? "", opts, adds: c.addIds, con, i };
  useEffect(() => { let vivo = true; setCargando(true); void horasDeCita(neg.id, q, c.numero).catch(() => null).then((x) => { if (vivo) { setHoras(x); setCargando(false); } }); return () => { vivo = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [neg.id, c.numero, i, vuelta]);
  const pagina = () => router.push(paginaCambiar(neg.id, c.numero, null)), sl = (H?.grupos ?? []).flatMap((g) => g.sl).filter((x) => x.free), dias = H?.dias.filter((d) => !d.off) ?? null, dia = H?.dias.find((d) => d.i === i);
  const enviar = async () => {
    const x = sl.find((z) => z.m === h); if (!x || ocupado) return;
    setOcupado(true); setError(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    // Sin «conNota», la nota que ya tenía se queda como está; el total, el depósito y para quién es los guarda el servidor.
    const r = await pedirCita(neg.id, { svc: q.svc, opts, adds: c.addIds, con: con === "any" ? x.who ?? "any" : con, i, m: x.m, para: c.para, clave: llave.clave.current, cambiar: c.numero }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    const va = r.ok ? `/cita/${r.numero}${"cambio" in r && r.cambio ? "?cambio=1" : ""}` : null;
    if (!(await llave.contesto(r, va))) { setOcupado(false); return; }
    if (r.ok) { vibrar("hecho"); router.push(va!); setEnviado(true); return; }
    setOcupado(false);
    if ("entrar" in r && r.entrar) return router.push(`/entrar?volver=${encodeURIComponent(`/cita/${c.numero}`)}`);
    setError(es ? r.msg.es : r.msg.en);
    if (("hora" in r && r.hora) || ("persona" in r && r.persona)) { setH(null); setVuelta((n) => n + 1); }
  };
  const no = cargando ? "" : !c.svcId || !H ? E2("Esta cita ya no se puede cambiar desde aquí. Llama o escríbele al negocio.", "This booking can no longer be changed here. Call or message the business.") : "";
  if (!cargando && H?.seFue) return <Hoja t={E2("Cambiar la hora", "Change the time")} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} pie={<button type="button" className="lc-gde ci-gde" onClick={pagina}>{E2("Escoger con quién", "Choose who")}</button>}><p className="lc-gris">{E2("Esa persona ya no recibe citas. Escoge otra.", "That person no longer takes bookings. Choose someone else.")}</p></Hoja>;
  return <><Vista es={es} cerrar={cerrar} dias={dias} i={i} onDia={(k) => { setI(k); setH(null); }} espera={cargando} horas={sl.filter((x) => !(dia?.ymd === c.ymd && x.m === c.m)).map((x) => ({ m: x.m, t: hora12(x.m) }))} h={h} onHora={setH}
    libres={conSg(E2("Horas libres", "Open times"), enTz.trim())} vacio={E2("No quedan horas ese día", "No times left that day")} sig={H?.sig ? { t: E2("Ver el siguiente día libre", "See the next open day"), al: () => { setI(H.sig!.i); setH(null); } } : null} no={no}
    nota={`${c.st === "pend" ? E2("El negocio todavía no ha respondido.", "The business has not replied yet.") : E2("Tu hora de ahora sigue tuya hasta que quede la nueva.", "Your current time stays yours until the new one is set.")}${c.dep > 0 ? E2(" El precio y tu depósito siguen igual.", " The price and your deposit stay the same.") : ""}`}
    mas={no && !c.svcId ? null : { t: E2("Cambiar también con quién o la nota", "Also change who or the note"), al: pagina }} error={error} ocupado={ocupado} enviar={() => void enviar()} />{llave.hoja}</>;
}
export const CambiarHoraHoja = (p: P) => (p.c.rubro || p.c.salud ? <DeVisita {...p} /> : <DeCita {...p} />);
