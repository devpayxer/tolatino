"use client";
/* Ig-6 · DASH-TURNOS · Panel › Turnos. Compuesta con los bloques del panel. La hoja que se imprime es la misma lista de hoy: hora, apodo, cuántos y una casilla, sin nada más. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { DIA_FE, horaFe, rangoFe } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { refrescar } from "@/lib/nativo/senal";
import { apodoOk, CADA_MIN, limpiaApodo, PERSONAS_MAX, personasTexto, type PanelTurnos, type TurnoDeHoy } from "@/lib/turnos-comun";
import { turnosApuntar, turnosCupos, turnosDia, turnosLista, turnosLlego, turnosPermiso } from "./acciones";

type Bi = { es: string; en: string };
export function PanelDeTurnos({ es, p, cat }: { es: boolean; p: PanelTurnos; cat: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [ocupado, start] = useTransition(), id = p.negocio.id;
  const [lista, setLista] = useState<TurnoDeHoy[] | null>(null), [papel, setPapel] = useState<TurnoDeHoy[] | null>(null), [msg, setMsg] = useState<{ tone: "ink" | "warn"; t: string } | null>(null);
  const [apuntar, setApuntar] = useState(false), [apodo, setApodo] = useState(""), [n, setN] = useState(1), [min, setMin] = useState<number | null>(null), [seguro, setSeguro] = useState<{ ymd: string; estado: "cerrado" | "acabo" } | null>(null);
  const L = (b: Bi) => (es ? b.es : b.en), mal = (b?: Bi) => setMsg({ tone: "warn", t: b ? L(b) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.") });
  // La hoja sale cuando ya está pintada y desaparece al cerrar la ventana de imprimir.
  useEffect(() => {
    if (!papel) return;
    const fin = () => setPapel(null);
    window.addEventListener("afterprint", fin); const t = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", fin); };
  }, [papel]);
  const abrir = () => start(async () => { const r = await turnosLista(id, "lista").catch(() => null); if (r?.ok) { setLista(r.lista); setMsg(null); } else { setLista(null); mal(r?.msg); } });
  const imprimir = () => start(async () => { const r = await turnosLista(id, "imprimir").catch(() => null); if (r?.ok) { setPapel(r.lista); setMsg(null); } else { setLista(null); mal(r?.msg); } });
  const llego = (t: TurnoDeHoy) => start(async () => { const r = await turnosLlego(id, t.id).catch(() => null); if (r?.ok) { setLista((x) => x?.map((y) => (y.id === t.id ? { ...y, llego: true } : y)) ?? null); refrescar(router); } else mal(r?.msg); });
  const cabe = p.ahora.filter((h) => h.quedan > 0), hora = cabe.find((h) => h.min === min) ?? cabe[0];
  const guardarPuerta = () => start(async () => {
    if (!hora || !apodoOk(apodo.trim())) return;
    const r = await turnosApuntar(id, { min: hora.min, apodo: apodo.trim(), cuantos: n }).catch(() => null);
    if (!r?.ok) { mal(r?.msg); return; }
    setApuntar(false); setApodo(""); setN(1); setMsg({ tone: "ink", t: E2("Apuntado.", "Added.") });
    const x = await turnosLista(id, "lista").catch(() => null); if (x?.ok) setLista(x.lista);
    refrescar(router);
  });
  const dia = (ymd: string, estado: "cerrado" | "acabo" | "abierto") => start(async () => {
    const r = await turnosDia(id, ymd, estado).catch(() => null); setSeguro(null);
    if (!r?.ok) { mal(r?.msg); return; }
    const sin = r.sinCuenta ? E2(` A ${personasTexto(r.sinCuenta, es)} sin cuenta no les podemos avisar: díselo tú en la puerta.`, ` We cannot notify ${personasTexto(r.sinCuenta, es)} without an account: tell them at the door.`) : "";
    setMsg({ tone: r.sinCuenta ? "warn" : "ink", t: estado === "abierto" ? E2("Abierto otra vez. Los turnos cancelados no vuelven solos.", "Open again. Canceled turns do not come back by themselves.")
      : `${r.avisados ? E2(`Cancelamos ${r.avisados} y les avisamos.`, `We canceled ${r.avisados} and notified them.`) : E2("Listo. Ya nadie aparta esas horas.", "Done. Nobody can book those times now.")}${sin}` });
    setLista(null); refrescar(router);
  });
  const cupo = (x: PanelTurnos["cupos"][number], o: Partial<{ cada: number; por: number; on: boolean }>) => start(async () => { const r = await turnosCupos(id, { id: x.id, cada: x.cada, por: x.por, on: x.on, ...o }).catch(() => null); if (r?.ok) { setMsg(null); refrescar(router); } else mal(r?.msg); });
  const hoy = p.dias.find((d) => d.ymd === p.hoy), B: (Bloque | null)[] = [
    { type: "head", eye: p.negocio.nombre.toUpperCase(), t: E2("Turnos", "Turns"), s: E2("Para que nadie haga fila. Es gratis y no es obligatorio: atiende igual a quien llega sin turno.", "So nobody waits in line. It is free and not required: help people without a turn too."), onBack: () => router.push(cat ? `/panel/${id}/vendes/herramienta` : `/panel/${id}/mas`) },
    msg ? { type: "note", tone: msg.tone, icon: msg.tone === "warn" ? "warning" : "check", t: msg.t } : null,
  ];
  // Hoy
  if (p.miLista) {
    B.push({ type: "group", k: E2("HOY", "TODAY") });
    if (lista) B.push(lista.length ? { type: "rows", items: lista.map((t) => ({ key: t.id, icon: "clock", t: `${horaFe(t.min)} · ${t.apodo}`, s: personasTexto(t.cuantos, es), compact: true, tag: t.llego ? E2("LLEGÓ", "ARRIVED") : undefined, tone: t.llego ? "open" as const : undefined,
        acts: t.llego ? undefined : [{ l: E2("Llegó", "Arrived"), v: "primary" as const, icon: "check", off: ocupado, onClick: () => llego(t) }] })) } : { type: "empty", icon: "calendar", t: E2("Nadie apartó para hoy", "Nobody booked for today"), s: E2("Atiende como siempre.", "Help people as usual.") });
    B.push({ type: "acts", items: [{ l: lista ? E2("Actualizar", "Refresh") : E2("Abrir la lista de hoy", "Open today’s list"), v: lista ? "secondary" : "primary", icon: "users", off: ocupado, onClick: abrir },
      { l: E2("Imprimir la de hoy", "Print today’s"), v: "secondary", off: ocupado, onClick: imprimir }, { l: E2("Apuntar a alguien sin cuenta", "Add someone without an account"), v: "secondary", icon: "plus", off: ocupado || !cabe.length, onClick: () => setApuntar(!apuntar) }] },
      { type: "note", tone: "info", icon: "lock", t: E2("Ves el apodo, la hora y cuántos, solo de hoy. Queda anotado quién abre la lista. Todo se borra a los 7 días.", "You see the nickname, the time and how many, only for today. We record who opens the list. Everything is erased after 7 days.") });
    if (apuntar && hora) B.push({ type: "chips", k: E2("HORA", "TIME"), items: cabe.map((h) => ({ l: `${horaFe(h.min)} · ${E2(`quedan ${h.quedan}`, `${h.quedan} left`)}`, v: h.min === hora.min ? "selected" as const : "filter" as const, onClick: () => setMin(h.min) })) },
      { type: "field", k: E2("UN APODO", "A NICKNAME"), val: apodo, onChange: (v) => setApodo(limpiaApodo(v)), ph: E2("Por ejemplo, Don Beto", "For example, Don Beto"), max: 20, help: E2("No pongas su nombre completo. No preguntes nada más.", "Do not use their full name. Do not ask anything else.") },
      { type: "step", t: E2("Para cuántas personas", "For how many people"), v: personasTexto(n, es), onM: () => setN(Math.max(1, n - 1)), onP: () => setN(Math.min(PERSONAS_MAX, n + 1)) },
      { type: "acts", items: [{ l: E2("Apuntar", "Add"), v: "primary", icon: "check", off: ocupado || !apodoOk(apodo.trim()), onClick: guardarPuerta }] });
  } else B.push({ type: "note", tone: "info", icon: "lock", t: p.dueno ? E2("La lista de hoy está apagada para todos, también para ti. Prende abajo a quien la necesite en la puerta.", "Today’s list is off for everyone, including you. Turn it on below for whoever needs it at the door.") : E2("La lista de hoy la abre quien el dueño elige.", "Today’s list is opened by whoever the owner picks.") });
  if (cat) {
    // Cerrar el día y «Se acabó»
    B.push({ type: "rows", k: E2("LOS PRÓXIMOS DÍAS", "THE NEXT DAYS"), items: p.dias.length ? p.dias.map((d) => { const q = d.horas.reduce((s, h) => s + h.quedan, 0), esHoy = d.ymd === p.hoy; return { key: d.ymd, icon: "calendar", t: esHoy ? E2("Hoy", "Today") : fechaCorta(d.ymd, es), compact: true,
      s: d.estado === "cerrado" ? E2("Cerraste este día.", "You closed this day.") : d.estado === "acabo" ? E2("Se acabó por hoy.", "Out for today.") : E2(`Quedan ${q}`, `${q} left`),
      acts: d.estado ? [{ l: E2("Abrir otra vez", "Open again"), v: "soft" as const, off: ocupado, onClick: () => dia(d.ymd, "abierto") }]
        : [...(esHoy ? [{ l: E2("Se acabó", "Ran out"), v: "soft" as const, off: ocupado, onClick: () => setSeguro({ ymd: d.ymd, estado: "acabo" }) }] : []), { l: E2("Cerrar ese día", "Close that day"), v: "soft" as const, off: ocupado, onClick: () => setSeguro({ ymd: d.ymd, estado: "cerrado" }) }] }; })
      : [{ key: "no", icon: "calendar", t: E2("Sin turnos en 7 días", "No turns in 7 days"), s: E2("Prende los cupos de un día de ayuda.", "Turn on spots for a help day."), compact: true }] });
    if (hoy && !hoy.horas.length && !hoy.estado) B.push({ type: "note", tone: "info", icon: "clock", t: E2("Las horas de hoy ya pasaron.", "Today’s times have passed.") });
    if (seguro) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Se cancelan los turnos que faltan de ese día. A quien tiene cuenta le avisamos y por 24 horas elige primero el próximo día. A quien apuntaste tú no le podemos avisar.", "The remaining turns for that day are canceled. People with an account are notified and pick first for 24 hours. We cannot notify people you added.") },
      { type: "acts", items: [{ l: seguro.estado === "acabo" ? E2("Sí, se acabó", "Yes, we ran out") : E2("Sí, cerrar", "Yes, close"), v: "danger", off: ocupado, onClick: () => dia(seguro.ymd, seguro.estado) }, { l: E2("Mejor no", "Never mind"), v: "secondary", onClick: () => setSeguro(null) }] });
    // Los cupos
    B.push({ type: "group", k: E2("CUPOS POR DÍA DE AYUDA", "SPOTS PER HELP DAY") });
    if (!p.cupos.length) B.push({ type: "note", tone: "info", icon: "clock", t: E2("Primero pon tus días de despensa en «Horarios y ayuda».", "First set your food pantry days in “Schedule and help”.") });
    for (const x of p.cupos) {
      B.push({ type: "rows", items: [{ key: x.id, icon: "clock", t: `${DIA_FE(es)[x.dow]![1].replace(/^./, (z) => z.toUpperCase())} ${rangoFe(x.min, x.fin, es)}`, s: x.on ? E2(`${x.por} cada ${x.cada} minutos`, `${x.por} every ${x.cada} minutes`) : E2("Sin turnos", "No turns"), tgOn: x.on, onTg: () => cupo(x, { on: !x.on }), compact: true }] });
      if (x.on) B.push({ type: "chips", k: E2("CADA CUÁNTO", "HOW OFTEN"), items: CADA_MIN.map((m) => ({ l: `${m} min`, v: x.cada === m ? "selected" as const : "filter" as const, onClick: () => cupo(x, { cada: m }) })) },
        { type: "step", t: E2("Cuántos por hora de turno", "How many per time slot"), v: String(x.por), onM: () => { if (x.por > 1) cupo(x, { por: x.por - 1 }); }, onP: () => { if (x.por < 60) cupo(x, { por: x.por + 1 }); } });
    }
  }
  if (p.dueno) B.push({ type: "rows", k: E2("QUIÉN ABRE LA LISTA DE HOY", "WHO CAN OPEN TODAY’S LIST"), items: p.equipo.map((m) => ({ key: m.id, icon: "users", t: m.yo ? E2(`${m.nombre} (tú)`, `${m.nombre} (you)`) : m.nombre, tgOn: m.lista, compact: true,
    onTg: () => start(async () => { const r = await turnosPermiso(id, m.id, !m.lista).catch(() => null); if (r?.ok) { if (m.yo && m.lista) setLista(null); refrescar(router); } else mal(r?.msg); }) })) });
  return (
    <>
      <div className="mx-auto flex max-w-[720px] flex-col gap-3.5 px-4 pb-16 pt-[18px] print:hidden" data-screen-label="Panel · turnos"><PanelBloques bloques={B.filter((x): x is Bloque => !!x)} h1={24} /></div>
      {papel ? (
        <div className="hidden bg-white p-6 text-ink print:block" data-hoja="turnos">
          <h1 className="m-0 font-display text-[20px] font-extrabold">{`${E2("Turnos de hoy", "Today’s turns")} · ${fechaCorta(p.hoy, es)}`}</h1>
          <table className="mt-4 w-full border-collapse text-left text-[14px]">
            <thead><tr>{[E2("Hora", "Time"), E2("Apodo", "Nickname"), E2("Cuántos", "How many"), E2("Llegó", "Arrived")].map((x) => <th key={x} scope="col" className="border-b border-ink/30 py-1.5 pr-3">{x}</th>)}</tr></thead>
            <tbody>{papel.map((t) => <tr key={t.id}><td className="border-b border-ink/10 py-1.5 pr-3">{horaFe(t.min)}</td><td className="border-b border-ink/10 py-1.5 pr-3">{t.apodo}</td><td className="border-b border-ink/10 py-1.5 pr-3">{t.cuantos}</td><td className="border-b border-ink/10 py-1.5">{t.llego ? E2("Sí", "Yes") : <span className="inline-block h-4 w-4 border border-ink/60" />}</td></tr>)}</tbody>
          </table>
          <p className="mt-5 text-[13px] font-bold">{E2("Destrúyela al terminar.", "Destroy it when you finish.")}</p>
        </div>) : null}
    </>
  );
}
