"use client";
/* El pago de una reserva («Revisa y envía»): precio, cómo se cobra, con qué tarjeta y qué pasa con el depósito. Reemplaza, con las MISMAS props, a
   PaymentSummary y DepositOutcomes del sistema (packages/ui/src/ds/booking/PaymentSummary.js, portados del prototipo: «los cambios se hacen en el
   componente tipado que lo reemplace»). Rediseño del 20 dic (el fundador: «muy por debajo de la altura del proyecto»): una sola jerarquía (lo de hoy
   manda), los momentos del cobro como línea de tiempo (la misma de «Solicitud enviada»), la tarjeta como fila que se toca entera, y el depósito como
   lista de casos que se lee de corrido en el teléfono. Comparado con DoorDash y Uber (fila de pago y botón que lleva a agregarla), Booksy y Fresha
   (qué se retiene hoy y la política en frases). Solo pinta: los montos y los textos llegan ya calculados por el servidor. */
import * as UI from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, DepositNote } = UI as unknown as Record<"Icon" | "DepositNote", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/55";
const tiene = (v: unknown) => v !== undefined && v !== null && v !== "" && v !== false && v !== "—";

export type LineaPago = { label: ReactNode; sub?: ReactNode; value: ReactNode };
export type MomentoPago = { label: ReactNode; sub?: ReactNode; value?: ReactNode; dot?: string; color?: string };
export type TarjetaFila = { screenLabel?: string; kind: "brand" | "none" | "wallet"; brand?: string; label: ReactNode; sub?: ReactNode; change?: ReactNode; onClick?: () => void };
export type ResumenPagoProps = {
  screenLabel?: string; priceLabel?: ReactNode; lines?: LineaPago[]; totalLabel?: ReactNode; totalMono?: boolean; total?: ReactNode;
  notes?: { tone?: string; text: ReactNode }[]; howLabel?: ReactNode; bar?: { a: number; b: number } | null; rows?: MomentoPago[];
  hold?: { screenLabel?: string; kicker?: ReactNode; ok?: ReactNode; kept?: ReactNode; foot?: ReactNode } | null;
  card?: TarjetaFila | null; cardError?: ReactNode;
};

