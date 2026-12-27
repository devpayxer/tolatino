/* El teléfono como se escribe en EE. UU.: +15705550100 → (570) 555-0100; cualquier otro, tal cual. Sirve en el servidor y en el navegador. */
export const telBonito = (t: string) => { const m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec(t.replace(/[\s().-]/g, "")); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : t; };
