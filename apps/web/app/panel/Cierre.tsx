"use client";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { cuantas, MOTIVO_CIERRE, SALIDA_L, totalFuera, type FueraVista, type ListaFuera } from "@/lib/cierre-txt";
import { usd } from "@/lib/dinero-comun";
import type { Res } from "./acciones";
import { cierreAtender, cierreCancelar, cierreLista } from "./acciones-cierre";
import type { Ctx } from "./Panel";

/* 24 dic (CIT-3; docs/diseno/plan/cierre-con-citas.md › Pantallas) · Las dos hojas del panel: «antes de guardar» (lo que el cambio deja dentro) y «Resolver» (una o todas). El servidor decide
   qué entra, qué salida tiene cada una y quién puede; aquí solo se enseña y se manda. */
const Icon = UI.Icon as ComponentType<any>;

type Respuesta = { ok: boolean; mensaje?: { es: string; en: string }; dentro?: unknown; hoja?: boolean };
export type AlGuardar = (f: (huella?: string) => Promise<Respuesta>, ok?: string | ((r: any) => string | undefined), after?: (r: any) => void, cierra?: boolean) => Promise<boolean>;
type Antes = { lista: ListaFuera; cierra: boolean; seguir: (huella: string, luego?: () => void) => void };

/* Envuelve a toda acción que escribe un horario: si el servidor contesta con lo que queda dentro, no se dice el error, se abre la hoja; al repetir con su huella se hace lo de siempre al guardar. */
export function useGuardaHorario(run: Ctx["run"], setUi: Ctx["setUi"]): AlGuardar {
  return useCallback<AlGuardar>((f, ok, after, cierra = false) => {
    const va = (huella?: string, luego?: () => void): Promise<boolean> => {
      let hoja = false;
      return run(async () => {
        const r = await f(huella);
        if (!r.ok && r.dentro) {
          hoja = true;
          setUi({ cierre: { lista: r.dentro as ListaFuera, cierra, seguir: (h: string, l?: () => void) => void va(h, l) } satisfies Antes });
          return { ok: true, hoja: true } as Res;
        }
        setUi({ cierre: null });
        return r as Res;
      }, (r: Respuesta) => (r.hoja ? undefined : typeof ok === "function" ? ok(r) : ok), (r: Respuesta) => { if (r.hoja) return; after?.(r); luego?.(); }).then((bien) => bien && !hoja);
    };
    return va();
  }, [run, setUi]);
}

