"use client";
/* APP-NEG-SALUD-BOOKING · móvil y desktop (neg-salud-flow.js, vistas «ab»): 1 Tu seguro (obligatorio o «No tengo seguro») +
   ¿Para quién es? + ¿Para qué es la cita? (opcional, solo lo ve el consultorio) → 2 Día y hora (con quién: solo con licencia
   verificada) → 3 Revisa y envía (911, resumen, precio con o sin seguro, cómo se paga: hoy $0, intérprete, avisos). En el
   teléfono un paso a la vez; en escritorio todo en una página con la columna. El servidor decide horas, seguro y precio. */
import { useTit } from "@/lib/sigla-hora";
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { refrescar } from "@/lib/nativo/senal";
import { esGratis } from "@/lib/total-servicio";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { HorasSalud } from "@/lib/citas-salud";
import { aceptan, compat, nombreSeguro, precioSalud, sinCostoCon, queLlevar, esDesde, precioSePregunta, sinSeguroDe, type SeguroRef } from "@/lib/salud-compat";
import { alSitio, mayus, preguntaMotivo, preguntaSeguro, sitioSalud } from "@/lib/salud-tipo";
import type { SaludPublico } from "@/lib/salud-publico";
import { SaSeguro, useSalud } from "../Salud";
import { conRed } from "@/lib/con-red";
import { diasQueEspero, esperarDia, horasDeConsulta, pedirConsulta } from "./acciones";
import { QueTraer } from "../QueTraer";
import { Visitas } from "../Visitas";
import { PlazoAntes } from "../../../pago/PlazoAntes";
import { uuid } from "@/lib/uuid";
import { diasTxt } from "@/lib/plazo-txt";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";

type N = "Icon" | "Button" | "Chip" | "StepHeader" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, StepHeader, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
export const horaL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const DL = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const PARA = [["yo", "Para mí", "For me"], ["hijo", "Para mi hijo o hija", "For my child"], ["otro", "Para otra persona", "For someone else"]] as const;
export const WHY = [["nuevo", "Algo nuevo", "Something new"], ["seguimiento", "Seguimiento", "Follow-up"], ["receta", "Receta o resultados", "Prescription or results"], ["papeles", "Papeles (trabajo, escuela)", "Forms (work, school)"], ["chequeo", "Chequeo", "Checkup"]] as const;

