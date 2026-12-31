import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { candidatos, recuperar } from "@/lib/reclamos";
import { ubicacion } from "@/lib/ubicacion";
import { Recuperar } from "../Recuperar";
import { zonaDeNegocio } from "@/lib/zona-servidor";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { RecuperarNuevo } from "../limpio/Puerta";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Recuperar tu negocio · To'Latino", "Recover your business · To'Latino", { robots: { index: false, follow: false } });

/* ONB-NEG-RECUPERAR · /recuperar/{negocio}?volver=publica. Si el negocio no existe: «¿Cuál es tu negocio?» con parecidos. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ volver?: string; q?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const r = await recuperar(id, u?.id ?? null, lang);
  const loc = r ? null : await ubicacion(u);
  const cands = r ? [] : await candidatos(sp.q ?? id.replace(/-/g, " "), loc!.c.id);
  if (await clienteLimpio()) return <RecuperarNuevo tz={r ? await zonaDeNegocio(id) : loc!.c.tz} r={r} cands={cands} ciudad={r?.ciudad ?? loc!.c.name} lang={lang} conSesion={!!u?.first_name} origen={sp.volver === "publica" ? "publica" : "directo"} id={id}
    dib={{ recibo: <DibujoCliente k="k-recibo" n={120} />, llego: <DibujoCliente k="z-llego" n={120} />, pagina: <IconoCliente k="k-pagina" n={130} /> }} />;
  return <Recuperar tz={r ? await zonaDeNegocio(id) : loc!.c.tz} r={r} cands={cands} ciudad={r?.ciudad ?? loc!.c.name} lang={lang} conSesion={!!u?.first_name} origen={sp.volver === "publica" ? "publica" : "directo"} id={id} />;
}
