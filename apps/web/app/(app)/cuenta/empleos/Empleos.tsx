"use client";
/* Mi cuenta · Empleos: tus solicitudes con el puesto, el negocio, el estado (el mismo de la pestaña Jobs), la entrevista
   si hay y la fecha. Abiertas arriba; cada una abre «Tu solicitud». El diseño de Mi cuenta no trae esta pantalla: se
   compone con la sección, las filas y el vacío del marco (anotado en REVISION). */
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import type { MisSolicitudes } from "@/lib/mi-cuenta";
import { bi } from "@/lib/jobs-txt";
import { TAG_APP } from "../../n/[id]/Jobs";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { diaCorto, diaHoraL, horaDe } from "../fechas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { useLimpio, useRotulo } from "../limpio/Interruptor";

const ABIERTA = new Set(["sent", "seen", "contact", "interview"]);
export function Empleos({ d, es, yo, dib }: { dib?: ReactNode; d: MisSolicitudes; es: boolean; yo: Yo }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora(), [cerr, setCerr] = useState(false);
  const router = useRouter(), ui = useCuentaUi();
  const fila = (a: MisSolicitudes[number]): Fila => {
    const tg = TAG_APP(es, a.ivOk)[a.st] ?? ["", "neutral"];
    return { key: a.num, ph: a.foto, ini: a.bname.slice(0, 1), t: bi(a.title, es), tag: tg, s: u(`${a.bname} · ${a.num} · ${diaCorto(a.at, a.tz, es)}`),
      x: a.st === "interview" && a.iv ? `${E2("Entrevista: ", "Interview: ")}${diaCorto(a.iv, a.tz, es)} · ${horaDe(a.iv, a.tz, es)}${a.ivOk ? "" : E2(" · confírmala", " · confirm it")}` : "", chev: true, on: () => router.push(`/solicitud/${a.num}`) };
  };
  const ab = d.filter((a) => ABIERTA.has(a.st)), cerradas = d.filter((a) => !ABIERTA.has(a.st));
  const B: Bloque[] = [];
  if (!d.length) B.push({ type: "empty", ic: "brief", t: E2("Todavía no aplicas a ningún empleo", "You have not applied to any job yet"), s: E2("Los negocios Pro publican vacantes con pago por hora en su pestaña Jobs. Aplicas sin CV.", "Pro businesses post jobs with hourly pay in their Jobs tab. You apply without a resume."), cta: E2("Explorar negocios", "Explore businesses"), onCta: () => router.push("/negocios") });
  if (ab.length) B.push({ type: "sec", t: E2("Abiertas", "Open"), s: `${ab.length}${E2(ab.length === 1 ? " SOLICITUD" : " SOLICITUDES", ab.length === 1 ? " APPLICATION" : " APPLICATIONS")}`, fs: "15px" }, { type: "rows", rows: ab.map(fila) });
  if (cerradas.length) B.push({ type: "sec", t: E2("Cerradas", "Closed"), fs: "15px", mt: "6px" }, { type: "rows", rows: cerradas.map(fila) });
  if (limpio) {
    const TG = (a: MisSolicitudes[number]): [string, string] => (a.st === "interview" ? (a.ivOk ? [E2("Entrevista confirmada", "Interview confirmed"), "signal"] : [`${E2("Entrevista", "Interview")}${a.iv ? ` ${diaHoraL(a.iv, a.tz, es, ahora).replace(/^\p{L}/u, (x) => (es ? x.toLowerCase() : x))}` : ""}`, "pro"]) : a.st === "sent" ? [E2("Enviada", "Sent"), ""] : a.st === "seen" ? [E2("Vista", "Seen"), "signal"] : (TAG_APP(es, a.ivOk)[a.st] ?? ["", ""]));
    const L = cerr ? cerradas : ab;
    return <Marco es={es} code="USR-EMPLEOS" t={E2("Empleos", "Jobs")} s="" yo={yo} ui={ui} blocks={[{ type: "chips", items: [{ l: E2("Abiertas", "Open"), on: !cerr, onClick: () => setCerr(false) }, { l: E2("Cerradas", "Closed"), on: cerr, onClick: () => setCerr(true) }] },
      L.length ? { type: "rows", rows: L.map((a): Fila => ({ key: a.num, ph: a.foto, ini: a.bname.slice(0, 1), t: bi(a.title, es), tag: TG(a), lin: [a.bname, a.st === "interview" && a.ivOk && a.iv ? diaHoraL(a.iv, a.tz, es, ahora) : null], chev: true, on: () => router.push(`/solicitud/${a.num}`),
        acts: a.st === "interview" && !a.ivOk ? [[E2("Confirmar", "Confirm"), "negro", () => router.push(`/solicitud/${a.num}`)]] : undefined })) }
        : { type: "empty", dib, ic: "brief", t: E2("Nada por aquí", "Nothing here"), s: "", cta: E2("Ver negocios", "See businesses"), onCta: () => router.push("/negocios") }]} />;
  }
  return <Marco es={es} code="USR-EMPLEOS" t={E2("Empleos", "Jobs")} s={`${ab.length}${E2(" ABIERTAS · ", " OPEN · ")}${cerradas.length}${E2(" CERRADAS", " CLOSED")}`} blocks={B} yo={yo} ui={ui} />;
}
