"use client";
/* To'Latino Puerta · la puerta abierta (hueco #1 del plan: compuesta con los bloques del modo puerta del panel — doorDet — a pantalla completa
   y oscura, y la estructura de apps-delivery-checkin.md §2.3, sin CHK-PUERTA: D1, la puerta no vende). Escanear · Buscar · Lista · Aforo ·
   Más (Mesas · Incidencias · Equipo · Cierre) y, en Noche, la lista de la noche. Las cifras de arriba llegan en vivo (SSE de
   /api/puerta/vivo; si se cae, se pregunta cada 5 s). Ninguna pantalla muestra montos, teléfonos ni correos. 6h: la puerta baja su paquete
   firmado y cifrado al abrir y sigue escaneando y buscando sin señal (sin-conexion/); arriba dice EN LÍNEA / SIN CONEXIÓN · N POR SUBIR ·
   lista de las …; cerrar la puerta sube todo y borra lo guardado. */
import { volverA } from "@/lib/volver-atras";
import { avisoPanel } from "@/app/_aviso/avisoPanel";
import { BottomNav, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { diaCorto } from "@/lib/evt-comun";
import { INCIDENCIAS, lineaUltimo, MOTIVOS_MANUAL, porQueNoConto, puertaNombre, QUE_HACER, RESULTADO, textoIncidencia, type FilaPuerta, type Resumen } from "@/lib/puerta-comun";
import type { aforo as Aforo, cierre as Cierre, CtxPuerta, equipo as Equipo, incidencias as Incid, ultimos as Ultimos } from "@/lib/puerta";
import type { cierreApp as CierreApp, MesasApp } from "@/lib/puerta-app";
import type { FilaListaPuerta } from "@/lib/noche-reservas";
import { puertaBuscar, puertaCerrar, puertaDeshacerLlegada, puertaEntregar, puertaIncidencia, puertaLlegadaMesa, puertaMesa, puertaNoche, puertaNotaMesa } from "./acciones";
import { bloquesMesas, MOTIVOS_DESHACER } from "./Mesas";
import { Escanear, mandar, mandarOLocal } from "./Escanear";
import { horaAhora } from "@/lib/puerta-veredicto";
import type { LadoChoque } from "@/lib/puerta-comun";
import { Cabeza, Hoja, kpiOscuro, SinAcceso } from "./Marco";
import { avisoSinSenal, EstadoPuerta } from "./sin-conexion/Estado";
import { soltarSesion, revisarGuardadas, usePuertaLocal, type NoConto } from "./sin-conexion/usePuertaLocal";
import { refrescar as refrescarRed, sinRed } from "@/lib/nativo/senal";
import { uuid } from "@/lib/uuid";
import { esApp, plataforma } from "@/lib/nativo/puente";
import { fijarPantalla, pantallaFijada, soltarPantalla } from "@/lib/nativo/pantalla";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Bi = { es: string; en: string };
type Tab = "escanear" | "buscar" | "lista" | "aforo" | "mas" | "mesas" | "incid" | "equipo" | "cierre" | "noche";
type Ctx = Omit<CtxPuerta, "userId">;

/* 24 dic · Lo que se marcó sin señal y no contó, uno por uno, con su hora y su porqué. */
function filasNoContaron(L: NoConto[], es: boolean, tz: string): Bloque[] {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!L.length) return [];
  return [{ type: "rows", k: E2(`NO CONTARON · ${L.length}`, `NOT COUNTED · ${L.length}`), items: [...L.slice(0, 20).map((x): Fila => ({ key: x.id, icon: "ban", ibg: "rgba(192,57,43,.1)", ifg: "var(--tl-danger)",
    t: `${tz ? `${horaAhora(tz, x.at)} · ` : ""}${x.dir === "out" ? E2("Una salida", "One exit") : x.tipo === "contar" ? E2("Una persona contada", "One person counted") : x.tipo === "rsvp" ? "RSVP" : E2("Un boleto", "One ticket")}`, s: porQueNoConto(x.por, es), compact: true, chev: false })),
    ...(L.length > 20 ? [{ key: "mas", icon: "info", t: E2(`Y ${L.length - 20} más`, `And ${L.length - 20} more`), s: E2("Están en el historial de la puerta.", "They are in the door history."), compact: true, chev: false } as Fila] : [])] }];
}

export function PuertaCerrada({ es, sesion, cuenta }: { es: boolean; sesion?: string; cuenta?: boolean }) {
  const router = useRouter(), [no, setNo] = useState<{ x: NoConto[]; tz: string }>({ x: [], tz: "" });
  // 6h · Sin acceso a esta puerta: lo que quedó sin subir se intenta subir y nada de ella queda en el teléfono.
  // S-67 · Y se mira cada puerta guardada, no solo esta: el servidor dice cuál se borra y de cuál se guarda lo escaneado.
  useEffect(() => { void (async () => { if (sesion) await soltarSesion(sesion, (x, tz) => setNo((y) => ({ x: [...y.x, ...x], tz }))); await revisarGuardadas(); })(); }, [sesion]);
  return <><SinAcceso es={es} volver={() => volverA(router, "/puerta")} ayuda={() => router.push("/ayuda?t=puerta")} entrar={cuenta ? () => router.push(`/entrar?volver=${encodeURIComponent("/puerta")}`) : undefined} />{no.x.length ? <div className="mx-auto w-full max-w-[640px] px-4 pb-8"><PanelBloques bloques={filasNoContaron(no.x, es, no.tz)} /></div> : null}</>;
}

