/* 23 dic · Qué es una casilla ABIERTA en docs/LAUNCH-CHECKLIST.md. La misma regla está escrita en puerta_apertura (infra/produccion/tolatino-sync, en bash:
   el servidor no tiene node) y las dos pasan la tabla pruebas/infra/casillas.json (guardián puertaDeApertura):
   una línea con unos corchetes sin nada visible dentro (vacíos, espacios, tabulador, espacio duro…), esté donde esté. Ante la duda cuenta como abierta;
   lo que va entre comillas invertidas en la misma línea es una mención y no cuenta. */
export const casillasAbiertas = (texto) => texto.split("\n").flatMap((l, i) => (/\[[^!-~]*\]/.test(l.replace(/`[^`]*`/g, "~")) ? [i + 1] : []));
