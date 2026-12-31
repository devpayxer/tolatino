"use client";
/* 30 dic (MG) · Aplicar en el diseño nuevo: corto y en una sola página, con «Enviar» siempre a la vista (como Indeed y LinkedIn Easy Apply). Lo que falta, lo que se envía
   y quién lo revisa: Aplicar.tsx (useAplicar) y el servidor. */
import { CampoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { diasL, horarioL } from "@/lib/jobs-txt";
import { enFrase } from "../../../limpio/Comun";
import { Flujo, NotaL, QueEs, TotalL, Tramo } from "../../../limpio/Flujo";
import { UnaL } from "../../../limpio/Pide";
import { useAplicar, type PropsAplicar } from "./Aplicar";

export function AplicarL(props: PropsAplicar) {
  const { v, es, E2, name, setName, phone, setPhone, exp, setExp, note, setNote, days, setDays, langs, setLangs, reqs, setReqs, enviando, error, title, pay, fit, miss, volver, enviar, tog, EX, DL, sum } = useAplicar(props);
  const t = E2("Solicitar", "Apply");
  const falta = !name.trim() ? E2("Escribe tu nombre", "Write your name") : phone.replace(/\D/g, "").length < 10 ? E2("Escribe tu teléfono", "Write your phone") : exp == null ? E2("Di qué experiencia tienes", "Tell them your experience") : !days.length ? E2("Escoge los días que puedes", "Choose the days you can work") : E2("Confirma los requisitos", "Confirm the requirements");
  const cuerpo = <>
    <QueEs t={title} neg={v.bname} d={pay} foto={v.logo} ic="tienda" />
    <>
      <CampoLf l={E2("Nombre y apellido", "Full name")} value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="name" />
      <CampoLf l={E2("Teléfono", "Phone")} value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 20))} inputMode="tel" autoComplete="tel" ayuda={E2(`Solo lo ve ${v.bname}.`, `Only ${v.bname} sees it.`)} />
    </>
    <Tramo t={E2("¿Tienes experiencia?", "Do you have experience?")}>
      <UnaL l={E2("¿Tienes experiencia?", "Do you have experience?")} L={([0, 1, 3, 4] as const).map((k) => ({ k: String(k), t: EX[k]!, on: exp === k, al: () => setExp(k) }))} />
      <NotaL l={E2("Cuéntales", "Tell them")} es={es} value={note} onCambio={setNote} tope={200} ph={E2("Dónde has trabajado, qué sabes hacer", "Where you have worked, what you can do")} />
    </Tramo>
    <Tramo t={E2("¿Qué días puedes?", "Which days can you work?")} d={E2(`Este puesto: ${diasL(v.days, es).toLowerCase()}, ${horarioL(v.start, v.end)}.`, `This job: ${diasL(v.days, es)}, ${horarioL(v.start, v.end)}.`)}>
      <div className="lcf-sem">{DL.map((l, d) => <button key={d} type="button" aria-pressed={days.includes(d)} data-puesto={v.days.includes(d) ? "" : undefined} onClick={() => setDays((x) => tog(x, d))}>{l}</button>)}</div>
      {fit ? <p className="lcf-dice" data-tono="ok">{E2("Puedes todos los días", "You can work all days")}</p> : null}
    </Tramo>
    <Tramo t={E2("¿Qué idiomas hablas?", "Which languages do you speak?")}>
      <div className="lf-pils">{([["es", E2("Español", "Spanish")], ["en", E2("Inglés", "English")]] as const).map(([k, l]) => <PildoraLf key={k} on={langs.includes(k)} onClick={() => setLangs((x) => tog(x, k))}>{l}</PildoraLf>)}</div>
    </Tramo>
    {v.req.length > 0 ? <Tramo t={E2("Confirma que cumples", "Confirm you meet")}>{v.req.map((q, i) => <OpcionLf key={i} tipo="checkbox" on={reqs[i] ?? false} onCambio={() => setReqs((x) => x.map((y, j) => (j === i ? !y : y)))} t={es ? q[0] : q[1] || q[0]} />)}</Tramo> : null}
  </>;
  return <Flujo es={es} pantalla="APP-NEG-JOB-APLICAR" etiqueta="APP-NEG-JOB-APLICAR" barraEtiqueta="Aplicar · barra" titulo={t} volver={volver} error={error || undefined}
    izq={cuerpo} lado={<TotalL t={E2("Resumen", "Summary")} filas={sum.slice(1).filter(([, x]) => x !== "—").map(([k, x]) => [enFrase(k), x.replace(/ · /g, ", ")])} leg={E2(`No se pide CV, estatus migratorio ni SSN. Cuando respondan, lo ves en tu solicitud.`, `No resume, immigration status or SSN. When they reply, you see it in your application.`)} />}
    barra={{ cta: E2("Enviar solicitud", "Send application"), al: enviar, off: !!miss || enviando, falta: miss ? falta : null }} />;
}
