"use client";
/* P-3 · Planes › Mayoristas por confirmar: lista de lectura por cursor, con los bloques del sistema (como Colas › Licencias de licor por vencer). La fila abre la
   pestaña Dinero de su 360°, donde se confirma con motivo. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { MayoristaEspera } from "@/lib/mayoristas-admin";
import { useAncho } from "./Colas";
import { useE2 } from "./idioma-admin";

export function MayoristasPorConfirmar({ filas, mas }: { filas: MayoristaEspera[]; mas: string | null }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), pc = (bp: number) => `${bp / 100} %`;
  const B: Bloque[] = [
    { type: "head", eye: E2("PLANES · COMISIONES", "PLANS · FEES"), t: E2("Mayoristas por confirmar", "Wholesalers to confirm"), s: E2("Venden por caja y todavía pagan en esos pedidos la comisión de Mercados. La fila abre su 360°, donde se confirman con su motivo.", "They sell by the case and still pay the Market fee on those orders. The row opens their 360°, where you confirm them with a reason."), h1: desk ? 26 : 22 },
    filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((d): Fila => ({ key: d.negocio, icon: "store", t: d.nombre,
      s: [d.ciudad, d.pedidos ? E2(`${d.pedidos} ${d.pedidos === 1 ? "pedido" : "pedidos"} al por mayor`, `${d.pedidos} wholesale ${d.pedidos === 1 ? "order" : "orders"}`) : E2("sin pedidos al por mayor", "no wholesale orders yet"), E2(`paga ${pc(d.bp)}; confirmado, ${pc(d.bpConfirmado)}`, `pays ${pc(d.bp)}; confirmed, ${pc(d.bpConfirmado)}`)].join(" · "),
      tag: E2("PENDIENTE", "PENDING"), tone: "action", chev: true, onClick: () => router.push(`/admin/negocios/${d.negocio}?tab=din`) })) }
      : { type: "empty", icon: "check", t: E2("Nadie espera", "No one is waiting"), s: E2("Cuando un mayorista empiece a vender por caja, aparece aquí hasta que el equipo lo confirme.", "When a wholesaler starts selling by the case, it shows here until the team confirms it.") },
  ];
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/planes/mayoristas?despues=${encodeURIComponent(mas)}`) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></div>;
}
