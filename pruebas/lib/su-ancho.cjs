// La primera página de un navegador nuevo se pinta con el ancho que estima el servidor (lib/ancho.ts): Safari no lo manda, y un iPad acostado mide 1194 y se
// estima 820. Al medir, la pantalla cambia de versión y sus elementos son otros: quien los leyó o los tocó antes falla (nocturna 51211391987: prd2b-ui y
// belleza-catalogo). Se espera a que haya medido (app/_ancho/Ancho.tsx guarda tl_ancho en ese momento) y pintado. No es una espera por tiempo.
module.exports.conSuAncho = (p) => p.waitForFunction(() => document.cookie.includes(`tl_ancho=${window.innerWidth}`) && new Promise((si) => requestAnimationFrame(() => requestAnimationFrame(() => si(true)))));
