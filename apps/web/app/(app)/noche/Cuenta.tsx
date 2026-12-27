/* No-1 (D7) · El total esperado de una mesa: mínimo, cover aparte o incluido, menos el depósito, y que faltan impuesto y propina. La cuenta es una sola (lib/noche-comun.ts › cuentaNoche);
   la enseñan antes de enviar (Reservar) y después (NocheEstado). Comparado (regla 4): Discotech y TablelistPro dicen el mínimo sin impuesto ni propina antes de pedir. */
import type { CuentaNoche } from "@/lib/noche-comun";
import { usdN } from "@/lib/noche-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Cuenta({ c, es }: { c: CuentaNoche; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!c.filas.length) return null;
  const filas: [string, string][] = c.filas.map((f) => [es ? f.k.es : f.k.en, f.v]);
  return (
    <div data-screen-label="Noche · total esperado" className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
      <div className="border-b border-ink/[.07] px-[15px] py-3"><span className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("EN EL LOCAL, APROXIMADO", "AT THE VENUE, APPROXIMATE")}</span></div>
      <div className="px-[15px] py-0.5">
        {filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="text-[12.5px] font-semibold">{k}</span><span className="flex-none text-[12.5px] font-bold">{v}</span></div>)}
        {c.resta != null && <div className="flex justify-between gap-3 border-t border-ink/[.06] py-[11px]"><span className="text-[12.5px] font-bold">{E2("Te queda por pagar", "Left to pay")}</span><span className="flex-none text-[12.5px] font-extrabold">{usdN(c.resta)}</span></div>}
      </div>
      <p className="m-0 text-pretty border-t border-ink/[.06] px-[15px] py-3 text-[12px] font-medium leading-[1.5] text-ink/60">{es ? c.pie.es : c.pie.en}</p>
    </div>
  );
}
