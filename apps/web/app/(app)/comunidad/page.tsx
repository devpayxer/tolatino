import { muro, resumenInvitado } from "@/lib/comunidad";
import { leerFiltros } from "@/lib/comunidad-comun";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { ubicacion } from "@/lib/ubicacion";
import { hoyEnElBarrio } from "@/lib/hoy";
import { Invitado } from "./Invitado";
import { Muro } from "./Muro";
import { conCuenta } from "./sesion";
import { PieWeb } from "../_legal/PieWeb";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { InvitadoNuevo, MuroNuevo } from "./limpio/Puerta";

export const dynamic = "force-dynamic";

/* APP-COM-FEED · Conversación. Sin cuenta: el muro de registro (qué hay detrás y «Entrar»), sin nada de vecinos. Con cuenta: el
   muro de la ciudad que está viendo, con los filtros de la URL (t · k · d · o) y la primera página. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [u, sp, limpio] = await Promise.all([yo(), searchParams, clienteLimpio()]);
  if (!u) {
    const [lang, loc] = await Promise.all([idioma(), ubicacion(null)]);
    const d = await resumenInvitado(loc.c.id);
    if (limpio) return (<><InvitadoNuevo es={lang === "es"} ciudad={loc.c.name} d={d} dib={{ gente: <IconoCliente k="k-gente" n={220} />, msj: <IconoCliente k="k-msj" n={62} />, estr: <IconoCliente k="k-estr" n={62} />, rango: <IconoCliente k="k-rango" n={62} /> }} /><PieWeb /></>);
    return (<><Invitado es={lang === "es"} ciudad={loc.c.name} d={d} /><PieWeb /></>);
  }
  const s = await conCuenta("/comunidad");
  const f = leerFiltros(sp);
  // 5e · Hoy en el barrio (público, de los negocios) sale dentro del muro en carrusel.
  const [d, hoy] = await Promise.all([muro(s.u.id, s.loc.c.id, s.loc, f, null), hoyEnElBarrio(s.loc.c.id, null, null, s.loc, 8)]);
  if (limpio) return (<><MuroNuevo es={s.es} yo={s.me} ciudad={s.loc.c.name} ciudadId={s.loc.c.id} abierta={s.loc.c.status === "on"} filtros={f} inicial={d} hoy={hoy.historias} dib={{ voz: <IconoCliente k="k-voz" n={46} />, podio: <IconoCliente k="k-podio" n={62} />, monedas: <IconoCliente k="k-monedas" n={46} />, gente: <IconoCliente k="k-gente" n={130} /> }} /><PieWeb /></>);
  return (<><Muro es={s.es} yo={s.me} ciudad={s.loc.c.name} ciudadId={s.loc.c.id} abierta={s.loc.c.status === "on"} filtros={f} inicial={d} hoy={hoy.historias} /><PieWeb /></>);
}
