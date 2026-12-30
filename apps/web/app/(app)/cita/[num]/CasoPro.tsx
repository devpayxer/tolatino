"use client";
/* PR-1 · Tu trámite dentro de Tu cita: el total por escrito, el cambio de precio que espera tu OK y las salidas (cerrar, «Sí estuve», buscar a otra persona). Qué se puede lo dice el
   servidor (total-escrito › vistaPro); aquí se enseña y se manda. Las mismas piezas de la tarjeta del total de 4l-2. Como el cambio de hito de Upwork, el nuevo y el que ya aceptaste
   se ven juntos, y decir que no deja todo como estaba. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType, type ReactNode } from "react";
import type { CitaVista } from "@/lib/citas";
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { conGob, gobDe } from "@/lib/pro-camino";
import { MOT_CAMBIO, MOT_CLIENTE, MOT_OFICINA, type MotCliente } from "@/lib/pro-comun";
import type { TotalVista } from "@/lib/total-escrito";
import { casoAccion, totalDecidir } from "./acciones";
import dynamic from "next/dynamic";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
const CasoLimpio = dynamic(() => import("./limpio/Caso").then((m) => m.CasoLimpio), { loading: () => null });
type Bi = { es: string; en: string };
const CAJA = "flex flex-col gap-3 rounded-[20px] border-[1.5px] border-ink bg-white p-4";
const OJO = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
/* Lo que suma un total con lo que ya aceptó (o, sin aceptar, lo que va fijo) y lo que marque. */
const suma = (t: TotalVista, marcados: number[]) => t.total + t.extras.reduce((n, z, k) => n + ((t.status === "accepted" ? t.extrasOk.includes(k) : k < t.kept || marcados.includes(k)) ? z.cents : 0), 0);
export const totalConExtras = (t: TotalVista) => suma(t, []);
const fechaL = (ymd: string, es: boolean) => { const [, m, d] = ymd.split("-").map(Number); return es ? `${d}/${m}` : `${m}/${d}`; };

