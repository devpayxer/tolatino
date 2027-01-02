"use client";
/* To'Latino Puerta · CHK-SCAN (y el modo puerta del panel, la misma pieza): la cámara (Visor), las cifras vivas (Cifras), el último escaneo (Ultimo),
   los tres botones del pulgar (Pulgar: linterna · entradas/salidas si el evento deja volver a entrar · buscar) y el resultado a pantalla completa
   (Veredicto) en menos de un segundo: color + palabra + ícono (nunca solo color), sonido y vibración. Las piezas son las de @tolatino/ui y lo que
   dice cada veredicto sale de lib/puerta-veredicto.ts (las pantallas aprobadas 06 a 21 de /diseno-puerta).
   VERDE entra · ÁMBAR revisar (grupo «entran N de M», pide ID, boleto transferido) · ROJO no entra (ya entró por … a las … y quién, anulado,
   devuelto, QR anulado, de otro día, de otro evento, QR no válido, aforo lleno, puerta cerrada). Un grupo o un evento que pide ID se confirma con «Entró» antes de
   marcar. Un boleto de mesa deja «Marcar llegada de la mesa» (lib/puerta-flujo.ts, llegadaMesa). Entrada libre: el contador (+1 / −1). Sin montos ni precios: la puerta no vende (D1). Lo decide el servidor
   (/api/puerta/escanear, con el id del escaneo: repetir no cuenta dos veces). 6h: con `local` (To'Latino Puerta), sin señal decide el
   teléfono con su paquete firmado y guarda el escaneo en la cola con el MISMO id (sin-conexion/usePuertaLocal.ts); la pantalla lo dice. */
import { Button, Cifras, Icon, Pulgar, Ultimo, Veredicto, type PulgarItem, type TonoPuerta, type VeredictoProps } from "@tolatino/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Escaner } from "./Escaner";
import { RESULTADO, puertaNombre, type Pregunta, type ResEscaneo, type Resumen, type VistaEscaneo } from "@/lib/puerta-comun";
import { horaAhora, preguntaDe, veredictoDe, type AccionesVeredicto } from "@/lib/puerta-veredicto";
import { puertaLlegadaMesa } from "./acciones";
import { horaLista } from "./sin-conexion/Estado";
import type { PuertaLocal } from "./sin-conexion/usePuertaLocal";
import { uuid } from "@/lib/uuid";
import { vibrar } from "@/lib/nativo/haptica";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Bi = { es: string; en: string };
let audio: AudioContext | null = null;
function sonar(bien: boolean) {
  try {
    vibrar(bien ? "hecho" : "error"); // 8e · en la app, la háptica del sistema (lib/nativo/haptica.ts)
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = bien ? 880 : 220; g.gain.value = 0.08; o.connect(g); g.connect(audio.destination);
    o.start(); o.stop(audio.currentTime + (bien ? 0.12 : 0.32));
  } catch { /* sin sonido no pasa nada */ }
}
export async function mandar(cuerpo: Record<string, unknown>): Promise<ResEscaneo | { ok: false; msg: Bi; red: true }> {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 6000);
  try {
    const r = await fetch("/api/puerta/escanear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo), signal: ab.signal });
    return (await r.json()) as ResEscaneo;
  } catch { return { ok: false, red: true, msg: { es: "Sin señal: no se marcó. Toca «Reintentar» cuando vuelva la señal.", en: "No signal: not marked. Tap “Retry” when the signal is back." } }; }
  finally { clearTimeout(t); }
}
/* 6h · Con la puerta sin conexión: en línea primero; sin señal (o si la llamada no llega), decide el teléfono con su paquete (mismo id). */
export async function mandarOLocal(cuerpo: Record<string, unknown>, local?: PuertaLocal | null): Promise<ResEscaneo | { ok: false; msg: Bi; red: true } | { ok: true; res: string; k: number }> {
  if (local && local.listo && !local.enLinea) return local.escanear(cuerpo);
  const r = await mandar(cuerpo);
  if (!r.ok && "red" in r && local?.listo) return local.escanear(cuerpo);
  if (local && r.ok) local.notar(cuerpo, r);
  return r;
}

