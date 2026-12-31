import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { saludPublico } from "@/lib/salud-publico";
import { citaVista } from "@/lib/citas";
import { CambiarHora } from "../visita/CambiarHora";
import { Consulta } from "./Consulta";
import { valor } from "@/lib/config";
import { edadMinima } from "@/lib/catalogo-sub";
import { db } from "@/lib/db";
import { sesionQueSigue, type Sesion } from "@/lib/salud-sesiones";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu cita · To'Latino", "Your visit · To'Latino");

/* APP-NEG-SALUD-BOOKING (neg-salud-flow.js): llega desde la hoja del servicio (?s=servicio&c=profesional&seg=seguro).
   Ver las horas no pide cuenta; enviar sí. Lo que no se pide en línea (sin cita, consultorio sin citas) vuelve a la ficha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string; c?: string; seg?: string; cambiar?: string; por?: string; dia?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  // DO-3 (S8) · «Cambiar la hora» desde Tu cita: solo el día y la hora de ESA cita. Va antes de leer la ficha, como en Auto y Hogar.
  if (sp.cambiar) {
    if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/n/${id}/consulta?cambiar=${sp.cambiar}`)}`);
    const cv = await citaVista(u.id, sp.cambiar);
    if (!cv?.salud || cv.salud.seg || cv.negocio.id !== id || (cv.st !== "pend" && cv.st !== "ok") || cv.paso || cv.chg || cv.alt) redirect(`/cita/${encodeURIComponent(sp.cambiar)}`);
    return <CambiarHora limpio={await clienteLimpio()} c={cv} es={lang === "es"} />;
  }
  const sa = await saludPublico(id, u?.id ?? null);
  if (!sa) notFound();
  const s = sa.servicios.find((x) => x.id === sp.s);
  if (!sa.booking || !s || s.k === "walk") redirect(`/n/${id}?tab=svc`);
  const con = sp.c && sa.gente.some((p) => p.id === sp.c) ? sp.c : "any";
  const seg = sp.seg && sa.segs.some((x) => x.id === sp.seg) ? sp.seg : null;
  // 9n-5 · A los cuántos días se borra la nota (Configuración · sp_notas_purga_dias).
  // DO-7 · Si ya va por un paquete aquí: qué sesión sería, para cada paciente.
  const van: Record<string, Sesion> = {};
  if (u && s.k === "pack" && s.ses) for (const p of ["yo", "hijo", "otro", "mascota"]) { const x = await sesionQueSigue(db(), u.id, id, s.id, s.ses, p, null); if (x.n > 1) van[p] = { n: x.n, de: x.de }; }
  return <Consulta limpio={await clienteLimpio()} van={van} sa={sa} svcId={s.id} con0={con} seg0={seg} why0={sp.por === "seguimiento" ? "seguimiento" : null} notaDias={await valor("sp_notas_purga_dias")} edadMin={sa.tipo === "mascota" ? 0 : await edadMinima(id, [s.id])} es={lang === "es"} yo={!!u} dia0={/^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : null} />;
}
