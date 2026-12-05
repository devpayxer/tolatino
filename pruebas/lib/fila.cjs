// 9w-12e · La fila de una lista del panel (PanelBloques «rows»: role=list / role=listitem en packages/ui/src/panel/Bloques.tsx) que lleva un texto.
//
// Por qué: `p.locator('div', { has: texto }).filter({ has: botón }).last()` busca «el div más hondo que tenga el texto Y el botón». Si la fila de esa
// persona todavía no tiene el botón (la lista aún no se refrescó tras invitar) pero en la MISMA lista hay otra fila con su nombre sin botón (una
// quitada) y otra persona con el botón, el div más hondo que cumple es la lista entera, y el botón es el de la otra persona. Así falló beta8f en el
// CI (43519377249, 47431801342): marcó a Lucía «en Play» en vez de a Marisol. Con role=listitem el texto y el botón tienen que estar en la MISMA fila;
// si todavía no están, Playwright espera a que lleguen. Guardián filaDeLista; al revés: alreves9w12e.
const fila = (p, texto) => p.getByRole('listitem').filter({ has: p.getByText(texto) });
// El botón `nombre` de la fila con `texto` (si hay dos filas así, Playwright falla por modo estricto: nunca elige una al azar).
const botonDeFila = (p, texto, nombre) => fila(p, texto).filter({ has: p.getByRole('button', { name: nombre }) }).getByRole('button', { name: nombre });
module.exports = { fila, botonDeFila };
