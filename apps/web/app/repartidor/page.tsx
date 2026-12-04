import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misSalidas } from "@/lib/chofer";
import { NUM_REPARTO } from "@/lib/reparto-comun";
import { misEntregas, misEquipos, misGanancias, sancionVigente } from "@/lib/repartidor";
import { misOfertas, misOfertasTramo } from "@/lib/repartidor-ofertas";
import { misRutas } from "@/lib/ruta";
import { Repartidor } from "./Repartidor";
import { miTurno, miViaje, pagoPorNegocio } from "./turno";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino Repartidor" };

/* /repartidor (DLV · decisión B, una de las 4 apps): Inicio · Pedidos · Ganancias · Perfil y el detalle (?p=número).
   Solo con cuenta; sin equipo, entra con el código que le dio el negocio. Compuesta con el sistema de diseño (REVISION). */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; p?: string; s?: string; v?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/repartidor")}`);
  const t = ["inicio", "pedidos", "ganancias", "perfil"].includes(sp.t ?? "") ? (sp.t as "inicio" | "pedidos" | "ganancias" | "perfil") : "inicio";
  const p = typeof sp.p === "string" && NUM_REPARTO.test(sp.p) ? sp.p : null; // 9n · también el envío del mercado (M-6101)
  // 8e · Las entregas con la ruta abierta (la banda «Compartiendo tu ubicación» y el teléfono que vuelve a compartir si la app se cerró).
  // 9n · Las ofertas abiertas (con los segundos que quedan, del servidor) y si tiene una sanción vigente.
  // 9w-7 · Y el turno (de dónde recibe y si está conectado), las ofertas de viajes (Envío y Mandao), lo acordado con cada negocio y el viaje en curso (o el de ?v=, suyo).
  const [equipos, entregas, salidas, rutas, ofertas, sancion, turno, ofertasViaje, pagoNeg, viaje] = await Promise.all([misEquipos(u.id), misEntregas(u.id), misSalidas(u.id), misRutas(u.id), misOfertas(u.id), sancionVigente(u.id),
    miTurno(u.id), misOfertasTramo(u.id), pagoPorNegocio(u.id), miViaje(u.id, typeof sp.v === "string" ? sp.v : null)]);
  const s = typeof sp.s === "string" && /^\d{1,18}$/.test(sp.s) ? sp.s : null;
  const ganancias = t === "ganancias" || t === "inicio" ? await misGanancias(u.id) : [];
  return <Repartidor es={lang === "es"} t={t} p={p} nombre={u.first_name} tel={u.phone} equipos={equipos} entregas={entregas} ganancias={ganancias} salidas={salidas} s={s} rutas={rutas} ofertas={ofertas} sancion={sancion} turno={turno} viaje={viaje} ofertasViaje={ofertasViaje} pagoNeg={pagoNeg} />;

}
