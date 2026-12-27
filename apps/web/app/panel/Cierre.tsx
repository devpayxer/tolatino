"use client";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { Propuesta } from "@/lib/cierre-citas";
import { cuantas, MOTIVO_CIERRE, MOTIVO_TIPO, SALIDA_L, totalFuera, type CuentaFuera, type FueraVista, type ListaFuera } from "@/lib/cierre-txt";
import { usd } from "@/lib/dinero-comun";
import type { Res } from "./acciones";
import { cierreCancelar, cierreDecidir, cierreLista, cierreProponerVista } from "./acciones-cierre";
import type { Ctx } from "./Panel";

/* 24 dic (CIT-3 y Belleza pieza A; docs/diseno/plan/belleza-cierre.md) · La hoja del panel «Resolver»: se abre sola si lo que se guardó dejó reservas sin resolver, y desde Hoy. El servidor decide
   qué entra, qué salida tiene cada una y quién puede; aquí solo se enseña y se manda. Para una lista larga: «Proponer otra hora a todas» (antes → después, y se confirma) y «Cancelar todas y avisar». */
const Icon = UI.Icon as ComponentType<any>;

type Respuesta = { ok: boolean; mensaje?: { es: string; en: string }; dentro?: unknown };
export type AlGuardar = (f: () => Promise<Respuesta>, ok?: string | ((r: any) => string | undefined), after?: (r: any) => void, cierra?: boolean) => Promise<boolean>;

/* Envuelve a toda acción que puede dejar una reserva sin resolver: el servidor guarda siempre. Si algo quedó dentro se abre «Resolver»; a quien no puede ver las reservas se le dice cuántas son (regla 8). */
export function useGuardaHorario(run: Ctx["run"], setUi: Ctx["setUi"]): AlGuardar {
  return useCallback<AlGuardar>((f, ok, after) => run(async () => (await f()) as Res, ok, (r: Respuesta) => {
    after?.(r);
    const x = r.dentro as ListaFuera | undefined;
    if (x?.lista?.length) setUi({ resolver: true });
    else if (x && x.lista === null && totalFuera(x.n)) setUi({ quedanN: x.n });
  }), [run, setUi]);
}

const DET = { cita: "cita", mesa: "rsv", visita: "vis" } as const;
const MOTIVO_GENERAL = { es: "No podremos atenderte en esa reserva.", en: "We will not be able to take that booking." };
function filaDe(c: Ctx, x: FueraVista): Fila {
  const { E2, es } = c, l = es ? "es" : "en";
  const que = x.motor === "mesa" ? E2(`mesa para ${x.personas ?? 1}`, `table for ${x.personas ?? 1}`) : x.que ? x.que[l] : x.motor === "visita" ? E2("visita", "visit") : E2("cita", "booking");
  return { key: x.clave, t: `${x.dia[l]} · ${x.hora}`, s: `${[x.quien, que, x.dep > 0 ? `${E2("depósito", "deposit")} ${usd(x.dep)}` : ""].filter(Boolean).join(" · ")}. ${MOTIVO_TIPO[x.tipo][l]}.`, chev: false, tag: x.espera ? E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY") : x.st !== "ok" ? E2("SOLICITUD", "REQUEST") : null, tone: "neutral" };
}

function Hoja({ c, titulo, onCerrar, children }: { c: Ctx; titulo: string; onCerrar: () => void; children: ReactNode }) {
  const { E2, desk } = c;
  return (
    <div onClick={onCerrar} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.45)", display: "flex", alignItems: desk ? "flex-start" : "flex-end", justifyContent: "center", paddingTop: desk ? 70 : 0, boxSizing: "border-box", animation: "d2Fade .2s ease-out" }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()} className="d2hs" style={{ width: "100%", maxWidth: desk ? 560 : "100%", maxHeight: "88%", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "26px 26px 0 0", padding: "16px 20px 24px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14, animation: "d2Up .25s ease-out" }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <span role="button" tabIndex={0} aria-label={E2("Cerrar", "Close")} onClick={onCerrar} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onCerrar(); } }} style={{ width: 32, height: 32, borderRadius: 10, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="close" size={15} strokeWidth={2} /></span>
        </div>
        {children}
      </div>
    </div>
  );
}

