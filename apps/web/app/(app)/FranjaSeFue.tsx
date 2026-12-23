import { franjaSeFue } from "@/lib/negocio-se-fue";
import { AvisoSeFue } from "./NegocioSeFue";

/* H-1b (P2) · La franja «este negocio no está recibiendo nada nuevo» en la página de algo que pidió la persona. Una sola pieza para todas: la página la pone y el servidor
   decide si sale (una consulta por su número). Si esa consulta falla, la página sale igual, sin la franja.
   cancela: si esa pantalla deja cancelar en este momento (lib/puede-cancelar.ts, la misma regla de su botón); si no, solo se ofrece pedir ayuda. */
export async function FranjaSeFue({ persona, numero, cancela, es }: { persona: string; numero: string; cancela: boolean; es: boolean }) {
  const f = await franjaSeFue(persona, numero).catch(() => null);
  return f ? <AvisoSeFue negocio={f.negocio} aceptado={f.aceptado} cancela={cancela} es={es} /> : null;
}
