"use client";
/* DO-4 · Doctores · «Voy para allá»: apartar un lugar en una clínica sin cita y ver cómo va. Siempre dice que no es una cita ni una hora. Se pone al día sola cada 15 s con la pantalla a la vista. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { refrescar } from "@/lib/nativo/senal";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { conRed } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { FILA_PERSONAS, type MiLugar } from "@/lib/salud-fila-comun";
import { QueTraer } from "../QueTraer";
import { apartarLugar, lugarComoVa, lugarMover } from "./acciones";

type N = "Icon" | "Button" | "Chip" | "StepHeader";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, StepHeader } = UI as unknown as Record<N, ComponentType<any>>;
type Bi = { es: string; en: string };
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-4";

const FilaSaludL = dynamic(() => import("./FilaSaludL").then((m) => m.FilaSaludL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (useFilaSalud)
export type PropsFilaSalud = Parameters<typeof useFilaSalud>[0];
export function useFilaSalud({ es, negocio, on, n, espera, servicios, svc0, mio, vivo, yo }: {
  es: boolean; negocio: { id: string; nombre: string; telefono: string | null; direccion: string | null }; on: boolean; n: number; espera: { min: number; hace: number } | null; servicios: { id: string; name: Bi; trae: string[] }[]; svc0: string | null; mio: MiLugar | null; vivo: boolean; yo: boolean;
}) {
  const router = useRouter(), E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es);
  const [svc, setSvc] = useState(svc0), [personas, setPersonas] = useState(1), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!vivo) return; const t = setInterval(() => { if (document.visibilityState !== "visible") return;
    void lugarComoVa(negocio.id).then((x) => { if (x?.st !== mio?.st || x?.antes !== mio?.antes) refrescar(router); }).catch(() => undefined); }, 15_000); return () => clearInterval(t); }, [vivo, router, negocio.id, mio?.st, mio?.antes]);
  const hacer = async (f: () => ReturnType<typeof apartarLugar>) => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    const r = await conRed(f).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if ("entrar" in r && r.entrar) return router.push(`/entrar?volver=${encodeURIComponent(`/n/${negocio.id}/fila${svc ? `?s=${svc}` : ""}`)}`);
    if (!r.ok) setError("msg" in r && r.msg ? nm(r.msg) : E2("No se pudo.", "Could not."));
    refrescar(router);
  };
  const ir = () => abrirComoLlegar({ dir: negocio.direccion, nombre: negocio.nombre });
  const antes = mio ? (mio.antes === 0 ? E2("Nadie va antes que tú", "No one is ahead of you") : mio.antes === 1 ? E2("1 lugar antes que tú", "1 spot ahead of you") : E2(`${mio.antes} lugares antes que tú`, `${mio.antes} spots ahead of you`)) : "";
  const mover = (que: "llegue" | "nove") => { if (mio) void hacer(() => lugarMover(mio.id, que)); }, apartar = () => void hacer(() => apartarLugar(negocio.id, svc ?? "", personas));
  return { mover, apartar, es, negocio, on, n, espera, servicios, svc0, mio, vivo, yo, router, E2, nm, svc, setSvc, personas, setPersonas, ocupado, error, hacer, ir, antes };
}

export function FilaSalud({ limpio, ...p }: PropsFilaSalud & { limpio?: boolean }) {
  return limpio ? <FilaSaludL {...p} /> : <FilaSaludDeSiempre {...p} />;
}
function FilaSaludDeSiempre(p: PropsFilaSalud) {
  const { es, negocio, on, n, espera, servicios, svc0, mio, vivo, yo, router, E2, nm, svc, setSvc, personas, setPersonas, ocupado, error, hacer, ir, antes } = useFilaSalud(p);
  const grave = <div className="flex items-start gap-[11px] rounded-2xl bg-danger/[.07] px-3.5 py-[13px]"><span className="grid flex-none pt-px"><Icon name="emergency" size={17} color="var(--tl-danger)" /></span><span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{E2("Si es grave, llama al 911. No esperes en la fila.", "If it is serious, call 911. Do not wait in line.")}</span></div>;
  const falla = error ? <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;

  const lugar = mio && vivo && (
    <div data-pieza="mi-lugar" role="status" className={`${caja} flex flex-col gap-3.5`}>
      <div className="flex items-center gap-4">
        <div className="grid h-[76px] min-w-[76px] flex-none place-items-center rounded-[20px] bg-ink px-3 font-display text-[34px] font-extrabold leading-none tracking-[-0.04em] text-white">{mio.n}</div>
        <div className="min-w-0 flex-1">
          <div className={K}>{E2("TU NÚMERO DE HOY", "YOUR NUMBER TODAY")}</div>
          <div className="mt-1.5 font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em]">{mio.st === "called" ? E2("Es tu turno: pasa", "It is your turn: come in") : antes}</div>
          <div className="mt-1 text-[12.5px] font-medium leading-[1.45] text-ink/60">{[mio.svc ? nm(mio.svc) : "", mio.personas > 1 ? E2(`${mio.personas} personas`, `${mio.personas} people`) : ""].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{mio.st === "called" ? E2("Di tu número en el mostrador.", "Tell them your number at the front desk.")
        : mio.st === "here" ? E2("Ya saben que llegaste. Te avisamos cuando falte poco y cuando te llamen.", "They know you are here. We tell you when it is close and when they call you.")
          : E2("Cuando llegues, toca «Ya llegué». Si llaman antes de que llegues, pasa quien ya está ahí y tú guardas tu número. Sin llegar en 3 horas, tu lugar se suelta.", "When you arrive, tap “I’m here”. If your turn comes before you arrive, someone already there goes first and you keep your number. After 3 hours without arriving, your spot is released.")}</p>
      {mio.st === "coming" && <div className="flex"><Button block icon="check" disabled={ocupado} onClick={() => void hacer(() => lugarMover(mio.id, "llegue"))}>{E2("Ya llegué", "I’m here")}</Button></div>}
      <div className="flex gap-2">
        {mio.st === "coming" && <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="pin" onClick={ir}>{E2("Cómo llegar", "Directions")}</Button></div>}
        <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" disabled={ocupado} onClick={() => void hacer(() => lugarMover(mio.id, "nove"))}>{E2("Soltar mi lugar", "Release my spot")}</Button></div>
      </div>
    </div>);
  const pedir = !vivo && on && (
    <div data-pieza="apartar" className={`${caja} flex flex-col gap-4`}>
      {servicios.length > 1 && <div><div className={K}>{E2("¿PARA QUÉ VIENES?", "WHAT ARE YOU COMING FOR?")}</div><div className="mt-2.5 flex flex-wrap gap-2">{servicios.map((s) => <Chip key={s.id} variant={svc === s.id ? "selected" : "filter"} onClick={() => setSvc(s.id)}>{nm(s.name)}</Chip>)}</div></div>}
      <div><div className={K}>{E2("¿A CUÁNTOS VAN A ATENDER?", "HOW MANY WILL BE SEEN?")}</div><div className="mt-2.5 flex flex-wrap gap-2">{Array.from({ length: FILA_PERSONAS }, (_, i) => i + 1).map((k) => <Chip key={k} variant={personas === k ? "selected" : "filter"} onClick={() => setPersonas(k)}>{String(k)}</Chip>)}</div></div>
      <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{E2("No es una cita ni una hora fija: te da un número de hoy. Lo más grave pasa primero. Solo este lugar ve que vienes, y se borra al terminar el día.", "This is not an appointment or a set time: it gives you a number for today. The most serious cases go first. Only this place sees you are coming, and it is deleted at the end of the day.")}</p>
      <div className="flex"><Button block icon="clock" disabled={ocupado || !svc} onClick={() => void hacer(() => apartarLugar(negocio.id, svc ?? "", personas))}>{ocupado ? E2("Apartando…", "Saving…") : yo ? E2("Apartar mi lugar", "Save my spot") : E2("Entra y aparta tu lugar", "Sign in and save your spot")}</Button></div>
    </div>);
  return (
    <div data-screen-label="Fila de hoy" className="min-h-[100dvh] bg-paper pb-16">
      <div className="sticky top-[57px] z-20 grid lg:static"><StepHeader title={E2("Sin cita · hoy", "Walk-in · today")} step={1} total={1} backLabel={E2("Volver", "Back")} onBack={() => volverA(router, `/n/${negocio.id}`)} /></div>
      <div className="mx-auto flex max-w-[620px] flex-col gap-3 px-4 pt-4">
        <div><h1 className="m-0 font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em]">{negocio.nombre}</h1>
          <div className="mt-2 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-ink/60">{[vivo ? "" : n === 0 ? E2("NADIE EN LA FILA", "NO ONE IN LINE") : n === 1 ? E2("1 LUGAR EN LA FILA", "1 SPOT IN LINE") : E2(`${n} LUGARES EN LA FILA`, `${n} SPOTS IN LINE`), espera ? E2(`ESPERA ~${espera.min} MIN · HACE ${espera.hace} MIN`, `~${espera.min} MIN WAIT · ${espera.hace} MIN AGO`) : ""].filter(Boolean).join(" · ")}</div></div>
        {grave}{falla}
        {mio && !vivo && <div role="status" className={`${caja} text-pretty text-[13px] font-semibold leading-[1.5]`}>{mio.st === "done" ? E2("Ya te atendieron. Gracias por venir.", "You have been seen. Thanks for coming.") : E2("Tu lugar se soltó: no estabas cuando te llamaron o pasaron 3 horas. Si todavía vienes, aparta otro.", "Your spot was released: you were not there when they called you, or 3 hours passed. If you are still coming, save another.")}</div>}
        {!vivo && on && <QueTraer trae={servicios.find((s) => s.id === svc)?.trae ?? []} tele={false} quien={negocio.nombre} es={es} />}
        {lugar || pedir || <div className={`${caja} text-pretty text-[13px] font-semibold leading-[1.5]`}>{E2("Ahora no se puede apartar un lugar aquí. Llama o ve directo.", "You can’t save a spot here right now. Call or just walk in.")}</div>}
        {negocio.telefono && <div className="grid"><Button variant="secondary" size="md" icon="phone" onClick={() => { location.href = `tel:${negocio.telefono}`; }}>{E2("Llamar", "Call")}</Button></div>}
      </div>
    </div>
  );
}