export function CasoPro({ c, es, aviso, error, llamar, limpio = false }: { limpio?: boolean; c: CitaVista; es: boolean; aviso: (t: string) => void; error: (t: string | null) => void; llamar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), router = useRouter();
  const [ocupado, setOcupado] = useState(false), [marca, setMarca] = useState<{ v: number; l: number[] }>({ v: 0, l: [] }), [cierra, setCierra] = useState(false), [mot, setMot] = useState<MotCliente | null>(null), [copia, setCopia] = useState(true);
  const p = c.pro;
  if (!p) return null;
  const manda = async (f: () => Promise<{ ok: true } | { ok: false; msg: Bi }>, listo: string) => {
    if (ocupado) return; setOcupado(true); error(null);
    const r = await f().catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setCierra(false); setMarca({ v: 0, l: [] }); aviso(listo); } else { error(nm(r.msg)); refrescar(router); }
    refrescar(router); // también si no se pudo: casi siempre es que algo cambió, y se tiene que ver (CAT-20)
  };
  // Lo marcado es de UNA versión: si llega otra mientras la mira, los extras empiezan sin marcar (van por posición: la marca caería en otro extra).
  const verV = (p.total?.cambio ?? p.total)?.version ?? 0, xOk = marca.v === verV ? marca.l : [], setXOk = (l: number[]) => setMarca({ v: verV, l });
  const abierta = c.st === "ok", contratado = c.paso === "hired", t = p.total, cambio = t?.cambio ?? null, quien = c.negocio.nombre;
  const legalT = E2("Nadie te garantiza un resultado. Este total es lo que cobran por el trabajo, no una promesa de resultado.", "No one can guarantee a result. This total is what they charge for the work, not a promise of a result.");
  const legal = p.legal && <div className="rounded-[12px] bg-paper px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-ink/70">{legalT}</div>;
  // La tarifa del gobierno, como la dijo la oficina al mandar ESTE total (pro-camino › gobDe).
  const gob = (z: TotalVista): string[][] => { const g = gobDe(z, p.gx), k = E2("Gobierno", "Government");
    return g.k === "monto" ? [[k, dinero(g.cents), E2("Se paga aparte, a la agencia. Lo pagas tú.", "Paid separately, to the agency. You pay it.")]]
      : g.k === "incluida" ? [[k, g.cents ? dinero(g.cents) : E2("Incluida", "Included"), E2("Ya va dentro del honorario: no la pagas aparte. La oficina la paga a la agencia.", "Already inside the fee: you do not pay it separately. The office pays the agency.")]]
      : g.k === "no" ? [[k, E2("No lleva", "None"), E2("La oficina dice que este trámite no lleva tarifa del gobierno.", "The office says this case has no government fee.")]]
      : g.k === "aparte" ? [[k, E2("Aparte", "Separate"), E2("No está en este total. Pregúntale a la oficina cuánto es antes de aceptar.", "It is not in this total. Ask the office how much it is before accepting.")]]
      : p.legal ? [[k, E2("Sin poner", "Not stated"), E2("La oficina no puso ninguna tarifa. Si tu trámite lleva una, se paga aparte: pregúntale.", "The office stated no fee. If your case has one, it is paid separately: ask them.")]] : []; };
  const filas = (z: TotalVista, decide: boolean): ReactNode => (
    <div className="flex flex-col">
      {[[E2("Honorario", "Fee"), dinero(z.fee), z.hours ? E2(`Estimado de ${z.hours} horas. Si pasa, te piden tu OK antes.`, `Estimated ${z.hours} hours. If it goes over, they ask for your OK first.`) : E2(`A ${quien}`, `To ${quien}`)],
        ...(z.credit ? [[E2("Crédito de la consulta", "Consultation credit"), `−${dinero(z.credit)}`, ""]] : []),
        ...gob(z)].map(([k, v2, sub]) => (
        <div key={k} className="flex items-start justify-between gap-3 border-b border-ink/[.06] py-2.5"><div><div className="text-[13px] font-bold">{k}</div>{sub && <div className="text-[11.5px] font-medium text-ink/60">{sub}</div>}</div><div className="text-[13px] font-bold">{v2}</div></div>))}
      {z.extras.map((e, k) => {
        const acep = z.status === "accepted", fijo = !acep && k < z.kept, on = z.status === "accepted" ? z.extrasOk.includes(k) : fijo || xOk.includes(k);
        return (
          <label key={k} className="flex cursor-pointer items-start justify-between gap-3 border-b border-ink/[.06] py-2.5">
            <span className="flex items-start gap-2.5"><input type="checkbox" aria-label={nm(e.name)} checked={on} disabled={!decide || fijo} onChange={() => setXOk(on ? xOk.filter((q) => q !== k) : [...xOk, k])} className="mt-0.5 h-[18px] w-[18px] accent-[var(--tl-ink)]" />
              <span><span className="block text-[13px] font-bold">{nm(e.name)}</span><span className="block font-mono text-[9px] font-bold tracking-[0.1em] text-pro-ink">{fijo || (acep && on) ? E2("YA LO ACEPTASTE", "ALREADY ACCEPTED") : acep ? E2("NO LO QUISISTE", "YOU DID NOT WANT IT") : E2("OPCIONAL · TU OK", "OPTIONAL · YOUR OK")}</span>{!fijo && !acep && <span className="block text-[11.5px] font-medium text-ink/60">{E2("Te lo piden aparte. Puedes traerlo tú.", "Asked separately. You can bring it yourself.")}</span>}</span></span>
            <span className="text-[13px] font-bold">{dinero(e.cents)}</span>
          </label>); })}
      <div className="flex justify-between gap-3 py-3 text-[15px] font-extrabold"><span>{decide && contratado ? E2("TOTAL NUEVO", "NEW TOTAL") : E2("TOTAL POR ESCRITO", "TOTAL IN WRITING")}</span><span>{dinero(suma(z, xOk))}</span></div>
    </div>);
  const cabeza = (z: TotalVista) => <div className="flex items-baseline justify-between gap-3"><div className={OJO}>{`${E2("DE ", "FROM ")}${quien}`.toUpperCase()}</div><div className="font-mono text-[9px] font-bold tracking-[0.1em] text-ink/60">{z.status === "accepted" ? `${E2("ACEPTADO ", "ACCEPTED ")}${z.aceptado ? nm(z.aceptado) : ""}` : z.status === "expired" ? `${E2("VENCIÓ EL ", "EXPIRED ")}${nm(z.vence)}` : `${E2("VÁLIDO HASTA ", "VALID UNTIL ")}${nm(z.vence)} · V${z.version}`}</div></div>;
  const nadaT = (z: TotalVista) => ["incluida", "no"].includes(gobDe(z, p.gx).k ?? "") ? E2("Nada se cobra en la app: pagas a la oficina.", "Nothing is charged in the app: you pay the office.") : E2("Nada se cobra en la app: pagas a la oficina; lo del gobierno, a la agencia.", "Nothing is charged in the app: you pay the office; the government fee, the agency.");
  const nadaApp = (z: TotalVista) => <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{nadaT(z)}</div>;
  const antes = t ? totalConExtras(t) : 0, cerrado = p.cierre;
  const fin = c.st === "done" && c.paso === "sinterminar", porOficina = cerrado?.por === "oficina";
  const conAcuerdo = t && (c.paso === "quote" || contratado || (c.st === "done" && t.status === "accepted"));
  /* Los textos que pintan las dos vistas (la de hoy y la nueva): una sola fuente. */
  const fechaT = p.fecha ? (E2(`La oficina dijo que hay una fecha el ${fechaL(p.fecha, true)}. Confírmala hoy con ella y busca a quién te ayude antes.`, `The office said there is a date on ${fechaL(p.fecha, false)}. Confirm it with them today and find help before then.`)) : "";
  const noSigueT = p.legal ? E2("Pídele a la oficina tus papeles y una copia de tu expediente. Lo que pagaste o queda por pagar se arregla con ella: To'Latino no cobró nada.", "Ask the office for your papers and a copy of your file. What you paid or still owe is settled with them: To'Latino did not charge anything.")
        : E2("Recoge lo que dejaste con ellos. Lo que pagaste o queda por pagar se arregla con el negocio: To'Latino no cobró nada.", "Pick up what you left with them. What you paid or still owe is settled with the business: To'Latino did not charge anything.");
  const siEstuveT = p.una ? E2("¿Sí estuviste en tu cita?", "Were you at your appointment?") : E2("¿Sí estuviste en tu consulta?", "Were you at your consultation?");
  const siEstuveD = p.una ? E2("Dilo aquí: la cita queda como hecha, con lo que dijo cada uno. La oficina lo ve.", "Say so here: the appointment is marked as done, with what each of you said. The office sees it.") : E2("Dilo aquí y la consulta vuelve a quedar abierta. La oficina lo ve.", "Say so here and the consultation opens again. The office sees it.");
  const cerrarD = contratado ? E2("La oficina deja de trabajar en él. Si ya hicieron una parte, lo que pagaste o queda por pagar se arregla con ella: To'Latino no cobra ni devuelve nada aquí. Si tienes una fecha cerca, habla con ella antes.", "The office stops working on it. If part of the work is done, what you paid or still owe is settled with them: To'Latino neither charges nor refunds anything here. If you have a date coming up, talk to them first.")
          : E2("Ya no esperas el total por escrito. No contrataste nada.", "You no longer wait for the written total. You did not hire anything.");
  if (limpio) return <CasoLimpio es={es} p={p} quien={quien} abierta={abierta} contratado={contratado} fin={fin} porOficina={porOficina} conAcuerdo={!!conAcuerdo} cotizando={c.paso === "quote" && abierta} puedeCerrar={abierta && (c.paso === "consulted" || contratado)} ocupado={ocupado} antes={antes} xOk={xOk} marcarExtra={setXOk} gob={gob} total={(z) => suma(z, xOk)} nadaT={nadaT}
    cierra={cierra} setCierra={setCierra} mot={mot} setMot={setMot} copia={copia} setCopia={setCopia} llamar={llamar} ir={(r) => router.push(r)} textos={{ legalT, fechaT, noSigueT, siEstuveT, siEstuveD, cerrarD }}
    siEstuve={() => void manda(() => casoAccion(c.numero, "siestuve"), E2("Listo: la oficina ya sabe que sí estuviste.", "Done: the office knows you were there."))}
    aceptarCambio={() => { if (cambio) void manda(() => totalDecidir(c.numero, true, cambio.version, xOk), E2("Aceptaste el total nuevo.", "You accepted the new total.")); }}
    noCambio={() => { if (cambio) void manda(() => totalDecidir(c.numero, false, cambio.version, []), E2("Sigue el total que ya aceptaste.", "The total you accepted stands.")); }}
    contratar={() => { if (t) void manda(() => totalDecidir(c.numero, true, t.version, xOk), E2("Contrataste. Tu acuerdo quedó guardado.", "Hired. Your agreement is saved.")); }}
    noContratar={() => { if (t) void manda(() => totalDecidir(c.numero, false, t.version, []), E2("Listo: no contrataste nada.", "Done: you did not hire anything.")); }}
    cerrarCaso={() => void manda(() => casoAccion(c.numero, "cerrar", contratado ? { m: mot ?? "", copia: p.legal && copia } : undefined), contratado ? (p.legal ? E2("Tu trámite quedó cerrado.", "Your case is closed.") : E2("Tu trabajo quedó cerrado.", "Your job is closed.")) : E2("Tu consulta quedó cerrada.", "Your consultation is closed."))} />;
  return <>
    {fin && porOficina && <div data-pieza="no-sigue" className={CAJA}>
      <div className={OJO}>{E2("LO QUE TE TOCA AHORA", "WHAT TO DO NOW")}</div>
      {p.fecha && <div className="flex items-start gap-2.5 rounded-2xl bg-danger/10 px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[12.5px] font-bold leading-[1.5] text-danger">{fechaT}</span></div>}
      <div className="text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{noSigueT}</div>
      <div className="flex"><Button block variant="secondary" icon="phone" onClick={llamar}>{E2("Llamar a la oficina", "Call the office")}</Button></div>
      <div className="flex"><Button block icon="search" onClick={() => router.push("/c/profesionales")}>{E2("Buscar otro profesional", "Find another professional")}</Button></div>
    </div>}
    {p.siEstuve && <div data-pieza="si-estuve" className={CAJA}>
      <div className="text-pretty text-[13px] font-bold leading-[1.45]">{siEstuveT}</div>
      <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{siEstuveD}</div>
      <div className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => void manda(() => casoAccion(c.numero, "siestuve"), E2("Listo: la oficina ya sabe que sí estuviste.", "Done: the office knows you were there."))}>{E2("Sí estuve", "I was there")}</Button></div>
    </div>}
    {abierta && contratado && cambio && t && <div data-screen-label="Cita · cambio de precio" className={CAJA}>
      {cabeza(cambio)}
      <div className="font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.03em]">{E2("Te proponen otro total", "They propose a new total")}</div>
      {cambio.motivo && <div className="text-[12.5px] font-bold">{`${E2("Por qué: ", "Why: ")}${nm(MOT_CAMBIO[cambio.motivo]).toLowerCase()}`}</div>}
      <div className="flex justify-between gap-3 rounded-[12px] bg-paper px-3 py-2.5 text-[12.5px] font-bold"><span>{E2("Ya aceptaste", "You already accepted")}</span><span className="text-right">{`${dinero(antes)}${nm(conGob(gobDe(t, p.gx), dinero))}`}</span></div>
      {legal}
      {filas(cambio, true)}
      <div className="flex"><Button block disabled={ocupado} onClick={() => void manda(() => totalDecidir(c.numero, true, cambio.version, xOk), E2("Aceptaste el total nuevo.", "You accepted the new total."))}>{E2("Aceptar el total nuevo", "Accept the new total")}</Button></div>
      <div className="flex"><Button block variant="secondary" disabled={ocupado} onClick={() => void manda(() => totalDecidir(c.numero, false, cambio.version, []), E2("Sigue el total que ya aceptaste.", "The total you accepted stands."))}>{E2("No, seguir con el de antes", "No, keep the earlier one")}</Button></div>
      <div className="flex"><Button block variant="ghost" icon="phone" onClick={llamar}>{E2("Llamar para preguntar", "Call to ask")}</Button></div>
      {nadaApp(cambio)}
    </div>}
    {conAcuerdo && <div data-screen-label="Cita · total por escrito" className={CAJA}>
      {cabeza(t)}
      {legal}
      {filas(t, c.paso === "quote" && abierta)}
      {c.paso === "quote" && abierta && <>
        <div className="flex"><Button block disabled={ocupado} onClick={() => void manda(() => totalDecidir(c.numero, true, t.version, xOk), E2("Contrataste. Tu acuerdo quedó guardado.", "Hired. Your agreement is saved."))}>{E2("Aceptar y contratar", "Accept and hire")}</Button></div>
        <div className="flex"><Button block variant="secondary" icon="phone" onClick={llamar}>{E2("Llamar para preguntar", "Call to ask")}</Button></div>
        <div className="flex"><Button block variant="ghost" disabled={ocupado} onClick={() => void manda(() => totalDecidir(c.numero, false, t.version, []), E2("Listo: no contrataste nada.", "Done: you did not hire anything."))}>{E2("No, gracias · solo la consulta", "No, thanks · consultation only")}</Button></div>
        {nadaApp(t)}
      </>}
    </div>}
    {abierta && (c.paso === "consulted" || contratado) && (!cierra ? <div className="py-1 text-center"><button type="button" onClick={() => setCierra(true)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-danger">{contratado ? (p.legal ? E2("Cerrar mi trámite", "Close my case") : E2("Cerrar mi trabajo", "Close my job")) : E2("Cerrar mi consulta", "Close my consultation")}</button></div>
      : <div data-pieza="cerrar-caso" className={CAJA}>
        <div className="font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.03em]">{contratado ? (p.legal ? E2("¿Cerrar tu trámite?", "Close your case?") : E2("¿Cerrar tu trabajo?", "Close your job?")) : E2("¿Cerrar tu consulta?", "Close your consultation?")}</div>
        <div className="text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{cerrarD}</div>
        {contratado && <><div className={OJO}>{E2("¿POR QUÉ?", "WHY?")}</div>
          <div role="radiogroup" aria-label={E2("Motivo", "Reason")} className="flex flex-col gap-2">{(Object.keys(MOT_CLIENTE) as MotCliente[]).map((k) => <button key={k} type="button" role="radio" aria-checked={mot === k} onClick={() => setMot(k)} className={`min-h-11 rounded-[14px] border-[1.5px] px-3.5 text-left text-[13px] font-bold ${mot === k ? "border-ink bg-paper" : "border-ink/[.12] bg-white"}`}>{nm(MOT_CLIENTE[k])}</button>)}</div>
          {p.legal && <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-bold"><input type="checkbox" checked={copia} onChange={() => setCopia(!copia)} className="h-[18px] w-[18px] accent-[var(--tl-ink)]" />{E2("Pedir copia de mi expediente", "Ask for a copy of my file")}</label>}</>}
        {contratado && !mot && <div data-te-falta="" className="text-center text-[12px] font-bold text-pro-ink">{E2("Falta: el motivo", "Still needed: the reason")}</div>}
        <div className="grid"><Button variant="danger" disabled={ocupado || (contratado && !mot)} onClick={() => void manda(() => casoAccion(c.numero, "cerrar", contratado ? { m: mot ?? "", copia: p.legal && copia } : undefined), contratado ? (p.legal ? E2("Tu trámite quedó cerrado.", "Your case is closed.") : E2("Tu trabajo quedó cerrado.", "Your job is closed.")) : E2("Tu consulta quedó cerrada.", "Your consultation is closed."))}>{E2("Sí, cerrar", "Yes, close it")}</Button></div>
        <div className="grid"><Button variant="secondary" onClick={() => setCierra(false)}>{E2("No, seguir", "No, keep going")}</Button></div>
      </div>)}
  </>;
}

/* El encabezado de cada salida, para Tu cita: [ícono, fondo, color, título, línea, etiqueta, fondo, color]. null = el estado de siempre. */
export function cabezaSalida(c: CitaVista, es: boolean): [string, string, string, string, string, string, string, string] | null {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), n = c.negocio.nombre, p = c.pro;
  if (!p) return null;
  const gris = (icon: string, t: string, l: string, k: string): [string, string, string, string, string, string, string, string] => [icon, "bg-ink/[.06]", "rgba(11,14,18,.6)", t, l, k, "bg-ink/[.06]", "rgba(11,14,18,.6)"];
  if (c.st === "ok" && c.paso === "hired" && p.total?.cambio) return ["dollar", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("Te piden tu OK para un cambio", "They ask for your OK on a change"), E2("Mientras no lo aceptes, vale el total que ya aceptaste.", "Until you accept it, the total you accepted stands."), E2("CAMBIO DE PRECIO · TU OK", "PRICE CHANGE · YOUR OK"), "bg-pro/20", "var(--tl-pro-ink)"];
  if (c.st !== "done") return null;
  if (c.noshow) return gris("clock", E2("Marcaron que no llegaste", "You were marked as a no-show"), p.una ? E2(`${n} marcó que no llegaste a tu cita. No te cuesta nada.`, `${n} marked that you did not come to your appointment. It costs you nothing.`) : E2(`${n} marcó que no llegaste a tu consulta. No te cuesta nada.`, `${n} marked that you did not come to your consultation. It costs you nothing.`), E2("NO LLEGÓ", "NO-SHOW"));
  if (c.paso === "sintotal") return gris("info", E2("Tu consulta se cerró sin total", "Your consultation closed with no total"), E2(`${n} no te mandó un total por escrito. No contrataste nada.`, `${n} did not send you a written total. You did not hire anything.`), E2("CERRADA SIN TOTAL", "CLOSED WITH NO TOTAL"));
  if (c.paso === "sinterminar") return p.cierre?.por === "oficina" ? ["warning", "bg-danger/10", "var(--tl-danger)", E2("La oficina no puede seguir", "The office cannot continue"), `${p.legal ? E2(`${n} dejó tu trámite sin terminar.`, `${n} left your case unfinished.`) : E2(`${n} dejó tu trabajo sin terminar.`, `${n} left your job unfinished.`)}${p.motivo && p.motivo !== "otro" && Object.hasOwn(MOT_OFICINA, p.motivo) ? ` ${E2("Motivo", "Reason")}: ${nm(MOT_OFICINA[p.motivo as keyof typeof MOT_OFICINA]).toLowerCase()}.` : ""}`, E2("SIN TERMINAR", "UNFINISHED"), "bg-danger/10", "var(--tl-danger)"]
    : gris("check", p.legal ? E2("Cerraste tu trámite", "You closed your case") : E2("Cerraste tu trabajo", "You closed your job"), p.cierre?.copia ? E2(`${n} ya lo sabe, y que pediste copia de tu expediente.`, `${n} knows, and that you asked for a copy of your file.`) : E2(`${n} ya lo sabe.`, `${n} knows.`), E2("CERRADO", "CLOSED"));
  if (c.paso === "nohire" && p.cierre?.por === "vencio") return gris("clock", E2("Tu total venció", "Your total expired"), E2(`No contrataste nada. Si todavía te interesa, escríbele a ${n} y pídele uno nuevo.`, `You did not hire anything. If you are still interested, message ${n} and ask for a new one.`), E2("VENCIÓ", "EXPIRED"));
  return null;
}
