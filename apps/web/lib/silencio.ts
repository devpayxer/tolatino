/* Las horas de silencio de la ciudad (10 PM – 7 AM): una sola regla, para lo que sale por aquí y para el plazo que espera a un aviso de día (rentas › los días tarde). */
const HORAS_DE_DIA = "7 and 21";
export const DE_DIA = HORAS_DE_DIA.split(" and ").map(Number) as [number, number];
export const SILENCIO = (zona: string) => `extract(hour from now() at time zone coalesce(${zona}, 'America/New_York')) not between ${HORAS_DE_DIA}`;