export function Puerta({ es, t, f, ctx, r0, lista, conteos, mas, aforo, mesas, incid, equipo, cierre, mia, noche, ultimos }: {
  es: boolean; t: Tab; f: string; ctx: Ctx; r0: Resumen;
  lista?: { filas: FilaPuerta[]; siguiente: string | null }; conteos?: { conMesa: number; cortesias: number }; mas?: { incidAbiertas: number; equipoActivo: number };
  aforo?: Awaited<ReturnType<typeof Aforo>>; mesas?: MesasApp; incid?: Awaited<ReturnType<typeof Incid>>;
  equipo?: Awaited<ReturnType<typeof Equipo>>; cierre?: Awaited<ReturnType<typeof Cierre>>; mia?: Awaited<ReturnType<typeof CierreApp>>; noche?: FilaListaPuerta[]; ultimos?: Awaited<ReturnType<typeof Ultimos>>;
}) {
  const E2 = useCallback((a: string, b: string) => dosIdiomas(es, a, b), [es]), bi = (x: Bi) => (es ? x.es : x.en || x.es);
  const router = useRouter(), [pend, start] = useTransition();
  const [r, setR] = useState(r0), [toast, setToast] = useState(""), [err, setErr] = useState("");
  const [q, setQ] = useState(""), [res, setRes] = useState<FilaPuerta[] | null>(null), [manual, setManual] = useState<{ x: FilaPuerta; motivo: string; n: number } | null>(null);
  const [nq, setNq] = useState(""), [nFilas, setNFilas] = useState<FilaListaPuerta[] | null>(null);
  const [inc, setInc] = useState({ k: "", nota: "", code: "", tid: "" }), [grupo, setGrupo] = useState<string | null>(null);
  // Mesas: lo que llegó del servidor, al día con cada marca (las entregas suben y bajan sin recargar la pantalla).
  const [mz, setMz] = useState<MesasApp | null>(mesas ?? null), [fm, setFm] = useState("todas"), [des, setDes] = useState<{ id: string; motivo: string } | null>(null), [nm, setNm] = useState<{ id: string; t: string } | null>(null), [hh, setHh] = useState("");
  useEffect(() => setMz(mesas ?? null), [mesas]);
  // La hora de la ciudad (la de Hazleton, no la del teléfono) para las cabeceras de Aforo y Cierre; se pone al montar (el servidor no sabe la hora del cliente).
  useEffect(() => { const x = () => { try { setHh(new Date().toLocaleTimeString("en-US", { timeZone: ctx.tz, hour: "numeric", minute: "2-digit" })); } catch { setHh(""); } }; x(); const i = setInterval(x, 30000); return () => clearInterval(i); }, [ctx.tz]);
  const base = `/puerta/s/${ctx.sesion}`, ir = (x: string) => router.push(base + x);
  useEffect(() => setR(r0), [r0]);
  // 8e · «Fijar la Puerta en esta pantalla» (kiosco sin MDM): en la app de Android, la fijación de pantalla del sistema (la persona confirma aquí y
  // el sistema lo vuelve a confirmar); en iPhone, Acceso guiado (una app no puede fijarse sola); en un navegador, cómo hacerlo con el teléfono.
  const [fij, setFij] = useState<null | "pregunta" | "ayuda">(null), [fijada, setFijada] = useState(false), [donde, setDonde] = useState<"android_app" | "ios" | "otro">("otro");
  useEffect(() => {
    const ios = plataforma() === "ios" || /iPhone|iPad|iPod/.test(navigator.userAgent);
    setDonde(esApp() && plataforma() === "android" ? "android_app" : ios ? "ios" : "otro");
    void pantallaFijada().then(setFijada);
  }, [t]);
  useEffect(() => { if (!toast) return; const x = setTimeout(() => setToast(""), 2600); return () => clearTimeout(x); }, [toast]);
  // En vivo: la cabecera por SSE; las listas se refrescan como mucho cada 4 s. Si el SSE se cae, se pregunta cada 5 s.
  const ultimo = useRef(0);
  useEffect(() => {
    let es1: EventSource | null = null, poll: ReturnType<typeof setInterval> | null = null;
    const refrescar = () => { if (Date.now() - ultimo.current > 4000 && t !== "escanear" && t !== "buscar" && !sinRed()) { ultimo.current = Date.now(); refrescarRed(router); } };
    const preguntar = () => { if (!sinRed() && enLinea.current) refrescarRed(router); };
    try {
      es1 = new EventSource(`/api/puerta/vivo?sesion=${ctx.sesion}`);
      es1.addEventListener("resumen", (ev) => { try { setR(JSON.parse((ev as MessageEvent).data) as Resumen); refrescar(); } catch { /* nada */ } });
      es1.addEventListener("cerrada", () => { es1?.close(); refrescarRed(router); });
      es1.onerror = () => { if (!poll) poll = setInterval(preguntar, 5000); };
      es1.onopen = () => { if (poll) { clearInterval(poll); poll = null; } };
    } catch { poll = setInterval(preguntar, 5000); }
    return () => { es1?.close(); if (poll) clearInterval(poll); };
  }, [ctx.sesion, t, router]);
  const cerrada = useCallback(() => refrescarRed(router), [router]);
  // 6h · El paquete de la puerta, la cola y la puesta al día (con y sin señal).
  const sc = usePuertaLocal(ctx.sesion, es, { puerta: ctx.puerta, onCerrada: cerrada });
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const x = setInterval(() => setAhora(Date.now()), 20000); return () => clearInterval(x); }, []);
  const enLinea = useRef(true);
  enLinea.current = sc.enLinea;
  const run = (f: () => Promise<{ ok: boolean; msg?: Bi; cerrada?: boolean }>, ok: string, luego?: () => void) => start(async () => {
    setErr("");
    const x = await f().catch(() => null);
    if (!x) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!x.ok) { if (x.cerrada) { cerrada(); return; } setErr(x.msg ? bi(x.msg) : E2("No se pudo.", "Could not.")); return; }
    if (ok) setToast(ok); luego?.(); refrescarRed(router);
  });
  // Buscar (con espera de 350 ms; el servidor pone el límite por minuto).
  useEffect(() => {
    if (t !== "buscar") return;
    const s = q.trim();
    if (s.length < 2) { setRes(null); return; }
    const x = setTimeout(async () => {
      const z = sc.enLinea || !sc.listo ? await puertaBuscar(ctx.sesion, s).catch(() => null) : null;
      if (!z) { if (sc.listo) { setErr(""); setRes(filasLocales(await sc.buscar(s))); } return; }
      if (!z.ok) { if (z.cerrada) cerrada(); else setErr(bi(z.msg)); return; }
      setErr(""); setRes((z as unknown as { filas: FilaPuerta[] }).filas);
    }, 350);
    return () => clearTimeout(x);
  }, [q, t, ctx.sesion, sc.enLinea, sc.listo]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Sin señal: lo que encontró el paquete del teléfono, con la misma forma que la lista en línea. */
  const filasLocales = (x: Awaited<ReturnType<typeof sc.buscar>>): FilaPuerta[] => [
    ...x.b.map((b): FilaPuerta => ({ kind: "ticket", id: b[0], nombre: b[4], tipo: b[9] & 2 ? E2("Cortesía", "Comp") : sc.tipoDe(b[8]), code: b[5] ? `··${b[5]}` : null, de: b[2], entraron: b[10], adentro: b[11],
      estado: (["valid", "used", "void", "refunded", "replaced", "pending"].includes(b[3]) ? b[3] : "void") as FilaPuerta["estado"], mesa: b[9] & 1 ? sc.tipoDe(b[8]) : null, cortesia: !!(b[9] & 2), otroDia: null })),
    ...x.r.map((r): FilaPuerta => ({ kind: "rsvp", id: r[0], nombre: r[3], tipo: "RSVP", code: null, de: r[1], entraron: r[4], adentro: r[4], estado: (["going", "attended", "expired", "cancelled"].includes(r[2]) ? r[2] : "cancelled") as FilaPuerta["estado"], mesa: null, cortesia: false, otroDia: null })),
  ];
  useEffect(() => {
    if (t !== "noche") return;
    const x = setTimeout(async () => { const z = await puertaNoche(ctx.sesion, nq.trim()).catch(() => null); if (z?.ok) setNFilas((z as unknown as { filas: FilaListaPuerta[] }).filas); }, 300);
    return () => clearTimeout(x);
  }, [nq, t, ctx.sesion]);

  /* Entrada a mano (boleto encontrado por nombre o código, con motivo) o llegada de un RSVP: el servidor decide igual que con el QR. */
  const entrar = (x: FilaPuerta, n: number, motivo?: string) => start(async () => {
    setErr("");
    const z = (await mandarOLocal(x.kind === "rsvp" ? { sesion: ctx.sesion, tipo: "rsvp", rsvp: x.id, id: uuid(), at: Date.now(), n } : { sesion: ctx.sesion, tipo: "boleto", boleto: x.id, motivo, id: uuid(), at: Date.now(), n, previo: false }, sc)) as Awaited<ReturnType<typeof mandar>>;
    if (!z.ok) { if ("cerrada" in z && z.cerrada) { cerrada(); return; } setErr(bi(z.msg)); return; }
    const resx = "v" in z ? z.v.res : (z as unknown as { res: keyof typeof RESULTADO }).res;
    const R = RESULTADO[resx];
    if (R.tono === "bad" || R.tono === "warn") { const h = QUE_HACER[resx]; setErr(`${bi(R.t)}${"v" in z && z.v.ya ? E2(` · entró por ${puertaNombre(z.v.ya.puerta, es)} a las ${z.v.ya.hora}`, ` · in through ${puertaNombre(z.v.ya.puerta, es)} at ${z.v.ya.hora}`) : ""}${h ? ` · ${bi(h)}` : ""}`); }
    else setToast(x.kind === "rsvp" ? E2(`${n > 1 ? `Llegaron ${n}` : "Llegó"}: ${x.nombre}`, `${n > 1 ? `${n} arrived` : "Arrived"}: ${x.nombre}`) : E2(`Entró: ${x.nombre}${n > 1 ? ` (${n})` : ""}`, `In: ${x.nombre}${n > 1 ? ` (${n})` : ""}`));
    setManual(null);
    if (t === "buscar" && q.trim().length >= 2) {
      const s = sc.enLinea ? await puertaBuscar(ctx.sesion, q.trim()).catch(() => null) : null;
      if (s?.ok) setRes((s as unknown as { filas: FilaPuerta[] }).filas); else if (sc.listo) setRes(filasLocales(await sc.buscar(q.trim())));
    }
    if (sc.enLinea && !sinRed()) refrescarRed(router);
  });
  const ST: Record<string, [string, string, string]> = {
    valid: ["FALTA", "MISSING", "neutral"], used: ["ADENTRO", "INSIDE", "signal"], void: ["ANULADO", "VOIDED", "danger"], refunded: ["DEVUELTO", "REFUNDED", "danger"], replaced: ["QR ANULADO", "QR VOIDED", "danger"],
    pending: ["SE ESTÁ TRANSFIRIENDO", "BEING TRANSFERRED", "danger"], going: ["FALTA", "MISSING", "neutral"], attended: ["LLEGÓ", "ARRIVED", "signal"], expired: ["LLEGA TARDE", "LATE", "pro"], cancelled: ["YA NO VA", "NOT GOING", "danger"],
  };
  const filaDe = (x: FilaPuerta): Fila => {
    const quedan = x.de - x.entraron, vivo = ["valid", "used", "going", "attended", "expired"].includes(x.estado), [a, b, tone] = quedan <= 0 && vivo ? ["ADENTRO", "INSIDE", "signal"] : ST[x.estado] ?? ["", "", "neutral"];
    return { key: `${x.kind}${x.id}`, icon: x.kind === "rsvp" ? "users" : x.mesa ? "drink" : "ticket", t: x.nombre, compact: true, chev: false, dim: !vivo,
      s: [x.numero ? E2(`${x.tipo} · Mesa ${x.numero}`, `${x.tipo} · Table ${x.numero}`) : x.tipo, x.code, x.de > 1 ? E2(`entraron ${x.entraron} de ${x.de}`, `${x.entraron} of ${x.de} in`) : null].filter(Boolean).join(" · "), tag: es ? a : b, tone,
      acts: vivo && quedan > 0 ? (x.kind === "rsvp"
        ? [{ l: E2("Llegó 1", "1 arrived"), v: "primary", icon: "check", onClick: () => entrar(x, 1) }, ...(quedan > 1 ? [{ l: E2(`Llegaron ${quedan}`, `${quedan} arrived`), v: "secondary", onClick: () => entrar(x, quedan) }] : [])]
        : [{ l: E2("Dejar entrar", "Let in"), v: "primary", icon: "check", onClick: () => setManual({ x, motivo: "", n: quedan }) }]) : undefined };
  };
  const manualB = (m: NonNullable<typeof manual>): Bloque[] => {
    const quedan = m.x.de - m.x.entraron;
    return [
      { type: "head", eye: E2("ENTRADA A MANO", "ENTRY BY HAND"), t: m.x.nombre, s: [m.x.tipo, m.x.code].filter(Boolean).join(" · "), onBack: () => setManual(null) },
      ...(ctx.edad > 0 && ctx.pideId ? [{ type: "note", tone: "warn", icon: "shield", t: E2(`Pide ID: ${ctx.edad}+. Si no lo muestra, no entra.`, `Check ID: ${ctx.edad}+. If they cannot show it, no entry.`) } as Bloque] : []),
      { type: "chips", k: E2("¿POR QUÉ ENTRA SIN ESCANEAR?", "WHY ARE THEY GETTING IN WITHOUT A SCAN?"), items: MOTIVOS_MANUAL.map((o) => ({ l: bi(o.l), v: m.motivo === bi(o.l) ? "selected" : "filter", onClick: () => setManual({ ...m, motivo: bi(o.l) }) })) },
      ...(quedan > 1 ? [{ type: "step", t: E2("¿Cuántos entran ahora?", "How many get in now?"), s: E2(`Quedan ${quedan} de ${m.x.de}`, `${quedan} of ${m.x.de} left`), v: String(m.n),
        onM: () => setManual({ ...m, n: Math.max(1, m.n - 1) }), onP: () => setManual({ ...m, n: Math.min(quedan, m.n + 1) }) } as Bloque] : []),
      { type: "acts", items: [{ l: m.n > 1 ? E2(`Entraron ${m.n}`, `${m.n} got in`) : E2("Entró", "Got in"), v: "primary", icon: "check", off: pend || !m.motivo, onClick: () => entrar(m.x, m.n, m.motivo) },
        { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setManual(null) }] },
      { type: "note", tone: "ink", icon: "lock", t: E2("Queda en la auditoría de la puerta: quién lo dejó entrar, por qué y a qué hora.", "It is logged in the door audit: who let them in, why and when.") },
    ];
  };

  const B: Bloque[] = [...avisoSinSenal(sc, es, ahora)];
  if (err) B.push(avisoPanel(err));
  if (toast) B.push({ type: "note", tone: "ok", icon: "check", t: toast });
  if (manual) B.push(...manualB(manual));
  else if (t === "escanear") {
    if (ctx.edad > 0) B.push({ type: "note", tone: "ink", icon: "shield", t: `${ctx.pideId ? E2(`Pide ID: ${ctx.edad}+.`, `Check ID: ${ctx.edad}+.`) : E2(`Evento ${ctx.edad}+.`, `${ctx.edad}+ event.`)} ${ctx.reentrada ? E2("Pueden salir y volver a entrar.", "Re-entry allowed.") : E2("Sin reentrada.", "No re-entry.")}` });
    if (ultimos?.length) B.push({ type: "rows", k: E2("ÚLTIMOS EN LA PUERTA", "LATEST AT THE DOOR"), items: ultimos.map((x): Fila => ({ key: x.id, icon: RESULTADO[x.res].tono === "bad" ? "warning" : "check", t: x.nombre,
      s: lineaUltimo(x, es), m: x.hora, compact: true, chev: false,
      ibg: RESULTADO[x.res].tono === "bad" ? "rgba(192,57,43,.1)" : "rgba(0,229,196,.18)", ifg: RESULTADO[x.res].tono === "bad" ? "var(--tl-danger)" : "var(--tl-open-text)" })) });
  } else if (t === "buscar") {
    B.push({ type: "search", val: q, ph: E2("Nombre, código, orden B- o últimos 4 del teléfono", "Name, code, B- order or last 4 of the phone"), onChange: (v: string) => setQ(v), onClear: () => setQ("") });
    if (res === null) B.push({ type: "note", tone: "info", icon: "search", t: E2("Para quien no trae el QR: búscalo por nombre o por los últimos 4 números del código o del teléfono. Las cortesías salen por el nombre que puso el organizador.", "For anyone without the QR: search by name or by the last 4 digits of the code or phone. Comps show under the name the organizer gave.") });
    else {
      B.push(res.length ? { type: "rows", k: E2(`ENCONTRADOS · ${res.length}`, `FOUND · ${res.length}`), items: res.map(filaDe) } : { type: "empty", icon: "search", t: E2("No hay nadie con eso", "Nobody matches"), s: E2("Revisa cómo se escribe o busca por los últimos 4 números.", "Check the spelling or search by the last 4 digits.") });
      if (res.length) B.push({ type: "note", tone: "info", icon: "search", t: E2("Las cortesías salen por el nombre que puso el organizador. Cada búsqueda queda anotada.", "Comps show under the name the organizer gave. Every search is logged.") });
    }
  } else if (t === "lista" && lista) {
    // Los números de cada filtro: personas esperadas, las que faltan, las que están adentro, con mesa y cortesías (la cabecera ya trae las tres primeras).
    const N: Record<string, number | undefined> = { todos: r.esperados, faltan: r.faltan, adentro: r.adentro, mesa: conteos?.conMesa, cortesias: conteos?.cortesias };
    const F = [["todos", "Todos", "All"], ["faltan", "Faltan", "Missing"], ["adentro", "Adentro", "Inside"], ...(ctx.mesas ? [["mesa", "Con mesa", "With table"]] : []), ["cortesias", "Cortesías", "Comps"], ...(ctx.entry === "rsvp" ? [["rsvp", "RSVP", "RSVP"]] : [])];
    B.push({ type: "chips", items: [...F.map(([k, a, b]) => ({ l: `${es ? a! : b!}${N[k!] != null ? ` · ${N[k!]}` : ""}`, v: f === k ? "selected" : "filter", onClick: () => ir(`?t=lista&f=${k}`) })), ...(ctx.noche ? [{ l: E2("Lista de la noche", "Tonight’s list"), v: "filter", onClick: () => ir("?t=noche") }] : [])] });
    B.push(lista.filas.length ? { type: "rows", k: E2("LISTA", "LIST"), items: lista.filas.map(filaDe) } : { type: "empty", icon: "users", t: E2("Nadie en esta lista", "Nobody on this list"), s: E2("Cambia el filtro o espera a que lleguen.", "Change the filter or wait for people to arrive.") });
    if (lista.siguiente) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir(`?t=lista&f=${f}&c=${encodeURIComponent(lista.siguiente!)}`) }] });
  } else if (t === "noche") {
    B.push({ type: "head", eye: E2("NOCHE · LISTA Y MESAS DE ESTA NOCHE", "NIGHT · TONIGHT’S LIST AND TABLES"), t: E2("Lista de la noche", "Tonight’s list"), s: E2("Busca por nombre o por el código de 4 números que te dicen. Marca cuántos entran.", "Search by name or the 4-digit code they tell you. Mark how many get in."), onBack: () => ir("?t=lista") });
    B.push({ type: "search", val: nq, ph: E2("Nombre o código de 4 números", "Name or 4-digit code"), onChange: (v: string) => setNq(v), onClear: () => setNq("") });
    const L = nFilas ?? noche ?? [];
    B.push(L.length ? { type: "rows", items: L.map((x): Fila => {
      const quedan = x.pax - x.entraron, off = !!x.desde; // S-70 · antes de su momento, apagado y con la hora
      return { key: x.numero, icon: x.k === "lista" ? "users" : "drink", t: x.nombre, s: `${bi(x.svc)} · ${x.pax} ${E2("personas", "people")} · ${E2("llega", "arrives")} ${x.llega}${off ? ` · ${E2("se marca desde las", "can be marked from")} ${x.desde}` : ""}`, compact: true, chev: false,
        tag: E2(`ENTRARON ${x.entraron} DE ${x.pax}`, `${x.entraron} OF ${x.pax} IN`), tone: quedan <= 0 ? "signal" : "neutral",
        acts: quedan > 0 ? [{ l: E2("Entró 1", "1 in"), v: "primary", icon: "check", off, onClick: () => noch(x.numero, 1) }, ...(quedan > 1 ? [{ l: E2(`Entraron ${quedan}`, `${quedan} in`), v: "secondary", off, onClick: () => noch(x.numero, quedan) }] : [])] : undefined };
    }) } : { type: "empty", icon: "users", t: E2("Nadie en la lista de esta noche", "Nobody on tonight’s list"), s: E2("Las listas y mesas de Noche de esta noche salen aquí.", "Tonight’s Night lists and tables show here.") });
  } else if (t === "aforo" && aforo) {
    // 28 · Aforo (en Más): adentro, entraron, salieron, entradas por hora, por puerta y por tipo; el aviso ámbar al 90 % y el rojo al llegar.
    const A = aforo, max = Math.max(1, ...A.horas.map((h) => h.n));
    B.push({ type: "head", eye: hh, t: E2("Aforo", "Capacity"), onBack: () => ir("?t=mas") });
    if (A.r.lleno) B.push({ type: "note", tone: "danger", icon: "users", t: E2(`Llegaste al aforo de hoy (${A.r.aforo}). Deja entrar solo a medida que salgan.`, `You reached today’s capacity (${A.r.aforo}). Only let people in as others leave.`) });
    else if (A.r.alerta) B.push({ type: "note", tone: "warn", icon: "users", t: E2(`Adentro ${A.r.pct} % del aforo (${A.r.adentro} de ${A.r.aforo}). Al llegar a ${A.r.aforo} la puerta deja de marcar entradas.`, `${A.r.pct}% of capacity inside (${A.r.adentro} of ${A.r.aforo}). At ${A.r.aforo} the door stops marking entries.`) });
    B.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("ADENTRO", "INSIDE"), v: String(A.r.adentro), s: A.r.aforo ? `${A.r.pct} %` : E2("sin límite", "no limit"), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("ENTRARON", "CAME IN"), v: String(A.r.entraron), s: E2(`de ${A.r.esperados}`, `of ${A.r.esperados}`) }, { k: E2("SALIERON", "LEFT"), v: String(Math.max(0, A.r.entraron - A.r.adentro)) }] });
    if (A.horas.length) {
      const tope = A.horas.reduce((m, h) => (h.n > m.n ? h : m), A.horas[0]!);
      B.push({ type: "chart", k: E2("ENTRADAS POR HORA", "ENTRIES BY HOUR"), v: String(A.r.entraron), bars: A.horas.map((h, i) => ({ h: `${Math.max(6, Math.round((h.n * 100) / max))}%`, l: h.h.replace(/:00 /, " "), on: i === A.horas.length - 1 })),
        s: E2(`La hora más fuerte: ${tope.h.replace(/:00 /, " ")} (${tope.n}).`, `Busiest hour: ${tope.h.replace(/:00 /, " ")} (${tope.n}).`) });
    }
    B.push(A.puertas.length ? { type: "rows", k: E2("POR PUERTA", "BY DOOR"), items: A.puertas.map((x, i): Fila => ({ key: `p${i}`, icon: "key", t: puertaNombre(x.puerta, es), s: E2(`adentro ${x.adentro}${x.cap ? ` de ${x.cap}` : ""} · rechazados ${x.rechazados}`, `inside ${x.adentro}${x.cap ? ` of ${x.cap}` : ""} · rejected ${x.rechazados}`), r: String(x.entraron), compact: true, chev: false,
      ...(x.cap && x.adentro >= x.cap ? { tag: E2("LLENA", "FULL"), tone: "danger" } : x.cap && x.adentro * 10 >= x.cap * 9 ? { tag: E2("CASI LLENA", "ALMOST FULL"), tone: "pro" } : {}) })) } : { type: "note", tone: "info", icon: "key", t: E2("Todavía nadie entró.", "Nobody has come in yet.") });
    if (A.tipos.length) B.push({ type: "rows", k: E2("POR TIPO", "BY TYPE"), items: A.tipos.map((x, i): Fila => ({ key: `t${i}`, icon: "ticket", t: x.tipo, r: `${x.entraron} / ${x.de}`, compact: true, chev: false })) });
  } else if (t === "mas") {
    // 31 · Más: lo que no es de todos los minutos (la barra trae Escanear, Buscar, Lista y Mesas; el aforo vive en la cabecera y aquí su detalle).
    B.push({ type: "rows", items: [
      { key: "aforo", icon: "building", t: E2("Aforo", "Capacity"), s: r.aforo ? E2(`Adentro ${r.adentro} de ${r.aforo} · por puerta y por hora`, `${r.adentro} of ${r.aforo} inside · by door and by hour`) : E2(`Adentro ${r.adentro} · por puerta y por hora`, `${r.adentro} inside · by door and by hour`), chev: true, onClick: () => ir("?t=aforo") },
      { key: "incid", icon: "warning", t: E2("Incidencias", "Incidents"), s: E2("Duplicado, edad, seguridad, pide devolución", "Duplicate, age, security, refund request"), ...(mas?.incidAbiertas ? { r: String(mas.incidAbiertas) } : {}), chev: true, onClick: () => ir("?t=incid") },
      { key: "equipo", icon: "users", t: E2("Equipo", "Team"), s: E2("Quién está en cada puerta", "Who is at each door"), ...(mas ? { r: String(mas.equipoActivo) } : {}), chev: true, onClick: () => ir("?t=equipo") },
      { key: "cierre", icon: "check", t: E2("Cierre de la noche", "Close the night"), s: E2("Resumen y cerrar tu puerta", "Summary and close your door"), chev: true, onClick: () => ir("?t=cierre") },
      ...(ctx.noche ? [{ key: "noche", icon: "users", t: E2("Lista de la noche", "Tonight’s list"), s: E2("Listas y mesas de Noche", "Night lists and tables"), chev: true, onClick: () => ir("?t=noche") } as Fila] : []),
      { key: "cambiar", icon: "key", t: E2("Cambiar de puerta", "Change door"), s: E2("Volver a tus puertas", "Back to your doors"), chev: true, onClick: () => router.push("/puerta") },
      ...(fij ? [] : [(fijada
      ? { key: "soltar", icon: "lock", t: E2("Soltar la pantalla", "Unpin the screen"), s: E2("La Puerta está fijada en esta pantalla", "The Door is pinned to this screen"), chev: true, onClick: () => { void soltarPantalla().then(() => { setFijada(false); setToast(E2("Pantalla suelta.", "Screen unpinned.")); }); } }
      : { key: "fijar", icon: "lock", t: E2("Fijar la Puerta en esta pantalla", "Pin the Door to this screen"), s: donde === "android_app" ? E2("Nadie sale a otra app mientras escaneas", "Nobody leaves to another app while you scan") : donde === "ios" ? E2("Con Acceso guiado del iPhone", "With iPhone Guided Access") : E2("Cómo hacerlo con tu teléfono", "How to do it with your phone"),
          chev: true, onClick: () => setFij(donde === "android_app" ? "pregunta" : "ayuda") }) as Fila]),
      // 8i · Mi cuenta (Borrar mi cuenta incluido) también desde la puerta abierta.
      { key: "cuenta", icon: "shield", t: E2("Mi cuenta y ajustes", "My account and settings"), s: E2("Tu teléfono, idioma, privacidad y borrar tu cuenta.", "Your phone, language, privacy and deleting your account."), chev: true, onClick: () => router.push("/cuenta/ajustes") },
    ] });
    // 8e · Fijar la Puerta en esta pantalla.
    if (fij === "pregunta") {
      B.push({ type: "note", tone: "info", icon: "lock", t: E2("La Puerta se queda en esta pantalla: nadie sale a otra app ni a Inicio. El teléfono te pide confirmarlo. Para soltarla: mantén tocados Atrás y Recientes a la vez (o lo que diga el aviso del sistema).", "The Door stays on this screen: nobody can leave to another app or Home. Your phone asks you to confirm. To unpin: touch and hold Back and Recents together (or what the system notice says).") });
      B.push({ type: "acts", items: [{ l: E2("Fijar la pantalla", "Pin the screen"), v: "primary", icon: "lock", onClick: () => { setFij(null); void fijarPantalla().then((x) => { if (x === "ok") { setFijada(true); setToast(E2("Pantalla fijada. Confirma en el aviso del teléfono si te lo pide.", "Screen pinned. Confirm in the phone notice if it asks.")); } else setErr(E2("Este teléfono no dejó fijar la pantalla. Revisa en Ajustes › Seguridad › Fijar apps.", "This phone did not allow pinning. Check Settings › Security › App pinning.")); }); } },
        { l: E2("Ahora no", "Not now"), v: "secondary", onClick: () => setFij(null) }] });
    } else if (fij === "ayuda") {
      B.push({ type: "rows", k: donde === "ios" ? E2("EN IPHONE · ACCESO GUIADO", "ON IPHONE · GUIDED ACCESS") : E2("EN ANDROID · FIJAR APPS", "ON ANDROID · APP PINNING"), items: (donde === "ios" ? [
        [E2("1 · Enciéndelo una vez", "1 · Turn it on once"), E2("Ajustes › Accesibilidad › Acceso guiado › actívalo y pon un código.", "Settings › Accessibility › Guided Access › turn it on and set a passcode.")],
        [E2("2 · Fija la Puerta", "2 · Pin the Door"), E2("Con la Puerta abierta, presiona tres veces el botón lateral y toca «Iniciar».", "With the Door open, press the side button three times and tap «Start».")],
        [E2("3 · Para soltarla", "3 · To unpin"), E2("Presiona tres veces el botón lateral, escribe el código y toca «Finalizar».", "Press the side button three times, enter the passcode and tap «End».")],
      ] : [
        [E2("1 · Enciéndelo una vez", "1 · Turn it on once"), E2("Ajustes › Seguridad › Fijar apps (o «Fijar pantalla»).", "Settings › Security › App pinning (or «Screen pinning»).")],
        [E2("2 · Fija la Puerta", "2 · Pin the Door"), E2("Abre Recientes, toca el ícono de la Puerta y elige «Fijar».", "Open Recents, tap the Door icon and choose «Pin».")],
        [E2("3 · Para soltarla", "3 · To unpin"), E2("Mantén tocados Atrás y Recientes a la vez.", "Touch and hold Back and Recents together.")],
      ]).map(([a, b], i): Fila => ({ key: `fj${i}`, icon: "check", t: a!, s: b, chev: false, compact: true })) });
      B.push({ type: "note", tone: "ink", icon: "info", t: donde === "ios" ? E2("Un iPhone no deja que una app se fije sola: Acceso guiado es la forma que trae el teléfono.", "An iPhone does not let an app pin itself: Guided Access is the way the phone offers.") : E2("Con la app To’Latino Puerta de Android, la Puerta se fija sola con un toque.", "With the To’Latino Puerta Android app, the Door pins itself with one tap.") });
      B.push({ type: "acts", items: [{ l: E2("Entendido", "Got it"), v: "secondary", onClick: () => setFij(null) }] });
    }
  } else if (t === "mesas" && mz) {
    // 29 y 30 · Mesas (bloques en Mesas.tsx): la lista de la noche y una mesa con su llegada, su número y lo entregado.
    B.push(...bloquesMesas({ E2, es, M: mz, grupo, filtro: fm, ocupado: pend, deshacer: des, setGrupo, setFiltro: setFm, atras: () => { setGrupo(null); setDes(null); setNm(null); },
      nota: nm, setNota: setNm, guardarNota: (g, x) => run(() => puertaNotaMesa(ctx.sesion, g.id, x), E2("Nota guardada.", "Note saved."), () => { setNm(null); setGrupo(null); }),
      darNumero: (g, n) => {
        const z = mz.zonas.find((x) => x.id === g.mesa);
        if (z?.ocupadas.includes(n) && g.numero !== n) { setErr(E2(`La mesa ${n} ya la tiene otro grupo.`, `Table ${n} is already taken.`)); return; }
        run(() => puertaMesa(ctx.sesion, g.id, n), E2(`Mesa ${n}: ${g.nombre}`, `Table ${n}: ${g.nombre}`));
      },
      llegada: (g) => run(() => puertaLlegadaMesa(ctx.sesion, g.id, g.numero), E2(`Llegó la mesa: ${g.nombre}`, `Table arrived: ${g.nombre}`)),
      pedirDeshacer: (g) => setDes({ id: g.id, motivo: "" }), elegirMotivo: (m) => setDes((d) => (d ? { ...d, motivo: m } : d)), cancelarDeshacer: () => setDes(null),
      confirmarDeshacer: () => { const m = MOTIVOS_DESHACER.find((o) => o.k === des?.motivo); if (des && m) run(() => puertaDeshacerLlegada(ctx.sesion, des.id, m.k), E2("Llegada deshecha.", "Arrival undone."), () => setDes(null)); },
      entregar: (g, i, delta) => void entregarUno(g.id, i, delta) }));
  } else if (t === "incid") {
    B.push({ type: "head", t: E2("Incidencias", "Incidents"), s: E2("Le llega al organizador al momento.", "The organizer gets it right away."), onBack: () => ir("?t=mas") });
    B.push({ type: "chips", k: E2("¿QUÉ PASÓ?", "WHAT HAPPENED?"), items: INCIDENCIAS.map((o) => ({ l: bi(o.l), v: inc.k === o.k ? "selected" : "filter", onClick: () => setInc({ ...inc, k: o.k }) })) });
    if (inc.k === "seguridad") B.push({ type: "note", tone: "danger", icon: "emergency", t: E2("Si alguien está en peligro, llama al 911 primero.", "If someone is in danger, call 911 first."), cta: E2("Llamar al 911", "Call 911"), onCta: () => { location.href = "tel:911"; } });
    B.push({ type: "field", k: E2("QUÉ PASÓ · EN UNA LÍNEA", "WHAT HAPPENED · ONE LINE"), val: inc.nota, area: true, rows: 2, max: 300, count: `${inc.nota.length}/300`, onChange: (v: string) => setInc({ ...inc, nota: v.slice(0, 300) }) });
    B.push({ type: "field", k: E2("CÓDIGO DEL BOLETO · OPCIONAL", "TICKET CODE · OPTIONAL"), val: inc.code, ph: "TL-ABC-2345", onChange: (v: string) => setInc({ ...inc, code: v.toUpperCase().slice(0, 11), tid: "" }) });
    B.push({ type: "acts", items: [{ l: E2("Avisar al organizador", "Tell the organizer"), v: "primary", icon: "bell", off: pend || !inc.k, onClick: () => run(() => puertaIncidencia(ctx.sesion, inc.k, inc.nota, inc.code || null, inc.tid || null), E2("Listo: el organizador ya lo sabe.", "Done: the organizer knows."), () => setInc({ k: "", nota: "", code: "", tid: "" })) }] });
    B.push({ type: "note", tone: "ink", icon: "lock", t: E2("No subas fotos de identificaciones: la puerta revisa el ID en persona y no lo guarda.", "Do not upload photos of IDs: the door checks ID in person and does not keep it.") });
    if (incid?.length) B.push({ type: "rows", k: E2("DE ESTA FECHA", "FOR THIS DATE"), items: incid.map((x): Fila => { const T = textoIncidencia(x, es); return { key: x.id, icon: T.icon, t: T.t,
      s: T.s, m: x.hora, tag: x.st === "open" ? E2("ABIERTA", "OPEN") : E2("CERRADA", "CLOSED"), tone: x.st === "open" ? "pro" : "neutral", compact: true, chev: false }; }) });
  } else if (t === "equipo") {
    // 33 · Equipo: cada puerta es un teléfono (desde cuándo, cuántos dejó entrar, lo que subió sin conexión y si el negocio lo quitó). Sin chat (fuera de V1).
    B.push({ type: "head", t: E2("Equipo", "Team"), s: E2("Quién está en cada puerta y cuántos dejó entrar.", "Who is at each door and how many they let in."), onBack: () => ir("?t=mas") });
    B.push(equipo?.length ? { type: "rows", items: equipo.map((x): Fila => ({ key: x.sesion, icon: "key", t: `${x.nombre}${x.sesion === ctx.sesion ? E2(" (tú)", " (you)") : ""}`,
      s: `${puertaNombre(x.puerta, es)} · ${E2("desde", "since")} ${x.desde}${x.ultimo ? E2(` · último ${x.ultimo}`, ` · last ${x.ultimo}`) : ""}${x.sinConexion ? E2(` · ${x.sinConexion} sin conexión`, ` · ${x.sinConexion} offline`) : ""}${x.repetidos ? E2(` · ${x.repetidos} repetidos`, ` · ${x.repetidos} repeated`) : ""}`,
      r: String(x.entradas), tag: x.activa ? E2("EN LA PUERTA", "AT THE DOOR") : x.cerradaPor === "revoked" ? E2("REVOCADA", "REVOKED") : E2("CERRÓ", "CLOSED"), tone: x.activa ? "signal" : x.cerradaPor === "revoked" ? "danger" : "neutral", compact: true, chev: false })) } : { type: "empty", icon: "users", t: E2("Solo tú", "Just you"), s: "" });
    B.push({ type: "note", tone: "info", icon: "users", t: E2("El chat entre porteros llega después de abrir. Por ahora, lo urgente va por «Incidencias».", "Chat between door staff comes after launch. For now, urgent things go through “Incidents”.") });
  } else if (t === "cierre" && cierre) {
    // 34 · Cierre: el resumen de la noche, lo de SU puerta, y cerrar (sube todo lo que haya sin subir y borra la lista del teléfono).
    const C = cierre, esperan = C.boletos + C.cortesias + C.rsvp, pct = esperan > 0 ? Math.round((C.llegaron * 100) / esperan) : 0;
    B.push({ type: "head", eye: hh, t: E2("Cierre de la noche", "Close the night"), s: `${bi(ctx.titulo)} · ${diaCorto(ctx.dia, es)}`, onBack: () => ir("?t=mas") });
    B.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("ENTRARON", "CAME IN"), v: String(C.entraron), s: esperan > 0 ? `${pct} %` : undefined, bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("BOLETOS", "TICKETS"), v: String(C.boletos + C.cortesias) }, { k: E2("NO VINIERON", "NO-SHOWS"), v: String(C.noVinieron) }] });
    B.push({ type: "rows", k: E2(`TU PUERTA · ${puertaNombre(ctx.puerta, es).toUpperCase()}`, `YOUR DOOR · ${puertaNombre(ctx.puerta, es).toUpperCase()}`), items: [
      { key: "t1", icon: "key", t: E2("Dejaste entrar", "You let in"), s: mia?.tuPuerta ? E2(`Desde las ${mia.tuPuerta.desde}`, `Since ${mia.tuPuerta.desde}`) : undefined, r: String(mia?.tuPuerta?.entradas ?? 0), compact: true, chev: false },
      { key: "t2", icon: "wifi", t: E2("Escaneos sin conexión", "Offline scans"), s: sc.porSubir > 0 ? E2(`${sc.porSubir} por subir`, `${sc.porSubir} to upload`) : E2("Todos subidos", "All uploaded"), r: String(mia?.tuPuerta?.sinConexion ?? 0), compact: true, chev: false }] });
    B.push({ type: "rows", k: E2("TODA LA NOCHE", "THE WHOLE NIGHT"), items: ([
      [E2("Cortesías", "Comps"), String(C.cortesias), "heart"], ...(C.rsvp ? [["RSVP", String(C.rsvp), "users"]] : []), [E2("Entradas a mano", "Entries by hand"), String(mia?.aMano ?? 0), "edit"], [E2("Rechazados", "Rejected"), String(C.rechazados), "ban"],
      [E2("Intentaron entrar otra vez", "Tried to get in again"), String(C.repetidos), "warning"], ...(mia && mia.mesas.total ? [[E2("Mesas que llegaron", "Tables that arrived"), `${mia.mesas.llegaron} / ${mia.mesas.total}`, "drink"]] : []),
      [E2("Incidencias", "Incidents"), String(C.incid), "info"]] as [string, string, string][]).map(([t, r, icon]): Fila => ({ key: t, icon, t, r, compact: true, chev: false, ...(icon === "info" ? { onClick: () => ir("?t=incid"), chev: true } : {}) })) });
    if (sc.porSubir > 0) B.push({ type: "note", tone: "warn", icon: "wifi", t: E2(`Tienes ${sc.porSubir} escaneos sin subir. Al cerrar se suben primero; sin señal, la puerta no se cierra (se perderían).`, `You have ${sc.porSubir} scans not uploaded. Closing uploads them first; without signal the door does not close (they would be lost).`) });
    else B.push({ type: "note", tone: "ok", icon: "check", t: E2("Todo subido: 0 escaneos por subir. Ya puedes cerrar.", "All uploaded: 0 scans left. You can close now.") });
    B.push({ type: "acts", items: [{ l: E2("Cerrar mi puerta", "Close my door"), v: "primary", icon: "check", off: pend, onClick: () => {
      if (!window.confirm(E2("¿Cerrar tu puerta? Ya no podrás escanear en esta sesión.", "Close your door? You will not be able to scan in this session."))) return;
      run(async () => {
        // 6h · Primero sube lo escaneado sin señal; después se cierra y no queda nada de esta puerta en el teléfono.
        if (!(await sc.cerrar())) return { ok: false, msg: { es: "Sin señal: sube tus escaneos antes de cerrar. Busca señal y vuelve a tocar «Cerrar mi puerta».", en: "No signal: upload your scans before closing. Find signal and tap “Close my door” again." } };
        return puertaCerrar(ctx.sesion);
      }, E2("Cerraste tu puerta.", "You closed your door."), () => router.push("/puerta"));
    } }] });
    B.push({ type: "note", tone: "ink", icon: "lock", t: E2("Al cerrar se borra la lista de este teléfono. El reporte completo y la exportación los tiene el organizador en su panel.", "Closing wipes the list from this phone. The organizer has the full report and the export in their panel.") });
  }
  // Una entrega (+1) o su contramovimiento (−1): la base responde con lo que lleva y lo que le toca (nunca pasa del tope ni baja de 0); no recarga la pantalla.
  async function entregarUno(boleto: string, i: number, delta: 1 | -1) {
    const e = mz?.grupos.find((x) => x.id === boleto)?.entregas[i];
    if (!e) return;
    setErr("");
    const z = await puertaEntregar(ctx.sesion, uuid(), boleto, e.tipo, delta).catch(() => null);
    if (!z) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!z.ok) { if (z.cerrada) { cerrada(); return; } setErr(bi(z.msg)); return; }
    const { dados, de } = z as unknown as { dados: number; de: number };
    setMz((m) => (m ? { ...m, grupos: m.grupos.map((g) => (g.id === boleto ? { ...g, entregas: g.entregas.map((y, j) => (j === i ? { ...y, dados, de } : y)) } : g)) } : m));
  }
  async function noch(numero: string, n: number) {
    setErr("");
    const z = await mandar({ sesion: ctx.sesion, tipo: "noche", noche: numero, n, id: uuid(), at: Date.now() });
    if (!z.ok) { if ("cerrada" in z && z.cerrada) { cerrada(); return; } setErr(bi(z.msg)); return; }
    setToast(E2("Listo.", "Done.")); const s = await puertaNoche(ctx.sesion, nq.trim()).catch(() => null); if (s?.ok) setNFilas((s as unknown as { filas: FilaListaPuerta[] }).filas);
  }

  const escanea = t === "escanear" && !manual, libre = ctx.entry === "free";
  const tabs = [...(ctx.entry !== "rsvp" ? [{ id: "escanear", label: libre ? E2("CONTAR", "COUNT") : E2("ESCANEAR", "SCAN"), icon: libre ? "plus" : "grid" }] : []), { id: "buscar", label: E2("BUSCAR", "SEARCH"), icon: "search" },
    { id: "lista", label: E2("LISTA", "LIST"), icon: "users" }, { id: "mesas", label: E2("MESAS", "TABLES"), icon: "drink" }, { id: "mas", label: E2("MÁS", "MORE"), icon: "more" }];
  // La barra aprobada (plan §10): Escanear · Buscar · Lista · Mesas · Más. El aforo va en la cabecera y su detalle, la lista de la noche y lo demás cuelgan de Más o de Lista.
  const activa = ["aforo", "incid", "equipo", "cierre", "noche"].includes(t) ? (t === "noche" ? "lista" : "mas") : t;
  const nav = (
    <div style={{ position: "fixed", insetInline: 0, bottom: 0, zIndex: 40 }}>
      <BottomNav items={tabs} active={activa} onChange={(id: string) => { setManual(null); setErr(""); ir(`?t=${id}`); }} homeIndicator={false} translucent={false} />
    </div>);
  // «Reportar» / «Avisar al organizador» desde un veredicto rojo: la incidencia de ese tipo, con el código del boleto ya puesto.
  // Desde un veredicto: el boleto va por su id (el veredicto solo trae los últimos 4 del código, que es lo que se ve en el campo).
  const reportar = (kind: "duplicado" | "devolucion" | "otro", code: string | null, boleto: string | null) => { setInc({ k: kind, nota: "", code: code ? `··${code}` : "", tid: boleto ?? "" }); ir("?t=incid"); };
  // 24 · «Volvió la señal»: lo que subió la cola, lo que chocó (el mismo boleto por dos puertas: cuenta el primero y la incidencia ya está abierta)
  // y lo que cambió mientras no había señal. Se queda hasta «Seguir escaneando».
  const pz = escanea ? sc.puesta ?? null : null;
  const lado = (l: LadoChoque) => l.aqui ? E2(`aquí ${l.hora}${l.sinSenal ? " sin conexión" : ""}`, `here ${l.hora}${l.sinSenal ? " offline" : ""}`)
    : E2(`Puerta ${puertaNombre(l.puerta, es)} ${l.hora}${l.quien ? ` (${l.quien})` : ""}`, `${puertaNombre(l.puerta, es)} door ${l.hora}${l.quien ? ` (${l.quien})` : ""}`);
  const cambio = (n: number, uno: Bi, varios: Bi) => (n === 1 ? bi(uno) : bi(varios)).replace("{n}", String(n));
  const puestaB: Bloque[] = !pz ? [] : [
    { type: "head", eye: E2(`PUESTA AL DÍA · ${horaAhora(ctx.tz, pz.hora)}`, `CATCH-UP · ${horaAhora(ctx.tz, pz.hora)}`), t: E2("Volvió la señal", "The signal is back"),
      s: E2("Subimos lo que escaneaste sin conexión y bajamos lo que cambió.", "We uploaded what you scanned offline and downloaded what changed."), onBack: sc.cerrarPuesta },
    { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("SUBIDOS", "UPLOADED"), v: String(pz.subidos), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("ACEPTADOS", "ACCEPTED"), v: String(pz.aceptados) },
      { k: E2("REPETIDOS", "REPEATED"), v: String(pz.repetidos), ...(pz.repetidos ? { sFg: "var(--tl-danger)", s: E2("revisar", "review") } : {}) }] },
    ...(pz.choques.length ? [{ type: "rows" as const, k: E2("LO QUE CHOCÓ", "WHAT CLASHED"), items: pz.choques.map((x): Fila => ({ key: x.id, icon: "ticket", ibg: "rgba(192,57,43,.1)", ifg: "var(--tl-danger)",
      t: E2(`${x.nombre} entró dos veces`, `${x.nombre} got in twice`), s: E2(`${lado(x.primero)} y ${lado(x.repetido)}. Cuenta la primera.`, `${lado(x.primero)} and ${lado(x.repetido)}. The first one counts.`),
      tag: E2("INCIDENCIA", "INCIDENT"), tone: "danger", chev: false })) }] : []),
    ...filasNoContaron(pz.noContaron, es, ctx.tz),
    ...(pz.cambios && pz.cambios.devueltos + pz.cambios.transferidos + pz.cambios.vendidos > 0 ? [{ type: "rows" as const, k: E2("LO QUE CAMBIÓ MIENTRAS TANTO", "WHAT CHANGED MEANWHILE"), items: [
      ...(pz.cambios.devueltos ? [{ key: "a", icon: "ban", t: cambio(pz.cambios.devueltos, { es: "1 boleto devuelto", en: "1 ticket refunded" }, { es: "{n} boletos devueltos", en: "{n} tickets refunded" }), s: E2("Ya no entra: tu lista lo sabe.", "No longer valid: your list knows."), compact: true, chev: false }] : []),
      ...(pz.cambios.transferidos ? [{ key: "b", icon: "share", t: cambio(pz.cambios.transferidos, { es: "1 boleto transferido", en: "1 ticket transferred" }, { es: "{n} boletos transferidos", en: "{n} tickets transferred" }), s: E2("El QR viejo ya no vale.", "The old QR is no longer valid."), compact: true, chev: false }] : []),
      ...(pz.cambios.vendidos ? [{ key: "d", icon: "ticket", t: cambio(pz.cambios.vendidos, { es: "1 boleto vendido", en: "1 ticket sold" }, { es: "{n} boletos vendidos", en: "{n} tickets sold" }), s: E2("Ya están en tu lista.", "They are on your list now."), compact: true, chev: false }] : []),
    ] as Fila[] }] : []),
    { type: "note", tone: "ink", icon: "lock", t: E2("El servidor tiene la última palabra: lo repetido no cuenta dos veces en el aforo y el organizador ya lo ve.", "The server has the last word: repeats do not count twice toward capacity and the organizer already sees it.") },
    { type: "acts", items: [{ l: E2("Seguir escaneando", "Keep scanning"), v: "primary", icon: "grid", onClick: sc.cerrarPuesta }] },
  ];
  const u0 = ultimos?.[0];
  const ultimo0 = u0 ? { t: `${u0.nombre} · ${u0.dir === "out" && u0.res === "valid" ? E2("SALIÓ", "OUT") : es ? RESULTADO[u0.res].t.es : RESULTADO[u0.res].t.en}`, s: u0.hora, tono: u0.dir === "out" && u0.res === "valid" ? ("warn" as const) : RESULTADO[u0.res].tono } : null;
  // Escanear: pantalla completa, oscura y sin desplazar (las pantallas aprobadas 06 a 21 de /diseno-puerta); la barra de abajo sigue siendo la de la puerta.
  if (escanea && !libre && !pz) return (
    <>
      <Escanear sesion={ctx.sesion} es={es} reentrada={ctx.reentrada} libre={false} puerta={ctx.puerta} tz={ctx.tz} cierre={ctx.cierre} onCerrada={cerrada} onBuscar={() => ir("?t=buscar")} onReportar={reportar} local={sc}
        marco={{ evento: bi(ctx.titulo), edad: ctx.edad, pideId: ctx.pideId, r, estado: <EstadoPuerta x={sc} es={es} />, ultimo0 }} />
      {nav}
    </>);
  const kp = [kpiOscuro(E2("ADENTRO", "INSIDE"), String(r.adentro), r.aforo ? E2(`de ${r.aforo}`, `of ${r.aforo}`) : E2("sin límite", "no limit"), r.lleno ? "bad" : r.alerta ? "warn" : undefined),
    kpiOscuro(E2("FALTAN", "TO COME"), String(r.faltan), E2(`de ${r.esperados}`, `of ${r.esperados}`)), kpiOscuro(E2("RECHAZADOS", "REJECTED"), String(r.rechazados), r.repetidos ? E2(`${r.repetidos} ya ${r.repetidos === 1 ? "había" : "habían"} entrado`, `${r.repetidos} already in`) : undefined)];
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Cabeza eye={`${E2("PUERTA", "DOOR")} ${puertaNombre(ctx.puerta, es).toUpperCase()} · ${ctx.negocioNombre.toUpperCase()}`} t={bi(ctx.titulo)} kpis={kp}>
        <EstadoPuerta x={sc} es={es} />
        {escanea && !pz ? <Escanear sesion={ctx.sesion} es={es} reentrada={ctx.reentrada} libre={libre} puerta={ctx.puerta} tz={ctx.tz} cierre={ctx.cierre} onCerrada={cerrada} onCambio={() => { /* la cabecera llega por SSE */ }} local={sc} /> : null}
      </Cabeza>
      {pz ? <Hoja pb={110}><PanelBloques bloques={puestaB} h1={22} /></Hoja> : B.length ? <Hoja pb={110}><PanelBloques bloques={B} h1={22} /></Hoja> : <span style={{ flex: 1, minHeight: 90 }} />}
      {nav}
    </div>);
}
