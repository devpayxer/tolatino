/* DO-4 · Doctores · Hoy › «Fila de hoy»: quién viene, quién ya llegó y llamar al siguiente. La vista del equipo de To'Latino solo dice cuántas hay. */
import type { PanelBloqueT as Bloque, PanelFila } from "@tolatino/ui";
import type { MarcaFila } from "@/lib/salud-fila-comun";
import type { Ctx } from "./Panel";
import { filaEnlace, filaMarcar, filaNumero } from "./acciones-fila-salud";

export function hoyFila(c: Ctx): (Bloque | null)[] {
  const { E2, es, d } = c, F = c.citas?.fila;
  if (!F) return [];
  const k = E2("FILA DE HOY · SIN CITA", "TODAY’S LINE · WALK-IN");
  if (d.soloVer) return [{ type: "rows", k, items: [{ icon: "clock", t: F.n === 1 ? E2("1 lugar en la fila", "1 spot in line") : E2(`${F.n} lugares en la fila`, `${F.n} spots in line`), s: E2("Quiénes son es privado.", "Who they are is private."), chev: false }] }];
  const marca = (id: string, que: MarcaFila, dicho: string) => () => void c.run(() => filaMarcar(d.id, id, que), dicho);
  const sig = F.L.find((x) => x.st === "here");
  const fila = (x: (typeof F.L)[number]): PanelFila => ({
    key: `fila-${x.id}`, icon: x.st === "coming" ? "clock" : x.st === "called" ? "bell" : "check",
    t: `${x.n} · ${x.mostrador ? E2("Llegó sin la app", "Came in without the app") : x.quien ?? E2("Paciente", "Patient")}`,
    s: [x.svc ? (es ? x.svc.es : x.svc.en || x.svc.es) : "", x.personas > 1 ? E2(`${x.personas} personas`, `${x.personas} people`) : ""].filter(Boolean).join(" · ") || undefined,
    tag: x.st === "coming" ? E2("VIENE", "ON THE WAY") : x.st === "called" ? E2("LLAMADO", "CALLED") : E2("YA LLEGÓ", "HERE"), tone: x.st === "called" ? "action" : x.st === "here" ? "signal" : undefined, chev: false,
    acts: x.st === "coming" ? [{ l: E2("Llegó", "Arrived"), v: "primary", onClick: marca(x.id, "llego", E2("Anotado: ya llegó.", "Noted: they are here.")) }, { l: E2("No viene", "Not coming"), v: "secondary", onClick: marca(x.id, "nollego", E2("Lugar suelto.", "Spot released.")) }]
      : x.st === "here" ? [{ l: E2("Llamar", "Call in"), v: x.id === sig?.id ? "primary" : "secondary", onClick: marca(x.id, "llamar", E2(`Llamaste al ${x.n}.`, `You called ${x.n}.`)) }]
        : [{ l: E2("Pasó", "Went in"), v: "primary", onClick: marca(x.id, "atendido", E2("Listo.", "Done.")) }, { l: E2("No estaba", "Not there"), v: "secondary", onClick: marca(x.id, "nollego", E2("Lugar suelto.", "Spot released.")) }, { l: E2("Volver a la fila", "Back in line"), v: "secondary", onClick: marca(x.id, "vuelve", E2("De vuelta en la fila.", "Back in line.")) }],
  });
  return [
    { type: "rows", k, items: F.L.length ? F.L.map(fila) : [{ icon: "clock", t: E2("Nadie en la fila", "No one in line"), s: E2("Quien aparte su lugar desde tu página sale aquí con su número.", "Anyone who saves a spot from your page shows here with their number."), chev: false }] },
    F.on ? { type: "rows", items: [{ icon: "plus", t: E2("Llegó alguien sin la app", "Someone came in without the app"), s: E2("Le toca el número que sigue. No hace falta su nombre.", "They get the next number. No name needed."), chev: false,
      acts: [{ l: E2("Dar número", "Give a number"), v: "secondary", onClick: () => void c.run(() => filaNumero(d.id), (r) => E2(`Dale el número ${r?.n}.`, `Give them number ${r?.n}.`)) }] }] } : { type: "note", tone: "info", icon: "clock", t: E2("La fila está apagada: nadie más puede apartar. Termina con los que ya están.", "The line is off: no one else can save a spot. Finish with those already in it.") },
    F.on || F.llave ? { type: "rows", items: [{ icon: "image", t: E2("Pantalla para la sala", "Waiting room screen"), chev: false,
      s: F.llave ? E2(`En la tele abre ${F.host}/sala/${F.llave}. Solo números, nunca un nombre, y sin entrar con tu cuenta.`, `On the TV open ${F.host}/sala/${F.llave}. Numbers only, never a name, and no need to sign in.`) : E2("A quién le toca y quién sigue, en la tele de la sala. Solo números, nunca un nombre.", "Whose turn it is and who is next, on the waiting room TV. Numbers only, never a name."),
      acts: F.llave ? [{ l: E2("Abrir", "Open"), v: "secondary", onClick: () => window.open(`/sala/${F.llave}`, "_blank", "noopener") }, { l: E2("Cambiar el enlace", "Change the link"), v: "secondary", onClick: () => void c.run(() => filaEnlace(d.id), E2("Enlace nuevo. El de antes ya no abre.", "New link. The old one no longer opens.")) }]
        : [{ l: E2("Crear el enlace", "Create the link"), v: "secondary", onClick: () => void c.run(() => filaEnlace(d.id), E2("Listo. Ábrelo en la tele.", "Done. Open it on the TV.")) }] }] } : null,
    { type: "note", tone: "info", icon: "lock", t: E2("Llama por el número, no por el nombre ni el motivo. Si alguien está grave, pásalo antes: puedes llamar a cualquiera que ya llegó. La lista se borra al terminar el día.", "Call the number, not the name or the reason. If someone is seriously ill, take them first: you can call anyone who is here. The list is deleted at the end of the day.") }];
}
