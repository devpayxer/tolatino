import { clienteLimpio } from "@/lib/cliente-limpio";
import { nombreNuevo } from "@/lib/categorias-nuevo";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { BASE_URL } from "@/lib/correo";
import { notFound } from "next/navigation";
import { busquedaViaje } from "@/lib/viajes-buscar";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { categoriaActivaEn, categoriaPorSlug, filtros } from "@/lib/categoria";
import { tieneVista } from "@/lib/categoria-vista";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../../PantallaPronto";
import { CategoriaPagina } from "./CategoriaVista";
import { after } from "next/server";
import { contexto, evento } from "@/lib/eventos";
import { PieWeb } from "../../_legal/PieWeb";
import { anchoInicial } from "@/lib/ancho";
import { ComidaPagina } from "./Comida";

export const dynamic = "force-dynamic";

type SP = { sub?: string; f?: string; orden?: string; p?: string; pais?: string; tipo?: string; need?: string; tab?: string; mas?: string; destino?: string; dia?: string; ver?: string; caja?: string };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [{ slug }, lang] = await Promise.all([params, idioma()]);
  const c = await categoriaPorSlug(slug);
  // 9h · SEO: canónico de la categoría.
  return c ? { title: `${c.page.title[lang]} · To'Latino`, alternates: { canonical: `${BASE_URL()}/c/${slug}` } } : { title: "To'Latino" };
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const [{ slug }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const c = await categoriaPorSlug(slug);
  if (!c) notFound();
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  // 9n · Una categoría apagada en esta ciudad (Super Admin › Catálogo › activa por ciudad) no se ofrece aquí: el servidor responde «no existe».
  if (!(await categoriaActivaEn(c.id, loc.ciudad))) notFound();
  const CIUDAD = loc.ciudad, ciudad = loc.c;
  const ctx = await contexto();
  after(() => evento("ver_categoria", { ref: c.id, ciudad: loc.c.id, userId: u?.id ?? null, props: { filtros: String(sp.f ?? "").slice(0, 80) || null, sub: typeof sp.sub === "string" ? sp.sub.slice(0, 40) : null } }, ctx));
  const P = c.page;
  // 30 dic (MF) · En la app nueva el título es el nombre corto del dibujo («Comida»), salvo que el equipo haya escrito otro título para la página.
  const corto = c.corto && (await clienteLimpio()) ? nombreNuevo(c.id, c.corto[lang], lang) : null;
  // C-018 → C-021 · Las 17 categorías usan la página nueva (filtros a la izquierda, tarjetas A, 12 por página; 8 en el teléfono): Comida con su propia
  // configuración (Comida.tsx) y las otras 16 con la suya (lib/categoria-vista.ts, CFGS). La carcasa es una sola (Armazon.tsx).
  const ancho = await anchoInicial(), movil = ancho < 1024, fs = await filtros(c.id, lang), nombreCiudad = ciudad?.name ?? "";
  if (c.id === "NEG-FOOD") {
    return (<><ComidaPagina slug={slug} cat={c.id} P={P} loc={loc} lang={lang} userId={u?.id ?? null} sp={sp} movil={movil} fs={fs} nombreCiudad={nombreCiudad} corto={corto} /><PieWeb /></>);
  }
  if (!tieneVista(c.id)) notFound();
  // 4u · Fiestas: «Tu fecha» de la cuenta entra como un chip aparte (solo los que tienen ese día libre).
  const tuFecha = c.id === "NEG-FIESTA" && u ? (await db().query<{ day: string }>(
    `select p.day::text as day from user_event_plans p join cities ci on ci.id = p.city_id where p.user_id = $1 and p.day >= (now() at time zone ci.timezone)::date`, [u.id])).rows[0]?.day ?? null : null;
  return (<><CategoriaPagina slug={slug} cat={c.id} P={P} loc={loc} lang={lang} userId={u?.id ?? null} sp={sp} movil={movil} fs={fs} nombreCiudad={nombreCiudad} tuFecha={tuFecha} corto={corto}
    viaje={c.id === "NEG-TRANS" ? await busquedaViaje(loc, { destino: sp.destino, dia: sp.dia }) : null} /><PieWeb /></>);
}
