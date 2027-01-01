"use client";
/* Ig-6 · Apartar un turno (Plentiful: el turno desde el teléfono, sin su perfil de familia; Church Center: apuntarse en un paso). Compuesta con los bloques del sistema. */
import { volverA } from "@/lib/volver-atras";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaFe } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { refrescar } from "@/lib/nativo/senal";
import { apodoOk, limpiaApodo, PERSONAS_MAX, personasTexto, type DiaTurnos } from "@/lib/turnos-comun";
import { turnoApartar } from "./acciones";

const TurnoL = dynamic(() => import("./TurnoL").then((m) => m.TurnoL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (useTurno)
/* Solo el diseño nuevo: la foto del lugar y el turno que la persona ya tiene. */
export type ExtraTurno = { foto?: string | null; mio?: { ymd: string; min: number; nombre: string; aqui: boolean } | null };
export type PropsTurno = Parameters<typeof useTurno>[0];
export function useTurno({ es, negocio, dias, yo, tengo, vuelve, primero }: { es: boolean; negocio: { id: string; nombre: string }; dias: DiaTurnos[]; yo: boolean; tengo: boolean; vuelve: string | null; primero: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [ocupado, start] = useTransition();
  const [ymd, setYmd] = useState(dias[0]?.ymd ?? ""), [min, setMin] = useState<number | null>(null), [apodo, setApodo] = useState(""), [n, setN] = useState(1), [err, setErr] = useState<string | null>(null);
  const dia = dias.find((d) => d.ymd === ymd) ?? dias[0], hora = dia?.horas.find((h) => h.min === min && h.quedan > 0), limpio = apodo.trim(), listo = !!dia && !!hora && apodoOk(limpio);
  const apartar = () => start(async () => {
    if (!listo || !dia || !hora) return;
    setErr(null);
    const r = await turnoApartar({ negocio: negocio.id, ymd: dia.ymd, min: hora.min, apodo: limpio, cuantos: n }).catch(() => null);
    if (r?.ok) { router.push("/cuenta/turnos"); return; }
    setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); refrescar(router);
  });
  return { es, negocio, dias, yo, tengo, vuelve, primero, E2, router, ocupado, setYmd, min, setMin, apodo, setApodo, n, setN, err, setErr, dia, listo, apartar };
}

export function Turno({ limpio, foto, mio, ...p }: PropsTurno & { limpio?: boolean } & ExtraTurno) {
  return limpio ? <TurnoL {...p} foto={foto} mio={mio} /> : <TurnoDeSiempre {...p} />;
}
function TurnoDeSiempre(p: PropsTurno) {
  const { es, negocio, dias, yo, tengo, vuelve, primero, E2, router, ocupado, setYmd, min, setMin, apodo, setApodo, n, setN, err, setErr, dia, listo, apartar } = useTurno(p);
  const B: (Bloque | null)[] = [
    { type: "head", eye: negocio.nombre.toUpperCase(), t: E2("Apartar turno", "Book a turn"), s: E2("Para no hacer fila. No es obligatorio: sin turno te atienden igual.", "So you skip the line. It is not required: you are helped without a turn too."), onBack: () => volverA(router, `/n/${negocio.id}`) },
    vuelve ? { type: "note", tone: "info", icon: "calendar", t: E2(`Aquí puedes volver desde el ${fechaCorta(vuelve, es)}. Solo tú lo ves y no te impide apartar.`, `You can come back here from ${fechaCorta(vuelve, es)}. Only you see this and it does not stop you from booking.`) } : null,
    primero ? { type: "note", tone: "info", icon: "clock", t: E2("Se canceló tu turno anterior: por 24 horas eliges primero el próximo día.", "Your last turn was canceled: for 24 hours you pick first for the next day.") } : null,
  ];
  if (!yo) B.push({ type: "note", tone: "ink", icon: "lock", t: E2("Entra con tu teléfono para apartar. El lugar no ve tu cuenta ni tu número.", "Sign in with your phone to book. The place does not see your account or number.") },
    { type: "acts", items: [{ l: E2("Entrar", "Sign in"), v: "primary", onClick: () => router.push(`/entrar?volver=${encodeURIComponent(`/n/${negocio.id}/turno`)}`) }] });
  else if (tengo) B.push({ type: "note", tone: "info", icon: "calendar", t: E2("Ya tienes un turno. Se aparta uno a la vez.", "You already have a turn. You can book one at a time.") },
    { type: "acts", items: [{ l: E2("Ver mis turnos", "See my turns"), v: "primary", onClick: () => router.push("/cuenta/turnos") }] });
  else if (!dia) B.push({ type: "empty", icon: "calendar", t: E2("No hay turnos en los próximos 7 días", "No turns in the next 7 days"), s: E2("Puedes ir en su horario: te atienden igual.", "You can go during their hours: you are helped too.") });
  else {
    B.push({ type: "chips", k: E2("DÍA", "DAY"), items: dias.map((d) => ({ l: fechaCorta(d.ymd, es), v: d.ymd === dia.ymd ? "selected" as const : "filter" as const, onClick: () => { setYmd(d.ymd); setMin(null); } })) },
      { type: "rows", k: E2("HORA", "TIME"), items: dia.horas.map((h) => ({ key: String(h.min), icon: "clock", t: horaFe(h.min), s: h.quedan ? E2(`Quedan ${h.quedan}`, `${h.quedan} left`) : E2("Lleno", "Full"), compact: true,
        acts: [{ l: min === h.min ? E2("Elegida", "Picked") : E2("Elegir", "Pick"), v: min === h.min ? "primary" as const : "soft" as const, icon: min === h.min ? "check" : undefined, off: !h.quedan || ocupado, onClick: () => { setMin(h.min); setErr(null); } }] })) },
      { type: "field", k: E2("UN APODO", "A NICKNAME"), val: apodo, onChange: (v) => { setApodo(limpiaApodo(v)); setErr(null); }, ph: E2("Por ejemplo, Lupita", "For example, Lupita"), max: 20, help: E2("No pongas tu nombre completo. Es para llamarte en la puerta.", "Do not use your full name. It is to call you at the door.") },
      { type: "step", t: E2("Para cuántas personas", "For how many people"), v: personasTexto(n, es), onM: () => setN(Math.max(1, n - 1)), onP: () => setN(Math.min(PERSONAS_MAX, n + 1)) });
    if (err) B.push({ type: "note", tone: "warn", icon: "warning", t: err });
    B.push({ type: "acts", items: [{ l: E2("Apartar turno", "Book turn"), v: "primary", icon: "check", off: !listo || ocupado, onClick: apartar }] },
      { type: "note", tone: "info", icon: "lock", t: E2("El lugar ve tu apodo, la hora y para cuántos, solo ese día. No ve tu nombre, tu teléfono ni tu cuenta. Se borra a los 7 días.", "The place sees your nickname, the time and how many, only that day. It does not see your name, phone or account. It is erased after 7 days.") });
  }
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-3.5 px-4 pb-16 pt-[18px]" data-screen-label="Iglesia · apartar turno">
      <PanelBloques bloques={B.filter((x): x is Bloque => !!x)} h1={24} />
    </div>
  );
}
