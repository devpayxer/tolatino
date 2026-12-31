"use client";
/* 30 dic (MG, MJ) · Jobs en la página nueva: el puesto, el pago, en qué consiste, hace cuánto y «Solicitar», que abre la vacante: ahí están los idiomas, los beneficios, los requisitos,
   guardarla y la solicitud. */
import "./resenas.css";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { VacanteFicha } from "@/lib/jobs";
import { bi, diasL, haceL, horaL, pagoL, tipoL } from "@/lib/jobs-txt";
import { TAG_APP } from "../Jobs";
import { enFrase } from "./Comun";

export function PestJobs({ jobs, negocio, es }: { jobs: VacanteFicha[]; negocio: string; es: boolean }) {
  const router = useRouter(), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-screen-label="Ficha · jobs">
      {jobs.map((j) => {
        const tg = j.mi ? TAG_APP(es, j.ivOk)[j.mi] : null, ver = () => router.push(`/n/${negocio}/empleo/${j.id}`), t = bi(j.title, es);
        const pago = pagoL(j.payFrom, j.payTo, es).replace(/\/hora$/, " la hora").replace(/\/hr$/, " an hour"), dias = diasL(j.days, es).replace(/ · /g, ", ");
        return (
          <article key={j.id} className="lcr-job" data-vacante={j.id}>
            <h3>{t}</h3>
            <em>{pago}{j.tips ? E2(" y propinas", " and tips") : ""}</em>
            <p className="lc-gris">{E2(`${tipoL(j.kind, true)}. ${dias}, de ${horaL(j.start)} a ${horaL(j.end)}.`, `${tipoL(j.kind, false)}. ${dias}, ${horaL(j.start)} to ${horaL(j.end)}.`)}</p>
            <small>{haceL(j.ago, es)}</small>
            {tg ? <div className="lcr-pst"><span className="lcr-est" data-tono={tg[1]}>{enFrase(tg[0])}</span><button type="button" className="lc-b2" aria-label={`${E2("Ver la vacante", "See the opening")}: ${t}`} onClick={ver}>{E2("Ver la vacante", "See the opening")}</button></div>
              : <button type="button" className="lc-b1" aria-label={`${E2("Solicitar", "Apply")}: ${t}`} onClick={ver}>{E2("Solicitar", "Apply")}</button>}
          </article>
        );
      })}
    </div>
  );
}
