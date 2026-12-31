"use client";
/* 30 dic (MG) · Lo que comparten las pantallas de la comida por semana con el dibujo aprobado. Solo pinta: los platos, las cuentas y los permisos llegan hechos. */
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CampoLf, FilaLf, Ico, PildoraLf } from "@tolatino/ui/limpio-formas";
import { useState, type ReactNode } from "react";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE, type Clave } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AlergiaEscrita } from "../../n/[id]/pagar/AlergiaPedido";
import { AvisoArriba } from "../../pago/limpio/Fecha";
import "./semana.css";

type Bi = { es: string; en: string };
type Plato = { id: string; nombre: Bi; descr: Bi; foto: string | null; alergenos: string[] };
const tx = (b: Bi, es: boolean) => (es ? b.es : b.en);
export const FotoPlato = ({ src }: { src: string | null }) => (src ? <Foto src={src} alt="" ancho={64} /> : <span className="lf-sinf"><Ic n="img" /></span>);

export function Raiz({ es, pantalla, titulo, volver, atras, children, lado, barra, aviso, hojas }: { es: boolean; pantalla: string; titulo: string; volver: () => void; atras: string; children: ReactNode; lado?: ReactNode; barra?: ReactNode; aviso: string | null; hojas?: ReactNode }) {
  return (
    <div data-lc="" data-pantalla={pantalla} className="lf-raiz"><div className={`lf-pag lf-media${barra ? "" : " sm-sinbarra"}`}>
      <BarraLf t={titulo} atrasL={`${dosIdiomas(es, "Volver", "Back")}: ${atras}`} onAtras={volver} />
      {lado ? <div className="lf-dosc"><div className="lf-izq">{children}</div><aside className="lf-lado">{lado}{barra ? <div className="lf-solo-c">{barra}</div> : null}</aside></div> : <div className="lf-izq">{children}</div>}</div>
      {barra ? <div className="lf-barra">{barra}</div> : null}
      {hojas}
      {aviso ? <AvisoArriba>{aviso}</AvisoArriba> : null}
    </div>);
}

export const Titulo = ({ t, cuenta, lleno }: { t: string; cuenta: string; lleno: boolean }) => <div className="sm-tit"><h2>{t}</h2><b data-lleno={lleno ? "" : undefined}>{cuenta}</b></div>;

/* El menú de una semana para escoger. */
export function Escoger({ es, platos, dias, cuantos, alergenos, onCambio, onLleno }: { es: boolean; platos: Plato[]; dias: number; cuantos: Record<string, number>; alergenos: string[]; onCambio: (x: Record<string, number>) => void; onLleno: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), suma = Object.values(cuantos).reduce((a, n) => a + n, 0);
  const poner = (id: string, d: number) => { if (d > 0 && suma >= dias) return onLleno(); onCambio({ ...cuantos, [id]: Math.max(0, (cuantos[id] ?? 0) + d) }); };
  return (
    <div className="sm-pls">{platos.map((p) => {
      const lleva = p.alergenos.flatMap((k) => { const n = NOMBRES[k as Clave]?.n; return n ? [tx(n, es)] : []; }), cer = p.alergenos.some((k) => alergenos.includes(k)), q = cuantos[p.id] ?? 0;
      return (
        <div key={p.id} className="lf-ren"><FotoPlato src={p.foto} /><div><b className="sm-n">{tx(p.nombre, es)}</b>
          {lleva.length ? <small className={cer ? "sm-cer" : undefined}>{`${cer ? E2("Lleva algo de tu alergia: ", "Has something you’re allergic to: ") : E2("Lleva ", "Contains ")}${lleva.join(", ").toLowerCase()}`}</small> : null}</div>
          <div className="lf-cant" data-toque="agregar"><button type="button" role="button" aria-label={E2("Uno menos", "One less")} disabled={!q} onClick={() => poner(p.id, -1)}><Ico n="menos" s={18} /></button><b>{q}</b><button type="button" role="button" aria-label={`${E2("Agregar", "Add")}: ${tx(p.nombre, es)}`} onClick={() => poner(p.id, 1)}><Ico n="mas" s={18} /></button></div></div>);
    })}</div>);
}

/* Los platos que lleva una semana. */
export function Lista({ es, platos }: { es: boolean; platos: { nombre: Bi; foto: string | null; n: number }[] }) {
  return <>{platos.map((p, i) => <div className="lf-ren" key={i}><FotoPlato src={p.foto} /><div><b className="sm-n">{tx(p.nombre, es)}</b><small>{p.n === 1 ? dosIdiomas(es, "1 plato", "1 meal") : dosIdiomas(es, `${p.n} platos`, `${p.n} meals`)}</small></div></div>)}</>;
}

const DE_FRENTE = ["mani", "nueces", "leche", "huevo"] as const;
export function Alergias({ es, negocio, atiende, al, onCambio, yaPlan }: { yaPlan?: boolean; es: boolean; negocio: string; atiende: boolean; al: AlergiaEscrita; onCambio: (x: AlergiaEscrita) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), av = alergiaValida(al), [otra, setOtra] = useState(() => !!al.nota || al.alergenos.some((k) => !(DE_FRENTE as readonly string[]).includes(k)));
  const marcar = (k: (typeof NUEVE)[number]) => onCambio({ ...al, alergenos: al.alergenos.includes(k) ? al.alergenos.filter((y) => y !== k) : NUEVE.filter((y) => y === k || al.alergenos.includes(y)) });
  if (!atiende) return <div className="lf-gru" data-alergia="no-atiende"><FilaLf i="ale" t={E2(`${negocio} no atiende peticiones de alergia por la app.`, `${negocio} does not take allergy requests in the app.`)} d={E2("Si tienes una alergia, llama al negocio antes de pedir. No la escribas en la nota del plato: puede que nadie la lea a tiempo.", "If you have an allergy, call the business before ordering. Do not write it in the dish note: it may not be read in time.")} /></div>;
  return (
    <section><h2>{E2("¿Alguna alergia?", "Any allergies?")}{yaPlan ? null : <> <small className="lc-gris lf-junto">{E2("si quieres", "optional")}</small></>}</h2>
      <div className="lf-pils">{(otra ? NUEVE : DE_FRENTE).map((k) => <PildoraLf key={k} on={al.alergenos.includes(k)} onClick={() => marcar(k)}>{tx(NOMBRES[k].n, es)}</PildoraLf>)}
        {otra ? null : <PildoraLf on={false} onClick={() => setOtra(true)}>{E2("Otra", "Other")}</PildoraLf>}</div>
      {otra ? <CampoLf l={E2("Otra alergia o un detalle", "Another allergy or a detail")} placeholder={E2("Sin nada frito en el mismo aceite", "Nothing fried in the same oil")} value={al.nota} autoComplete="off" onChange={(e) => onCambio({ ...al, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} error={av.ok ? null : tx(av.msg, es)} /> : null}
      {yaPlan ? <p className="lf-leg">{E2("Si la cambias, la cocina tiene que contestarte otra vez. No escribas nombres ni edades.", "If you change it, the kitchen has to answer you again. Don’t write names or ages.")}</p> : null}
      {al.alergenos.length || al.nota.trim() ? <p className="lf-leg">{E2(`${negocio} te dice si puede prepararlo así. Si no contesta o no puede, no se cobra.${yaPlan ? "" : " No escribas nombres ni edades."}`, `${negocio} tells you if it can make it that way. If it doesn’t reply or can’t, you aren’t charged.${yaPlan ? "" : " Don’t write names or ages."}`)}</p> : null}
    </section>);
}