type Lista = Awaited<ReturnType<typeof cierreLista>>;
type Hecha = { clave: string; ok: boolean; msg?: { es: string; en: string } };
function Resolver({ c }: { c: Ctx }) {
  const { d, E2, es } = c, l = es ? "es" : "en";
  const [L, setL] = useState<Lista | undefined>(undefined);
  const [abierta, setAbierta] = useState<string | null>(null); // la clave que pide motivo, o "todas"
  const [pasa, setPasa] = useState<{ clave: string; a: string | null } | null>(null); // a quién se le pasa
  const [vista, setVista] = useState<{ claves: string[]; P: Propuesta[] | null | undefined } | null>(null); // «Proponer otra hora»: antes → después, sin mandar nada todavía
  const [motivo, setMotivo] = useState("");
  const [fallas, setFallas] = useState<Record<string, { es: string; en: string }>>({});
  const cargar = useCallback(() => cierreLista(d.id).then(setL, () => setL(null)), [d.id]);
  useEffect(() => { void cargar(); }, [cargar]);
  const cerrar = () => c.setUi({ resolver: false });
  const filas = L?.lista ?? [];
  const general = useRef(false); if (filas.some((x) => x.tipo !== "hora")) general.current = true; // el título no cambia al resolver la última
  const deHorario = !general.current;
  const titulo = vista ? E2("Otra hora para cada una", "Another time for each one") : deHorario ? E2("Reservas en días que cierras", "Bookings on days you close") : E2("Reservas por decidir", "Bookings to sort out");
  const sugerido = (cuales: FueraVista[]) => (cuales.every((x) => x.tipo === "hora") ? MOTIVO_CIERRE[l] : MOTIVO_GENERAL[l]);
  const abrir = (k: string | null, cuales: FueraVista[] = []) => { setAbierta(k); setPasa(null); if (k) setMotivo(sugerido(cuales)); };
  const cancelables = filas.filter((x) => x.salidas.includes("cancelar")), movibles = filas.filter((x) => x.salidas.includes("mover"));
  const vuelve = cancelables.filter((x) => x.st === "ok").reduce((s, x) => s + x.dep, 0);
  /* Una por una: la que no se pudo se queda en la lista con su porqué. */
  const manda = (f: () => ReturnType<typeof cierreDecidir>, listo: string) => void c.run(
    () => f() as Promise<Res>,
    (r: { hechas: Hecha[] }) => (r.hechas.every((h) => h.ok) ? listo : E2("Algunas no se pudieron. Mira el motivo en la lista.", "Some did not work. See why in the list.")),
    (r: { hechas: Hecha[] }) => { setFallas(Object.fromEntries(r.hechas.filter((h) => !h.ok && h.msg).map((h) => [h.clave, h.msg!]))); abrir(null); setVista(null); },
  ).then(cargar);
  const cancelar = (cuales: FueraVista[]) => manda(() => cierreCancelar(d.id, cuales.map((x) => x.clave), motivo), E2("Listo. Ya se les avisó.", "Done. They have been told."));
  const proponer = (claves: string[]) => {
    abrir(null); setVista({ claves, P: undefined });
    void cierreProponerVista(d.id, claves).then((P) => setVista({ claves, P }), () => setVista({ claves, P: null }));
  };
  const pideMotivo = (si: string, no: string, confirma: () => void): Bloque[] => [
    { type: "field", area: true, rows: 3, max: 200, k: E2("MOTIVO · LO LEE EL CLIENTE", "REASON · THE CLIENT READS IT"), val: motivo, count: `${motivo.length}/200`, onChange: (v) => setMotivo(v.slice(0, 200)) },
    { type: "acts", items: [{ l: si, v: "danger", icon: "close", off: c.pending || motivo.trim().length < 4, onClick: confirma }, { l: no, v: "secondary", icon: null, onClick: () => abrir(null) }] },
  ];

  const bloques: Bloque[] = [{ type: "head", t: titulo, s: !vista && L?.lista?.length ? cuantas(L.n)[l] : undefined }];
  if (L === undefined) bloques.push({ type: "note", tone: "info", icon: "clock", t: E2("Cargando…", "Loading…") });
  else if (L === null) bloques.push({ type: "note", tone: "warn", icon: "warning", t: E2("No se pudo cargar la lista.", "The list could not load."), cta: E2("Otra vez", "Try again"), onCta: () => { setL(undefined); void cargar(); } });
  else if (vista) {
    const volver = { l: E2("Volver", "Back"), v: "secondary" as const, icon: null, onClick: () => setVista(null) };
    if (vista.P === undefined) bloques.push({ type: "note", tone: "info", icon: "clock", t: E2("Buscando la primera hora libre de cada una…", "Finding the first open time for each one…") }, { type: "acts", items: [volver] });
    else if (vista.P === null) bloques.push({ type: "note", tone: "warn", icon: "warning", t: E2("No se pudieron buscar las horas.", "The times could not be loaded."), cta: E2("Otra vez", "Try again"), onCta: () => proponer(vista.claves) }, { type: "acts", items: [volver] });
    else {
      const con = vista.P.filter((p) => p.hora), sin = vista.P.length - con.length;
      bloques.push({ type: "rows", items: vista.P.map((p): Fila => ({ key: p.clave, chev: false, t: `${p.quien || E2("Cliente", "Client")} · ${p.hora ? `${p.dia![l]} · ${p.l}` : E2("sin hora libre", "no open time")}`,
        s: `${E2("Antes", "Was")}: ${p.antes.dia[l]} · ${p.antes.hora}.${p.con ? ` ${E2("Con", "With")} ${p.con}.` : ""}${p.no ? ` ${p.no[l]}` : ""}`, tag: p.hora ? null : E2("SIGUE POR DECIDIR", "STILL TO DECIDE"), tone: "neutral" })) });
      if (sin) bloques.push({ type: "note", tone: "warn", icon: "warning", t: sin === 1 ? E2("A 1 no le queda hora: sigue en la lista.", "1 has no open time: it stays on the list.") : E2(`A ${sin} no les queda hora: siguen en la lista.`, `${sin} have no open time: they stay on the list.`) });
      if (con.length) bloques.push({ type: "note", tone: "info", icon: "bell", t: E2("Cada persona recibe la propuesta y la contesta. Todavía no se mandó nada.", "Each person gets the proposal and answers it. Nothing has been sent yet.") });
      bloques.push({ type: "acts", items: [...(con.length ? [{ l: con.length === 1 ? E2("Mandar 1 propuesta", "Send 1 proposal") : E2(`Mandar ${con.length} propuestas`, `Send ${con.length} proposals`), v: "primary" as const, icon: "check", off: c.pending, onClick: () => manda(() => cierreDecidir(d.id, con.map((p) => ({ clave: p.clave, que: "mover" as const, hora: p.hora }))), E2("Propuestas mandadas. Falta que contesten.", "Proposals sent. Waiting for their replies.")) }] : []), volver] });
    }
  } else if (!totalFuera(L.n)) bloques.push({ type: "note", tone: "ok", icon: "check", t: E2("Ya no queda ninguna por resolver.", "Nothing left to sort out.") });
  else {
    if (filas.length > 1 && abierta !== "todas") {
      const todas = [
        ...(movibles.length > 1 ? [{ l: E2("Proponer otra hora a todas", "Propose a new time to all"), v: "primary" as const, icon: "clock", off: c.pending, onClick: () => proponer(movibles.map((x) => x.clave)) }] : []),
        ...(cancelables.length > 1 ? [{ l: E2("Cancelar todas y avisar", "Cancel all and notify"), v: "secondary" as const, icon: "close", off: c.pending, onClick: () => abrir("todas", cancelables) }] : []),
      ];
      if (todas.length) bloques.push({ type: "acts", items: todas });
    }
    if (abierta === "todas") {
      const fuera = filas.length - cancelables.length;
      bloques.push({ type: "note", tone: "warn", icon: "warning", t: `${E2(`Se cancelan ${cancelables.length} y se avisa a cada persona.`, `${cancelables.length} are cancelled and each person is told.`)}${vuelve > 0 ? E2(` Vuelven ${usd(vuelve)} en depósitos.`, ` ${usd(vuelve)} in deposits goes back.`) : ""}${fuera ? E2(` ${fuera} no ${fuera === 1 ? "entra" : "entran"}: ${fuera === 1 ? "sigue" : "siguen"} en la lista.`, ` ${fuera} ${fuera === 1 ? "is" : "are"} not included and ${fuera === 1 ? "stays" : "stay"} on the list.`) : ""}` },
        ...pideMotivo(E2("Sí, cancelar todas", "Yes, cancel all"), E2("No, mantenerlas", "No, keep them"), () => cancelar(cancelables)));
    }
    for (const x of filas) {
      const puede = (q: FueraVista["salidas"][number]) => x.salidas.includes(q);
      bloques.push({ type: "rows", items: [{ ...filaDe(c, x), acts: [
        ...(puede("pasar") ? [{ l: E2("Pasar a otra persona", "Hand to someone else"), v: "secondary", icon: null, off: c.pending, onClick: () => { abrir(null); setPasa({ clave: x.clave, a: x.aQuien.length === 1 ? x.aQuien[0]!.id : null }); } }] : []),
        // Si es el horario, la hora se elige a mano en el detalle; si falta la persona, se busca la primera libre con quien sí puede.
        ...(puede("mover") ? [{ l: E2("Proponer otra hora", "Propose another time"), v: "secondary", icon: null, off: c.pending, onClick: () => { if (x.tipo !== "hora") return proponer([x.clave]); c.setUi({ resolver: false }); c.nav(`/panel/${d.id}/hoy?det=${DET[x.motor]}:${x.numero}`); } }] : []),
        ...(puede("cancelar") ? [{ l: SALIDA_L[x.salida][l], v: "secondary", icon: null, off: c.pending, onClick: () => abrir(x.clave, [x]) }] : []),
        ...(puede("igual") ? [{ l: E2("La atiendo igual", "I will still take it"), v: "soft", icon: null, off: c.pending, onClick: () => manda(() => cierreDecidir(d.id, [{ clave: x.clave, que: "igual" }]), E2("Anotado: la atiendes igual.", "Noted: you’ll still take it.")) }] : []),
      ] }] });
      if (x.sinCobros) bloques.push({ type: "note", tone: "info", icon: "lock", t: E2("Tiene un depósito: la cancela quien tiene el permiso de Cobros", "It has a deposit: someone with the Payouts permission cancels it") });
      if (x.bloqueo) bloques.push({ type: "note", tone: "info", icon: "info", t: x.bloqueo[l] });
      const mal = fallas[x.clave] ?? x.error;
      if (mal) bloques.push({ type: "note", tone: "danger", icon: "warning", t: mal[l] });
      if (pasa?.clave === x.clave) {
        const quien = x.aQuien.find((p) => p.id === pasa.a);
        bloques.push({ type: "chips", k: E2("LIBRE A ESA HORA", "FREE AT THAT TIME"), items: x.aQuien.map((p) => ({ l: p.nombre, v: pasa.a === p.id ? "selected" : "filter", onClick: () => setPasa({ clave: x.clave, a: p.id }) })) },
          { type: "acts", items: [{ l: quien ? E2(`Pasar a ${quien.nombre} y avisar`, `Hand to ${quien.nombre} and notify`) : E2("Elige a quién", "Choose who"), v: "primary", icon: "check", off: c.pending || !quien, onClick: () => manda(() => cierreDecidir(d.id, [{ clave: x.clave, que: "pasar", a: quien!.id }]), E2(`Listo: la tiene ${quien!.nombre}.`, `Done: ${quien!.nombre} has it.`)) }, { l: "No", v: "secondary", icon: null, onClick: () => setPasa(null) }] });
      }
      if (abierta === x.clave) bloques.push(...pideMotivo(E2("Sí, cancelar y avisar", "Yes, cancel and notify"), E2("No, mantenerla", "No, keep it"), () => cancelar([x])));
    }
  }
  return <Hoja c={c} titulo={titulo} onCerrar={cerrar}><PanelBloques bloques={bloques} h1={20} /></Hoja>;
}

/* Regla 8 · Quien no tiene «Hoy y pedidos» guarda igual y ve cuántas quedan, sin nombres. */
function Quedan({ c, n }: { c: Ctx; n: CuentaFuera }) {
  const { E2, es } = c, cerrar = () => c.setUi({ quedanN: null }), titulo = E2("Se guardó", "Saved");
  return <Hoja c={c} titulo={titulo} onCerrar={cerrar}><PanelBloques h1={20} bloques={[{ type: "head", t: titulo },
    { type: "note", tone: "warn", icon: "calendar", t: E2(`Quedan por decidir: ${cuantas(n).es}. Ya avisamos a quien puede decidirlas.`, `Left to sort out: ${cuantas(n)[es ? "es" : "en"]}. We told whoever can decide them.`) },
    { type: "acts", items: [{ l: E2("Entendido", "Got it"), v: "primary", icon: "check", onClick: cerrar }] }]} /></Hoja>;
}

export function HojaCierre({ c }: { c: Ctx }) {
  const n = c.ui.quedanN as CuentaFuera | null | undefined;
  return c.ui.resolver ? <Resolver c={c} /> : n ? <Quedan c={c} n={n} /> : null;
}
