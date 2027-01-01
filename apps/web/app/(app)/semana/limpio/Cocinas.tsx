"use client";
/* 30 dic (MC, MG) · Las cocinas con comida por semana, con la misma fila que «Pasteles a la medida» (pastel/otras). */
import { volverAntes } from "@/lib/volver-atras";
import { BarraLf, FilaLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CocinaSemana } from "@/lib/otro-dia";
import { plata } from "../../limpio/dinero";

export function Cocinas({ L, es, dib }: { L: CocinaSemana[]; es: boolean; dib: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const n = (t: number[]) => (t.length < 2 ? String(t[0] ?? "") : `${t.slice(0, -1).join(", ")} ${E2("o", "or")} ${t.at(-1)}`);
  return (
    <div data-lc="" data-pantalla="SEMANA-COCINAS" className="lf-raiz"><div className="lf-pag lf-estrecha">
      <BarraLf t={E2("Comida por semana", "Weekly meals")} atrasL={E2("Volver", "Back")} onAtras={() => volverAntes(router, "/c/comida")} />
      {L.length ? L.map((b) => <FilaLf key={b.id} i="tienda" foto={b.foto} t={b.nombre} d={E2(`${n(b.tamanos)} platos a la semana. Desde ${plata(b.desde)}`, `${n(b.tamanos)} meals a week. From ${plata(b.desde)}`)} href={`/semana/${b.id}`} />)
        : <VacioLf dib={dib} t={E2("Ahora no hay en tu ciudad", "None in your city right now")} d={E2("Puedes ver los demás negocios de comida.", "You can see the other food businesses.")}><button type="button" className="lc-gde" onClick={() => router.push("/negocios")}>{E2("Ver negocios", "See businesses")}</button></VacioLf>}
    </div></div>);
}
