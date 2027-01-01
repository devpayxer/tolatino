"use client";
/* 31 dic (MJ) · Pagar sin nada escogido, con el dibujo aprobado. */
import { volverA } from "@/lib/volver-atras";
import { BarraLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function PagarVacio({ es, dib, enlace }: { es: boolean; dib: ReactNode; enlace: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ir = () => router.push(`/venta/${enlace}`);
  return <div data-lc="" data-pantalla="FOGON-VACIO" className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2("Pagar", "Checkout")} atrasL={E2("Volver", "Back")} onAtras={() => volverA(router, `/venta/${enlace}`)} />
    <VacioLf dib={dib} t={E2("Tu pedido está vacío", "Your order is empty")}><button type="button" className="lc-gde" onClick={ir}>{E2("Ver el Fogón", "View the Fogón")}</button></VacioLf></div></div>;
}
