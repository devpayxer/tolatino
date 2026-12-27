/* Las iniciales de una persona sin foto: la primera letra de sus dos primeros nombres, sin el tratamiento. «Luis Peña» → LP · «Dra. Yesenia Rosario» → YR · «Luis» → L. */
const TRATO = /^(dra?|lic|licda|ing|sra?|srta|prof|don|doña|mrs?|ms)\.?$/i;
export const iniciales = (n: string) => { const w = n.split(/\s+/).filter((x) => /^\p{L}/u.test(x)), sin = w.filter((x) => !TRATO.test(x)); return (sin.length ? sin : w).slice(0, 2).map((x) => Array.from(x)[0]!).join("").toUpperCase(); };
