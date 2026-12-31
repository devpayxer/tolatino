"use client";
/* H-1b (P2; decisión DE) · Lo que ve el cliente cuando un negocio deja de dar servicio: la franja en la página de lo que pidió (FranjaSeFue.tsx) y la página del negocio
   para quien tiene algo vivo con él (n/[id]/page.tsx). La misma InfoCard en las dos. Nunca dice por qué. Quién la ve lo decide el servidor (lib/negocio-se-fue.ts). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { NegocioIdo } from "@/lib/negocio-se-fue";

type N = "InfoCard" | "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { InfoCard, Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
const TXT = "text-pretty text-[13.5px] font-medium leading-[1.5] text-ink";

/* Con cliente.limpio: lo mismo, con el aviso del dibujo nuevo (su hoja ya la trae la pantalla). */
const Franja = ({ t, children, ...p }: { t: string; children: ReactNode; [k: `data-${string}`]: string | undefined }) => <div role="note" className="lf-aviso" {...p}><b>{t}</b><p>{children}</p></div>;

/* ayuda: si esa pantalla tiene «Pedir ayuda» (la del plan, no). Solo se ofrece lo que ahí se puede hacer. */
export function AvisoSeFue({ negocio, aceptado, cancela, ayuda = true, es, limpio }: { limpio?: boolean; negocio: string; aceptado: boolean; cancela: boolean; ayuda?: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const cola = cancela && ayuda ? E2("Si prefieres no esperar, aquí puedes cancelarlo o pedir ayuda.", "If you would rather not wait, you can cancel it or ask for help here.")
    : cancela ? E2("Si prefieres no esperar, aquí puedes cancelarlo.", "If you would rather not wait, you can cancel it here.")
      : ayuda ? E2("Si prefieres no esperar, puedes pedir ayuda.", "If you would rather not wait, you can ask for help.") : null;
  const dice = aceptado
    ? E2(`${negocio} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual.`, `${negocio} is not taking anything new right now. What it already accepted stays the same.`)
    : E2(`${negocio} no está recibiendo nada nuevo por ahora y esto todavía no te lo ha aceptado.`, `${negocio} is not taking anything new right now and has not accepted this yet.`);
  if (limpio) return <Franja data-negocio-se-fue="franja" t={E2("Sobre este negocio", "About this business")}>{dice} {cola}</Franja>;
  return (
    <div data-negocio-se-fue="franja" role="note">
      <InfoCard label={E2("SOBRE ESTE NEGOCIO", "ABOUT THIS BUSINESS")}>
        <div className={TXT}>{dice}{" "}{cola}</div>
      </InfoCard>
    </div>
  );
}

/* S-46 · Lo suyo ya había empezado cuando el equipo frenó el negocio: su pago está en revisión, con la hora en que se le contesta (lib/pago-en-revision.ts). */
export function AvisoPagoEnRevision({ antes, es, limpio }: { limpio?: boolean; antes: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const dice = E2(`Estamos revisando tu pago. Te contestamos antes de ${antes}.`, `We are reviewing your payment. We will answer you before ${antes}.`);
  if (limpio) return <Franja data-pago-en-revision="" t={E2("Sobre tu pago", "About your payment")}>{dice}</Franja>;
  return (
    <div data-pago-en-revision role="note">
      <InfoCard label={E2("SOBRE TU PAGO", "ABOUT YOUR PAYMENT")}>
        <div className={TXT}>{dice}</div>
      </InfoCard>
    </div>
  );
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
