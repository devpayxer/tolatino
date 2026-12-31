"use client";
/* 30 dic (MF) · Comunidad sin cuenta en la app nueva: qué hay detrás y cómo entrar. Igual que ../Invitado.tsx, el servidor solo dice qué clase de cosa pasó y cuándo (ni nombres ni
   textos de vecinos); Hoy en el barrio sí es de todos. */
import "@tolatino/ui/limpio-comunidad.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { LINEA_FIJA } from "@/lib/comunidad-filtro";
import { useAhora } from "@/lib/ahora";
import type { ResumenInvitado } from "@/lib/comunidad";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { haceL, numL, type Dibujos } from "./Marco";

const IC: Record<ResumenInvitado["actividad"][number]["kind"], TrazoLc> = { pregunta: "ayu", recomendacion: "estr", encuesta: "lista", publicacion: "nov" };
export function InvitadoVista({ es, ciudad, d, dib = {} }: { es: boolean; ciudad: string; d: ResumenInvitado; dib?: Dibujos }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), ahora = useAhora(), router = useRouter(), entrar = () => router.push(`/entrar?volver=${encodeURIComponent("/comunidad")}`);
  const QUE = { pregunta: E2("Un vecino preguntó", "A neighbor asked"), recomendacion: E2("Un vecino recomendó un negocio", "A neighbor recommended a business"), encuesta: E2("Un vecino abrió una encuesta", "A neighbor started a poll"), publicacion: E2("Un vecino publicó", "A neighbor posted") };
  return (
    <div data-lc="" data-comunidad-nueva="" data-screen-label="Comunidad · muro de registro"><div className="lc-pag lc-invi">
      <div className="lc-inh"><div><h1>{E2("La conversación de tu barrio", "Your neighborhood conversation")}</h1><p>{E2("Pregunta, recomienda y entérate de lo que pasa cerca de ti. Solo vecinos con teléfono verificado.", "Ask, recommend and hear what's going on near you. Verified neighbors only.")}</p>
        <div className="lc-dosb2"><button type="button" className="lc-gde" onClick={entrar}>{E2("Entrar con mi teléfono", "Sign in with my phone")}</button><button type="button" className="lc-b2" onClick={() => router.push("/comunidad/hoy")}>{E2("Ver lo de hoy", "See today")}</button></div></div><span className="lc-inhd" aria-hidden="true">{dib.gente}</span></div>
      <div className="lc-trio lc-inv3">{([[d.vecinos, E2(`Vecinos en ${ciudad}`, `Neighbors in ${ciudad}`)], [d.preguntas, E2("Preguntas esta semana", "Questions this week")], [d.negocios, E2("Negocios recomendados", "Businesses recommended")]] as const).map(([n, l]) => <div key={l}><b>{numL(n, es)}</b><small>{l}</small></div>)}</div>
      {d.actividad.length ? <><h2 className="lc-h2c">{E2("Lo que se habla hoy", "What people are talking about")}</h2>
        <div className="lc-inp" data-screen-label="Comunidad · solo vecinos">{d.actividad.map((x, i) => <button key={i} type="button" className="lc-conv" onClick={entrar}><span className="lc-cvq"><span className="lc-cir"><Ic n={IC[x.kind]} /></span><span><small>{haceL(x.at, es, ahora)}</small><b>{QUE[x.kind]}</b></span></span><span className="lc-cvr lc-cie"><Ic n="cand" s={18} /><em>{E2("Entra para leer lo que responden", "Sign in to read the answers")}</em></span></button>)}</div></> : null}
      <h2 className="lc-h2c">{E2("Para qué sirve", "What it's for")}</h2>
      <div className="lc-inr">{([[dib.msj, E2("Pregunta", "Ask"), E2("Mecánico, pediatra, sastre: te contesta quien ya fue.", "Mechanic, pediatrician, tailor: people who went answer you.")], [dib.estr, E2("Recomienda", "Recommend"), E2("A tu barbero, tu cocinera, tu plomero. Los demás votan.", "Your barber, your cook, your plumber. Others vote.")],
        [dib.rango, E2("Sube de rango", "Move up in rank"), E2("De Recluta a General del Barrio. Nada se compra.", "From Recruit to Neighborhood General. Nothing is for sale.")]] as const).map(([ic, t, x]) => <div key={t}><span aria-hidden="true">{ic}</span><b>{t}</b><p className="lc-gris">{x}</p></div>)}</div>
      <p className="lc-gris lc-fin">{es ? LINEA_FIJA.es : LINEA_FIJA.en} {E2("Entrar toma un minuto: tu teléfono y un código por SMS.", "Signing in takes a minute: your phone and a text code.")}</p>
    </div></div>);
}
