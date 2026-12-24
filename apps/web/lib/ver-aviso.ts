/* 24 dic · Un mensaje que aparece fuera de la pantalla no lo lee nadie: al salir, se trae a la vista. Va como ref (estable: solo al aparecer, no en cada dibujo). */
export const verAviso = (n: HTMLElement | null) => { n?.scrollIntoView({ block: "center", behavior: "smooth" }); };