/* 30 dic (MG) · La vista del diseño nuevo solo se baja con cliente.limpio encendido; la lógica es la misma (useConsulta). */
const ConsultaL = dynamic(() => import("./ConsultaL").then((m) => m.ConsultaL), { loading: () => null });
export type PropsConsulta = Parameters<typeof useConsulta>[0];
export function useConsulta({ van = {}, sa, svcId, con0, seg0, why0 = null, notaDias, edadMin, es, yo, dia0 = null }: { van?: Record<string, { n: number; de: number }>; dia0?: string | null; why0?: string | null; sa: SaludPublico; svcId: string; con0: string; seg0: string | null; notaDias: number; edadMin: number; es: boolean; yo: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const conSeg = preguntaSeguro(sa.tipo), sitio = sitioSalud(sa.tipo, es), Sitio = mayus(sitio); // DO-2 · qué se pregunta y cómo se le dice al lugar
  const s = sa.servicios.find((x) => x.id === svcId)!, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), tele = s.k === "tele";
  const pr = sa.segs.find((x) => x.principal) ?? sa.segs[0], principal = pr ? (pr.kind === "none" ? "none" : pr.id) : null; // «No tengo seguro» guardado = la opción fija
  const [segSel, setSegSel] = useState<string | null>(!conSeg ? "none" : sa.segs.find((x) => x.id === seg0)?.kind === "none" ? "none" : seg0 ?? principal);
  // Lo elegido no se vuelve a calcular: solo lo cambia la persona (aquí o en la hoja «Tu seguro»; el nuevo queda elegido).
  // DO-1 · y con otro seguro se vuelve a decidir si se paga el precio sin seguro.
  const [pagoSin, setPagoSin] = useState(false), elegirSeg = (x: string) => { const id = sa.segs.find((z) => z.id === x)?.kind === "none" ? "none" : x; if (id !== segSel) setPagoSin(false); setSegSel(id); };
  const v = useSalud(sa, es, elegirSeg)!;
  const [para, setPara] = useState<string>(conSeg ? "" : "mascota"), [why, setWhy] = useState<string | null>(conSeg && preguntaMotivo(sa.tipo) ? why0 : null), [nota, setNota] = useState("");
  const [con, setCon] = useState(con0), [paso, setPaso] = useState(0), [i, setI] = useState(0), [hSel, setH] = useState<number | null>(null), [H, setHoras] = useState<HorasSalud | null>(null), [cargando, setCargando] = useState(true);
  const [mayor, setMayor] = useState(false), edadOk = !edadMin || (mayor && para !== "hijo"); // la edad mínima del servicio: se confirma, no se guarda
  const [interp, setInterp] = useState(false), [sms, setSms] = useState(true), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const clave = useRef(uuid()), irA = useRef(dia0); // DO-3 · el día que esperaba: se abre en él si ya tiene hora
  const [espero, setEspero] = useState<string[]>([]), [esperaMsg, setEsperaMsg] = useState<string | null>(null);
  useEffect(() => { let vivo = true; setEspero([]); setEsperaMsg(null); if (yo) void diasQueEspero(sa.negocio.id, s.id, con).then((x) => { if (vivo) setEspero(x); }).catch(() => undefined); return () => { vivo = false; }; }, [sa.negocio.id, s.id, con, yo]);
  useEffect(() => { let vivo = true; setCargando(true); void horasDeConsulta(sa.negocio.id, s.id, con, i).then((x) => { if (!vivo) return; setHoras(x); setCargando(false); const d0 = irA.current ? x?.dias.find((d) => d.ymd === irA.current && !d.off) : null; irA.current = null; if (d0) setI(d0.i); else if (x && i === 0 && !x.sl.some((h) => h.free) && x.sig) setI(x.sig.i); }); return () => { vivo = false; }; }, [sa.negocio.id, s.id, con, i]);

  const segRef: SeguroRef | null = segSel === "none" ? { kind: "none", insurer: null, plan: null } : (() => { const x = sa.segs.find((z) => z.id === segSel); return x ? { kind: x.kind, insurer: x.insurer, plan: x.plan, st: x.st, nombre: x.nombre } : null; })();
  const cp = compat({ ...sa.clinica, ...(conSeg ? {} : { sin: true }), ...(sinSeguroDe(s) == null ? { cash: null } : {}) }, segRef, sa.cat, es, sinCostoCon(s, sa.clinica, segRef)), P = precioSalud(s, sa.clinica, segRef, es);
  // DO-1 · Si no aceptan ese seguro, hay que decirlo aquí: pagar el precio sin seguro (pagoSin), otro seguro u otro consultorio. El servidor pide lo mismo.
  const pideSin = !!cp && !cp.ok && !cp.sinSeguro && cp.puede && !s.gratis, sinP = sinSeguroDe(s), segOk = !!cp && cp.puede && (!pideSin || pagoSin);
  // DO-1 (S10) · Lo que se elige o se agrega en «Tu seguro» queda elegido aquí en el momento; nada más mueve la elección (antes volvía sola al principal).
  const prof = con !== "any" ? sa.gente.find((p) => p.id === con) ?? null : null;
  const hablaEs = prof ? prof.langs.includes("es") : sa.tags.includes("medesp");
  const ymd = H?.dias[i]?.ymd ?? "", dowN = ymd ? new Date(`${ymd}T12:00:00Z`).getUTCDay() : 0, diaL = ymd ? `${DL(es)[dowN]} ${Number(ymd.slice(8))}` : "";
  const llenos = (H?.dias ?? []).filter((d) => d.lleno);
  const esperaDia = async (ymd: string) => {
    if (!yo) return entrar();
    const on = !espero.includes(ymd), r = await conRed(() => esperarDia(sa.negocio.id, s.id, con, ymd, on));
    if ("entrar" in r && r.entrar) return entrar();
    if (r.ok) { setEsperaMsg(null); setEspero((L) => on ? [...L, ymd] : L.filter((x) => x !== ymd)); } else setEsperaMsg(r.msg ? nm(r.msg) : null);
  };
  const dias = (H?.dias ?? []).map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("HOY", "TODAY") : DOW(es)[d.dow], num: d.num, off: d.off }));
  const slots = (H?.sl ?? []).map((h) => ({ t: horaL(h.m), taken: !h.free, m: h.m }));
  const hayLibres = slots.some((x) => !x.taken);
  const cuandoL = hSel != null ? `${cap(diaL)} · ${horaL(hSel)}` : E2("Elige día y hora", "Choose day and time");
  const ok0 = segOk && !!para && edadOk, ok1 = hSel != null, listo = ok0 && ok1;
  const okPaso = paso === 0 ? ok0 : paso === 1 ? ok1 : listo;
  const falta = !segRef ? E2("Agrega tu seguro o elige «No tengo seguro»", "Add your insurance or choose “No insurance”") : cp && !cp.puede ? E2("Elige un seguro que acepten u otro lugar", "Choose an insurance they take or another place") : !segOk ? E2("Elige cómo quieres seguir", "Choose how to continue") : !para ? E2("Elige para quién es", "Choose who it is for") : !edadOk ? E2(`Es solo para mayores de ${edadMin}`, `Only for people ${edadMin} or older`) : hSel == null ? E2("Elige día y hora", "Choose day and time") : "";
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const volver = () => volverA(router, `/n/${sa.negocio.id}?tab=svc`);
  const enviar = async () => {
    if (!listo || ocupado || hSel == null || !segSel) return;
    if (!yo) return entrar();
    setOcupado(true); setError(null);
    const r = await pedirConsulta(sa.negocio.id, { svc: s.id, vistoGratis: esGratis(s), visto: { total: segRef && aceptan(sa.clinica, segRef) ? 0 : sinP ?? 0 }, con, i, m: hSel, seg: segSel, para, why, nota, interp, sms, pagoSin: pideSin && pagoSin, ...(edadMin ? { mayor } : {}), clave: clave.current })
      .catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    if (r.ok) { router.push(`/cita/${r.numero}`); return; }
    if ("entrar" in r && r.entrar) return entrar();
    setError(es ? r.msg.es : r.msg.en); setOcupado(false);
    if ("precio" in r && r.precio) refrescar(router);
    if ("seguro" in r && r.seguro) { setPagoSin(false); setPaso(0); refrescar(router); }
    if ("hora" in r && r.hora) { setH(null); setPaso(1); void horasDeConsulta(sa.negocio.id, s.id, con, i).then(setHoras); }
  };
  const sigue = () => { if (!okPaso) return; if (paso === 2) return void enviar(); setPaso(paso + 1); window.scrollTo({ top: 0 }); };
  const T = [conSeg ? E2("Tu seguro", "Your insurance") : E2("Tu mascota", "Your pet"), E2("Día y hora", "Day and time"), E2("Revisa y envía", "Review and send")];
  const filas: [string, string][] = [...(conSeg ? [[E2("SEGURO", "INSURANCE"), segRef ? nombreSeguro(segRef, sa.cat, es) : "—"], [E2("PACIENTE", "PATIENT"), PARA.find((z) => z[0] === para)?.[es ? 1 : 2] ?? "—"]] as [string, string][] : [[E2("PARA", "FOR"), E2("Tu mascota", "Your pet")] as [string, string]]), [E2("CUÁNDO", "WHEN"), cuandoL],
    [E2("CON", "WITH"), prof?.nombre ?? E2("El primero libre", "First available")], [E2("IDIOMA", "LANGUAGE"), hablaEs ? E2("Español", "Spanish") : !prof && sa.h.langs.includes("es") ? E2("Hay quien habla español", "Someone speaks Spanish") : `${E2("Inglés", "English")}${interp ? E2(" · pides intérprete", " · you ask for an interpreter") : ""}`],
    [E2("DÓNDE", "WHERE"), tele ? E2("Por video · acuerdas el enlace por Mensajes", "By video · you agree on the link in Messages") : sa.negocio.direccion ?? (sa.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : sa.negocio.nombre)]];
  const sesion = van[para] ?? null, delPaquete = !!sesion && !s.gratis && !(cp?.ok && !cp.sinSeguro); // DO-7 · sigue un paquete y paga sin seguro: el precio es de todas sus sesiones, no de esta
  // Si confirma al instante no hay plazo que decir (como en Booking y Visita). Con un seguro que revisar, la cita espera aunque confirme solo: ahí sí se dice.
  const alInstante = sa.auto && !(cp?.ok && !cp.sinSeguro);
  const enviarL = alInstante ? E2("Confirmar cita", "Confirm booking") : E2("Enviar solicitud", "Send request");
  const sinSegL = !sa.h.sin ? E2("AQUÍ NO ATIENDEN SIN SEGURO", "NOT SEEN WITHOUT INSURANCE HERE") : s.gratis ? E2("GRATIS", "FREE") : sinP ? E2(`PAGAS ${esDesde(s) ? "DESDE " : ""}${usd(sinP)}`, `YOU PAY ${esDesde(s) ? "FROM " : ""}${usd(sinP)}`) : E2("PREGUNTA EL PRECIO", "ASK THE PRICE"), pagoSinL = sinP ? `${esDesde(s) ? E2("DESDE ", "FROM ") : ""}${usd(sinP)}${E2(" · EN LA CONSULTA", " · AT THE VISIT")}` : E2("PREGUNTA EL PRECIO", "ASK FOR THE PRICE");
  const pieL = sesion && delPaquete ? E2(`SESIÓN ${sesion.n} DE ${sesion.de} DE TU PAQUETE`, `SESSION ${sesion.n} OF ${sesion.de} IN YOUR PACKAGE`) : `${E2("EN LA CONSULTA: ", "AT THE VISIT: ")}${P.l}`;
  const duraL = `${E2("DURA", "LASTS")} ${H?.dur ?? s.dur} MIN · ${hablaEs ? E2("HABLA ESPAÑOL", "SPEAKS SPANISH") : sa.h.interp ? E2("INTÉRPRETE SIN COSTO SI LO PIDES", "FREE INTERPRETER IF YOU ASK") : E2("PUEDES PEDIR INTÉRPRETE", "YOU CAN ASK FOR AN INTERPRETER")}`;
  const personas = [{ id: "any", t: E2("Cualquiera", "Anyone"), s: E2("EL PRIMERO LIBRE", "FIRST AVAILABLE") }, ...sa.gente.filter((p) => !s.who.length || s.who.includes(p.id)).map((p) => ({ id: p.id, t: p.nombre, s: p.langs.includes("es") ? E2("HABLA ESPAÑOL", "SPEAKS SPANISH") : sa.h.interp ? E2("CON INTÉRPRETE SIN COSTO", "WITH A FREE INTERPRETER") : E2("NO HABLA ESPAÑOL", "DOES NOT SPEAK SPANISH") }))];
  const saber = [E2("Cancelar no cuesta nada. Si no puedes ir, avisa cuanto antes.", "Canceling costs nothing. If you cannot go, let them know as soon as you can."), conSeg ? queLlevar({ tele, seguro: !!cp && cp.ok && !cp.sinSeguro, sinid: sa.h.sinid }, es) : tele ? queLlevar({ tele, seguro: false, sinid: true }, es) : E2("Llévala con correa o en su jaula, y con sus vacunas si las tienes a mano.", "Bring your pet on a leash or in a carrier, and its shot records if you have them handy."),
        conSeg ? E2(`To’Latino no da consejo médico. La cita es una solicitud hasta que ${sitio} la confirma.`, `To’Latino does not give medical advice. The visit is a request until ${sitio} confirms it.`) : E2(`La cita es una solicitud hasta que ${sitio} la confirma.`, `The visit is a request until ${sitio} confirms it.`)];
  const vacioL = H?.nota ? (es ? H.nota.es : H.nota.en) : H ? E2("Ese día no hay citas. Elige otro.", "No visits that day. Pick another.") : E2(`No hay horas para pedir en línea. Llama ${alSitio(sa.tipo)}.`, `No times to book online. Call ${sitio}.`);
  return { sa, es, yo, E2, nm, router, s, v, conSeg, sitio, Sitio, tele, edadMin, notaDias, segSel, segRef, elegirSeg, pagoSin, setPagoSin, pideSin, para, setPara, why, setWhy, nota, setNota, con, setCon, paso, setPaso, i, setI, hSel, setH, H, cargando, mayor, setMayor, interp, setInterp, sms, setSms, error, ocupado, espero, esperaMsg, esperaDia, llenos, cp, P, hablaEs, dias, slots, hayLibres, cuandoL, listo, okPaso, falta, entrar, volver, enviar, sigue, T, filas, sesion, delPaquete, alInstante, enviarL, sinSegL, pagoSinL, pieL, duraL, personas, saber, vacioL };
}