const DET = { cita: "cita", mesa: "rsv", visita: "vis" } as const;
function filaDe(c: Ctx, x: FueraVista): Fila {
  const { E2, es } = c, l = es ? "es" : "en";
  const que = x.motor === "mesa" ? E2(`mesa para ${x.personas ?? 1}`, `table for ${x.personas ?? 1}`) : x.que ? x.que[l] : x.motor === "visita" ? E2("visita", "visit") : E2("cita", "booking");
  return { key: x.clave, t: `${x.dia[l]} · ${x.hora}`, s: [x.quien, que, x.dep > 0 ? `${E2("depósito", "deposit")} ${usd(x.dep)}` : ""].filter(Boolean).join(" · "), chev: false, tag: x.espera ? E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY") : x.st !== "ok" ? E2("SOLICITUD", "REQUEST") : null, tone: "neutral" };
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

function AntesDeGuardar({ c, a }: { c: Ctx; a: Antes }) {
  const { E2, es } = c, n = cuantas(a.lista.n)[es ? "es" : "en"], cerrar = () => c.setUi({ cierre: null });
  const titulo = E2(`Tienes ${n} en ese horario`, `You have ${n} in those hours`);
  const bloques: Bloque[] = [{ type: "head", t: titulo, s: E2("Nada se cancela solo.", "Nothing is cancelled on its own.") }];
  if (a.lista.lista) bloques.push({ type: "rows", items: a.lista.lista.map((x) => filaDe(c, x)) });
  bloques.push({ type: "acts", items: [
    ...(a.lista.lista ? [{ l: E2("Resolverlas ahora", "Sort them now"), v: "primary", icon: "check", off: c.pending, onClick: () => a.seguir(a.lista.huella, () => c.setUi({ resolver: true })) }] : []),
    { l: E2("Guardar y resolver después", "Save and sort later"), v: a.lista.lista ? "secondary" : "primary", icon: null, off: c.pending, onClick: () => a.seguir(a.lista.huella) },
    { l: a.cierra ? E2("No cerrar", "Don’t close") : E2("No guardar", "Don’t save"), v: "secondary", icon: null, off: c.pending, onClick: cerrar },
  ] });
  return <Hoja c={c} titulo={titulo} onCerrar={cerrar}><PanelBloques bloques={bloques} h1={20} /></Hoja>;
}

type Lista = Awaited<ReturnType<typeof cierreLista>>;
function Resolver({ c }: { c: Ctx }) {
  const { d, E2, es } = c, l = es ? "es" : "en";
  const [L, setL] = useState<Lista | undefined>(undefined);
  const [abierta, setAbierta] = useState<string | null>(null); // la clave que pide motivo, o "todas"
  const [motivo, setMotivo] = useState(MOTIVO_CIERRE[l]);
  const [fallas, setFallas] = useState<Record<string, { es: string; en: string }>>({});
  const cargar = useCallback(() => cierreLista(d.id).then(setL, () => setL(null)), [d.id]);
  useEffect(() => { void cargar(); }, [cargar]);
  const cerrar = () => c.setUi({ resolver: false });
  const titulo = E2("Reservas en días que cierras", "Bookings on days you close");
  const filas = L?.lista ?? [];
  // Regla 6: sin Cobros, una confirmada con depósito no se cancela (el servidor lo rechaza igual).
  const bloqueada = (x: FueraVista) => !L?.pay && x.salida === "cancelar" && x.dep > 0;
  const todas = filas.filter((x) => !bloqueada(x));
  const vuelve = todas.filter((x) => x.st === "ok" && x.salida === "cancelar").reduce((s, x) => s + x.dep, 0);
  const abrir = (k: string | null) => { setAbierta(k); setMotivo(MOTIVO_CIERRE[l]); };
  const cancelar = (cuales: FueraVista[], mot: string) => void c.run(
    () => cierreCancelar(d.id, cuales.map((x) => x.clave), mot),
    (r: { hechas: { ok: boolean }[] }) => (r.hechas.every((h) => h.ok) ? E2("Listo. Ya se les avisó.", "Done. They have been told.") : E2("Algunas no se pudieron. Mira el motivo en la lista.", "Some did not work. See why in the list.")),
    (r: { hechas: { numero: string; ok: boolean; msg?: { es: string; en: string } }[] }) => { setFallas(Object.fromEntries(r.hechas.filter((h) => !h.ok && h.msg).map((h) => [h.numero, h.msg!]))); abrir(null); },
  ).then(cargar);
  const pideMotivo = (si: string, no: string, confirma: () => void): Bloque[] => [
    { type: "field", area: true, rows: 3, max: 200, k: E2("MOTIVO · LO LEE EL CLIENTE", "REASON · THE CLIENT READS IT"), val: motivo, count: `${motivo.length}/200`, onChange: (v) => setMotivo(v.slice(0, 200)) },
    { type: "acts", items: [{ l: si, v: "danger", icon: "close", off: c.pending || motivo.trim().length < 4, onClick: confirma }, { l: no, v: "secondary", icon: null, onClick: () => abrir(null) }] },
  ];

  const bloques: Bloque[] = [{ type: "head", t: titulo, s: L?.lista?.length ? cuantas(L.n)[l] : undefined }];
  if (L === undefined) bloques.push({ type: "note", tone: "info", icon: "clock", t: E2("Cargando…", "Loading…") });
  else if (L === null) bloques.push({ type: "note", tone: "warn", icon: "warning", t: E2("No se pudo cargar la lista.", "The list could not load."), cta: E2("Otra vez", "Try again"), onCta: () => { setL(undefined); void cargar(); } });
  else if (!totalFuera(L.n)) bloques.push({ type: "note", tone: "ok", icon: "check", t: E2("Ya no queda ninguna por resolver.", "Nothing left to sort out.") });
  else {
    if (todas.length > 1) {
      if (abierta !== "todas") bloques.push({ type: "acts", items: [{ l: E2("Cancelar todas y avisar", "Cancel all and notify"), v: "secondary", icon: "close", off: c.pending, onClick: () => abrir("todas") }] });
      else bloques.push({ type: "note", tone: "warn", icon: "warning", t: `${E2(`Son ${todas.length}. Se avisa a cada persona.`, `${todas.length} in total. Each person is told.`)}${vuelve > 0 ? E2(` Vuelven ${usd(vuelve)} en depósitos.`, ` ${usd(vuelve)} in deposits goes back.`) : ""}` },
        ...pideMotivo(E2("Sí, cancelar todas", "Yes, cancel all"), E2("No, mantenerlas", "No, keep them"), () => cancelar(todas, motivo)));
    }
    for (const x of filas) {
      bloques.push({ type: "rows", items: [{ ...filaDe(c, x), acts: [
        ...(x.proponer ? [{ l: E2("Proponer otra hora", "Propose another time"), v: "secondary", icon: null, off: c.pending, onClick: () => { c.setUi({ resolver: false }); c.nav(`/panel/${d.id}/hoy?det=${DET[x.motor]}:${x.numero}`); } }] : []),
        ...(bloqueada(x) ? [] : [{ l: SALIDA_L[x.salida][l], v: "secondary", icon: null, off: c.pending, onClick: () => (x.salida === "cancelar" ? abrir(x.clave) : cancelar([x], MOTIVO_CIERRE[l])) }]),
        ...(x.atender ? [{ l: E2("La atiendo igual", "I will still take it"), v: "soft", icon: null, off: c.pending, onClick: () => void c.run(() => cierreAtender(d.id, x.numero, x.clave), E2("Anotado: la atiendes igual.", "Noted: you’ll still take it.")).then(cargar) }] : []),
      ] }] });
      if (bloqueada(x)) bloques.push({ type: "note", tone: "info", icon: "lock", t: E2("Tiene un depósito: la cancela quien tiene el permiso de Cobros", "It has a deposit: someone with the Payouts permission cancels it") });
      if (fallas[x.numero]) bloques.push({ type: "note", tone: "danger", icon: "warning", t: fallas[x.numero]![l] });
      if (abierta === x.clave) bloques.push(...pideMotivo(E2("Sí, cancelar y avisar", "Yes, cancel and notify"), E2("No, mantenerla", "No, keep it"), () => cancelar([x], motivo)));
    }
  }
  return <Hoja c={c} titulo={titulo} onCerrar={cerrar}><PanelBloques bloques={bloques} h1={20} /></Hoja>;
}

export function HojaCierre({ c }: { c: Ctx }) {
  const a = c.ui.cierre as Antes | null | undefined;
  return a ? <AntesDeGuardar c={c} a={a} /> : c.ui.resolver ? <Resolver c={c} /> : null;
}
