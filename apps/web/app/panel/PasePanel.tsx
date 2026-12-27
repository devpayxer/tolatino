"use client";
/* repartidor2-6 · Panel › un pedido que ya salió › «Pasar a otro repartidor». PasePanel trae la petición abierta (y la vuelve a mirar mientras espera) y paseBloques la pinta con los
   bloques del sistema: a quién, por qué y dónde se encuentran. El pedido cambia de manos cuando la otra persona lo confirma en su app. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { DONDE_MAX, RAZON_PASE_L, RAZONES_PASE, type PasePanel as Pase, type RazonPase } from "@/lib/repartidor-pase-comun";
import { repPasar, repPasarCancelar, repPasarVer } from "./acciones-repartidores";
import type { Ctx } from "./Panel";

export type PaseUi = { n: string; v: Pase | null };
export type PaseForma = { n: string; a: string | null; r: RazonPase | null; d: string };
export function PasePanel({ negocio, numero, setUi }: { negocio: string; numero: string; setUi: (p: Record<string, unknown>) => void }) {
  const router = useRouter();
  useEffect(() => {
    let vivo = true, antes = false;
    const mira = async () => {
      const v = await repPasarVer(negocio, numero).catch(() => undefined);
      if (!vivo || v === undefined) return;
      setUi({ pase: { n: numero, v } satisfies PaseUi });
      if (antes && !v) refrescar(router); // contestaron: la pantalla dice quién lo lleva ahora
      antes = !!v;
    };
    void mira(); const t = setInterval(() => void mira(), 15_000);
    return () => { vivo = false; clearInterval(t); };
  }, [negocio, numero, setUi, router]);
  return null;
}
export function paseBloques(c: Ctx, numero: string, actual: { id: string; nombre: string }): Bloque[] {
  const es = c.es, E2 = (a: string, b: string) => dosIdiomas(es, a, b), P = c.ui.pase as PaseUi | undefined, f = c.ui.paseF as PaseForma | null | undefined;
  const pon = (v: Pase | null) => c.setUi({ pase: { n: numero, v } satisfies PaseUi });
  if (P?.n === numero && P.v) {
    const v = P.v;
    return [{ type: "note", tone: "info", icon: "clock", t: E2(`${v.para} lo recibe en: ${v.donde ?? "el local"}. Esperamos que confirme en su app (${v.min} min). Hasta entonces ${v.de ? `lo lleva ${v.de}` : "no cambia de manos"}.`,
      `${v.para} is taking it at: ${v.donde ?? "the store"}. Waiting for them to confirm in their app (${v.min} min). Until then ${v.de ? `${v.de} has it` : "it does not change hands"}.`),
      cta: E2("Cancelar el cambio", "Cancel the handover"), onCta: () => c.run(() => repPasarCancelar(c.d.id, numero), E2("Cambio cancelado. Ya lo saben.", "Handover cancelled. They know."), () => pon(null)) }];
  }
  if (f?.n !== numero) return [{ type: "acts", items: [{ l: E2("Pasar a otro repartidor", "Hand to another driver"), v: "secondary", icon: "truck", off: c.pending, onClick: () => c.setUi({ paseF: { n: numero, a: null, r: null, d: "" } satisfies PaseForma }) }] }];
  const R = (c.reps ?? []).filter((r) => r.estado === "active" && r.id !== actual.id).sort((p, q) => Number(q.enLinea) - Number(p.enLinea)), cerrar = () => c.setUi({ paseF: null });
  if (!R.length) return [{ type: "note", tone: "info", icon: "truck", t: E2("No tienes otro repartidor activo a quien pasárselo.", "You have no other active driver to hand it to."), cta: E2("Volver", "Back"), onCta: cerrar }];
  const a = R.find((r) => r.id === f.a), listo = !!a && !!f.r && f.d.trim().length >= 3;
  return [
    { type: "chips", k: E2("¿QUIÉN LO RECIBE?", "WHO TAKES IT?"), items: R.map((r) => ({ l: `${r.nombre}${r.enLinea ? E2(" · en línea", " · online") : ""}`, v: f.a === r.id ? "selected" : "filter", onClick: () => c.setUi({ paseF: { ...f, a: r.id } }) })) },
    { type: "chips", k: E2("¿POR QUÉ? · SOLO LO VE TU EQUIPO", "WHY? · ONLY YOUR TEAM SEES IT"), items: RAZONES_PASE.map((r) => ({ l: E2(RAZON_PASE_L[r].es, RAZON_PASE_L[r].en), v: f.r === r ? "selected" : "filter", onClick: () => c.setUi({ paseF: { ...f, r } }) })) },
    { type: "field", k: E2("¿DÓNDE SE ENCUENTRAN?", "WHERE DO THEY MEET?"), val: f.d, max: DONDE_MAX, ph: E2("Ej.: gasolinera de Broad y Church", "E.g. gas station at Broad and Church"), onChange: (v: string) => c.setUi({ paseF: { ...f, d: v.slice(0, DONDE_MAX) } }) },
    { type: "note", tone: "info", icon: "info", t: E2(`Le avisamos a las dos personas. ${actual.nombre} lo sigue llevando hasta que la otra confirme que lo tiene; ahí le avisamos al cliente.`, `We tell both people. ${actual.nombre} still has it until the other person confirms; then we tell the customer.`) },
    { type: "acts", items: [{ l: a ? E2(`Pasar a ${a.nombre}`, `Hand to ${a.nombre}`) : E2("Pasar el pedido", "Hand over the order"), v: "primary", icon: "check", off: c.pending || !listo,
      onClick: () => c.run(() => repPasar(c.d.id, numero, f.a ?? "", f.r ?? "", f.d), E2("Listo: ya lo saben los dos. Falta que confirme.", "Done: both know. Waiting for confirmation."), () => { cerrar(); if (a) pon({ para: a.nombre, de: actual.nombre, donde: f.d.trim(), min: 30 }); }) },
      { l: E2("Volver", "Back"), v: "ghost", off: c.pending, onClick: cerrar }] },
  ];
}
