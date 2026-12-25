import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { solicitudVista } from "@/lib/solicitudes";
import { urgenciaVista } from "@/lib/urgencia-otra";
import { Solicitud } from "./Solicitud";
import { SolicitudAuto } from "./SolicitudAuto";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pre-estimado · To'Latino", "Your pre-estimate · To'Latino");

/* Estado de un pre-estimado, un presupuesto o una emergencia (P-, Q-, E-). Solo lo ve quien lo pidió. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/pre/${num}`)}`);
  const s = await solicitudVista(u.id, num);
  if (!s) notFound();
  // C-2a · Una pregunta por una pieza (Z-) y una cotización de Auto (Q-) tienen su propia comparación.
  if (s.mode === "pz" || s.mode === "tr" || (s.mode === "pq" && s.rubro === "auto")) return <SolicitudAuto s={s} es={lang === "es"} />;
  return <Solicitud s={s} es={lang === "es"} urg={s.mode === "em" ? await urgenciaVista(u.id, num) : null} />;
}
