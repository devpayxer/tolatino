import { redirect } from "next/navigation";
import { cuentaDetenida, yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { accesoPuerta, aforo, cierre, equipo, incidencias, lista, listaNoche, resumenFecha, ultimos } from "@/lib/puerta";
import { cierreApp, conteosLista, masResumen, mesasApp } from "@/lib/puerta-app";
import { Puerta, PuertaCerrada } from "../../Puerta";

export const dynamic = "force-dynamic";
const TABS = ["escanear", "buscar", "lista", "aforo", "mas", "mesas", "incid", "equipo", "cierre", "noche"] as const;
type Tab = (typeof TABS)[number];

/* /puerta/s/{sesión} · la puerta abierta: Escanear · Buscar · Lista · Mesas · Más (Aforo · Incidencias · Equipo · Cierre) y, en Noche, la
   lista de la noche (barra aprobada, plan §10: el aforo vive en la cabecera y su detalle en Más). Cada carga vuelve a preguntar a la base si la persona sigue con acceso (portero quitado = «ya no tienes acceso»). */
export default async function Page({ params, searchParams }: { params: Promise<{ sesion: string }>; searchParams: Promise<{ t?: string; f?: string; c?: string }> }) {
  const [u, lang, { sesion }, sp] = await Promise.all([yo(), idioma(), params, searchParams]);
  // S-129 · Con la cuenta detenida se dice aquí, y el teléfono borra las listas guardadas antes de salir a «Entrar».
  if (!u && (await cuentaDetenida())) return <PuertaCerrada es={lang === "es"} cuenta />;
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/puerta")}`);
  const es = lang === "es";
  const ctx = await accesoPuerta(u.id, sesion);
  if (!ctx) return <PuertaCerrada es={es} sesion={sesion} />;
  const def: Tab = ctx.entry === "rsvp" ? "lista" : "escanear";
  const t: Tab = TABS.includes(sp.t as Tab) ? (sp.t as Tab) : def;
  const [r, data] = await Promise.all([resumenFecha(ctx.fecha), (async () => {
    if (t === "lista") { const [l, conteos] = await Promise.all([lista(ctx, String(sp.f ?? "todos"), typeof sp.c === "string" ? sp.c.slice(0, 120) : null, es), conteosLista(ctx)]); return { lista: l, conteos }; }
    if (t === "mas") return { mas: await masResumen(ctx) };
    if (t === "aforo") return { aforo: await aforo(ctx, es) };
    if (t === "mesas") return { mesas: await mesasApp(ctx, es) };
    if (t === "incid") return { incid: await incidencias(ctx.fecha, ctx.tz) };
    if (t === "equipo") return { equipo: (await equipo(ctx.fecha, ctx.tz)).map((x) => ({ ...x, sinCuenta: false, cerradaPor: x.sinCuenta ? "system" : x.cerradaPor })) }; // el estado de una cuenta no se le enseña a otro portero
    if (t === "cierre") { const [c, mia] = await Promise.all([cierre(ctx.fecha, ctx.evento, ctx.dayIndex), cierreApp(ctx)]); return { cierre: c, mia }; }
    if (t === "noche") return { noche: await listaNoche(ctx, "") };
    if (t === "escanear") return { ultimos: await ultimos(ctx.fecha, ctx.tz, es, 5) };
    return {};
  })()]);
  const { userId: _u, ...c } = ctx;
  void _u;
  return <Puerta es={es} t={t} f={String(sp.f ?? "todos")} ctx={c} r0={r} {...data} />;
}
