"use client";
/* REP-1 · Panel: los cobros en efectivo que subieron tarde. CobroTardePanel los trae (y los vuelve a mirar cada 20 s) y los deja en c.ui.cobros; las pantallas los pintan
   con app/_cobro/bloques.ts. Sin «Hoy y pedidos» el servidor no manda nada. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { CobroTardio } from "@/lib/cobro-tardio";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { fechaEn } from "@/lib/zona";
import { refrescar } from "@/lib/nativo/senal";
import { bloquesCobroTardio, filasCobro, type FormaCobro } from "../_cobro/bloques";
import { repCobroDecidir, repCobroDevuelto, repCobros, repCobrosDevolver } from "./acciones-repartidores";
import type { Ctx } from "./Panel";

export type CobrosUi = { abiertos: CobroTardio[]; devolver: CobroTardio[]; n: string | null; decididos: CobroTardio[]; delPedido: CobroTardio[] };
export function CobroTardePanel({ negocio, numero, v, setUi }: { negocio: string; numero: string | null; v: number; setUi: (p: Record<string, unknown>) => void }) {
  const router = useRouter();
  useEffect(() => {
    let vivo = true, antes: string | null = null;
    const mira = async () => {
      const [a, r, p, d] = await Promise.all([repCobros(negocio), repCobrosDevolver(negocio), numero ? repCobros(negocio, { numero }) : null, numero ? repCobros(negocio, { numero, decididos: true }) : null]).catch(() => [null, null, null, null] as const);
      if (!vivo || !a) return;
      setUi({ cobros: { abiertos: a.filas, devolver: r?.filas ?? [], n: numero, delPedido: p?.filas ?? [], decididos: d?.filas ?? [] } satisfies CobrosUi });
      const ahora = [...a.filas, ...(r?.filas ?? [])].map((x) => x.id).join();
      if (antes !== null && antes !== ahora) refrescar(router); // llegó uno o se decidió: el pedido cambió
      antes = ahora;
    };
    void mira(); const t = setInterval(() => void mira(), 20_000);
    return () => { vivo = false; clearInterval(t); };
  }, [negocio, numero, v, setUi, router]);
  return null;
}
/* En el detalle del pedido: lo que falta decidir (con sus salidas) y lo ya decidido. */
const cuandoDe = (c: Ctx) => (iso: string) => fechaEn(iso, c.es, c.d.hoy.tz, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\./g, "");
export function cobroDelPedido(c: Ctx, numero: string): { bloques: Bloque[]; detiene: boolean } {
  const U = c.ui.cobros as CobrosUi | undefined, E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  if (!U || U.n !== numero) return { bloques: [], detiene: false };
  const forma = (c.ui.cobroF as FormaCobro | null | undefined) ?? null;
  return { detiene: U.delPedido.some((x) => x.detiene), bloques: [...U.delPedido, ...U.decididos].flatMap((x) => bloquesCobroTardio({ E2, es: c.es, cuando: cuandoDe(c), x, forma, off: c.pending,
    set: (f) => c.setUi({ cobroF: f }),
    devuelto: (cobro, monto) => c.run(() => repCobroDevuelto(c.d.id, cobro, monto), E2("Anotado como devuelto.", "Recorded as given back."), () => c.setUi({ cobrosV: Number(c.ui.cobrosV ?? 0) + 1 })),
    decidir: (f) => c.run(() => repCobroDecidir(c.d.id, f.id, f.d, f.motivo, f.d === "cobro" ? f.monto : null), (r: { devolver?: number }) => (r.devolver ? E2(`Decidido. Devuélvele ${usd(r.devolver)} al cliente en persona.`, `Decided. Give ${usd(r.devolver)} back to the customer in person.`) : E2("Decidido. El repartidor ya lo sabe.", "Decided. The driver knows.")), () => c.setUi({ cobroF: null, cobrosV: Number(c.ui.cobrosV ?? 0) + 1 })) })) };
}
/* En Hoy y en Entrega: cuántos esperan y el camino a cada pedido. */
export function cobrosPorDecidir(c: Ctx): Bloque[] {
  const U = c.ui.cobros as CobrosUi | undefined, E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  const B: Bloque[] = [], abrir = (x: CobroTardio) => c.det(`${x.numero.startsWith("M-") ? "merc" : "ped"}:${x.numero}`);
  if (U?.abiertos.length) B.push({ type: "rows", k: E2(`COBROS EN EFECTIVO POR DECIDIR · ${U.abiertos.length}`, `CASH PAYMENTS TO DECIDE · ${U.abiertos.length}`), items: filasCobro(E2, cuandoDe(c), U.abiertos, abrir) });
  if (U?.devolver.length) B.push({ type: "rows", k: E2(`POR DEVOLVER AL CLIENTE · ${U.devolver.length}`, `TO GIVE BACK TO CUSTOMERS · ${U.devolver.length}`), items: filasCobro(E2, cuandoDe(c), U.devolver, abrir).map((f, i) => ({ ...f, tag: E2("DEVOLVER", "GIVE BACK"), s: E2(`Falta devolverle ${usd(U.devolver[i]!.porDevolver ?? 0)}`, `${usd(U.devolver[i]!.porDevolver ?? 0)} still to give back`) })) });
  return B;
}
