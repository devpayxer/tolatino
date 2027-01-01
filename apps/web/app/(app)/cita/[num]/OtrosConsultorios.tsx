"use client";
/* DO-3 (decisión 6) · Su consultorio no puede atenderle ese día: hasta tres cerca que dan cita en la app y aceptan el seguro con el que la pidió, buscar más y la Ayuda.
   Nunca dice por qué. Si el suyo volvió, puede pedirla otra vez (la cancelada no revive). Los datos: lib/salud-parada.ts › trasLaParada. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { OtroConsultorio } from "@/lib/salud-parada";
import dynamic from "next/dynamic";

const OtrosLimpio = dynamic(() => import("./limpio/Piezas").then((m) => m.OtrosLimpio), { loading: () => null });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { InfoCard, Icon, Button } = UI as unknown as Record<"InfoCard" | "Icon" | "Button", ComponentType<any>>;

export function OtrosConsultorios({ p, volver, es, limpio = false }: { limpio?: boolean; p: { activo: boolean; otros: OtroConsultorio[] }; volver: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (limpio) return <OtrosLimpio p={p} es={es} volver={() => volverA(router, volver)} ir={(r) => router.push(r)} />;
  return (
    <div data-parada="1" className="flex flex-col gap-2.5">
      {p.activo && <div className="flex"><Button variant="primary" icon="calendar" block onClick={() => router.push(volver)}>{E2("Pedirla otra vez", "Request it again")}</Button></div>}
      {p.otros.length > 0 && <InfoCard label={E2("CERCA DE AHÍ · CITA EN LA APP", "NEARBY · BOOK IN THE APP")}>
        <div className="flex flex-col gap-2">{p.otros.map((o) => (
          <a key={o.id} href={`/n/${o.id}`} className="flex min-h-11 items-center gap-3 rounded-[14px] border border-ink/[.08] px-3 py-2.5 text-ink">
            <span className="min-w-0 flex-1 text-[13.5px] font-bold leading-[1.35]">{o.nombre}</span>
            {o.mi != null && <span className="flex-none font-mono text-[10px] font-semibold text-ink/60">{o.mi < 0.2 ? E2("MUY CERCA", "VERY CLOSE") : E2(`A ${o.mi} MI`, `${o.mi} MI`)}</span>}
            <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" /></a>))}</div>
        <div className="mt-2.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Aceptan el seguro con el que pediste esta cita, o atienden sin seguro si la pediste así. Confírmalo al reservar.", "They take the insurance you booked with, or see patients without insurance if you booked that way. Confirm it when you book.")}</div>
      </InfoCard>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="md" icon="search" block onClick={() => router.push("/c/doctores")}>{E2("Buscar más", "Search more")}</Button>
        <Button variant="secondary" size="md" icon="help" block onClick={() => router.push("/ayuda")}>{E2("Ayuda", "Help")}</Button>
      </div>
    </div>
  );
}