export function Consulta({ limpio, ...p }: PropsConsulta & { limpio?: boolean }) {
  return limpio ? <ConsultaL {...p} /> : <ConsultaDeSiempre {...p} />;
}
function ConsultaDeSiempre(p: PropsConsulta) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { sa, es, yo, E2, nm, router, s, v, conSeg, sitio, Sitio, tele, edadMin, notaDias, segSel, segRef, elegirSeg, pagoSin, setPagoSin, pideSin, para, setPara, why, setWhy, nota, setNota, con, setCon, paso, setPaso, i, setI, hSel, setH, H, cargando, mayor, setMayor, interp, setInterp, sms, setSms, error, ocupado, espero, esperaMsg, esperaDia, llenos, cp, P, hablaEs, dias, slots, hayLibres, cuandoL, listo, okPaso, falta, entrar, volver, enviar, sigue, T, filas, sesion, delPaquete, alInstante, enviarL, sinSegL, pagoSinL, pieL, duraL, personas, saber, vacioL } = useConsulta(p);
  const radio = (on: boolean, t: string, sub: string, tag: string, onClick: () => void, key: string) => (
    <button key={key} type="button" role="radio" aria-checked={on} onClick={onClick} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
      <span className={`box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
      <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{t}</span>{sub && <span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{sub}</span>}</span>
      {tag && <span className="flex-none font-mono text-[8.5px] font-bold tracking-[0.1em] text-open-text">{tag}</span>}
    </button>
  );

  const bloqueSeguro = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      {conSeg && <div><div className="flex items-center justify-between gap-2"><span className={K}>{E2("TU SEGURO", "YOUR INSURANCE")}</span><span className="font-mono text-[9px] font-bold tracking-[0.1em] text-pro-ink">{E2("OBLIGATORIO", "REQUIRED")}</span></div>
        <div role="radiogroup" aria-label={E2("Tu seguro", "Your insurance")} className="mt-2.5 flex flex-col gap-2">
          {sa.segs.filter((x) => x.kind !== "none").map((x) => radio(segSel === x.id, nombreSeguro(x, sa.cat, es), [x.last4 ? `••• ${x.last4}` : "", PARA.find((z) => z[0] === x.para)?.[es ? 1 : 2] ?? ""].filter(Boolean).join(" · ").toUpperCase(), E2("EN TU CUENTA", "IN YOUR ACCOUNT"), () => elegirSeg(x.id), x.id))}
          {radio(segSel === "none", E2("No tengo seguro", "No insurance"), sinSegL, "", () => elegirSeg("none"), "none")}
        </div>
        <div className="mt-2.5 flex">{yo ? <Button variant="secondary" size="md" icon="plus" onClick={() => { if (segSel) v.elegir(segSel); v.setSegHoja("form"); }}>{sa.segs.length ? E2("Agregar otro seguro", "Add another insurance") : E2("Agrega tu seguro", "Add your insurance")}</Button>
          : <Button variant="secondary" size="md" icon="users" onClick={entrar}>{E2("Entra para usar tu seguro", "Sign in to use your insurance")}</Button>}</div>
        {cp && <div className="mt-2.5 flex items-start gap-[7px] text-[12px] font-bold leading-[1.45]" style={{ color: cp.ok ? "var(--tl-open-text)" : "var(--tl-pro-ink)" }}><span className="grid flex-none pt-px"><Icon name={cp.ok ? "check" : "warning"} size={13} color="currentColor" /></span>{cp.t}.</div>}
        {cp && !cp.ok && (
          <div data-screen-label="Booking · no aceptan tu seguro" className="mt-3 flex flex-col gap-2">
            {pideSin && radio(pagoSin, E2("Pagar el precio sin seguro", "Pay the uninsured price"), pagoSinL, "", () => setPagoSin(!pagoSin), "sin")}
            <div className="flex"><Button variant="secondary" size="md" icon="search" onClick={() => router.push("/c/doctores")}>{E2("Buscar otro lugar", "Find another place")}</Button></div>
          </div>)}
      </div>}
      {conSeg && <div><div className={K}>{E2("¿PARA QUIÉN ES?", "WHO IS IT FOR?")}</div>
        <div className="mt-2 flex flex-wrap gap-2">{PARA.map(([k, a, b]) => <Chip key={k} variant={para === k ? "selected" : "filter"} onClick={() => { setPara(k); setMayor(false); }}>{es ? a : b}</Chip>)}</div>
        {para === "hijo" && <div className="mt-2 rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{E2("Escribe su nombre y edad en la nota. Un adulto responsable va con el niño o la niña.", "Write their name and age in the note. A responsible adult comes with the child.")}</div>}
        {edadMin > 0 && para === "hijo" && <div role="alert" className="mt-2 rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-danger">{E2(`Este servicio es solo para mayores de ${edadMin} años.`, `This service is only for people ${edadMin} or older.`)}</div>}
        {edadMin > 0 && !!para && para !== "hijo" && <button type="button" role="checkbox" aria-checked={mayor} onClick={() => setMayor(!mayor)} className={`mt-2.5 flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${mayor ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
          <span className={`grid h-5 w-5 flex-none place-items-center rounded-[6px] ${mayor ? "bg-ink" : "border-[1.5px] border-ink/25"}`}>{mayor && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.6} />}</span>
          <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{para === "yo" ? E2(`Tengo ${edadMin} años o más`, `I am ${edadMin} or older`) : E2(`La persona tiene ${edadMin} años o más`, `The person is ${edadMin} or older`)}</span><span className="mt-0.5 block text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Pueden pedir identificación al llegar.", "They may ask for ID on arrival.")}</span></span>
        </button>}
        {para === "otro" && <div className="mt-2 rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{E2("La persona tiene que estar de acuerdo con la cita.", "The person has to agree to the visit.")}</div>}
      </div>}
      {preguntaMotivo(sa.tipo) && <div><div className={K}>{E2("¿PARA QUÉ ES LA CITA? · OPCIONAL", "WHAT IS THE VISIT FOR? · OPTIONAL")}</div>
        <div className="mt-1 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Solo lo ve el consultorio; nunca sale en reseñas.", "Only the clinic sees it; never in reviews.")}</div>
        <div className="mt-2 flex flex-wrap gap-2">{WHY.map(([k, a, b]) => <Chip key={k} variant={why === k ? "selected" : "filter"} onClick={() => setWhy(why === k ? null : k)}>{es ? a : b}</Chip>)}</div>
      </div>}
      <div>
        <div className="flex justify-between gap-2.5"><span className={K}>{E2(`NOTA PARA ${sitio.toUpperCase()} · OPCIONAL`, `NOTE FOR ${sitio.toUpperCase()} · OPTIONAL`)}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length}/300</span></div>
        <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} rows={3} aria-label={E2(`Nota para ${sitio}`, `Note for ${sitio}`)}
          placeholder={conSeg ? E2("Ej.: es la primera vez y prefiero en la tarde", "E.g. it is my first visit and I prefer afternoons") : E2("Ej.: es un perro mediano, 4 años", "E.g. it is a medium dog, age 4")} className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
        <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2(`No mandes fotos de documentos ni resultados. Se guarda cifrada y se borra ${diasTxt(notaDias, true)} después de la cita.`, `Do not send photos of documents or results. It is stored encrypted and deleted ${diasTxt(notaDias, false)} after the visit.`)}</div>
      </div>
    </div>
  );
  const bloqueHora = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      {sa.gente.length > 0 && (
        <div><div className={K}>{E2("¿CON QUIÉN?", "WITH WHOM?")}</div>
          <div role="radiogroup" aria-label={E2("¿Con quién?", "With whom?")} className="mt-2 flex flex-col gap-2">
            {personas
              .map((o) => radio(con === o.id, o.t, o.s, "", () => { setCon(o.id); setH(null); }, o.id))}
          </div></div>)}
      <div><div className={K}>{E2("DÍA", "DAY")}</div><div className="mt-[11px] grid min-w-0">{dias.length ? <DateStrip days={dias} selected={`d${i}`} onSelect={(id: string) => { setI(Number(id.slice(1))); setH(null); }} /> : <div className="h-[66px]" />}</div>{H?.tope && <p className="m-0 mt-2 text-[12.5px] leading-[1.45] text-ink/70">{es ? H.tope.es : H.tope.en}</p>}</div>
      {cargando && !H ? <div className="h-24 animate-pulse rounded-[15px] bg-paper" /> : hayLibres ? (
        <div aria-busy={cargando}><div className={K}>{tit(E2("HORA", "TIME"))}</div><div className="mt-[9px] grid"><TimeSlots slots={slots.map(({ t, taken }) => ({ t, taken }))} selected={hSel != null ? horaL(hSel) : ""} onSelect={(t: string) => { const x = slots.find((z) => z.t === t && !z.taken); if (x) setH(x.m); }} /></div></div>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-[15px] bg-paper px-[15px] py-3.5">
          <div className="text-[13.5px] font-bold leading-[1.4]">{vacioL}</div>
          {H?.sig && <button type="button" onClick={() => { setI(H.sig!.i); setH(null); }} className="inline-flex min-h-11 items-center text-left text-[12.5px] font-bold text-action">{E2(`Ver el siguiente día libre · desde las ${horaL(H.sig.m)}`, `See the next open day · from ${horaL(H.sig.m)}`)}</button>}
        </div>
      )}
      {llenos.length > 0 && (
        <div data-pieza="lista-de-espera"><div className={K}>{E2("DÍAS LLENOS · LISTA DE ESPERA", "FULL DAYS · WAITLIST")}</div>
          <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Toca un día y te avisamos si se libera una hora.", "Tap a day and we tell you if a time opens up.")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{llenos.map((d) => <Chip key={d.ymd} variant={espero.includes(d.ymd) ? "selected" : "filter"} aria-pressed={espero.includes(d.ymd)} onClick={() => void esperaDia(d.ymd)}>{`${d.i === 0 ? E2("HOY", "TODAY") : DOW(es)[d.dow]} ${d.num}`}</Chip>)}</div>
          {esperaMsg && <div role="alert" className="mt-2 rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-danger">{esperaMsg}</div>}
          {llenos.some((d) => espero.includes(d.ymd)) && <div role="status" className="mt-2 text-[12px] font-semibold leading-[1.5] text-action">{E2(`Estás en la lista. Avisamos por orden y la hora no queda apartada: entra pronto a pedirla. ${Sitio} solo ve cuántas personas esperan, y tu lugar se borra al pasar el día.`, `You are on the list. We notify people in order and the time is not held: come in soon to request it. ${Sitio} only sees how many people are waiting, and your spot is deleted once the day passes.`)}</div>}
        </div>)}
      <div className="flex items-center gap-[9px] rounded-[13px] bg-action/[.07] px-[13px] py-[11px]"><Icon name="clock" size={15} color="var(--tl-action)" /><span className="text-[12.5px] font-bold leading-[1.4] text-action-hover">{duraL}</span></div>
      {hSel != null && <div className="text-[12.5px] font-bold">{cuandoL}</div>}
    </div>
  );
  const resumen = (
    <div className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{E2("TU CITA", "YOUR VISIT")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nm(s.name)} · {sa.negocio.nombre}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v2], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v2}</span></div>)}</div>
    </div>
  );
  const pago = (
    <div className={`flex flex-col gap-3 p-4 ${caja}`}>
      <div className="flex items-baseline justify-between gap-3"><span className={K}>{E2("PRECIO", "PRICE")}</span><span className="font-display text-[18px] font-extrabold">{P.l}</span></div>
      {sesion && <div data-pieza="sesion" className="rounded-[12px] bg-action/[.07] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-action-hover">{E2(`Sería tu sesión ${sesion.n} de ${sesion.de}.`, `This would be session ${sesion.n} of ${sesion.de}.`)}{delPaquete ? E2(" El precio es del paquete completo, no de cada sesión.", " The price is for the whole package, not for each session.") : ""}</div>}
      {P.s && <div className="text-right font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{P.s}</div>}
      {pideSin && <div className="rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{cp!.t}{E2(". Elegiste pagar el precio sin seguro.", ". You chose to pay the uninsured price.")}</div>}
      {precioSePregunta(s, P) && <div data-pieza="precio-se-pregunta" className="rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{E2(`Este servicio no tiene precio puesto. ${Sitio} te lo dice: pregúntalo antes de ir. En la app no se cobra nada.`, `This service has no price set. ${Sitio} tells you: ask before you go. Nothing is charged in the app.`)}</div>}
      <div className="border-t border-ink/[.07] pt-3"><div className={K}>{E2("CÓMO SE PAGA", "HOW YOU PAY")}</div>
        <div className="mt-2 flex justify-between gap-3 text-[13px] font-bold"><span>{E2("Hoy, al enviar", "Today, when you send")}</span><span>{E2("Nada", "Nothing")}</span></div>
        <div className="text-[11.5px] font-medium text-ink/60">{E2("No se cobra nada al pedir la cita.", "Nothing is charged when you request.")}</div>
        <div className="mt-2 flex justify-between gap-3 text-[13px] font-bold"><span>{conSeg ? E2("En la consulta", "At the visit") : E2("Ese día", "That day")}</span><span>{delPaquete ? E2("Del paquete", "Part of the package") : P.l}</span></div>
        <div className="text-[11.5px] font-medium text-ink/60">{P.declarado || P.copago ? E2(`Lo confirma ${sitio} con tu seguro.`, `${Sitio} confirms it with your insurance.`) : E2("Se paga en el local.", "Paid in person.")}</div></div>
    </div>
  );
  const toggle = (on: boolean, set: (x: boolean) => void, t: string, s2: string) => (
    <div role="switch" aria-checked={on} aria-label={t} tabIndex={0} onClick={() => set(!on)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(!on); } }} className="flex cursor-pointer items-center gap-3 border-t border-ink/[.07] pt-3.5 first:border-0 first:pt-0">
      <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{t}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{s2}</div></div>
      <span className={`relative h-6 w-[42px] flex-none rounded-full transition-colors ${on ? "bg-ink" : "bg-ink/20"}`}><span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-transform ${on ? "translate-x-[21px]" : "translate-x-[3px]"}`} /></span>
    </div>
  );
  const extras = (
    <div className={`flex flex-col gap-3.5 p-4 ${caja}`}>
      {!hablaEs && toggle(interp, setInterp, E2("Necesito intérprete", "I need an interpreter"), sa.h.interp ? E2(`${Sitio} lo ofrece sin costo.`, `${Sitio} offers it for free.`) : E2(`Se lo decimos ${alSitio(sa.tipo)}. Pregúntale si lo tiene antes de ir.`, `We tell ${sitio}. Ask if they have one before you go.`))}
      {toggle(sms, setSms, E2("Avisos", "Alerts"), E2("Te avisamos cuando confirmen y el día antes. Sin el nombre del lugar.", "We let you know when confirmed and the day before. Without the name of the place."))}
    </div>
  );
  const bueno = (
    <div className={`flex flex-col gap-2.5 p-4 ${caja}`}>
      <div className={K}>{E2("BUENO SABER", "GOOD TO KNOW")}</div>
      {saber.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.5] text-ink/70"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" /></span>{t}</div>)}
    </div>
  );
  const trae = <><Visitas fases={s.fases} conSeguro={conSeg} es={es} /><QueTraer trae={s.trae} tele={tele} quien={sa.negocio.nombre} mascota={!conSeg} es={es} /></>;
  const emer = !conSeg ? null : <div className="flex items-start gap-[11px] rounded-2xl bg-danger/[.07] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="emergency" size={17} color="var(--tl-danger)" /></span><span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{E2("Si es una emergencia, llama al 911. No esperes una cita.", "If it is an emergency, call 911. Do not wait for an appointment.")}</span></div>;
  const errorBox = error ? <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;
  const antes = alInstante ? null : <PlazoAntes negocio={sa.negocio.id} i={i} m={hSel} quien={sa.negocio.nombre} es={es} />;

  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label="APP-NEG-SALUD-BOOKING · móvil" className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid"><StepHeader title={T[paso]} step={paso + 1} total={3} backLabel={E2("Volver", "Back")} onBack={paso > 0 ? () => { setPaso(paso - 1); window.scrollTo({ top: 0 }); } : volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">
          {paso === 0 && bloqueSeguro}
          {paso === 1 && bloqueHora}
          {paso === 2 && <>{emer}{resumen}{trae}{antes}{pago}{extras}{bueno}</>}
          {errorBox}
        </div>
        <div data-screen-label="Booking · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex items-center gap-3.5">
            <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{E2("HOY PAGAS", "TODAY YOU PAY")}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{s.gratis ? E2("Gratis", "Free") : E2("Nada", "Nothing")}</div></div>
            <div className="flex min-w-0 flex-1"><Button block disabled={!okPaso || ocupado} onClick={sigue}>{paso === 2 ? (ocupado ? E2("Enviando…", "Sending…") : enviarL) : E2("Continuar", "Continue")}</Button></div>
          </div>
          {!okPaso && falta && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{falta.toUpperCase()}</div>}
          {paso === 2 && <div className="mt-[7px] text-center font-mono text-[9px] font-semibold tracking-[0.08em] text-ink/60">{pieL.toUpperCase()}</div>}
        </div>
      </div>
      <div data-screen-label="APP-NEG-SALUD-BOOKING · desktop" className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{sa.negocio.nombre}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">Booking</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${sa.negocio.nombre} · ${nm(s.name)}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-[26px]">
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[0]}</div>{bloqueSeguro}</div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[1]}</div>{bloqueHora}</div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{E2("Antes de enviar", "Before you send")}</div><div className="flex flex-col gap-3">{emer}{extras}{bueno}</div></div>
          </div>
          <aside className="sticky top-[96px] flex flex-col gap-3">
            {resumen}{trae}{antes}{pago}
            <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">
              {!listo && <div className="text-center text-[12px] font-bold text-pro-ink">{falta}</div>}
              <div className="flex items-center gap-3.5">
                <div className="flex-none pl-0.5"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{E2("HOY PAGAS", "TODAY YOU PAY")}</div><div className="mt-1 font-display text-[21px] font-extrabold leading-none tracking-[-0.02em]">{s.gratis ? E2("Gratis", "Free") : E2("Nada", "Nothing")}</div></div>
                <div className="flex min-w-0 flex-1"><Button variant="primary" block disabled={!listo || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : enviarL}</Button></div>
              </div>
              {errorBox}
            </div>
          </aside>
        </div>
      </div>
      {v.segHoja && <SaSeguro v={v} />}
    </div>
  );
}
