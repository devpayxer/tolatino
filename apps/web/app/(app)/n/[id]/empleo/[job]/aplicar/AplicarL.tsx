"use client";
/* 30 dic (MG) · Aplicar en el diseño nuevo: corto y en una sola página, con «Enviar» siempre a la vista (como Indeed y LinkedIn Easy Apply). Lo que falta, lo que se envía
   y quién lo revisa: Aplicar.tsx (useAplicar) y el servidor. */
import { CampoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { diasL, horarioL } from "@/lib/jobs-txt";
import { enFrase } from "../../../limpio/Comun";
import { Flujo, NotasL, QueEs, ResumenL, Tramo } from "../../../limpio/Flujo";
import { useAplicar, type PropsAplicar } from "./Aplicar";

export function AplicarL(props: PropsAplicar) {
  const { v, es, E2, name, setName, phone, setPhone, exp, setExp, note, setNote, days, setDays, langs, setLangs, reqs, setReqs, enviando, error, title, pay, fit, miss, volver, enviar, tog, EX, DL, sum } = useAplicar(props);
  const t = E2("Aplicar", "Apply");
  const cuerpo = <>
    <QueEs t={title} d={`${v.bname}, ${pay}`} foto={v.logo} ic="tienda" />
    <Tramo t={E2("Tus datos", "Your details")}>
      <CampoLf l={E2("Nombre y apellido", "Full name")} value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="name" />
      <CampoLf l={E2("Teléfono", "Phone")} value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 20))} inputMode="tel" autoComplete="tel" />
    </Tramo>
    <Tramo t={E2("Experiencia en esto", "Experience in this")}>
      <div role="radiogroup" aria-label={E2("Experiencia", "Experience")} className="lf-pils">{([0, 1, 3, 4] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={exp === k} className="lf-pil lcf-pil" onClick={() => setExp(k)}>{EX[k]}</button>)}</div>
      <CampoLf area l={E2("Cuéntales (opcional)", "Tell them (optional)")} value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} placeholder={E2("Dónde has trabajado, qué sabes hacer…", "Where you have worked, what you can do…")} ayuda={`${note.length}/200`} />
    </Tramo>
    <Tramo t={E2("Días que puedes", "Days you can work")} d={E2(`Este puesto: ${diasL(v.days, es).toLowerCase()}, ${horarioL(v.start, v.end)}.`, `This job: ${diasL(v.days, es)}, ${horarioL(v.start, v.end)}.`)}>
      <div className="lcf-sem">{DL.map((l, d) => <button key={d} type="button" aria-pressed={days.includes(d)} data-puesto={v.days.includes(d) ? "" : undefined} onClick={() => setDays((x) => tog(x, d))}>{l}</button>)}</div>
      {fit ? <p className="lcf-dice" data-tono="ok">{E2("Puedes todos los días", "You can work all days")}</p> : null}
    </Tramo>
    <Tramo t={E2("Idiomas que hablas", "Languages you speak")}>
      <div className="lf-pils">{([["es", E2("Español", "Spanish")], ["en", E2("Inglés", "English")]] as const).map(([k, l]) => <PildoraLf key={k} on={langs.includes(k)} onClick={() => setLangs((x) => tog(x, k))}>{l}</PildoraLf>)}</div>
    </Tramo>
    {v.req.length > 0 ? <Tramo t={E2("Confirma que cumples", "Confirm you meet")}>{v.req.map((q, i) => <OpcionLf key={i} tipo="checkbox" on={reqs[i] ?? false} onCambio={() => setReqs((x) => x.map((y, j) => (j === i ? !y : y)))} t={es ? q[0] : q[1] || q[0]} />)}</Tramo> : null}
    <NotasL l={[["cand", E2(`Tu teléfono solo lo ve ${v.bname}. No se pide CV, estatus migratorio ni SSN.`, `Only ${v.bname} sees your phone. No resume, immigration status or SSN.`)]]} />
  </>;
  return <Flujo es={es} pantalla="APP-NEG-JOB-APLICAR" etiqueta="APP-NEG-JOB-APLICAR" barraEtiqueta="Aplicar · barra" titulo={t} sub={`${v.bname}, ${title}`} volver={volver} error={error || undefined}
    pasos={[{ t, c: cuerpo }]} izq={cuerpo} lado={<section className="lcf-tr"><h2>{E2("Resumen", "Summary")}</h2><ResumenL filas={sum} /></section>}
    barra={{ cta: E2("Enviar solicitud", "Send application"), al: enviar, off: !!miss || enviando, falta: miss ? `${E2("Falta: ", "Missing: ")}${enFrase(miss).replace(/^./, (c) => c.toLowerCase())}` : null, nota: miss ? undefined : E2("Lo ves en tu solicitud cuando respondan", "You see it in your application when they reply") }} />;
}
