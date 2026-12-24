"use client";
/* C-022 · Patrocinados de la cartelera de Eventos (prototipo APP-EVT-BUSQ): hasta 3 flyers anchos (16:10) con la palabra PATROCINADO, día · hora, título y precio
   (FlyerEvento ancho). Escritorio: en fila de 3; teléfono: se deslizan. La lista la decide el servidor (lib/evt-publico.ts · patrocinadosEventos: activos,
   pagados, de esta ciudad, y solo sin filtros); aquí solo se pinta y, al tocar, se cuenta «entraron» (contarEntradaPatrocinio) antes de abrir la ficha.
   El panel usa TarjetaPatEvt (la tarjeta alta de C-003) para la vista previa, sin acción. */
import Link from "next/link";
import type { TarjetaEvt } from "@/lib/evt-publico";
import { dinero } from "@/lib/evt-comun";
import { contarEntradaPatrocinio } from "@/lib/contar-toque";
import { MONO } from "./comun";
import { FlyerEvento, Foto, type FlyerEventoProps } from "@tolatino/ui";

export type PatEvt = TarjetaEvt & { sid: string };
const ctaDe = (k: TarjetaEvt, es: boolean) => (k.free ? (es ? "Ver evento" : "See event") : es ? "Boletos" : "Tickets");
const precioDe = (k: TarjetaEvt, es: boolean) => (k.free ? (es ? "GRATIS" : "FREE") : k.desde != null ? `${es ? "DESDE " : "FROM "}${dinero(k.desde)}` : "");
const metaDe = (k: TarjetaEvt, es: boolean) => `${k.venue} · ${k.edad ? `${k.edad}+` : es ? "TODAS LAS EDADES" : "ALL AGES"}`.toUpperCase();

/* La tarjeta alta de la computadora (y la vista previa del panel con `chica`). */
export function TarjetaPatEvt({ k, es, onOpen, chica = false, sid }: { k: TarjetaEvt; es: boolean; onOpen?: () => void; chica?: boolean; sid?: string }) {
  return (
    <div role={onOpen ? "link" : undefined} tabIndex={onOpen ? 0 : undefined} aria-label={k.title} onClick={onOpen} onKeyDown={onOpen ? (e) => { if (e.key === "Enter") onOpen(); } : undefined}
      data-patrocinado-evt={sid} className={`relative overflow-hidden rounded-[22px] bg-ink text-white ${chica ? "h-[260px] w-[200px]" : "h-[300px]"} ${onOpen ? "cursor-pointer" : ""}`}>
      {k.img ? <Foto src={k.img} alt="" ancho={chica ? 200 : 540} className="absolute inset-0 block h-full w-full object-cover opacity-[.62]" /> : null}
      <div className="absolute inset-x-0 bottom-0 px-3.5 pb-3.5 pt-[60px]" style={{ background: "linear-gradient(180deg,rgba(11,14,18,0),rgba(11,14,18,.92))" }}>
        <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-mod-events)" }}>{k.cuando}</div>
        <div className="mt-1.5 line-clamp-2 font-display text-[18px] font-extrabold leading-[1.15] tracking-[-0.03em]">{k.title}</div>
        <div className="mt-1.5 truncate text-white/70" style={{ font: `600 9.5px ${MONO}`, letterSpacing: ".06em" }}>{metaDe(k, es)}</div>
        <div className="mt-[11px] flex items-center gap-[9px]">
          <span className="rounded-[13px] px-3.5 py-2.5 text-[12.5px] font-extrabold text-ink" style={{ background: "var(--tl-mod-events)" }}>{ctaDe(k, es)}</span>
          <span className="whitespace-nowrap text-white/80" style={{ font: `700 10.5px ${MONO}`, letterSpacing: ".06em" }}>{precioDe(k, es)}</span>
        </div>
      </div>
    </div>
  );
}

/* Un patrocinado ya armado por el servidor (día, hora, precio en el idioma de quien mira) y el id del patrocinio. */
export type PatFlyer = Omit<FlyerEventoProps, "Enlace" | "onClick" | "ancho" | "patrocinado"> & { sid: string };

export function PatrocinadosEventos({ items, es, movil }: { items: PatFlyer[]; es: boolean; movil: boolean }) {
  if (!items.length) return null;
  const flyers = items.map((p) => <FlyerEvento key={p.sid} {...p} ancho patrocinado={es ? "PATROCINADO" : "SPONSORED"} Enlace={Link} onClick={() => contarEntradaPatrocinio("evento", p.sid)} />);
  return (
    <section data-screen-label="Eventos · Patrocinados (C-022)" data-patrocinados-evt={items.length} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <h2 className="font-display font-extrabold tracking-[-0.03em]" style={{ fontSize: movil ? 18 : 20 }}>{es ? "Patrocinados" : "Sponsored"}</h2>
      {movil
        ? <div className="hs flex gap-2.5 overflow-x-auto" style={{ margin: "0 -16px", padding: "0 16px" }}>{flyers.map((f, i) => <div key={items[i]!.sid} style={{ flex: "none", width: 280 }}>{f}</div>)}</div>
        : <div className="grid grid-cols-3 gap-4">{flyers}</div>}
    </section>
  );
}
