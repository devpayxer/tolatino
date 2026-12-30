import { franjaSeFue } from "@/lib/negocio-se-fue";
import { revisionDeSuPago } from "@/lib/pago-en-revision";
import { AvisoPagoEnRevision, AvisoSeFue } from "./NegocioSeFue";

/* H-1b (P2) · La franja «este negocio no está recibiendo nada nuevo» en la página de algo que pidió la persona. Una sola pieza para todas: la página la pone y el servidor
   decide si sale (una consulta por su número). Si esa consulta falla, la página sale igual, sin la franja.
   cancela: si esa pantalla deja cancelar en este momento (lib/puede-cancelar.ts, la misma regla de su botón); si no, solo se ofrece pedir ayuda. ayuda={false}: la pantalla
   no tiene «Pedir ayuda» (la del plan). */
export async function FranjaSeFue({ persona, numero, cancela, ayuda, es, limpio }: { limpio?: boolean /* cliente.limpio: con el dibujo nuevo */; persona: string; numero: string; cancela: boolean; ayuda?: boolean; es: boolean }) {
  const [f, rev] = await Promise.all([franjaSeFue(persona, numero).catch(() => null), revisionDeSuPago(persona, numero).catch(() => null)]);
  if (rev) return <AvisoPagoEnRevision antes={es ? rev.es : rev.en} es={es} limpio={limpio} />; // S-46 · su pago lo está mirando el equipo: es lo que le importa
  return f ? <AvisoSeFue negocio={f.negocio} aceptado={f.aceptado} cancela={cancela} ayuda={ayuda} es={es} limpio={limpio} /> : null;
}