export function ResumenPago({ screenLabel, priceLabel, lines = [], totalLabel, totalMono, total, notes = [], howLabel, rows = [], hold, card, cardError }: ResumenPagoProps) {
  const ultimo = rows.length - 1;
  return (
    <div data-screen-label={screenLabel} className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
      {/* Precio */}
      <div className="px-4 pb-4 pt-[15px]">
        <div className={K}>{priceLabel}</div>
        <div className="mt-3 flex flex-col gap-2.5">
          {lines.map((l, i) => (
            <div key={i} className="flex items-start justify-between gap-3.5">
              <div className="min-w-0"><div className="text-[13.5px] font-semibold leading-[1.35]">{l.label}</div>{tiene(l.sub) && <div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{l.sub}</div>}</div>
              <span className="flex-none text-[13.5px] font-semibold leading-[1.35] tabular-nums">{l.value}</span>
            </div>
          ))}
        </div>
        <div className="mt-3.5 flex items-baseline justify-between gap-3 border-t border-ink/[.08] pt-3.5">
          <span className={totalMono ? "font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60" : "text-[14px] font-bold"}>{totalLabel}</span>
          <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.03em]">{total}</span>
        </div>
        {notes.map((n, i) => n.tone === "deposit" ? <div key={i} className="mt-3 grid"><DepositNote>{n.text}</DepositNote></div> : <div key={i} className="mt-3 text-pretty rounded-[13px] bg-open/[.12] px-3.5 py-[11px] text-[12.5px] font-semibold leading-[1.5] text-open-text">{n.text}</div>)}
      </div>

      {/* Cómo se cobra: los momentos, en orden */}
      {rows.length > 0 && (
        <div className="border-t border-ink/[.07] px-4 pb-1 pt-[15px]">
          <div className={K}>{howLabel}</div>
          <ol className="m-0 mt-3.5 list-none p-0">
            {rows.map((r, i) => {
              const hoy = i === 0 && tiene(r.value);
              return (
                <li key={i} className="relative flex gap-3 pb-4">
                  {i < ultimo && <span aria-hidden className="absolute bottom-0 left-[6.25px] top-[18px] w-[1.5px] rounded-full bg-ink/[.12]" />}
                  <span aria-hidden className={`relative mt-[3px] size-[14px] flex-none rounded-full ${hoy ? "border-[4px] border-ink bg-white" : "border-[1.5px] border-ink/25 bg-white"}`} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[14px] leading-[1.35] ${hoy ? "font-extrabold" : "font-bold"}`}>{r.label}</div>
                    {tiene(r.sub) && <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.45] text-ink/60">{r.sub}</div>}
                  </div>
                  {tiene(r.value) && <span className={`flex-none font-display leading-[1.25] tracking-[-0.02em] ${hoy ? "text-[19px] font-extrabold" : "text-[15px] font-bold text-ink/70"}`}>{r.value}</span>}
                </li>
              );
            })}
          </ol>
          {hold && (
            <div data-screen-label={hold.screenLabel} className="mb-4 rounded-[14px] bg-action/[.06] px-3.5 py-3">
              <div className="flex items-center gap-2"><Icon name="lock" size={14} color="var(--tl-action)" /><span className="text-[12.5px] font-extrabold text-action">{hold.kicker}</span></div>
              {tiene(hold.ok) && <div className="mt-2 flex items-start gap-2"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span><span className="text-pretty text-[12.5px] font-medium leading-[1.45] text-ink/75">{hold.ok}</span></div>}
              {tiene(hold.kept) && <div className="mt-1.5 flex items-start gap-2"><span className="grid flex-none pt-0.5"><Icon name="warning" size={13} color="var(--tl-pro-ink)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.45] text-pro-ink">{hold.kept}</span></div>}
              {tiene(hold.foot) && <div className="mt-2 text-[11.5px] font-medium leading-[1.45] text-ink/60">{hold.foot}</div>}
            </div>
          )}
        </div>
      )}

      {/* Con qué se paga: la fila entera se toca */}
      {card && (
        <div data-screen-label={card.screenLabel} className="border-t border-ink/[.07]">
          <button type="button" onClick={card.onClick} disabled={!card.onClick} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left active:bg-ink/[.03]">
            {card.kind === "brand" ? (
              <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-ink font-mono text-[9.5px] font-extrabold tracking-[0.04em] text-white">{card.brand}</span>
            ) : card.kind === "wallet" ? (
              <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-open/[.16]"><Icon name="wallet" size={16} color="var(--tl-open-text)" /></span>
            ) : (
              <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-action/10"><Icon name="plus" size={16} color="var(--tl-action)" strokeWidth={2.2} /></span>
            )}
            <span className="min-w-0 flex-1">
              <span className={`block text-[14px] font-bold leading-[1.3] ${card.kind === "none" ? "text-action" : ""}`}>{card.label}</span>
              {tiene(card.sub) && <span className="mt-0.5 block text-[12px] font-medium leading-[1.4] text-ink/60">{card.sub}</span>}
            </span>
            {card.kind !== "none" && tiene(card.change) && <span className="flex-none text-[13px] font-bold text-action">{card.change}</span>}
            {card.onClick && <span className="grid flex-none"><Icon name="chevronRight" size={16} color={card.kind === "none" ? "var(--tl-action)" : "rgba(11,14,18,.35)"} strokeWidth={2} /></span>}
          </button>
          {tiene(cardError) && <div role="alert" className="mx-4 mb-4 flex items-start gap-2.5 rounded-[13px] bg-danger/[.08] px-3.5 py-[11px]"><span className="grid flex-none pt-px"><Icon name="warning" size={15} color="var(--tl-danger)" /></span><span className="text-[12.5px] font-semibold leading-[1.45] text-danger">{cardError}</span></div>}
        </div>
      )}
    </div>
  );
}

/* «Tu depósito»: cada caso en una frase y lo que pasa con el dinero debajo, con su señal (se devuelve, te proponen otra hora, se queda). */
export type SalidasProps = { screenLabel?: string; title?: ReactNode; rows?: { label: ReactNode; value: ReactNode; color?: string; top?: string }[]; foot?: ReactNode };
const SENAL: Record<string, { ic: string; caja: string; tinta: string; texto: string }> = {
  "var(--tl-open-text)": { ic: "check", caja: "bg-open/[.16]", tinta: "var(--tl-open-text)", texto: "text-open-text" },
  "var(--tl-action)": { ic: "clock", caja: "bg-action/10", tinta: "var(--tl-action)", texto: "text-action" },
  "var(--tl-danger)": { ic: "warning", caja: "bg-danger/[.08]", tinta: "var(--tl-danger)", texto: "text-danger" },
};
export function SalidasDeposito({ screenLabel, title, rows = [], foot }: SalidasProps) {
  return (
    <div data-screen-label={screenLabel} className="rounded-[18px] border border-ink/[.07] bg-white px-4 pb-4 pt-[15px]">
      <div className={K}>{title}</div>
      <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
        {rows.map((r, i) => { const s = SENAL[r.color ?? ""] ?? { ic: "info", caja: "bg-ink/5", tinta: "var(--tl-ink)", texto: "" }; return (
          <li key={i} className="flex items-start gap-3">
            <span className={`mt-px grid size-[26px] flex-none place-items-center rounded-full ${s.caja}`}><Icon name={s.ic} size={13} color={s.tinta} strokeWidth={2.2} /></span>
            <span className="min-w-0 flex-1"><span className="block text-pretty text-[13px] font-medium leading-[1.4] text-ink/70">{r.label}</span><span className={`mt-px block text-pretty text-[13.5px] font-bold leading-[1.4] ${s.texto}`}>{r.value}</span></span>
          </li>); })}
      </ul>
      {tiene(foot) && <div className="mt-3.5 border-t border-ink/[.07] pt-3 text-[12px] font-medium leading-[1.5] text-ink/60">{foot}</div>}
    </div>
  );
}
