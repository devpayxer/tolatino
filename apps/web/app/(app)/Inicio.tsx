"use client";
/* APP-HOME (prototipo «APP-HOME · móvil» y «· desktop»). Composición 1:1 con el sistema de diseño.
   Secciones que dependen de módulos aún no construidos (Esta semana) solo aparecen cuando tienen contenido real: nada de ejemplo
   inventado en pantalla. 5e: Hoy en el barrio (StoryCard en carrusel, de Novedades < 24 h; sin avisos no sale) y Comunidad (lo que
   la cuenta oficial de la ciudad tiene arriba, con sus cifras reales, y la entrada a la Comunidad; nunca nada de un vecino). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import type { Cat, Fila } from "@/lib/directorio";
import type { Historia } from "@/lib/hoy-comun";
import type { BarrioHablando } from "@/lib/comunidad-inicio";
import { ComunidadViva } from "./ComunidadViva";
import { HoyCarrusel } from "./HoyCarrusel";
import type { SemanaDatos } from "@/lib/evt-publico";
import { EstaSemana } from "./EstaSemana";
import type { Anuncio, BloqueHome } from "@/lib/cms-home";
import { MapaCercano } from "@/app/_dir/MapaCercano";
import type { Cercano } from "@/lib/mapa";

type N = "ModuleTile" | "SectionHeader" | "BusinessRow" | "InfoCard" | "Button" | "Eyebrow" | "Icon";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { ModuleTile, SectionHeader, BusinessRow, InfoCard, Button, Eyebrow, Icon } = UI as unknown as Record<N, ComponentType<any>>;

type Textos = { allCats: string; catsTitle: string; openNow: string; seeAll: string; forBiz: string; publishTitle: string; publishBody: string; publishCta: string };

export function Inicio({ h, bloques, aviso = null, anuncios = [], semana = null, cats, inicio, abierto, t, es, hoy, hoySemana = false, barrio = null, abrir = null, conSesion, mapa = null }: {
  h: Record<string, string>; bloques: { key: BloqueHome; on: boolean }[]; aviso?: string | null; anuncios?: Anuncio[]; semana?: SemanaDatos | null; cats: Cat[]; inicio: string[]; abierto: Fila[]; t: Textos; es: boolean; hoy: Historia[]; hoySemana?: boolean; barrio?: BarrioHablando | null; abrir?: string | null; conSesion: boolean;
  mapa?: { centro: [number, number]; puntos: { lat: number; lng: number; pro: boolean }[]; rad: number; cercanos?: Cercano[] } | null;
}) {
  const router = useRouter();
  const bloqueOn = (k: BloqueHome) => bloques.find((b) => b.key === k)?.on !== false;
  const orden = bloques.map((b) => b.key);
  const lugarDe = (k: BloqueHome) => orden.indexOf(k);
  const deCasa = inicio.map((id) => cats.find((c) => c.id === id)).filter((c): c is Cat => !!c);
  const irCat = (c: Cat) => () => router.push(`/c/${c.slug}`);
  return (
    <div data-pantalla="APP-HOME" className="mx-auto w-full max-w-[1440px] lg:px-6 lg:pt-10">
      <div className={`lg:grid lg:gap-8 ${bloqueOn("categorias") ? (bloqueOn("publica") ? "lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_320px]" : "lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]")
        : bloqueOn("publica") ? "lg:grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_320px]" : "lg:grid-cols-[minmax(0,1fr)]"}`}>
        {/* Escritorio: columna de categorías (prototipo deskCols: 220 → 240 desde 1200) */}
        {bloqueOn("categorias") && <aside data-bloque="categorias" className="hidden lg:flex lg:flex-col lg:gap-3">
          <Eyebrow>{t.catsTitle}</Eyebrow>
          <nav className="flex flex-col gap-0.5">
            {cats.map((c) => (
              <button key={c.id} type="button" onClick={irCat(c)}
                className="flex h-10 items-center gap-2.5 rounded-sm px-2.5 text-left text-[13.5px] font-semibold text-ink hover:bg-action-tint">
                <Icon name={c.icon} size={18} />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </nav>
        </aside>}

        <main className="flex min-w-0 flex-col gap-9 lg:gap-12">
          {/* 9f · Anuncios de la ciudad (announcements: dentro de sus fechas) y el aviso fijo del Inicio (city_home_config): arriba de todo. InfoCard, la pieza más cercana
              del sistema (REVISION 9f). */}
          {(anuncios.length > 0 || aviso) && (
            <div className="flex flex-col gap-2.5 px-5 pt-[18px] lg:px-0 lg:pt-0" style={{ order: -1 }}>
              {anuncios.map((a) => (<div key={a.id} data-anuncio={a.id}><InfoCard label={h.anuncioK}><div className="text-pretty text-[13.5px] font-semibold leading-[1.5] text-ink">{a.text}</div></InfoCard></div>))}
              {aviso && (<div data-aviso-ciudad><InfoCard label={h.avisoCiudadK}><div className="text-pretty text-[13.5px] leading-[1.5] text-ink">{aviso}</div></InfoCard></div>)}
            </div>
          )}
          {/* Móvil: 7 categorías + Todas (17) en mosaico de 4 */}
          {bloqueOn("categorias") && <div data-bloque="categorias-movil" className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2.5 px-5 pt-[18px] lg:hidden" style={{ order: 0 }}>
            {deCasa.map((c) => (
              <ModuleTile key={c.id} label={c.label} icon={c.icon} hue="var(--tl-open)" tint="rgba(0,168,143,.14)" onClick={irCat(c)} />
            ))}
            <ModuleTile dark icon="grid" label={t.allCats} onClick={() => router.push("/negocios")} />
          </div>}

          {/* Hoy en el barrio: swipe en el teléfono, flechas en escritorio (prototipo homeToday). */}
          {/* Siempre sale (si el bloque está encendido): avisos de hoy; si no hay, los de la semana; si tampoco, un vacío sobrio. Nada inventado. */}
          {bloqueOn("hoy") && (
            <div data-bloque="hoy" data-hoy-modo={hoy.length === 0 ? "vacio" : hoySemana ? "semana" : "hoy"} style={{ order: lugarDe("hoy") + 1 }}>
              {hoy.length > 0
                ? <HoyCarrusel es={es} historias={hoy} art={<UI.IconoSeccion id="hoy" size={26} />} titulo={(hoySemana ? h.hoySemana : h.hoy) ?? ""} verTodo="/comunidad/hoy" escritorio />
                : (
                  <section data-screen-label="Hoy en el barrio · vacío" className="flex flex-col gap-4 px-5 lg:px-0">
                    <SectionHeader art={<UI.IconoSeccion id="hoy" size={26} />} title={h.hoySemana ?? ""} action={t.seeAll} onAction={() => router.push("/comunidad/hoy")} />
                    <InfoCard label={h.hoyVacioK}><div data-hoy-vacio className="text-pretty text-[13.5px] leading-[1.5] text-ink">{h.hoyVacio}</div></InfoCard>
                  </section>
                )}
            </div>
          )}

          {bloqueOn("abierto") && abierto.length > 0 && (
            <section data-bloque="abierto" style={{ order: lugarDe("abierto") + 1 }} className="flex flex-col gap-4 px-5 lg:px-0">
              <SectionHeader art={<UI.IconoSeccion id="abierto" size={26} />} title={t.openNow} action={t.seeAll} onAction={() => router.push("/abierto")} />
              <div className="flex flex-col gap-2.5 lg:grid lg:gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
                {abierto.map((o, i) => (
                  <div key={o.id} className={i >= 3 ? "hidden grid-cols-[minmax(0,1fr)] lg:grid" : "grid grid-cols-[minmax(0,1fr)]"}>
                    <BusinessRow name={o.name} meta={o.meta} verified={o.verified} slot={o.slot} image={o.image} onClick={() => router.push(`/n/${o.id}`)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* C-016 · Esta semana con flyers («Esta noche primero»): lo de hoy en grande y el resto en cartel 4:5; el visor abre el flyer completo. Solo con
              eventos vivos en el radio. */}
          {bloqueOn("semana") && semana && semana.items.length > 0 && (
            <section data-screen-label="APP-HOME · Esta semana" data-bloque="semana" style={{ order: lugarDe("semana") + 1 }} className="flex flex-col gap-4">
              <div className="px-5 lg:px-0"><SectionHeader art={<UI.IconoSeccion id="semana" size={26} />} title={h.semana} action={t.seeAll} onAction={() => router.push("/eventos")} /></div>
              <EstaSemana d={semana} h={h} es={es} />
            </section>
          )}

          {/* Comunidad (variante A «El barrio está hablando»): quién está activo hoy y las 3 conversaciones con más votos de la ciudad; va primero, arriba de
              «Hoy en el barrio» (el orden lo manda city_home_config, bloque «comunidad»). Reemplaza a la pregunta de la cuenta oficial que iba aquí. */}
          {bloqueOn("comunidad") && barrio && <div data-bloque="comunidad" data-bloque-nombre={h.comunidad} style={{ order: lugarDe("comunidad") + 1 }}><ComunidadViva d={barrio} h={h} es={es} conSesion={conSesion} abrir={abrir} irCom={h.irComunidad} /></div>}

          {/* Por debajo de 1200 la tarjeta va plegada en la columna central (prototipo showFolded) */}
          {bloqueOn("publica") && <section data-bloque="publica" style={{ order: 99 }} className="px-5 pb-4 lg:px-0 xl:hidden">
            <Publica t={t} onClick={() => router.push("/publica")} />
          </section>}
        </main>

        {/* Desde 1200: columna derecha fija (prototipo showRail) */}
        {bloqueOn("publica") && <aside className="hidden xl:block">
          <div className="sticky top-[88px] flex flex-col gap-4">
            {/* 9m · El mini mapa propio (L42): los negocios cerca de tu punto; tocarlo abre el Mapa. */}
            {mapa ? <MapaCercano es={es} centro={mapa.centro} puntos={mapa.puntos} cercanos={mapa.cercanos ?? []} /> : null}
            <Publica t={t} block onClick={() => router.push("/publica")} />
          </div>
        </aside>}
      </div>
    </div>
  );
}

function Publica({ t, block, onClick }: { t: Textos; block?: boolean; onClick: () => void }) {
  return (
    <InfoCard label={t.forBiz}>
      <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.03em] text-ink">{t.publishTitle}</div>
      <div className="mt-2 text-pretty text-[13.5px] leading-[1.6] text-text-2">{t.publishBody}</div>
      <div className="mt-3.5 flex">
        <Button variant="action" block={block} onClick={onClick}>{t.publishCta}</Button>
      </div>
    </InfoCard>
  );
}
