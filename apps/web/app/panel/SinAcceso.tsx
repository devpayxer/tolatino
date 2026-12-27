"use client";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* E-5 · Una parte del panel que esta persona no puede abrir. Compuesta con el sistema (head, rows), como «sin negocio». Dice por qué (sigue en el equipo sin esa parte, o ya no
   está) y siempre deja una salida: lo que sí puede abrir de este negocio, o su cuenta. No dice nada del negocio a quien no es de su equipo. */
export function SinAcceso({ es, equipo, ir }: { es: boolean; equipo: boolean; ir: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const filas: Fila[] = [
    ...(ir ? [{ icon: "store", t: E2("Ir a lo que puedes hacer", "Go to what you can do"), s: E2("Tu parte del panel de este negocio.", "Your part of this business’s dashboard."), onClick: () => router.push(ir) }] : []),
    { icon: "shield", t: E2("Mi cuenta", "My account"), s: E2("Tus otros negocios, tus avisos y tus ajustes.", "Your other businesses, your notices and your settings."), onClick: () => router.push("/cuenta") },
  ];
  const B: Bloque[] = [
    { type: "head", eye: E2("SIN ACCESO", "NO ACCESS"), t: E2("Sin acceso a esta área", "No access to this area"), s: equipo ? E2("Sigues en el equipo, pero esta parte no la llevas tú. Pídesela al dueño del negocio.", "You are still on the team, but you do not have this part. Ask the business owner for it.") : E2("Este panel es solo para su equipo. Si trabajas ahí, pídele acceso al dueño del negocio.", "This dashboard is only for its team. If you work there, ask the business owner for access.") },
    { type: "rows", items: filas },
  ];
  return (
    <main className="min-h-dvh bg-paper pb-10" data-screen-label="Panel · sin acceso">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-[calc(20px+env(safe-area-inset-top))]"><PanelBloques bloques={B} h1={24} /></div>
    </main>
  );
}
