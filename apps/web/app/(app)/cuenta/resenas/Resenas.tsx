"use client";
/* USR-RESENAS (diseño «To'Latino Mi cuenta» · revV): Escritas (estrellas, fecha, si es verificada, tu texto, la
   respuesta del negocio, «Útil» y si To'Latino la ocultó) y Por escribir (lo terminado en los últimos 30 días). Sin
   puntos de rango hasta que exista la gamificación. */
import { useRouter } from "next/navigation";
import type { MisResenas } from "@/lib/mi-cuenta";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { diaCorto, diaL, elDia } from "../fechas";
import { Estrella } from "@tolatino/ui/limpio-cliente";
import { fotoFondo } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import type { ReactNode } from "react";

export function Resenas({ dib, d, f, es, yo }: { dib?: ReactNode; d: MisResenas; f: "hechas" | "pend"; es: boolean; yo: Yo }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora();
  const router = useRouter(), ui = useCuentaUi();
  const R = d.escritas, P = d.porEscribir;
  const B: Bloque[] = [{ type: "chips", items: [{ l: `${E2("Escritas", "Written")} · ${R.length}`, on: f === "hechas", onClick: () => router.push("/cuenta/resenas") }, { l: `${E2("Por escribir", "To write")} · ${P.length}`, on: f === "pend", onClick: () => router.push("/cuenta/resenas?f=pend") }] }];
  if (f === "hechas") B.push(R.length ? { type: "rows", rows: R.map((r) => ({
    key: r.id, ph: r.foto, ini: r.bname.slice(0, 1), al: "flex-start" as const, t: r.bname,
    tag: r.st === "hidden" ? [E2("OCULTA POR TO’LATINO", "HIDDEN BY TO’LATINO"), "danger"] as [string, string] : r.reply ? [E2("RESPONDIDA", "REPLIED"), "signal"] as [string, string] : null,
    s: `${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)} · ${u(diaCorto(r.at, r.tz, es))}${r.verif ? E2(" · VERIFICADA", " · VERIFIED") : ""}`,
    x: [r.body ? `“${r.body}”` : "", r.reply ? `${E2("Respuesta: ", "Reply: ")}“${r.reply}”` : "", r.st === "hidden" && r.why ? `${E2("Motivo: ", "Reason: ")}${r.why}` : ""].filter(Boolean).join(" · "),
    v: `+${r.util}`, vs: E2("ÚTIL", "USEFUL"), on: () => router.push(`/n/${r.biz}/resena/tuya`),
    acts: [[E2("Ver mi reseña", "See my review"), "secondary", () => router.push(`/n/${r.biz}/resena/tuya`)]] as [string, string, () => void][],
  })) } : { type: "empty", dib, ic: "star", t: E2("Todavía no escribes reseñas", "No reviews yet"), s: E2("Después de un pedido o una reservación, aquí te sale para que cuentes cómo te fue.", "After an order or booking, it shows here so you can tell how it went.") });
  else B.push(P.length ? { type: "rows", rows: P.map((p) => ({
    key: p.biz, ph: p.foto, ini: p.bname.slice(0, 1), t: p.bname, s: `${p.kind === "table" ? E2("RESERVACIÓN", "BOOKING") : E2("PEDIDO", "ORDER")} · ${u(diaCorto(p.at, p.tz, es))}`,
    x: E2("Tu reseña sale como verificada: viene de algo que hiciste en To’Latino.", "Your review shows as verified: it comes from something you did on To’Latino."),
    acts: [[E2("Escribir reseña", "Write review"), "primary", () => router.push(`/n/${p.biz}/resena?pedido=${p.num}`)]] as [string, string, () => void][],
  })) } : { type: "empty", dib, ic: "star", t: E2("Nada por reseñar", "Nothing to review"), s: E2("Estás al día.", "You are all caught up.") });
  if (limpio) {
    const L: Bloque[] = [{ type: "chips", items: [{ l: E2("Por escribir", "To write"), on: f === "pend", onClick: () => router.push("/cuenta/resenas?f=pend") }, { l: E2("Escritas", "Written"), on: f === "hechas", onClick: () => router.push("/cuenta/resenas?f=hechas") }] }];
    if (f === "hechas") L.push(R.length ? { type: "pieza", el: <div>{R.map((r) => <article key={r.id} className="cl-rsn">
      <button type="button" onClick={() => router.push(`/n/${r.biz}/resena/tuya`)}><span className="cl-foto"><span aria-hidden="true">{r.bname.slice(0, 1)}</span>{r.foto ? <span aria-hidden="true" className="cl-img" style={{ backgroundImage: fotoFondo(r.foto, 72) }} /> : null}</span>
        <span className="cl-rt"><b>{r.bname}</b><small><span className="cl-es5" role="img" aria-label={E2(`${r.stars} de 5`, `${r.stars} of 5`)}>{Array.from({ length: r.stars }, (_, k) => <Estrella key={k} s={15} />)}</span> {diaL(r.at, r.tz, es, ahora)}{r.verif ? E2(", verificada", ", verified") : ""}</small></span></button>
      <p>{r.body || E2("Sin comentario", "No comment")}</p>
      {r.st === "hidden" ? <div className="lf-aviso" data-tono="ro"><b>{E2("Oculta por To'Latino", "Hidden by To'Latino")}</b>{r.why ? <p>{r.why}</p> : null}</div> : null}
      {r.reply ? <div className="cl-resp"><b>{E2("Te contestó", "They replied")}</b><p>{r.reply}</p></div> : null}
      {r.util > 0 ? <small>{r.util === 1 ? E2("A 1 vecino le sirvió", "It helped 1 neighbor") : E2(`A ${r.util} vecinos les sirvió`, `It helped ${r.util} neighbors`)}</small> : null}</article>)}</div> }
      : { type: "empty", dib, ic: "star", t: E2("Todavía no escribes reseñas", "No reviews yet"), s: E2("Después de un pedido o una cita, aquí te sale para opinar.", "After an order or a visit, it shows here for you to review.") });
    else L.push(P.length ? { type: "rows", rows: P.map((p) => { const dd = diaL(p.at, p.tz, es, ahora, true), de = /^(hoy|ayer)$/.test(dd) ? `de ${dd}` : `del ${dd}`; return { key: p.biz, ph: p.foto, ini: p.bname.slice(0, 1), t: p.bname, lin: [es ? `${p.kind === "table" ? "Tu mesa" : "Tu pedido"} ${de}` : `Your ${p.kind === "table" ? "table" : "order"}, ${elDia(dd, es)}`],
      acts: [[E2("Escribir reseña", "Write review"), "negro", () => router.push(`/n/${p.biz}/resena?pedido=${p.num}`)]] as [string, string, () => void][] }; }) }
      : { type: "empty", dib, ic: "star", t: E2("Estás al día", "You are all caught up"), s: E2("Después de un pedido o una cita, aquí te sale para opinar.", "After an order or a visit, it shows here for you to review.") });
    return <Marco es={es} code="USR-RESENAS" t={E2("Reseñas", "Reviews")} s="" blocks={L} yo={yo} ui={ui} />;
  }
  return <Marco es={es} code="USR-RESENAS" t={E2("Reseñas", "Reviews")} s={`${R.length}${E2(" ESCRITAS · ", " WRITTEN · ")}${P.length}${E2(" POR ESCRIBIR", " TO WRITE")}`} blocks={B} yo={yo} ui={ui} />;
}
