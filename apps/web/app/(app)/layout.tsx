import { yo } from "@/lib/cuenta";
import { noLeidos } from "@/lib/avisos";
import { idioma } from "@/lib/idioma";
import { anchoInicial } from "@/lib/ancho";
import { AnchoInicial } from "@/app/_ancho/Ancho";
import { textosT } from "@/lib/cms";
import { etiquetaCentro, ubicacion } from "@/lib/ubicacion";
import { AppShell } from "./AppShell";
import { actividad, contexto } from "@/lib/eventos";
import { after } from "next/server";
import { negociosMenu } from "@/lib/panel";
import { panelLimpio } from "@/lib/panel-limpio";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { textosNuevos } from "@/lib/textos-nuevo";
import { archivosAdelanto } from "@/lib/adelanto";
import { CompuertaApp } from "@/app/_cascara/Compuerta";
import { landingEncendida } from "@/app/acceso/datos";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // 8a · Dentro de la app To'Latino: «Actualiza la app», la pausa o el aviso suave (en la web, nada).
  const aviso = await CompuertaApp();
  const [lang, u] = await Promise.all([idioma(), yo().catch(() => null)]);
  const loc = await ubicacion(u);
  const ctx = await contexto();
  after(() => actividad(u?.id ?? null, loc.c.id, ctx));
  // Plan Pro: fin de pruebas, renovaciones y reintentos (cada 5 min a lo sumo; nunca frena la página).
  after(async () => { await (await import("@/lib/suscripcion")).procesar().catch(() => undefined); });
  // Correo (2q): reintenta lo pendiente (solo con SES; en el sandbox no sale nada). Un reloj propio llega con el lanzamiento.
  after(async () => { await (await import("@/lib/correo")).procesarCorreos().catch(() => undefined); });
  const [t, landing, limpio] = await Promise.all([textosT(lang), landingEncendida(), clienteLimpio()]), es = lang === "es";
  const iniciales = u ? (((u.first_name?.[0] ?? "") + (u.last_name?.[0] ?? "")).toUpperCase() || "TL") : "";
  // Encabezado (prototipo locLabel / locShort): «Hazleton, PA · 5 mi · tú» o «Allentown, PA · pronto».
  const abierta = loc.c.status === "on", ctr = etiquetaCentro(loc, es);
  const ciudad = {
    nombre: `${loc.c.name}, ${loc.c.state}`, corto: loc.c.name, abierta,
    radio: abierta ? limpio ? `${ctr ? ctr[0]!.toUpperCase() + ctr.slice(1) : es ? "Centro" : "Downtown"}, ${loc.rad} mi` : `${loc.rad} mi${ctr ? ` · ${ctr}` : ""}` : es ? "pronto" : "soon",
    radioMovil: abierta ? `${loc.rad} mi` : loc.c.name,
  };
  const [nAvisos, negocios] = u ? await Promise.all([noLeidos(u.id).catch(() => 0), u.first_name ? negociosMenu(u.id).catch(() => []) : []]) : [0, []];
  // La vuelta al panel desde su página va con el panel nuevo (panel.limpio). Solo se lee para quien tiene negocio: ninguna visita sin sesión paga la consulta.
  const vuelta = negocios.length ? await panelLimpio() : false;
  const c = (s: string) => s.replace("{c}", loc.c.name);
  return (
    <AnchoInicial w={await anchoInicial()}>
    <AppShell lang={lang} t={{ searchIn: c(limpio ? textosNuevos(t, lang).busca : t.searchIn), searchDesk: c(limpio ? textosNuevos(t, lang).buscaC : t.searchDesk), nav: t.nav, tabs: t.tabs, login: t.login, publish: t.publish }} yo={u ? { iniciales, avisos: nAvisos, negocios, ...(limpio ? { nombre: [u.first_name, u.last_name].filter(Boolean).join(" ") } : {}) } : null} ciudad={ciudad} landing={landing} letra={!!u?.letra} vuelta={vuelta} limpio={limpio} adelanto={limpio ? archivosAdelanto(!!u) : undefined}>
      {aviso}{children}
    </AppShell>
    </AnchoInicial>
  );
}
