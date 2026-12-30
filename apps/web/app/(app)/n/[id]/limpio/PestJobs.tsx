"use client";
/* 30 dic (MG) · Jobs en la página nueva: cada vacante con su pago, horario, idiomas, beneficios, tu solicitud y guardar. «Solicitar» abre la vacante, donde se aplica (como en Jobs.tsx). */
import "./resenas.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { conRed } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { VacanteFicha } from "@/lib/jobs";
import { bi, diasL, haceL, horarioL, idiomasL, pagoL, tipoL } from "@/lib/jobs-txt";
import { useAvisoFallo } from "../../../AvisoFallo";
import { vacGuardar } from "../acciones-jobs";
import { TAG_APP } from "../Jobs";
import { enFrase } from "./Comun";

export function PestJobs({ jobs, negocio, sesion, es }: { jobs: VacanteFicha[]; negocio: string; sesion: boolean; es: boolean }) {
  const router = useRouter(), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [saved, setSaved] = useState<Record<string, boolean>>(Object.fromEntries(jobs.map((j) => [j.id, j.saved])));
  const [fallo, decir] = useAvisoFallo();
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`/n/${negocio}?tab=jobs`)}`);
  const guardar = async (id: string) => {
    if (!sesion) return entrar();
    setSaved((s) => ({ ...s, [id]: !s[id] }));
    const r = await conRed(() => vacGuardar(id));
    if (r.ok) return;
    setSaved((s) => ({ ...s, [id]: !s[id] }));
    if ("entrar" in r && r.entrar) entrar(); else decir(E2(r.msg.es, r.msg.en));
  };
  return (
    <div data-screen-label="Ficha · jobs">
      <div className="lcr-cab"><h3>{E2("Están contratando", "They are hiring")}</h3><p>{E2(`${jobs.length} ${jobs.length > 1 ? "vacantes" : "vacante"}, aplicas sin CV`, `${jobs.length} ${jobs.length > 1 ? "openings" : "opening"}, apply without a resume`)}</p></div>
      {jobs.map((j) => {
        const tg = j.mi ? TAG_APP(es, j.ivOk)[j.mi] : null, ver = () => router.push(`/n/${negocio}/empleo/${j.id}`), t = bi(j.title, es);
        return (
          <article key={j.id} className="lcr-job" data-vacante={j.id}>
            <div><button type="button" className="lcr-tit" onClick={ver}>{t}</button>
              <button type="button" className="lc-red" aria-label={saved[j.id] ? E2("Quitar de guardadas", "Unsave") : E2("Guardar", "Save")} aria-pressed={!!saved[j.id]} onClick={() => void guardar(j.id)}><Ic n="cor" s={20} lleno={!!saved[j.id]} /></button></div>
            <em>{pagoL(j.payFrom, j.payTo, es)}{j.tips ? E2(" + propinas", " + tips") : ""}</em>
            <p className="lc-gris">{`${diasL(j.days, es)}, ${horarioL(j.start, j.end)}`.replace(/ · /g, ", ")}</p>
            <p className="lc-gris">{idiomasL(j.langEs, j.langEn, es).replace(/ · /g, ", ")}</p>
            {j.ben.length ? <ul>{j.ben.slice(0, 3).map((b, i) => <li key={i}>{es ? b[0] : b[1] || b[0]}</li>)}</ul> : null}
            <small style={{ marginTop: 6 }}>{tipoL(j.kind, es)}, {haceL(j.ago, es).toLowerCase()}</small>
            <div className="lcr-pst">{tg ? <><span className="lcr-est" data-tono={tg[1]}>{enFrase(tg[0])}</span><button type="button" className="lc-b2" onClick={ver}>{E2("Ver la vacante", "See the opening")}</button></>
              : <button type="button" className="lc-b1" onClick={ver}>{E2("Solicitar", "Apply")}</button>}</div>
          </article>
        );
      })}
      {fallo}
    </div>
  );
}
