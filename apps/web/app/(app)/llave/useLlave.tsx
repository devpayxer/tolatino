"use client";
/* Seguridad · S-65 · «Ya lo pediste»: al abrir una pantalla que cobra o pide, la llave viene del servidor; si lo último se hizo y la persona no llegó a verlo, esta hoja se lo enseña. */
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { llaveDe, type Llave } from "@/lib/llave-pantalla";
import type { ClaseLlave, Hecho } from "@/lib/llave-servidor";
import { horaAdmin } from "@/lib/hora-admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
const Hoja = dynamic(() => import("../eventos/Despues").then((m) => m.Hoja), { ssr: false });

/* activa: hay sesión y algo que mandar. alSeguir: lo que la pantalla suelta al decidir (su intento guardado; y el carrito, si va a ver lo ya hecho). */
export function useLlave(clase: ClaseLlave, sobre: string, es: boolean, activa: boolean, alSeguir?: (ver: boolean) => void): Llave & { hoja: ReactNode; dice: (m: { es: string; en: string }) => string } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [hecho, setHecho] = useState<Hecho | null>(null), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const L = useRef<{ de: string; l: Llave } | null>(null), de = `${clase}:${sobre}`;
  if (L.current?.de !== de) L.current = { de, l: llaveDe(clase, sobre, setHecho) };
  const l = L.current.l;
  useEffect(() => { if (activa) void l.lista(); }, [l, activa]);
  const dice = (m: { es: string; en: string }) => (es ? m.es : m.en);
  const seguir = async (ver: string | null) => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    const falta = await l.hacerOtro();
    setOcupado(false);
    if (falta) { setError(dice(falta)); return; }
    setHecho(null);
    alSeguir?.(!!ver);
    if (ver) router.push(ver);
  };
  const cuando = hecho ? horaAdmin(hecho.cuando, !es, { weekday: "long", day: undefined, month: undefined, timeZone: l.tz.current ?? undefined }) : "";
  const hoja = hecho && activa ? ( // sin nada que mandar (ya confirmado, ya aceptado), la pantalla misma lo dice
    <Hoja titulo={E2("Ya lo pediste", "You already placed it")} label="Ya lo pediste" onClose={() => setHecho(null)} es={es}>
      <p className="mt-3 text-pretty text-[13.5px] font-medium leading-[1.5] text-ink/70">
        {hecho.numero ? E2(`Tu último envío sí quedó hecho: ${hecho.numero}, ${cuando}. No tienes que mandarlo otra vez.`, `Your last one did go through: ${hecho.numero}, ${cuando}. You don’t need to send it again.`)
          : E2(`Tu último envío sí quedó hecho: ${cuando}. No tienes que mandarlo otra vez.`, `Your last one did go through: ${cuando}. You don’t need to send it again.`)}
      </p>
      {error && <div role="alert" className="mt-3 rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      <div className="mt-4 grid gap-2">
        {hecho.ver && <Button block disabled={ocupado} onClick={() => void seguir(hecho.ver)}>{E2("Ver lo que pediste", "See what you placed")}</Button>}
        <Button block variant="secondary" disabled={ocupado} onClick={() => void seguir(null)}>{E2("Hacer otro", "Make another")}</Button>
      </div>
    </Hoja>
  ) : null;
  return { ...l, hoja, dice };
}