/* Lo que hace falta para la pantalla completa de escanear (la de Puerta.tsx): el encabezado, las cifras vivas y la línea de estado. */
export type MarcoEscaneo = { evento: string; edad: number; pideId: boolean; r: Resumen; estado: ReactNode; ultimo0?: { t: string; s: string; tono: TonoPuerta } | null };
type Err = { msg: Bi; cuerpo?: Record<string, unknown>; mantener?: boolean };

export function Escanear({ sesion, es, reentrada, libre, onCambio, onCerrada, onBuscar, local, marco, puerta, tz, cierre, onReportar }: {
  sesion: string; es: boolean; reentrada: boolean; libre: boolean; onCambio?: () => void; onCerrada?: () => void; onBuscar?: () => void; local?: PuertaLocal | null;
  marco?: MarcoEscaneo; puerta?: string; tz: string | null /* sin conexión manda la que bajó con el evento */; cierre?: string | null;
  /* «Reportar» / «Avisar al organizador» de un veredicto rojo: abre la incidencia de ese tipo con el código del boleto. */
  onReportar?: (kind: "duplicado" | "devolucion" | "otro", code: string | null, boleto: string | null) => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [v, setV] = useState<VistaEscaneo | null>(null), [preg, setPreg] = useState<{ p: Pregunta; qr: string; n: number } | null>(null);
  const [dir, setDir] = useState<"in" | "out">("in"), [luz, setLuz] = useState(false), [hayLuz, setHayLuz] = useState(false), [poca, setPoca] = useState(false);
  const [err, setErr] = useState<Err | null>(null), [enviando, setEnviando] = useState(false), [cuenta, setCuenta] = useState<number | null>(null);
  const [ultimo, setUltimo] = useState<{ t: string; s: string; tono: TonoPuerta } | null>(null);
  const [cuando, setCuando] = useState(0); // el instante en que contestó el servidor: la hora del veredicto
  const [llegada, setLlegada] = useState<{ tid: string; estado: "ocupado" | "hecha" } | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const limpiar = useCallback(() => { if (t.current) clearTimeout(t.current); setV(null); setPreg(null); setErr(null); setLlegada(null); }, []);
  /* Lo que queda en «Último»: nombre · resultado y la hora; una salida se ve ámbar. */
  const anotarUltimo = useCallback((x: VistaEscaneo) => {
    const R = RESULTADO[x.res], lab = x.dir === "out" && x.res === "valid" ? E2("SALIÓ", "OUT") : es ? R.t.es : R.t.en;
    setUltimo({ t: x.nombre ? `${x.nombre} · ${lab}` : lab, s: horaAhora(tz ?? local?.tz, Date.now()), tono: x.dir === "out" && x.res === "valid" ? "warn" : x.tono });
  }, [es, tz, local?.tz]); // eslint-disable-line react-hooks/exhaustive-deps
  const resolver = useCallback(async (cuerpo: Record<string, unknown>, qr: string | null) => {
    setEnviando(true);
    const r = (await mandarOLocal(cuerpo, local)) as ResEscaneo | { ok: false; msg: Bi; red: true };
    setEnviando(false); setCuando(Date.now());
    if (!r.ok) {
      if ("cerrada" in r && r.cerrada) { onCerrada?.(); return; }
      setErr({ msg: r.msg, cuerpo: "red" in r ? cuerpo : undefined }); sonar(false); return;
    }
    if ("pregunta" in r) { setPreg({ p: r.pregunta, qr: qr ?? "", n: r.pregunta.quedan }); sonar(true); return; }
    setPreg(null); setV(r.v); sonar(r.v.tono !== "bad"); anotarUltimo(r.v); onCambio?.();
    if (t.current) clearTimeout(t.current);
    // Lo válido sigue solo; un boleto de mesa (con su «Marcar llegada») y lo ámbar y lo rojo esperan el toque.
    if (r.v.tono === "ok" && !(r.v.mesa && r.v.dir === "in" && r.v.tid)) t.current = setTimeout(() => setV(null), 2600);
  }, [onCambio, onCerrada, local, anotarUltimo]);
  const leido = useCallback((qr: string) => {
    if (enviando || v || preg || err) return;
    void resolver({ sesion, tipo: "qr", qr, id: uuid(), at: Date.now(), dir, previo: dir === "in" }, qr);
  }, [enviando, v, preg, err, resolver, sesion, dir]);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const contar = async (d: "in" | "out") => {
    setEnviando(true);
    const r = await mandarOLocal({ sesion, tipo: "contar", id: uuid(), at: Date.now(), dir: d, n: 1 }, local);
    setEnviando(false); setCuando(Date.now());
    if (!r.ok) { if ("cerrada" in r && r.cerrada) { onCerrada?.(); return; } setErr({ msg: r.msg }); return; }
    const x = r as unknown as { res: string; k: number };
    if (x.res === "count") { setCuenta((c) => (c ?? 0) + (d === "in" ? x.k : -x.k)); sonar(true); onCambio?.(); }
    else { setErr({ msg: x.res === "over_capacity" ? { es: "Llegaste al aforo: deja entrar cuando salgan.", en: "You reached capacity: let people in as others leave." } : x.res === "door_closed" ? { es: "La puerta ya cerró.", en: "The door is closed." } : { es: "No hay nadie adentro para sacar.", en: "Nobody inside to take out." } }); sonar(false); }
  };
  const btnGrande = { height: 58, borderRadius: 17, font: "800 16px Manrope,sans-serif" };
  const marcarLlegada = async (x: VistaEscaneo) => {
    if (!x.tid) return;
    setLlegada({ tid: x.tid, estado: "ocupado" });
    const r = await puertaLlegadaMesa(sesion, x.tid, x.mesa?.numero ?? null).catch(() => null);
    if (r && r.ok) { setLlegada({ tid: x.tid, estado: "hecha" }); sonar(true); return; }
    setLlegada(null);
    if (r && !r.ok && r.cerrada) { onCerrada?.(); return; }
    setCuando(Date.now());
    setErr({ msg: r && !r.ok ? r.msg : { es: "No se pudo marcar la llegada. Revisa tu señal.", en: "Could not mark the arrival. Check your signal." }, mantener: true });
  };
  const cv = { puerta: puerta ?? "", tz: tz ?? local?.tz ?? null, cierre: cierre ?? null, adentro: marco?.r.adentro, aforo: marco?.r.aforo, lista: local ? horaLista(local.lista, local.tz) : null, ahora: cuando };
  const acc = (x: VistaEscaneo): AccionesVeredicto => ({
    siguiente: { l: E2("Siguiente", "Next"), onClick: limpiar },
    buscar: onBuscar ? () => { limpiar(); onBuscar(); } : undefined,
    salidas: reentrada ? () => { limpiar(); setDir("out"); } : undefined,
    reportar: onReportar ? (kind) => { limpiar(); onReportar(kind, x.code, x.tid ?? null); } : undefined,
    llegada: x.tid ? { hecha: llegada?.tid === x.tid && llegada.estado === "hecha", ocupado: llegada?.tid === x.tid && llegada.estado === "ocupado", marcar: () => void marcarLlegada(x) } : undefined,
  });
  /* El resultado va a pantalla completa, por encima de la barra de abajo. */
  const pantalla = (p: VeredictoProps) => <div role="dialog" aria-modal="true" aria-label={E2("Resultado del escaneo", "Scan result")} style={{ position: "fixed", inset: 0, zIndex: 70, overflowY: "auto", background: "var(--tl-dark-1)" }}><Veredicto {...p} /></div>;
  const errP = (e: Err): VeredictoProps => ({
    tono: "bad", icon: e.cuerpo ? "wifi" : "warning", palabra: e.cuerpo ? E2("SIN SEÑAL", "NO SIGNAL") : E2("NO SE PUDO", "COULD NOT"), pie: `${puerta ? `${E2("PUERTA", "DOOR")} ${puertaNombre(puerta, es).toUpperCase()} · ` : ""}${horaAhora(tz ?? local?.tz, cuando)}`,
    motivo: es ? e.msg.es : e.msg.en,
    acciones: [...(e.cuerpo ? [{ l: E2("Reintentar", "Retry"), icon: "check", onClick: () => { const c = e.cuerpo!; setErr(null); void resolver(c, String(c.qr ?? "")); } }] : []),
      { l: E2("Seguir", "Continue"), v: e.cuerpo ? ("linea" as const) : undefined, icon: "grid", onClick: () => (e.mantener ? setErr(null) : limpiar()) }],
  });
  const overlay = err ? pantalla(errP(err))
    : preg ? pantalla(preguntaDe(preg.p, preg.n, cv, es, {
        menos: () => setPreg({ ...preg, n: Math.max(1, preg.n - 1) }), mas: () => setPreg({ ...preg, n: Math.min(preg.p.quedan, preg.n + 1) }),
        entro: () => { const q = preg; void resolver({ sesion, tipo: "qr", qr: q.qr, id: q.p.id, at: Date.now(), dir: "in", n: q.n, previo: false, revisado: true }, q.qr); }, noEntra: limpiar }))
    : v ? pantalla(veredictoDe(v, cv, es, acc(v))) : null;

  /* Entrada libre: «Contar en la puerta» (cuántos vinieron de verdad). */
  if (libre) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {overlay}
      <div style={{ borderRadius: 24, background: "var(--tl-dark-2)", color: "var(--tl-white)", padding: 22, display: "flex", flexDirection: "column", gap: 14, border: "1px solid var(--tl-dark-line)" }}>
        <span style={{ font: "700 10px 'JetBrains Mono',monospace", letterSpacing: ".12em", opacity: 0.7 }}>{E2("CONTAR EN LA PUERTA", "COUNT AT THE DOOR")}</span>
        <span style={{ font: "800 15px/1.45 Manrope,sans-serif", opacity: 0.85 }}>{E2("Toca +1 por cada persona que entra. Así sabes cuántos vinieron de verdad.", "Tap +1 for each person who comes in. So you know how many really came.")}</span>
        {cuenta !== null ? <span style={{ font: "800 15px Manrope,sans-serif" }}>{E2(`Contaste ${cuenta} en esta pantalla`, `You counted ${cuenta} on this screen`)}</span> : null}
        <Button variant="action" size="lg" block icon="plus" onClick={() => void contar("in")} disabled={enviando} style={{ height: 96, borderRadius: 22, font: "800 26px Sora,sans-serif" }}>{E2("+1 Entró", "+1 In")}</Button>
        <Button variant="secondary" size="lg" block icon="minus" onClick={() => void contar("out")} disabled={enviando} style={btnGrande}>{E2("−1 Salió", "−1 Out")}</Button>
      </div>
      {enviando ? <span role="status" style={{ textAlign: "center", font: "700 13px Manrope,sans-serif", color: "rgba(255,255,255,.7)" }}>{E2("Revisando…", "Checking…")}</span> : null}
    </div>);

  const fuera = !!local && !local.enLinea;
  const pastilla = enviando ? { l: E2("Revisando…", "Checking…"), tono: "signal" as const, icon: "check" }
    : dir === "out" ? { l: E2("Escaneando SALIDAS", "Scanning EXITS"), tono: "danger" as const, icon: "right" }
    : fuera ? { l: E2("Sin señal · decide este teléfono", "No signal · this phone decides"), tono: "pro" as const, icon: "wifi" } : undefined;
  const items: PulgarItem[] = [
    ...(hayLuz ? [{ l: luz ? E2("LUZ ENCENDIDA", "LIGHT ON") : E2("LINTERNA", "FLASHLIGHT"), icon: "bolt", on: luz || poca, tono: !luz && poca ? ("pro" as const) : undefined, onClick: () => setLuz((x) => !x) }] : []),
    ...(reentrada ? [dir === "in" ? { l: E2("ENTRADAS", "ENTRIES"), icon: "check", onClick: () => setDir("out") } : { l: E2("SALIDAS", "EXITS"), icon: "right", on: true, tono: "danger" as const, onClick: () => setDir("in") }] : []),
    ...(onBuscar ? [{ l: E2("BUSCAR", "SEARCH"), icon: "search", onClick: onBuscar }] : []),
  ];
  const camara = <Escaner fill={!!marco} activo={!enviando && !v && !preg && !err} onCodigo={leido} linterna={luz} es={es} onLinterna={setHayLuz} onPocaLuz={setPoca} onBuscar={onBuscar} pastilla={pastilla} />;
  const ult = ultimo ?? marco?.ultimo0 ?? null;
  if (!marco) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {overlay}
      {camara}
      {ult ? <Ultimo k={E2("ÚLTIMO", "LAST")} t={ult.t} s={ult.s} tono={ult.tono} /> : null}
      {items.length ? <Pulgar items={items} /> : null}
    </div>);

  /* La pantalla de escanear completa: la franja de la puerta, las tres cifras, el estado, la cámara, el último y los botones del pulgar; sin desplazar. */
  const r = marco.r;
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "var(--tl-dark-1)", color: "var(--tl-white)" }}>
      {overlay}
      <div style={{ flex: 1, minHeight: 0, width: "100%", maxWidth: 560, margin: "0 auto", boxSizing: "border-box", padding: "calc(env(safe-area-inset-top, 0px) + 14px) 14px calc(env(safe-area-inset-bottom, 0px) + 76px)", display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".12em", color: "rgba(255,255,255,.66)" }}>{`${E2("PUERTA", "DOOR")} ${puertaNombre(puerta ?? "", es).toUpperCase()}`}</span>
            <h1 style={{ margin: 0, font: "800 17px/1.2 Sora,sans-serif", letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{marco.evento}</h1>
          </div>
          {marco.edad > 0 ? <span style={{ display: "flex", alignItems: "center", gap: 6, height: 32, padding: "0 10px", borderRadius: 10, background: "var(--tl-dark-2)", border: "1px solid var(--tl-dark-line)", font: "800 10px 'JetBrains Mono',monospace", letterSpacing: ".08em", flex: "none" }}>
            <Icon name="shield" size={14} color="var(--tl-pro)" />{marco.pideId ? E2(`${marco.edad}+ · PIDE ID`, `${marco.edad}+ · CHECK ID`) : `${marco.edad}+`}</span> : null}
        </div>
        <Cifras items={[
          { k: E2("ADENTRO", "INSIDE"), v: String(r.adentro), s: r.aforo ? E2(`de ${r.aforo}`, `of ${r.aforo}`) : E2("sin límite", "no limit"), pct: r.aforo ? Math.min(100, r.pct) : undefined, alerta: r.lleno ? "bad" : r.alerta ? "warn" : undefined },
          { k: E2("FALTAN", "TO COME"), v: String(r.faltan) }, { k: E2("RECHAZADOS", "REJECTED"), v: String(r.rechazados) }]} />
        {marco.estado}
        {camara}
        {ult ? <Ultimo k={E2("ÚLTIMO", "LAST")} t={ult.t} s={ult.s} tono={ult.tono} /> : null}
        {items.length ? <Pulgar items={items} /> : null}
      </div>
    </div>);
}
