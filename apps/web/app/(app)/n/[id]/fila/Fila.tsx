"use client";
/* C-11a · «Fila de hoy» (Yelp Waitlist y OpenTable): cuántos son → anotarme → mi lugar y la espera aproximada → «mesa lista» con «Voy» o «Ya no». Se refresca sola mientras espera. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { FilaPublica } from "@/lib/fila-hoy";
import { refrescar } from "@/lib/nativo/senal";
import { filaAnotar, filaContestar } from "../acciones-fila";
import { esperaTxt } from "../FilaTarjeta";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<"Icon" | "Button" | "Chip", ComponentType<any>>;
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
type R = Awaited<ReturnType<typeof filaAnotar>>;

const FilaL = dynamic(() => import("./FilaL").then((m) => m.FilaL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (useFila)
export type PropsFila = Parameters<typeof useFila>[0];
export function useFila({ f, id, es }: { f: FilaPublica; id: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), m = f.mia, n = f.negocio;
  const [p, setP] = useState(Math.min(2, f.max)), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [sale, setSale] = useState(false), [ahora, setAhora] = useState<number | null>(null);
  useEffect(() => { const t = setInterval(() => refrescar(router), m ? 15000 : 30000); return () => clearInterval(t); }, [m, router]);
  useEffect(() => { window.scrollTo(0, 0); }, [m?.st]); // al abrirla y cada vez que cambia su lugar: lo primero que se ve es dónde va
  useEffect(() => { setAhora(Date.now()); const t = setInterval(() => setAhora(Date.now()), 10000); return () => clearInterval(t); }, []);
  const hacer = async (x: () => Promise<R>) => {
    if (ocupado) return;
    setOcupado(true); setError("");
    const r = await x().catch((): R => ({ ok: false, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!r.ok && r.entrar) { router.push(`/entrar?volver=${encodeURIComponent(`/n/${id}/fila`)}`); return; }
    if (!r.ok) setError(es ? r.msg.es : r.msg.en);
    setSale(false); refrescar(router);
  };
  const quedan = m?.hasta && ahora ? Math.ceil((Date.parse(m.hasta) - ahora) / 60000) : null;
  const P = (k: number) => `${k} ${k === 1 ? E2("persona", "guest") : E2("personas", "guests")}`;
  const fin = !m && f.ultima ? { seated: null, left: E2("Saliste de la fila.", "You left the list."), removed: E2(`${n} te quitó de la fila. Si todavía quieres mesa, llama o anótate otra vez.`, `${n} took you off the list. If you still want a table, call or join again.`), closed: E2(`${n} cerró por hoy y la fila terminó.`, `${n} closed for today and the list ended.`) }[f.ultima] : null;
  const T = m ? (m.st === "waiting" ? [m.delante ? esperaTxt(es, m.delante, m.espera) : E2("Eres el siguiente grupo", "Your group is next"), E2("La espera es aproximada. Te avisamos cuando tu mesa esté lista: quédate cerca.", "The wait is approximate. We let you know when your table is ready: stay nearby.")]
    : m.st === "called" ? [E2("Tu mesa está lista", "Your table is ready"), quedan != null && quedan > 0 ? E2(`Te la guardan ${quedan} min más. Di si vas.`, `They hold it for ${quedan} more min. Say if you are coming.`) : E2("Pasó el tiempo que te la guardaban. Di si vas para que te esperen.", "The hold time is over. Say if you are coming so they wait for you.")]
      : [E2("Te esperan", "They expect you"), E2("Di tu nombre en la entrada.", "Give your name at the door.")])
    : f.recibe ? [esperaTxt(es, f.grupos, f.espera), E2("La espera es aproximada. Anotarte es gratis y no es una reservación.", "The wait is approximate. Joining is free and is not a reservation.")]
      : f.porque === "pausa" ? [E2("La fila está en pausa", "The list is paused"), E2(`${n} no está anotando gente en línea por ahora. Vuelve a mirar en un rato.`, `${n} is not taking names online for now. Check again in a while.`)]
        : [E2("El restaurante está cerrado", "The restaurant is closed"), E2("La fila abre cuando abra el restaurante.", "The list opens when the restaurant opens.")];
  const anotar = () => void hacer(() => filaAnotar(id, p)), contestar = (que: "voy" | "salir") => { if (m) void hacer(() => filaContestar(m.id, que)); };
  return { anotar, contestar, f, id, es, E2, router, m, n, p, setP, error, ocupado, sale, setSale, hacer, P, fin, T };
}

export function Fila({ limpio, ...p }: PropsFila & { limpio?: boolean }) {
  return limpio ? <FilaL {...p} /> : <FilaDeSiempre {...p} />;
}
function FilaDeSiempre(q: PropsFila) {
  const { f, id, es, E2, router, m, n, p, setP, error, ocupado, sale, setSale, hacer, P, fin, T } = useFila(q);
  return (
    <div data-pantalla="APP-NEG-FILA" className="min-h-dvh bg-paper pb-10 lg:px-[30px] lg:pt-[22px]">
      <div className="mx-auto w-full lg:max-w-[560px]">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:rounded-[18px] lg:border">
          <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, `/n/${id}`)} className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={17} /></button>
          <div className="min-w-0 flex-1"><h1 className="font-display text-[17px] font-extrabold leading-[1.1] tracking-[-0.03em]">{E2("Fila de hoy", "Today's list")}</h1><div className="mt-[5px] truncate text-[12px] font-medium text-ink/60">{n}</div></div>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-4 lg:px-0">
          {fin ? <div role="status" className={`${caja} text-[13px] font-semibold leading-[1.5]`}>{fin}</div> : null}
          <div className={`rounded-[18px] bg-white p-[18px] ${m ? "border-[1.5px] border-ink" : "border border-ink/[.07]"}`} aria-live="polite">
            <div className={K}>{m ? E2("TU LUGAR", "YOUR PLACE") : E2("AHORA", "NOW")}</div>
            <div className="mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.03em]">{T[0]}</div>
            <div className="mt-2 text-pretty text-[13px] font-medium leading-[1.55] text-ink/65">{T[1]}</div>
            {m ? <div className="mt-3 border-t border-line pt-3 text-[12.5px] font-semibold text-ink/70">{P(m.p)}</div> : null}
          </div>
          {!m && f.recibe ? (
            <div className={caja}>
              <div className={K}>{E2("¿CUÁNTOS SON?", "HOW MANY?")}</div>
              <div className="mt-2.5 flex flex-wrap gap-[7px]">{Array.from({ length: f.max }, (_, k) => k + 1).map((k) => <Chip key={k} variant={p === k ? "selected" : "filter"} onClick={() => setP(k)}>{String(k)}</Chip>)}</div>
              <div className="mt-2.5 text-[12px] font-medium leading-[1.5] text-ink/60">{E2(`Para más de ${f.max}, llama al restaurante.`, `For more than ${f.max}, call the restaurant.`)}</div>
            </div>
          ) : null}
          {error ? <div role="alert" className="text-[13px] font-semibold leading-[1.5] text-danger">{error}</div> : null}
          {!m && f.recibe ? <div className="flex"><Button variant="primary" icon="users" block disabled={ocupado} onClick={() => hacer(() => filaAnotar(id, p))}>{E2(`Anotarme · ${P(p)}`, `Join · ${P(p)}`)}</Button></div> : null}
          {m?.st === "called" ? <div className="flex"><Button variant="primary" icon="check" block disabled={ocupado} onClick={() => hacer(() => filaContestar(m.id, "voy"))}>{E2("Voy", "On my way")}</Button></div> : null}
          {m && !sale ? <div className="flex"><Button variant="secondary" block disabled={ocupado} onClick={() => setSale(true)}>{E2("Salir de la fila", "Leave the list")}</Button></div> : null}
          {m && sale ? (
            <div className={caja}>
              <div className="text-[13.5px] font-bold leading-[1.4]">{E2("¿Salir de la fila? Pierdes tu lugar.", "Leave the list? You lose your place.")}</div>
              <div className="mt-3 flex gap-2"><div className="grid min-w-0 flex-1"><Button variant="primary" disabled={ocupado} onClick={() => hacer(() => filaContestar(m.id, "salir"))}>{E2("Sí, salir", "Yes, leave")}</Button></div><div className="grid min-w-0 flex-1"><Button variant="secondary" onClick={() => setSale(false)}>{E2("Quedarme", "Stay")}</Button></div></div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
