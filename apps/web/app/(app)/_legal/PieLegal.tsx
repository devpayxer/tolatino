"use client";
/* 9e · Las piezas con toque de una página legal, del sistema de diseño: «Ver en español / Read in English» (como el artículo de la ayuda), la
   columna «Más en …», la tarjeta oscura «¿No encontraste lo que buscas?» (Button) y el pie de la web (SiteFooter) con todas las páginas legales,
   la ayuda y Soporte. En el teléfono el pie va en acordeón; en escritorio, ancho. */
import { useAncho as useAnchoComun } from "@/app/_ancho/Ancho";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { rutaLegal } from "@/lib/legal-rutas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { PieNuevo } from "../limpio/Puerta";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Icon, SiteFooter } = UI as unknown as Record<"Button" | "Icon" | "SiteFooter", ComponentType<any>>;
const MONO = "'JetBrains Mono',monospace";
type Pag = { k: string; t: string; g: "legal" | "comunidad" | "confianza" };

function useDesk() {
  const d = useAnchoComun() >= 1024; // 9c · sin salto al cargar
  return d;
}

export function CambiarIdioma({ clave, en }: { clave: string; en: boolean }) {
  const router = useRouter();
  return (
    <button type="button" data-idioma={en ? "es" : "en"} onClick={() => router.replace(`${rutaLegal(clave)}?l=${en ? "es" : "en"}`, { scroll: false })}
      className="inline-flex items-center gap-1.5 rounded-full border border-ink/[.12] bg-white px-2.5 py-1 text-[12px] font-bold text-ink">
      <Icon name="language" size={13} />{en ? "Ver en español" : "Read in English"}
    </button>);
}

export function LadoLegal({ en, actual, titulo, mas }: { en: boolean; actual: string; titulo: string; mas: { k: string; t: string }[] }) {
  const router = useRouter(), E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const ir = (k: string) => router.push(rutaLegal(k, en));
  return (
    <>
      {mas.length ? (
        <div className="rounded-[18px] border border-ink/[.07] bg-white px-4 py-1.5" data-screen-label="Página · más en">
          <div className="pb-1 pt-2.5 text-ink/60" style={{ font: `700 10px ${MONO}`, letterSpacing: ".16em" }}>{`${E2("MÁS EN ", "MORE IN ")}${titulo.toUpperCase()}`}</div>
          {mas.map((x) => (
            <div key={x.k} role="link" tabIndex={0} aria-current={x.k === actual ? "page" : undefined} onClick={() => ir(x.k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(x.k); } }}
              className={`flex cursor-pointer items-center justify-between gap-2.5 border-t border-ink/[.06] py-3 text-[13.5px] font-bold ${x.k === actual ? "text-action" : "text-ink"}`}>
              <span>{x.t}</span><Icon name="chevronRight" size={15} strokeWidth={2} color="rgba(11,14,18,.6)" />
            </div>))}
        </div>) : null}
      <div className="flex flex-col gap-2.5 rounded-[18px] bg-ink p-4 text-white" data-screen-label="Página · ¿no encontraste?">
        <span className="font-display text-[16px] font-extrabold leading-[1.3] tracking-[-0.02em]">{E2("¿No encontraste lo que buscas?", "Didn’t find what you need?")}</span>
        <span className="text-[13px] font-medium leading-normal text-white/75">{E2("Escríbenos y te responde una persona del equipo.", "Write to us and a person on the team replies.")}</span>
        <div className="flex"><Button variant="action" block onClick={() => router.push("/soporte")}>{E2("Escríbenos", "Write to us")}</Button></div>
      </div>
    </>);
}

type DatosPie = { ciudades: { id: string; n: string; estado: string; activa: boolean }[]; verificados: number };

