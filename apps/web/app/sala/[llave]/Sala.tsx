"use client";
/* DO-4 · Doctores · La pantalla de la sala: a quién le toca y quién sigue, solo con números. Pide lo nuevo cada 5 s, deja la pantalla encendida y,
   si pasan 20 s sin respuesta, lo dice: un número viejo en la pared confunde más que ninguno. */
import * as UI from "@tolatino/ui";
import { useEffect, useState, type ComponentType } from "react";
import { mantenerEncendida } from "@/lib/nativo/pantalla";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { FilaSala } from "@/lib/salud-fila-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
const CADA = 5_000, VIEJO = 20_000, NO_ABRE = 60_000;
type Como = "bien" | "viejo" | "noabre";

export function Sala({ es, llave, de0, como0 }: { es: boolean; llave: string; de0: { nombre: string; sala: FilaSala | null } | null; como0: Como }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [x, setX] = useState(de0), [como, setComo] = useState<Como>(como0);
  useEffect(() => {
    let vivo = true, pidiendo = false, ultimo = Date.now(), pausa = 0;
    const pedir = async () => {
      if (pidiendo || document.visibilityState !== "visible" || Date.now() < pausa) return;
      pidiendo = true;
      try {
        const r = await fetch(`/api/sala/${encodeURIComponent(llave)}`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
        if (r.status === 404) { if (vivo) setComo("noabre"); pausa = Date.now() + NO_ABRE; } // el enlace cambió (o el negocio está en pausa): prueba de vez en cuando
        else if (r.ok) { const y = (await r.json()) as { nombre: string; sala: FilaSala | null }; if (vivo) { setX(y); setComo("bien"); } }
        else return; // el servidor falló: cuenta como sin señal
        ultimo = Date.now();
      } catch { /* sin señal: lo dice el reloj de abajo */ } finally { pidiendo = false; }
    };
    const reloj = () => { if (Date.now() - ultimo > VIEJO) setComo((c) => (c === "bien" ? "viejo" : c)); };
    const volver = () => { if (document.visibilityState === "visible") { reloj(); void mantenerEncendida(false).then(() => (vivo ? mantenerEncendida(true) : undefined)); void pedir(); } };
    volver();
    const t = setInterval(() => { reloj(); void pedir(); }, CADA);
    document.addEventListener("visibilitychange", volver);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", volver); void mantenerEncendida(false); };
  }, [llave]);
  const s = x?.sala;
  const [ahora, ...otros] = s?.pasan ?? [];
  return (
    <main data-screen-label="Pantalla de la sala" className="flex min-h-[100dvh] flex-col gap-[3vmin] bg-paper p-[4vmin] landscape:h-[100dvh]">
      {x && como !== "noabre" && <h1 className="m-0 font-display text-[clamp(22px,5vmin,56px)] font-extrabold leading-[1.1] tracking-[-0.04em]">{x.nombre}</h1>}
      {como === "noabre" ? <Aviso icono="lock" t={E2("Este enlace no abre. Pide el nuevo en Hoy › Fila de hoy.", "This link does not open. Get the new one in Today › Today’s line.")} />
        : como === "viejo" ? <Aviso icono="warning" t={E2("Sin señal. Pregunta en el mostrador.", "No signal. Ask at the front desk.")} />
          : !s ? <Aviso icono="clock" t={E2("La fila está apagada. Pregunta en el mostrador.", "The line is off. Ask at the front desk.")} />
            : <div className="grid min-h-0 flex-1 gap-[3vmin] landscape:grid-cols-[1.5fr_1fr]">
              <section data-pieza="pasan" aria-live="polite" className="flex min-h-0 flex-col items-center justify-center gap-[3vmin] rounded-[28px] bg-ink p-[4vmin] text-white">
                <div className="font-mono text-[clamp(14px,3.4vmin,36px)] font-bold tracking-[0.2em] text-white/70">{E2("ES EL TURNO DE", "NOW SERVING")}</div>
                <div className="font-display text-[clamp(110px,42vmin,460px)] font-extrabold leading-[0.9] tracking-[-0.05em]">{ahora ?? "–"}</div>
                {otros.length > 0 && <div className="font-display text-[clamp(24px,6vmin,64px)] font-extrabold tracking-[-0.03em] text-white/80">{E2("También: ", "Also: ")}{otros.join(" · ")}</div>}
              </section>
              <section data-pieza="siguen" className="flex min-h-0 flex-col gap-[2.5vmin] rounded-[28px] border border-ink/[.07] bg-white p-[4vmin]">
                <div className="font-mono text-[clamp(13px,3vmin,30px)] font-bold tracking-[0.2em] text-ink/60">{E2("SIGUEN", "NEXT")}</div>
                {s.siguen.length ? <div className="grid grid-cols-3 gap-[2vmin] landscape:grid-cols-2">{s.siguen.map((n) => <div key={n} className="grid place-items-center rounded-[20px] bg-paper py-[3vmin] font-display text-[clamp(34px,10vmin,110px)] font-extrabold leading-none tracking-[-0.04em]">{n}</div>)}</div>
                  : <div className="text-[clamp(17px,3.6vmin,36px)] font-semibold text-ink/70">{E2("Nadie más por ahora.", "No one else for now.")}</div>}
              </section>
            </div>}
      <p className="m-0 text-pretty text-[clamp(14px,2.8vmin,30px)] font-medium leading-[1.45] text-ink/70">{E2("Lo más grave pasa primero. Si te sientes peor, dilo en el mostrador.", "The most serious cases go first. If you feel worse, tell the front desk.")}</p>
    </main>
  );
}

function Aviso({ icono, t }: { icono: string; t: string }) {
  return <div role="status" className="flex flex-1 flex-col items-center justify-center gap-5 rounded-[28px] border border-ink/[.07] bg-white p-8 text-center"><Icon name={icono} size={48} /><div className="text-balance font-display text-[clamp(26px,6vmin,64px)] font-extrabold leading-[1.15] tracking-[-0.03em]">{t}</div></div>;
}
