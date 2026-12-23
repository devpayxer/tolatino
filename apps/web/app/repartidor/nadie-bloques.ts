import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { ESPERA_NADIE_MIN, LLAMADA_NO_CUENTA_L, LLAMADAS_NADIE } from "@/lib/encargo-no-entregado-comun";
import type { PruebasNadie } from "@/lib/nadie-abre";

/* A-1 · «Nadie abre» en un pedido del negocio (comida o mercado): lo que falta para avisar, como bloques del sistema. Lo cuenta y lo decide el servidor
   (lib/nadie-abre.ts); avisar NO cierra el pedido: lo cierra el negocio. Como DoorDash y Uber Eats («customer unavailable»: espera con reloj, llamadas y foto). */
type Tr = (a: string, b: string) => string;
type Fn = () => void;
export function bloquesNadie(a: { E2: Tr; p: PruebasNadie | null; ahora: number; foto: boolean; subiendo: boolean; pend: boolean; puedeLlamar: boolean; llamar: Fn; tomarFoto: Fn; avisar: Fn; volver: Fn }): Bloque[] {
  const { E2, p } = a;
  const B: Bloque[] = [{ type: "group", k: E2("NADIE ABRE · EL PEDIDO LO CIERRA EL NEGOCIO", "NO ONE ANSWERS · THE BUSINESS CLOSES THE ORDER") }];
  if (!p) return [...B, { type: "note", tone: "info", icon: "clock", t: E2("Revisando lo que llevas hecho…", "Checking what you have done…") }];
  // Ya avisado: la foto quedó en su aviso.
  if (p.foto) return [...B, { type: "note", tone: "ok", icon: "check", t: E2("Ya avisaste al negocio. El pedido sigue abierto: lo cierra el negocio. Si te abren, entrégalo como siempre.", "You already told the business. The order is still open: the business closes it. If someone answers, deliver it as usual.") },
    { type: "acts", items: [{ l: E2("Cerrar", "Close"), v: "secondary", onClick: a.volver }] }];
  const espera = !p.faltan.includes("espera"), llamadas = !p.faltan.includes("llamadas"), seg = p.esperaHasta ? Math.max(0, Math.ceil((Date.parse(p.esperaHasta) - a.ahora) / 1000)) : ESPERA_NADIE_MIN * 60;
  const hecho = E2("LISTO", "DONE"), falta = E2("FALTA", "MISSING");
  const fila = (ok: boolean, icon: string, t: string, s: string, acts?: Fila["acts"]): Fila => ({ icon, t, s, tag: ok ? hecho : falta, tone: ok ? "signal" : "neutral", chev: false, compact: true, acts });
  B.push({ type: "rows", items: [
    fila(!!p.llego, "pin", E2("Llegué", "Arrived"), p.llego ? E2("Anotado.", "Recorded.") : E2("Toca «Llegué» en la puerta.", "Tap “I'm here” at the door.")),
    fila(espera, "clock", E2(`Esperar ${ESPERA_NADIE_MIN} minutos`, `Wait ${ESPERA_NADIE_MIN} minutes`), espera ? E2("Cumplidos.", "Done.") : E2(`Faltan ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`, `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")} left`)),
    fila(llamadas, "phone", E2(`Llamar ${LLAMADAS_NADIE} veces al cliente`, `Call the customer ${LLAMADAS_NADIE} times`), E2(`${Math.min(p.llamadas, LLAMADAS_NADIE)} de ${LLAMADAS_NADIE}, después de llegar y desde la app`, `${Math.min(p.llamadas, LLAMADAS_NADIE)} of ${LLAMADAS_NADIE}, after arriving and from the app`) + (!llamadas && p.noConto ? `. ${E2(LLAMADA_NO_CUENTA_L[p.noConto].es, LLAMADA_NO_CUENTA_L[p.noConto].en)}` : ""),
      a.puedeLlamar && !llamadas ? [{ l: E2("Llamar al cliente", "Call the customer"), v: "secondary", icon: "phone", off: a.pend, onClick: a.llamar }] : undefined),
    fila(a.foto, "image", E2("Foto de la puerta", "Photo of the door"), E2("Solo la ven el cliente, el negocio y To’Latino.", "Only the customer, the business and To’Latino see it."),
      [{ l: a.subiendo ? E2("Subiendo…", "Uploading…") : a.foto ? E2("Otra foto", "Retake") : E2("Tomar foto", "Take photo"), v: a.foto ? "secondary" : "primary", icon: "image", off: a.subiendo || a.pend, onClick: a.tomarFoto }]),
  ] });
  if (!a.puedeLlamar && !llamadas) B.push({ type: "note", tone: "warn", icon: "phone", t: E2("Desde esta app no puedes llamar a este cliente, así que «Nadie abre» no se puede completar. Usa «Reportar un problema»: el negocio puede cerrarlo como «No pudimos llevarlo».", "You cannot call this customer from the app, so “No one answers” cannot be completed. Use “Report a problem”: the business can close it as “We could not deliver it”.") });
  B.push({ type: "acts", items: [{ l: E2("Avisar al negocio: nadie abre", "Tell the business: no one answers"), v: "primary", icon: "check", off: a.pend || !espera || !llamadas || !a.foto, onClick: a.avisar }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.volver }] });
  return B;
}
