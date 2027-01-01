"use client";
/* 30 dic (LV, MG) · «Ver otras reposterías», con la fila del dibujo aprobado. Solo pinta lo que le da Otras.tsx. */
import { volverAntes } from "@/lib/volver-atras";
import { BarraLf, FilaLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { reposterias } from "@/lib/medida";
import { plata } from "../../../limpio/dinero";
import "../../limpio/pastel.css";

export function OtrasLimpio({ L, es, dib }: { L: Awaited<ReturnType<typeof reposterias>>; es: boolean; dib?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <div data-lc="" data-pantalla="PASTEL-OTRAS" className="lf-raiz"><div className="lf-pag lf-estrecha">
      <BarraLf t={E2("Pasteles a la medida", "Custom cakes")} atrasL={E2("Volver", "Back")} onAtras={() => volverAntes(router, "/c/comida")} />
      {L.length ? L.map((b) => <FilaLf key={b.id} i="tienda" foto={b.foto} t={b.nombre} d={E2(`${b.n} ${b.n === 1 ? "pastel" : "pasteles"} a la medida. Desde ${plata(b.desde)}`, `${b.n} custom ${b.n === 1 ? "cake" : "cakes"}. From ${plata(b.desde)}`)} onClick={() => router.push(`/n/${b.id}`)} />)
        : <VacioLf dib={dib} t={E2("No hay otra en tu ciudad", "There isn’t another one in your city")} d={E2("Puedes ver los demás negocios de comida.", "You can see the other food businesses.")}><button type="button" className="lc-gde" onClick={() => router.push("/negocios")}>{E2("Ver negocios", "See businesses")}</button></VacioLf>}
    </div></div>);
}
