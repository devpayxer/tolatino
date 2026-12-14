// CE (14 dic) · Guardián huecosEnPrivado: el repositorio es público, así que ningún hueco de seguridad ABIERTO se describe en un archivo suyo
// (CLAUDE.md, regla 5). Su detalle va al documento privado del fundador y en docs/LAUNCH-CHECKLIST.md queda «**Seguridad · S-NN**» con su bloque:
// la puerta de apertura lo sigue viendo pendiente. Salió del repaso del 14 dic: 20 tareas abiertas de LAUNCH explicaban cómo aprovechar un hueco
// (los ejemplos de aquí y de su al revés son inventados: citar los de verdad sería volver a escribirlos).
// Lo integra el orquestador en guardianes/run.mjs:
//   `import { huecosEnPrivado } from "./fragmentos/huecos-en-privado.mjs";` y el método
//   `huecosEnPrivado() { huecosEnPrivado({ readFileSync, existsSync, falla }); },`
// Corre solo: «node guardianes/fragmentos/huecos-en-privado.mjs» (sale 1 con las líneas «[huecosEnPrivado] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesHuecosEnPrivado.cjs.
//
// Mira solo lo ABIERTO: en LAUNCH cada casilla «- [ ] …» con sus renglones de continuación, sub-viñetas «  - …» incluidas, como los lee el paso
// «Comprobar» de las ciudades (apps/web/lib/ciudades/launch.ts: corta solo en otra casilla); lo hecho, «- [x]», ya no es un hueco abierto. En
// docs/DESPUES-DE-ABRIR.md cada «- **DA-NN** …» con los suyos. No lee REVISION ni PROGRESS: son diarios, y lo que queda abierto de ellos vive en LAUNCH.
// Cae una tarea abierta que use el VOCABULARIO de un ataque (lista cerrada, abajo), también si además lleva un «Seguridad · S-NN»: la marca
// reemplaza la explicación, no la acompaña.
const G = "huecosEnPrivado";
export const NOMBRE = G;

// Frases que solo se escriben para explicar cómo se aprovecha algo. Cerrada a propósito: palabras sueltas como «seguridad», «permiso» o «se salta»
// salen en cientos de tareas que no son huecos (se midió el 14 dic: 161 de las 516 abiertas nombran algo de seguridad y 20 eran huecos).
// Agrandar la lista es endurecer el guardián; achicarla es aflojarlo (decisión del fundador). Una frase normal de producto que case («cualquiera
// puede publicar un evento») se reescribe en la tarea; la lista no se toca.
export const VOCABULARIO = [
  String.raw`\b(?:un|el|los|unos|cualquier) atacantes?\b`,
  String.raw`\b(?:an?|the|any) attackers?\b`,
  String.raw`\bcualquiera (?:puede|podr[ií]a)\b`,
  String.raw`\banyone (?:can|could)\b`,
  String.raw`\bse salta(?:n)? (?:la RLS|el permiso|los permisos|la seguridad|el candado|la verificaci[oó]n|el control|los controles|la firma)\b`,
  String.raw`\bsin protecci[oó]n\b`,
  String.raw`\binyecci[oó]n (?:de )?SQL\b`,
  String.raw`\bSQL injection\b`,
  String.raw`\bla RLS no se aplica\b`,
  String.raw`\bsin RLS\b`,
  String.raw`\bun cliente modificado\b`,
  String.raw`\b(?:GPS|ubicaci[oó]n) fals[oa]\b`,
  String.raw`\bsuplant\w*`,
  String.raw`\bIDOR\b`,
  String.raw`\bescalada de privilegios\b`,
  String.raw`\bconf[ií]a en (?:quien|lo que (?:declara|dice|manda)|el GPS)\b`,
  String.raw`\bfuerza bruta\b`,
  String.raw`\bsin tope de (?:intentos|archivos|subidas)\b`,
  String.raw`\bsin HSTS\b`,
  String.raw`\bsin cookies Secure\b`,
];
const RE = new RegExp(VOCABULARIO.join("|"), "i");

const ARCHIVOS = [
  // [archivo, empieza una tarea abierta, empieza otra entrada (corta la continuación)]
  ["docs/LAUNCH-CHECKLIST.md", (l) => /^- \[ \] /.test(l), (l) => /^\s*- \[/.test(l)],
  ["docs/DESPUES-DE-ABRIR.md", (l) => /^- \*\*DA-\d+\*\*/.test(l), (l) => /^- /.test(l)],
];

export function huecosEnPrivado({ readFileSync, existsSync, falla }) {
  for (const [f, abierta, otra] of ARCHIVOS) {
    if (!existsSync(f)) { falla(G, f, 0, "falta el archivo (huecos de seguridad en privado)"); continue; }
    const L = readFileSync(f, "utf8").split("\n");
    for (let i = 0; i < L.length; i++) {
      if (!abierta(L[i])) continue;
      let t = L[i], j = i + 1;
      for (; j < L.length && /^\s+\S/.test(L[j]) && !otra(L[j]); j++) t += " " + L[j].trim();
      const m = t.match(RE);
      if (m) falla(G, f, i + 1, `«${m[0]}»: una tarea abierta explica un hueco de seguridad en el repositorio público; el detalle va al documento privado del fundador y aquí queda «**Seguridad · S-NN**» con su bloque (CE)`);
      i = j - 1;
    }
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  huecosEnPrivado({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (ningún hueco de seguridad abierto escrito en el repositorio) — sin fallos`);
}
