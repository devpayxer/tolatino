"use client";
/* C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13) · La petición de alergia al pagar: el cliente marca lo que no puede comer y escribe una nota corta. Dice, antes de
   enviar, que el negocio la contesta antes de cobrar y que ninguna cocina garantiza cero contacto; si el negocio no las atiende, lo dice y no deja pedirla.
   Como Uber Eats (la petición va aparte de la nota del plato, el negocio la contesta y puede apagarla) y Toast (los nueve alérgenos por separado). Con las piezas y las clases de Pagar.tsx.
   Lo que se escribe aquí vive solo en la memoria de la pantalla: no se guarda en el teléfono ni va en la dirección. Decide el servidor (lib/alergia-pedido.ts). */
import * as UI from "@tolatino/ui";
import { useId, type ComponentType } from "react";
import { alergiaValida, NOTA_ALERGIA_MAX, type PeticionLeida, type RespuestaAlergia } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";

type N = "Icon" | "Chip" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Chip, Button } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";

export type AlergiaEscrita = { alergenos: PeticionLeida["alergenos"]; nota: string };
export const ALERGIA_VACIA: AlergiaEscrita = { alergenos: [], nota: "" };

/* atiende: lo que eligió el negocio (alergiasDe). Con el interruptor general apagado (on = false), quien monta esta pieza no la pone. */
export function AlergiaPedido({ es, negocio, atiende, valor, onCambio }: { es: boolean; negocio: string; atiende: boolean; valor: AlergiaEscrita; onCambio: (v: AlergiaEscrita) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), id = useId();
  if (!atiende) return (
    <section data-alergia="no-atiende" aria-labelledby={id} className={caja}>
      <h2 id={id} className={K}>{E2("ALERGIAS", "ALLERGIES")}</h2>
      <p className="m-0 mt-2.5 text-pretty text-[13px] font-semibold leading-[1.5]">{E2(`${negocio} no atiende peticiones de alergia por la app.`, `${negocio} does not take allergy requests in the app.`)}</p>
      <p className="m-0 mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{E2("Si tienes una alergia, llama al negocio antes de pedir. No la escribas en la nota del plato: puede que nadie la lea a tiempo.", "If you have an allergy, call the business before ordering. Do not write it in the dish note: it may not be read in time.")}</p>
    </section>
  );
  const v = alergiaValida(valor), pide = v.ok && !!v.peticion;
  const marcar = (k: (typeof NUEVE)[number]) => onCambio({ ...valor, alergenos: valor.alergenos.includes(k) ? valor.alergenos.filter((x) => x !== k) : NUEVE.filter((x) => x === k || valor.alergenos.includes(x)) });
  return (
    <section data-alergia={pide ? "pide" : "vacia"} aria-labelledby={id} className={caja}>
      <h2 id={id} className={K}>{E2("ALERGIAS", "ALLERGIES")}</h2>
      <p className="m-0 mt-2.5 text-pretty text-[13px] font-semibold leading-[1.5]">{E2("¿Una persona de la mesa tiene una alergia? Marca cuál.", "Does someone at the table have an allergy? Mark which one.")}</p>
      <div role="group" aria-labelledby={id} className="mt-2.5 flex flex-wrap gap-[7px]">
        {NUEVE.map((k) => <Chip key={k} variant={valor.alergenos.includes(k) ? "selected" : "filter"} onClick={() => marcar(k)}>{es ? NOMBRES[k].n.es : NOMBRES[k].n.en}</Chip>)}
      </div>
      <textarea value={valor.nota} onChange={(e) => onCambio({ ...valor, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} rows={2} autoComplete="off" data-alergia-nota
        placeholder={E2("Otra alergia o un detalle para la cocina", "Another allergy or a detail for the kitchen")} aria-label={E2("Nota de alergia para la cocina", "Allergy note for the kitchen")} aria-invalid={!v.ok} aria-describedby={`${id}-n ${id}-e`}
        className={`mt-2.5 block w-full resize-none rounded-[14px] border bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.45] text-ink outline-none focus:border-action ${v.ok ? "border-ink/[.12]" : "border-danger/40"}`} />
      <p id={`${id}-n`} data-alergia-sin-nombres className="m-0 mt-2 text-pretty text-[12px] font-medium leading-[1.45] text-ink/75">{E2("No escribas nombres ni edades: la cocina solo necesita saber la alergia.", "Do not write names or ages: the kitchen only needs to know the allergy.")}</p>
      <div id={`${id}-e`} role="alert" className={v.ok ? "hidden" : "mt-2 text-[12.5px] font-semibold leading-[1.45] text-danger"}>{v.ok ? "" : es ? v.msg.es : v.msg.en}</div>
      <div data-alergia-aviso className="mt-3 flex items-start gap-2.5 rounded-[14px] bg-pro/[.12] px-3.5 py-3">
        <span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-pro-ink)" /></span>
        <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.55] text-pro-ink">
          {pide ? E2(`${negocio} contesta tu petición antes de cobrarte. Puede aceptarla, proponerte un cambio o rechazarla; si la rechaza, no se te cobra. `, `${negocio} answers your request before you are charged. They can accept it, suggest a change or decline it; if they decline, you are not charged. `) : ""}
          {E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")}
        </p>
      </div>
      {pide && <p className="m-0 mt-2 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("La ve quien atiende tu pedido en el negocio. Quien lo reparte, no.", "Whoever handles your order at the business sees it. The driver does not.")}</p>}
    </section>
  );
}

/* Lo que el cliente ve de su petición en su pedido ya enviado. */
const estado = (E2: (a: string, b: string) => string): Record<RespuestaAlergia, string> => ({
  pendiente: E2("El negocio todavía no contesta. No se te ha cobrado.", "The business has not answered yet. You have not been charged."),
  aceptada: E2("El negocio aceptó tu petición.", "The business accepted your request."),
  ajuste: E2("El negocio te propone un cambio. Míralo y decide antes de que se cobre.", "The business suggests a change. Review it and decide before you are charged."),
  rechazada: E2("El negocio no puede atender tu petición. No se te cobra.", "The business can’t meet your request. You are not charged."),
});
export const alergiaDice = (es: boolean, r: RespuestaAlergia): string => estado((a, b) => dosIdiomas(es, a, b))[r];
/* decide: solo con el cambio propuesto y el pedido todavía esperando. «No, cancelar» lleva a la pantalla de cancelar de siempre. */
/* El pedido ya había entrado en un envío anterior, sin la alergia que se marcó después. */
export function AlergiaNoLlego({ es, negocio, pendiente }: { es: boolean; negocio: string; pendiente: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <section role="alert" data-alergia-no-llego className={caja}>
      <p className="m-0 text-pretty text-[14px] font-bold leading-[1.45] text-danger">{E2("Este pedido ya había entrado antes y no lleva tu petición de alergia como la escribiste al final.", "This order had already gone through and does not carry your allergy request as you last wrote it.")}</p>
      <p className="m-0 mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{pendiente ? E2(`Cancélalo sin costo y haz otro con tu petición, o llama a ${negocio} antes de que lo preparen.`, `Cancel it at no cost and place a new one with your request, or call ${negocio} before they prepare it.`) : E2(`Llama a ${negocio} ahora y diles tu alergia antes de comer.`, `Call ${negocio} now and tell them about your allergy before you eat.`)}</p>
    </section>
  );
}
export function AlergiaEnviada({ es, p, vivo, decide }: { es: boolean; p: PeticionLeida & { ajuste: string | null; respuesta: RespuestaAlergia; borrada: boolean }; vivo: boolean; decide?: { hasta: string | null; ocupado: boolean; error: string | null; aprobar: () => void; cancelar: () => void } }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), id = useId();
  return (
    <section data-alergia-enviada={p.respuesta} aria-labelledby={id} className={caja}>
      <h2 id={id} className={K}>{E2("TU PETICIÓN DE ALERGIA", "YOUR ALLERGY REQUEST")}</h2>
      {p.borrada ? <p className="m-0 mt-2.5 text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Ya borramos el detalle de tu petición.", "We already deleted the details of your request.")}</p> : <>
        {p.alergenos.length > 0 && <p className="m-0 mt-2.5 text-pretty text-[14px] font-bold leading-[1.4]">{p.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(" · ")}</p>}
        {p.nota && <p className="m-0 mt-1 text-pretty break-words text-[13px] font-medium leading-[1.5] text-ink/75">{p.nota}</p>}
      </>}
      {(vivo || p.respuesta === "aceptada" || p.respuesta === "rechazada") && <p className="m-0 mt-2 text-pretty text-[12.5px] font-semibold leading-[1.5]">{estado(E2)[p.respuesta]}</p>}
      {p.ajuste && <div data-alergia-cambio className="mt-2.5 rounded-[14px] bg-paper px-3.5 py-3">
        <div className={K}>{E2("LO QUE PROPONE EL NEGOCIO", "WHAT THE BUSINESS SUGGESTS")}</div>
        <p className="m-0 mt-1.5 text-pretty break-words text-[14px] font-bold leading-[1.45]">{p.ajuste}</p>
      </div>}
      {decide && p.respuesta === "ajuste" && <>
        <p className="m-0 mt-2.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{decide.hasta ? E2(`Decide antes de las ${decide.hasta}. Si no, el pedido se cancela solo y no se te cobra.`, `Decide before ${decide.hasta}. Otherwise the order is cancelled on its own and you are not charged.`) : E2("Si lo apruebas, el pedido queda aceptado.", "If you approve it, the order is accepted.")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" size="md" disabled={decide.ocupado} onClick={decide.aprobar}>{E2("Aprobar el cambio", "Approve the change")}</Button>
          <Button variant="secondary" size="md" disabled={decide.ocupado} onClick={decide.cancelar}>{E2("No, cancelar", "No, cancel")}</Button>
        </div>
        {decide.error && <div role="alert" className="mt-2 text-[12.5px] font-semibold leading-[1.45] text-danger">{decide.error}</div>}
      </>}
    </section>
  );
}
