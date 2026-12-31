import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { opcionesPieza } from "@/lib/apartados";
import { solicitudVista } from "@/lib/solicitudes";
import { urgenciaVista } from "@/lib/urgencia-otra";
import { Solicitud } from "./Solicitud";
import { SolicitudAuto } from "./SolicitudAuto";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pre-estimado · To'Latino", "Your pre-estimate · To'Latino");

/* Estado de un pre-estimado, un presupuesto o una emergencia (P-, Q-, E-). Solo lo ve quien lo pidió. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ apartar?: string }> }) {
  const [{ num }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/pre/${num}`)}`);
  const s = await solicitudVista(u.id, num);
  if (!s) notFound();
  // El dibujo de cada estado (cliente.limpio), pintado por el servidor; sin él, la pantalla de siempre.
  const dibs = (await clienteLimpio()) ? { msj: <DibujoCliente k="k-msj" n={92} />, recibo: <DibujoCliente k="k-recibo" n={92} />, citas: <DibujoCliente k="k-citas" n={92} />, tienda: <DibujoCliente k="k-tienda" n={92} />,
    oficio: s.mode === "tr" ? <DibujoCliente k="i-truck" n={92} /> : s.mode === "pz" ? <DibujoCliente k={s.form.llanta ? "i-ac-llantas" : "i-ac-piezas"} n={92} /> : s.mode === "em" ? <DibujoCliente k="i-ac-urgencia" n={92} /> : s.rubro === "auto" ? <DibujoCliente k="i-ac-taller" n={92} /> : <IconoCliente k="hogar" n={92} /> } : null;
  // C-2a · Una pregunta por una pieza (Z-) y una cotización de Auto (Q-) tienen su propia comparación.
  // Una pieza se aparta en su hoja: los días y las horas de cada respuesta que hoy se puede apartar (el servidor los vuelve a revisar al enviar).
  const apartados = dibs && s.mode === "pz" ? Object.fromEntries((await Promise.all(s.destinos.filter((d) => d.pz?.apartar).map((d) => opcionesPieza(u.id, num, d.negocio.id)))).flatMap((o) => (o ? [[o.negocio.id, o] as const] : []))) : undefined;
  if (s.mode === "pz" || s.mode === "tr" || (s.mode === "pq" && s.rubro === "auto")) return <SolicitudAuto s={s} es={lang === "es"} dibs={dibs} apartados={apartados} abrir={typeof sp.apartar === "string" ? sp.apartar : null} />;
  return <Solicitud s={s} es={lang === "es"} dibs={dibs} urg={s.mode === "em" ? await urgenciaVista(u.id, num) : null} />;
}