export function PieLegal({ en, paginas, ciudad, datos, limpio }: { en: boolean; paginas: Pag[]; ciudad: string; datos?: DatosPie; limpio?: boolean }) {
  const router = useRouter(), desk = useDesk(), E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  const ir = (r: string) => router.push(r);
  const pk = (ks: string[]) => paginas.filter((p) => ks.includes(p.k)).map((p) => ({ label: p.t, href: rutaLegal(p.k, en), onClick: () => ir(rutaLegal(p.k, en)) }));
  const l = (t: string, r: string) => ({ label: t, href: r, onClick: () => ir(r) });
  const nombre = ciudad.split(",")[0]!.trim();
  const dondeEstamos = (datos?.ciudades ?? []).map((c) => ({
    label: `${c.n}, ${c.estado}`, href: "/?ciudad", onClick: () => ir("/?ciudad"),
    tag: { label: c.activa ? E2("ACTIVA", "ACTIVE") : E2("PRONTO", "SOON"), tone: c.activa ? "on" : "off" },
  }));
  const sections = [
    { title: desk && !limpio ? E2("EXPLORAR", "EXPLORE") : E2("Explorar", "Explore"), links: [
      l(E2("Negocios", "Businesses"), "/negocios"), l(E2("Comunidad", "Community"), "/comunidad"), l(E2("Eventos", "Events"), "/eventos"),
      l(E2("Abierto ahora", "Open now"), "/abierto"), l(E2("Esta noche", "Tonight"), "/eventos/esta-noche"),
      l(E2("Comida dominicana", "Dominican food"), `/buscar?q=${encodeURIComponent(E2("comida dominicana", "dominican food"))}`),
      l(E2("Salones y barberías", "Salons & barbershops"), `/buscar?q=${encodeURIComponent(E2("barbería", "barbershop"))}`),
      l(E2("Colmados y bodegas", "Colmados & bodegas"), `/buscar?q=${encodeURIComponent(E2("bodega", "bodega"))}`),
      l(E2("Iglesias", "Churches"), `/buscar?q=${encodeURIComponent(E2("iglesia", "church"))}`),
    ] },
    { title: desk && !limpio ? E2("PARA NEGOCIOS", "FOR BUSINESSES") : E2("Para negocios", "For businesses"), links: [
      l(E2("Publica tu negocio gratis", "List your business for free"), "/publica"), l(E2("Entrar al panel", "Open the dashboard"), "/panel"),
      l(E2("Publicar un evento", "Post an event"), "/eventos/publicar"),
    ] },
    { title: desk && !limpio ? E2("COMUNIDAD", "COMMUNITY") : E2("Comunidad", "Community"), links: [
      ...pk(["reglas"]), l(E2("Rangos e insignias", "Ranks & badges"), "/comunidad/rango"),
      l(E2("Tabla del Barrio", "Neighborhood board"), "/comunidad/tabla"), ...pk(["votos"]),
    ] },
    { title: desk && !limpio ? E2("DÓNDE ESTAMOS", "WHERE WE ARE") : E2("Dónde estamos", "Where we are"), links: dondeEstamos.length ? [...dondeEstamos, l(E2("Avísame en mi zona", "Notify me in my area"), "/ciudad?pedir")] : [] },
    { title: desk && !limpio ? E2("AYUDA Y CONFIANZA", "HELP & TRUST") : E2("Ayuda y confianza", "Help & trust"), links: [
      l(E2("Centro de ayuda", "Help center"), "/ayuda"), l(E2("Contacto y soporte", "Contact & support"), "/soporte"),
      ...pk(["verificamos", "seguridad"]),
      l(E2("Reportar un negocio o publicación", "Report a business or post"), "/soporte/reportar"),
    ] },
  ].filter((s) => s.links.length);
  const legal = [...pk(paginas.filter((p) => p.g === "legal").map((p) => p.k)), ...pk(["vivienda-justa"])];  // Cada página legal con su título de verdad (el que publica el Super Admin), en las dos medidas.
  const n = datos?.verificados ?? 0;
  if (limpio) return <PieNuevo es={!en} desk={desk} nombre={nombre} ciudad={ciudad} verificados={n} secciones={sections} legal={legal} onIdioma={() => router.replace(`${window.location.pathname}?l=${en ? "es" : "en"}`, { scroll: false })} onCiudad={() => ir("/?ciudad")} />;
  return (
    <footer data-pie-legal data-screen-label="Web · pie">
      <SiteFooter layout={desk ? "wide" : "accordion"} assetBase="/assets/" sections={sections} stores={[]} social={[]}
        phrase={E2(`Negocios, eventos y comunidad latina de ${nombre}, en un solo lugar. En español y en inglés.`, `Businesses, events and Latino community in ${nombre}, in one place. In Spanish and English.`)}
        trust={n > 0 ? E2(`${n} NEGOCIOS VERIFICADOS EN ${nombre.toUpperCase()}`, `${n} VERIFIED BUSINESSES IN ${nombre.toUpperCase()}`) : undefined}
        // 16 dic · Teléfono, opción B: sin la fila «Términos · Privacidad · Soporte» de arriba (repetía la fila legal y la sección de ayuda).
        quick={[]}
        legal={legal}
        langLabel={en ? "ENGLISH · ES" : "ESPAÑOL · EN"} onLang={() => router.replace(`${window.location.pathname}?l=${en ? "es" : "en"}`, { scroll: false })}
        cityLabel={ciudad.toUpperCase()} onCity={() => ir("/?ciudad")} />
    </footer>);
}
