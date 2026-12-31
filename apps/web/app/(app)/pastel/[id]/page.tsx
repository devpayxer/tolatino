import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { hojaPastel, medidaVista } from "@/lib/medida";
import { titulo } from "@/lib/titulo";
import { Pedir } from "./Pedir";
import { NoSeOfrece } from "./NoSeOfrece";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pastel a la medida · To'Latino", "Custom cake · To'Latino");

/* C-7c · Pedir precio de un pastel a la medida. ?de=<pedido de precio>: lo mismo, para cambiarlo o escoger otra fecha (solo quien lo pidió); con el precio vigente y el día lleno, solo se cambia la fecha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ de?: string }> }) {
  const [{ id }, sp, lang, u, limpio] = await Promise.all([params, searchParams, idioma(), yo(), clienteLimpio()]), es = lang === "es";
  if (!/^\d{1,18}$/.test(id)) notFound();
  if (sp.de && !u) redirect(`/entrar?volver=${encodeURIComponent(`/pastel/${id}?de=${encodeURIComponent(sp.de)}`)}`);
  const [r, v] = await Promise.all([hojaPastel(id), sp.de && u ? medidaVista(u.id, sp.de) : null]);
  if (sp.de && (!v || v.pastel !== id || !["precio", "no_puede", "sin_respuesta", "vencida"].includes(v.estado))) redirect(v ? `/pastel/p/${v.id}` : `/pastel/${id}`);
  if (!r.ok) return <NoSeOfrece msg={r.msg} es={es} limpio={limpio} dib={limpio ? <DibujoCliente k="i-cake" n={130} /> : null} />;
  return <Pedir h={r.h} v={v} es={es} sesion={!!u?.first_name} limpio={limpio} />;
}
