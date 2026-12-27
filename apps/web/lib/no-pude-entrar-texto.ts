/* 24 dic · «No pude entrar»: el cliente avisó al reservar que no estaría y dejó cómo entrar. La lista corta de motivos, igual en el panel, en Tu cita y en el aviso. Sin servidor. */
type Bi = { es: string; en: string };
export const MOTIVOS_ENTRAR = {
  llave: { es: "no estaba la llave o no abrió", en: "the key was not there or did not work" },
  codigo: { es: "el código no funcionó", en: "the code did not work" },
  porton: { es: "un portón o una reja cerrada", en: "a locked gate" },
  animal: { es: "había un animal suelto", en: "there was a loose animal" },
  paso: { es: "no dejaron pasar", en: "they were not let in" },
  otro: { es: "otra razón", en: "another reason" },
} satisfies Record<string, Bi>;
export type MotivoEntrar = keyof typeof MOTIVOS_ENTRAR;
export const esMotivoEntrar = (x: unknown): x is MotivoEntrar => typeof x === "string" && Object.hasOwn(MOTIVOS_ENTRAR, x);
/* El cliente eligió «No voy a estar» y dijo cómo entrar (la hoja de la visita). Una urgencia y la visita de un plan guardan el acceso por otro camino, sin esa pregunta: no cuentan. */
export const avisoAusente = (det: Record<string, unknown> | null | undefined): boolean => det?.acceso === "llave" && !det?.emer && !det?.plan;
/* S-134 · Antes de marcar: en Hogar, con el aviso del cliente, su depósito vuelve a él. El gemelo de ayuda-etapa › HOGAR_NO_ENTRO (`avisado` = avisoAusente, que ya deja fuera los planes). */
export const depVuelve = (rubro: string | null | undefined, avisado: boolean): boolean => rubro === "hogar" && avisado;
/* Lo que falta para marcarlo, en una frase. null: está todo. */
export function faltaParaEntrar(x: { motivo: boolean; nota: boolean; foto: boolean; llamo: boolean }): Bi | null {
  const F: Bi[] = [];
  if (!x.llamo) F.push({ es: "llamar al cliente desde la app", en: "calling the customer from the app" });
  if (!x.motivo) F.push({ es: "elegir por qué no pudiste entrar", en: "choosing why you could not get in" });
  if (!x.nota) F.push({ es: "contar qué pasó", en: "saying what happened" });
  if (!x.foto) F.push({ es: "la foto del lugar", en: "the photo of the place" });
  if (!F.length) return null;
  const une = (L: string[], y: string) => (L.length > 1 ? `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}` : L[0]!);
  return { es: `El cliente avisó que no estaría y dejó cómo entrar. Falta ${une(F.map((f) => f.es), "y")}.`, en: `The customer said they would be out and left a way in. Still missing: ${une(F.map((f) => f.en), "and")}.` };
}
