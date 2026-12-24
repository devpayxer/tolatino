"use client";
/* H-1b (P2; decisión DE) · Lo que ve el cliente cuando un negocio deja de dar servicio: la franja en la página de lo que pidió (FranjaSeFue.tsx) y la página del negocio
   para quien tiene algo vivo con él (n/[id]/page.tsx). La misma InfoCard en las dos. Nunca dice por qué. Quién la ve lo decide el servidor (lib/negocio-se-fue.ts). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import type { FranjaIdo, NegocioIdo } from "@/lib/negocio-se-fue";

type N = "InfoCard" | "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { InfoCard, Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
const TXT = "text-pretty text-[13.5px] font-medium leading-[1.5] text-ink";

/* ayuda: si esa pantalla tiene «Pedir ayuda» (la del plan, no). Solo se ofrece lo que ahí se puede hacer. */
export function AvisoSeFue({ negocio, definitivo, avisa, aceptado, dinero, cancela, ayuda = true, es }: { negocio: string; definitivo: boolean; avisa: boolean; aceptado: boolean; dinero: FranjaIdo["dinero"]; cancela: boolean; ayuda?: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const cola = cancela && ayuda ? E2("Si prefieres no esperar, aquí puedes cancelarlo o pedir ayuda.", "If you would rather not wait, you can cancel it or ask for help here.")
    : cancela ? E2("Si prefieres no esperar, aquí puedes cancelarlo.", "If you would rather not wait, you can cancel it here.")
      : ayuda ? E2("Si prefieres no esperar, puedes pedir ayuda.", "If you would rather not wait, you can ask for help.") : null;
  // Lo que hay hoy de su dinero, leído de la base; lo que pasaría al cancelar lo dice la hoja de cancelar, antes de confirmar.
  const D = !dinero ? [] : [
    dinero.retenido > 0 ? (aceptado ? E2(`Hay ${usd(dinero.retenido)} retenidos en tu tarjeta, sin cobrar.`, `There is a ${usd(dinero.retenido)} hold on your card, not charged.`)
      : E2(`Hay ${usd(dinero.retenido)} retenidos en tu tarjeta, sin cobrar. Si no te lo aceptan, se sueltan.`, `There is a ${usd(dinero.retenido)} hold on your card, not charged. If it is not accepted, the hold comes off.`)) : "",
    dinero.cobrado > 0 ? E2(`Pagaste ${usd(dinero.cobrado)} con tu tarjeta.`, `You paid ${usd(dinero.cobrado)} with your card.`) : "",
    dinero.devuelto > 0 ? E2(`Ya se te devolvieron ${usd(dinero.devuelto)}.`, `${usd(dinero.devuelto)} was already refunded to you.`) : "",
    dinero.retenido + dinero.cobrado + dinero.devuelto === 0 ? E2("No has pagado nada en la app.", "You have not paid anything in the app.") : "",
    cancela && avisa && dinero.retenido + dinero.cobrado > 0 ? E2("Si cancelas, te decimos qué pasa con ese dinero antes de confirmar.", "If you cancel, we tell you what happens with that money before you confirm.") : "",
  ].filter(Boolean);
  return (
    <div data-negocio-se-fue="franja" role="note">
      <InfoCard label={E2("SOBRE ESTE NEGOCIO", "ABOUT THIS BUSINESS")}>
        <div className="mb-1 text-[15px] font-extrabold leading-[1.3] text-ink">{definitivo ? E2("Este negocio ya no está en To'Latino", "This business is no longer on To'Latino") : E2("Este negocio no está disponible ahora", "This business is not available right now")}</div>
        <div className={TXT}>{aceptado
          ? definitivo ? E2(`${negocio} ya no recibe nada nuevo. Lo que ya te aceptó sigue igual.`, `${negocio} no longer takes anything new. What it already accepted stays the same.`) : E2(`${negocio} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual.`, `${negocio} is not taking anything new right now. What it already accepted stays the same.`)
          : definitivo ? E2(`${negocio} ya no recibe nada nuevo y esto no llegó a aceptártelo.`, `${negocio} no longer takes anything new and never accepted this.`)
            : E2(`${negocio} no está recibiendo nada nuevo por ahora y esto todavía no te lo ha aceptado.`, `${negocio} is not taking anything new right now and has not accepted this yet.`)}{" "}{cola}</div>
        {D.length ? <div data-dinero-ido className={`mt-2 ${TXT}`}>{D.join(" ")}</div> : null}
      </InfoCard>
    </div>
  );
}

/* En la hoja de cancelar, cuando el negocio volvió entre que se abrió y se tocó «Sí» (lib/partes-vivas › VOLVIO). El texto de la hoja ya es el de ahora. */
export function AvisoVolvio({ t }: { t: string | null }) {
  return t ? <p role="alert" data-volvio className="m-0 mt-2 text-pretty text-[13px] font-bold leading-[1.5] text-danger">{t}</p> : null;
}

export function PaginaSeFue({ x, es }: { x: NegocioIdo; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <div data-negocio-se-fue="pagina" className="min-h-[100dvh] bg-paper pb-10">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-6">
        <h1 className="m-0 text-balance font-display text-[24px] font-extrabold leading-[1.12] tracking-[-0.04em]">{x.nombre}</h1>
        <InfoCard label={E2("SOBRE ESTE NEGOCIO", "ABOUT THIS BUSINESS")}>
          <div className={TXT}>{E2(`${x.nombre} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Si prefieres no esperar, abre lo tuyo y míralo ahí: te dice qué puedes hacer.`, `${x.nombre} is not taking anything new right now. What it already accepted stays the same. If you would rather not wait, open what is yours and check there: it tells you what you can do.`)}</div>
        </InfoCard>
        <InfoCard label={E2("LO TUYO CON ESTE NEGOCIO", "WHAT YOU HAVE WITH THIS BUSINESS")}>
          <div className="flex flex-col gap-2">{x.cosas.map((c) => (
            <a key={c.href} href={c.href} className="flex min-h-11 items-center gap-3 rounded-[14px] border border-ink/[.08] px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold">{`${es ? c.l.es : c.l.en} ${c.numero}`}</span>
              <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" /></a>))}</div>
        </InfoCard>
        <div className="grid"><Button block variant="secondary" icon="search" onClick={() => router.push(`/c/${x.categoria}`)}>{E2("Buscar otro negocio", "Find another business")}</Button></div>
      </div>
    </div>
  );
}
