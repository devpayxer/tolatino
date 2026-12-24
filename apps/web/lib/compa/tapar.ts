import "server-only";
/* 7b · Tapar datos que nunca se guardan ni se mandan (fase7-compa.md §3 «Datos personales y tapado»): tarjetas (13–19 dígitos con
   Luhn), el código de seguridad de la tarjeta (3–4 dígitos junto a su nombre), SSN / ITIN (###-##-####), número A (inmigración), códigos de verificación junto a
   «código / code / pin», contraseñas junto a «contraseña / password / clave» y cuentas bancarias o de ruta. Queda «[tapado]» y la persona
   ve «No compartas eso aquí. Nunca te lo pedimos.». Lo usa Soporte (7b) antes de guardar un caso o un mensaje y El Compa (7c) antes de
   guardar y de mandar al modelo. Solo en el servidor. La base vuelve a rechazar tarjetas y SSN
   (texto_con_secretos en 0117) por si alguien se salta esto. Los teléfonos NO se tapan aquí: un caso de cuenta los necesita (cambié de
   número) y solo los lee el equipo.
   23 dic (Seguridad · S-53) · Las formas que se cubren y las que NO se tapan viven en pruebas/e2e/tapar-formas.cjs (ES/EN), que corre este archivo
   real; la parte de la base, en 1220. Este archivo no importa nada: el guardián lo carga suelto. */
export const TAPADO = "[tapado]";

export function luhn(d: string): boolean {
  if (!/^\d{13,19}$/.test(d)) return false;
  let s = 0, dbl = false;
  for (let i = d.length - 1; i >= 0; i--) { let n = d.charCodeAt(i) - 48; if (dbl) { n *= 2; if (n > 9) n -= 9; } s += n; dbl = !dbl; }
  return s % 10 === 0;
}

const REGLAS: [RegExp, (m: string, ...g: string[]) => string][] = [
  // SSN / ITIN
  [/(^|[^\d])(\d{3}[- ]\d{2}[- ]\d{4})(?!\d)/g, (_m, a: string) => `${a}${TAPADO}`],
  // CVV / código de seguridad // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
  [/\b(cvv2?|cvc2?|cv2|c[oó]digo de seguridad|security code)(\s*(?:es|is|:|#|=)?\s*)\d{3,4}\b/gi, (_m, a: string, b: string) => `${a}${b}${TAPADO}`], // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
  // Códigos de verificación o de entrada (4–8 dígitos junto a la palabra)
  [/(?<!\b(?:zip|area|postal|country|dress|promo|promotion|discount|coupon|gate|door|garage)\s{1,3})\b(c[oó]digo|code|pin|otp)((?:\s+de\s+(?:verificaci[oó]n|entrada|acceso))?\s*(?:es|is|:|=)?\s*)\d{4,8}\b/gi, (_m, a: string, b: string) => `${a}${b}${TAPADO}`],
  // Contraseñas
  [/\b(contrase[ñn]a|password|passcode|clave(?=\s*(?:(?:es|is)[\s:=]|:|=)))(\s*(?:(?:es|is)\s*[:=]?|[:=])\s*|\s+(?!(?:del|para|que|por|con|for|and|the|era|was)\s|(?:doesn|does|didn|isn|won|not|reset|link|please|page|field|manager|nunca|never|ya)(?![a-z])|(?:es|is)\s{0,2}[:=]))(?!\[tapado\]|(?:correct[ao]|incorrect[ao]?|wrong)(?![a-z]))(\S{3,})/gi, (_m, a: string, b: string) => `${a}${b}${TAPADO}`],
  // Número A (inmigración)
  [/\bA[- ]?\d{8,9}\b/g, () => TAPADO],
  // Cuentas bancarias y de ruta
  [/\b(cuenta(?:\s+bancaria)?|account|routing|ruta|aba)((?:\s+(?:number|n[uú]mero|no\.?|#))?\s*(?:es|is|:|=|#)?\s*)\d{6,17}\b/gi, (_m, a: string, b: string) => `${a}${b}${TAPADO}`],
];

/* ── Las demás formas ── S = lo que la gente pone entre cifras: espacios, puntos, guiones (también los tipográficos), barras. */
const S = String.raw`[\s.\-\u2010-\u2015\u2212\/_·•]`;
const re = (partes: string, f = "gi") => new RegExp(partes, f);
const cifras = (t: string) => t.replace(/\D/g, "");
/* Un teléfono (10 cifras 3-3-4, con o sin 1 o +país): Soporte lo necesita, así que nunca se tapa por parecer otra cosa. */
const FONO = re(String.raw`(?:\+\d{1,3}${S}{0,2}\(?\d[\d\s.()\-]{6,14}\d|(?<!\d)(?:1${S}{1,2})?(?:\(\d{3}\)${S}{0,2}|\d{3}${S}{1,2})\d{3}${S}{1,2}\d{4}(?!\d))`, "g");
const PAL_FONO = String.raw`tel[eé]fono|tel|celular|cel|m[oó]vil|whats\s?app|phone|cell|mobile`;
/* Dos teléfonos seguidos son 20 cifras: no se miran como tarjeta. */
const DOS_FONOS = /^(?:1[ -])?(?:\d{10}|\d{3}[ -]\d{3}[ -]\d{4})[ -]+(?:1[ -])?(?:\d{10}|\d{3}[ -]\d{3}[ -]\d{4})(?!\d)/;
const PAL_NUMERO = String.raw`pedido|orden|order|cita|appointment|caso|case|ticket|boleto|factura|invoice|recibo|receipt|rastreo|tracking|gu[ií]a|reserva(?:ci[oó]n)?|booking|cotizaci[oó]n|quote|sku|upc|modelo|model|serie|serial|vin|apto?|apartamento|suite|zip|postal|millas|miles`;
/* ¿La cifra va dicha como teléfono, pedido, factura…? (la palabra justo antes, con hasta tres palabritas en medio). */
/* Junto a la palabra «código», «WhatsApp» o «celular» no hacen teléfono a seis cifras: «su código de WhatsApp 482-913» es la estafa de siempre. */
const DICHO_NUM = re(String.raw`(?:^|[^\p{L}])(?:${PAL_NUMERO})s?(?:[^\p{L}\d]{1,3}\p{L}{1,7}){0,3}[^\p{L}\d]{0,4}$`, "iu");
const DICE_CODIGO = /(?<![\p{L}\d])(?:c[oó]digos?|codes?|pin|otp|verificaci[oó]n|verification)(?![\p{L}\d])/iu;
const DICHO = re(String.raw`(?:^|[^\p{L}])(?:${PAL_FONO}|${PAL_NUMERO})s?(?:[^\p{L}\d]{1,3}\p{L}{1,7}){0,3}[^\p{L}\d]{0,4}$`, "iu");
const MONEDA = /^\s{0,2}(?:pesos|d[oó]lares|dollars|usd|bucks|%)/i;
const antes = (t: string, i: number, n: number) => t.slice(Math.max(0, i - n), i);

/* Tarjetas dentro de un renglón con más números (vencimiento, código, un pedido antes): se miran los grupos que tienen forma de tarjeta. 4-4-4-4 se tapa
   con Luhn o, si empieza como una tarjeta (3 a 6), aunque tenga una cifra mal escrita; cuatro precios o cuatro pedidos seguidos no son una tarjeta. Las
   demás formas, con Luhn. Un número con + delante es un teléfono de otro país. */
const LISTA = (g: string[]) => g.every((x) => Number(x) % 5 === 0) || g.every((x, i) => i === 0 || (x !== g[i - 1] && Math.abs(Number(x) - Number(g[i - 1])) <= 20));
const ANIOS = (g: string[]) => g.length === 4 && g.every((x) => /^(?:19|20)\d{2}$/.test(x));
const PAREJAS = (g: string[]) => /^[3-6]/.test(g[0]!) && !LISTA(g);
const FORMAS_TARJETA = new Set(["4-6-5", "4-6-4", "8-8", "4-4-4-1", "4-4-4-4-3", "4-4-4-3", "6-13", "6-10", "4-12", "12-4"]);
function tarjetas(t: string): string {
  return t.replace(re(String.raw`\d(?:${S}{0,3}\d){12,79}`, "g"), (m, i0: number) => {
    if (/(?:^|[^\d+])\+$/.test(antes(t, i0, 2)) && cifras(m).length <= 15) return m;
    const g = [...m.matchAll(/\d+/g)].map((x) => ({ d: x[0], i: x.index!, f: x.index! + x[0].length }));
    const cortes: [number, number][] = [];
    for (let a = 0; a < g.length; a++) {
      for (let b = Math.min(g.length - 1, a + 18); b >= a; b--) {
        const tramo = g.slice(a, b + 1), d = tramo.map((x) => x.d).join("");
        if (d.length < 13 || d.length > 19) continue;
        const forma = tramo.map((x) => x.d.length).join("-");
        if ((forma === "4-4-4-4" && PAREJAS(tramo.map((x) => x.d))) || (luhn(d) && !ANIOS(tramo.map((x) => x.d)) && (a === b || (a === 0 && b === g.length - 1) || FORMAS_TARJETA.has(forma) || (tramo.every((x) => x.d.length <= 2) && d.length >= 15)))) {
          cortes.push([g[a]!.i, g[b]!.f]); a = b; break;
        }
      }
    }
    let r = m;
    for (const [i, f] of cortes.reverse()) r = r.slice(0, i) + TAPADO + r.slice(f);
    return r;
  // El código que va detrás del vencimiento de una tarjeta ya tapada.
  }).replace(/(\[tapado\][\s,;.\-]{1,3}\d{1,2}\s?[/-]\s?\d{2,4}[\s,;.\-]{1,3})\d{3,4}(?!\d)/g, (_m, a: string) => a + TAPADO);
}

const SOCIAL = String.raw`(?:\bssn|\bitin|\bss\s?#|seguro\s+social|social\s+security|n[uú]mero\s+(?:de|del)\s+social|\b(?:mi|su|tu|el|my|your|his|her)\s+social)(?!\p{L})`;
const ALIEN = String.raw`(?:\balien(?:\s+registration)?(?:\s+(?:number|no\.?))?|\ba[- ]number|n[uú]mero\s+(?:de\s+)?(?:a\b|alien|(?:registro\s+de\s+)?extranjer[oa])|\buscis)`;
const ENLACE = String.raw`(?:[^\p{L}\d]{0,3}(?:n[uú]meros?|number|es|is|son|are|era|was|el|la|the|los|[uú]ltim[oa]s|last|termina|acaba|ends|in|en|con|with|4|cuatro|four|d[ií]gitos|digits|cifras|siguiente|este)(?![\p{L}\d])){0,8}[^\p{L}\d]{0,4}`;
const ANIO = /^(?:19|20)\d{2}$/;
const CVV = String.raw`(?:\bcvv2?|\bcvc2?|\bcsc|\bcv2|(?:c[oó]digo|clave)\s+de\s+(?:seguridad|atr[aá]s)|security\s+(?:code|number\s+on\s+the\s+back)|(?:3|tres|three)\s+(?:n[uú]meros|d[ií]gitos|cifras|digits|numbers)\s+(?:(?:de|del|on|at|in|la|the|parte|que|est[aá]n)\s+){0,5}(?:atr[aá]s|detr[aá]s|reverso|back))`; // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
const CLAVE = String.raw`contrase[ñn]a|password|passcode|passwd|pwd|clave`;

const FORMAS: [RegExp, (m: string, ...g: string[]) => string][] = [
  // Seguro social / ITIN 3-2-4 con cualquier separador (y con coma pegada)
  [re(String.raw`(?<!\d)\d{3}${S}{1,3}\d{2}${S}{1,3}\d{4}(?!\d)|(?<![\d,])\d{3},\d{2},\d{4}(?![\d,])`, "g"), () => TAPADO],
  // … junto a su nombre: las 9 cifras de cualquier forma; con menos (las últimas 4), solo si la frase lo dice
  [re(String.raw`(${SOCIAL}[^\d\n]{0,60}?)(\d(?:${S}{0,3}\d){8})(?!${S}?\d)`, "giu"), (_m, a: string) => a + TAPADO],
  [re(String.raw`(${SOCIAL}${ENLACE})(\d(?:${S}?\d){3,7})(?!${S}?\d)`, "giu"), (m, a: string, d: string) => (ANIO.test(d) && !/[uú]ltim|last|termina|acaba|ends/i.test(a) ? m : a + TAPADO)],
  [re(String.raw`(?<!\d)\d{4}([^\p{L}\d]{1,3}(?:es|son|is|are)\s+(?:(?:el|los|las|the|mis|my)\s+)?(?:[uú]ltim[oa]s|last|final)(?:[^\p{L}\d]{1,3}[\p{L}\d]+){0,4}?[^\p{L}\d]{1,3}(?:social|ssn|itin)\b)`, "giu"), (_m, b: string) => TAPADO + b],
  // Número A (inmigración): con espacios, puntos o guiones, en minúscula pegado, o junto a su nombre; y el recibo de USCIS
  [re(String.raw`(?<![\p{L}\d])A[\s.\-#:\u2010-\u2015]{0,3}\d{3}${S}{0,2}\d{3}${S}{0,2}\d{2,3}(?!${S}?\d)`, "gu"), () => TAPADO],
  [/(?<![\p{L}\d])A[-#]?\d{7}(?![\p{L}\d])/gu, () => TAPADO],
  [/(?<![\p{L}\d/._-])a[-#]?\d{8,9}(?![\p{L}\d])/gu, () => TAPADO],
  [re(String.raw`(${ALIEN}[^\d\n]{0,40}?)(\d(?:${S}{0,3}\d){6,8})(?!${S}?\d)`, "giu"), (_m, a: string) => a + TAPADO],
  [/(?<![\p{L}\d])(?:EAC|WAC|LIN|SRC|NBC|MSC|IOE|YSC|MCT)[- ]?\d{2}[- ]?\d{3}[- ]?\d{5}(?!\d)/giu, () => TAPADO],
  // «código #482913»
  [/(?<![\p{L}\d])((?:c[oó]digo|code|pin|otp)\s{0,2}#\s?)\d{4,8}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  // El código de la tarjeta dicho con palabras en medio, o al revés
  [re(String.raw`(${CVV}[^\d\n]{0,40}?)(?<!\d|\d[\s.\-])\d{3,4}(?!\d|[\s.\-)]{1,2}\d{3}[\s.\-]\d{4})`, "giu"), (_m, a: string) => a + TAPADO], // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
  [re(String.raw`(?<!\d)\d{3,4}([^\p{L}\d]{1,3}(?:es|is)\s+(?:(?:el|mi|the|my)\s+)?${CVV})`, "giu"), (_m, b: string) => TAPADO + b], // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
  // Contraseñas con palabras en medio («mi contraseña nueva es …») o al revés («… es mi contraseña»)
  [re(String.raw`(?<![\p{L}\d])((?:${CLAVE})(?:[^\S\n]{1,3}(?!(?:es|is|era|was)\b)[^\s.,;:=!?|]{1,20}){1,7}\s{0,3}(?:(?:es|is|era|was)(?![\p{L}])\s{0,3}:?|:|=)\s{0,3})(\S{3,80})`, "giu"), (_m, a: string) => a + TAPADO],
  [re(String.raw`(?<!\S)(?=\S{0,40}[\d!@#$%*_])[^\s\[\]]{4,40}(\s{1,3}(?:es|is)\s{1,3}(?:mi|la|my|the)\s{1,3}(?:${CLAVE})(?![\p{L}]))`, "giu"), (_m, b: string) => TAPADO + b],
];

/* Nueve cifras sueltas: un seguro social, un ITIN, un número A o una ruta de banco sin su nombre. No son un teléfono (10) ni un pedido. */
const NUEVE = re(String.raw`(?<![\p{L}\d$#\/+\-_]|\d[.,:])(?:\d{9}(?![\p{L}\d]|[.,:\-]\d)|(?<!\d[ \t.\-]{1,3})(?:\d{3}${S}{1,3}\d{3}${S}{1,3}\d{3}|\d{3}${S}{1,2}\d{6}|\d(?:\s\d){8})(?![\p{L}\d]|[.,:]\d|[ \t.\-]{1,3}\d))`, "gu");
/* «ref 123456789», «folio…»: un número de pago o de trámite (solo aquí: junto a «código» esas palabras no salvan nada). */
const REFERENCIA = /(?:^|[^\p{L}])(?:ref|referencia|reference|folio|confirmaci[oó]n|confirmation)(?:[^\p{L}\d]{1,3}\p{L}{1,7}){0,2}[^\p{L}\d]{0,4}$/iu;
const nueve = (t: string) => t.replace(NUEVE, (m, i: number) => {
  const a = antes(t, i, 40);
  if (DICHO.test(a) || REFERENCIA.test(a) || /\+\d{1,3}[\s.\-]{1,3}$/.test(a) || MONEDA.test(t.slice(i + m.length, i + m.length + 12))) return m;
  // «120 150 180»: tres precios, no un número partido.
  if (/^\d{3}\s\d{3}\s\d{3}$/.test(m) && m.split(/\s/).every((x) => Number(x) % 5 === 0)) return m;
  return TAPADO;
});

/* Cuentas de banco con palabras en medio («mi cuenta de banco es la …»). Un teléfono no es una cuenta. */
const BANCO = re(String.raw`((?<![\p{L}])(?:cuenta|account|routing|n[uú]mero\s+de\s+ruta|aba|checking|savings)(?![\p{L}])([^\d\n]{0,40}?))(?<!\d)(\d(?:[ \-]?\d){7,16})(?![ \-]?\d)`, "giu");
const banco = (t: string) => t.replace(BANCO, (m, a: string, medio: string, d: string, i: number) => {
  const n = cifras(d), fono = re(`(?:^|[^\\p{L}])(?:${PAL_FONO}|${PAL_NUMERO}|ll[aá]m\\p{L}*|m[aá]rc[ae]\\p{L}*|call|text)(?![\\p{L}])`, "iu");
  if (fono.test(medio) || re(`(?:^|[^\\p{L}])(?:${PAL_FONO})(?![\\p{L}])`, "iu").test(antes(t, i, 24)) || /[$#+(]\s?$/.test(medio)) return m;
  if ((n.length === 10 && /^\d{3}[ -]\d{3}[ -]\d{4}$/.test(d)) || /^1[ -]?\d{3}[ -]?\d{3}[ -]?\d{4}$/.test(d)) return m;
  return a + TAPADO;
});

/* Códigos de verificación lejos de la palabra, antes de ella o partidos («482 913», «482913 es mi código»). Seis u ocho cifras se tapan hasta a 120 letras
   de la palabra; cuatro, cinco o siete, solo si la frase las une. Código postal, de área, de descuento, de recoger… no son de verificación. */
const CODIGO = /(?<![\p{L}\d])(?:c[oó]digos?|c[oó]d|codes?|pin|nip|otp|token|clave|verificaci[oó]n|verification|2fa|passcode)(?![\p{L}\d])/giu;
const NO_ANTES = /(?:zip|postal|area|country|promo|promotion|discount|coupon|gift|referral|dress|product|item|order|pickup|delivery|error|qr|bar|building|part|colou?r|paint|gate|door|garage)\s{1,3}$/i;
const NO_DESPUES = /^[^\S\n]{1,3}(?:(?:de|del|para)\s{1,3})?(?:(?:el|la|mi|su|tu)\s{1,3})?(?:postal|[aá]rea|descuento|promo\p{L}*|cup[oó]n|producto|barras?|qr|vestimenta|recogida|recoger|entrega|pedido|reserva|boleto|pa[ií]s|error|regalo|referido|invitaci[oó]n|colou?r|pintura|art[ií]culo|pieza|parte|puerta|port[oó]n|edificio|garaje|reja)(?![\p{L}])/iu;
const CANDIDATO = /(?<![\p{L}\d$#/+]|\d[.,:\-]|\$\s)(?:G-)?(?:\d{3}[\s.-]\d{3}|\d{4}[\s-]\d{4}|\d{2}[\s-]\d{2}[\s-]\d{2}|\d(?:[\s-]\d){3,7}|\d{4,8})(?![\p{L}\d%]|[.,:/]\d)/gu;
const UNE = /(?:^|[^\p{L}])(?:es|is|era|was|fue|lleg[oó]|sent|sends?|mand\p{L}*|recib\p{L}*|got|get|dice|says|dieron|gave|puse|pongo|entered|n[uú]mero|number)(?![\p{L}])|[:=]\s*$/iu;
const JUNTO = /(?:^|[^\p{L}])(?:es|is|era|was|fue)(?:\s+(?:el|la|the))?\W{0,3}$|[:=]\s*$/iu;
function codigos(t: string): string {
  if (!/\d/.test(t)) return t;
  t = t.replace(/(?<![\p{L}\d])G-\d{6}(?!\d)/gu, TAPADO);
  const ks = [...t.matchAll(CODIGO)].filter((k) => !NO_ANTES.test(antes(t, k.index!, 16)) && !NO_DESPUES.test(t.slice(k.index! + k[0].length, k.index! + k[0].length + 40)))
    .slice(0, 40).map((k) => [k.index!, k.index! + k[0].length] as const);
  if (!ks.length) return t;
  const fonos = [...t.matchAll(FONO)].map((x) => [x.index!, x.index! + x[0].length] as const);
  return t.replace(CANDIDATO, (m, i: number) => {
    const f = i + m.length, n = cifras(m).length;
    const va = antes(t, i, 40), fono = fonos.some(([a, b]) => i < b && f > a);
    // «… es mi código»: lo dice la frase, vaya lo que vaya delante.
    const q = fono ? null : /^\s(?:es|is)\s(?:el|mi|the|my|your)\s([^\d\n]{0,30}?)(?:c[oó]digo|code|pin|otp)(?!\p{L})/iu.exec(t.slice(f, f + 60));
    if (q && !NO_ANTES.test(q[1]!) && !NO_DESPUES.test(t.slice(f + q[0].length, f + q[0].length + 40))) return TAPADO;
    if (fono || (n === 6 || DICE_CODIGO.test(va) ? DICHO_NUM : DICHO).test(va) || MONEDA.test(t.slice(f, f + 12))) return m;
    for (const [a, b] of ks) {
      const lejos = i >= b ? i - b : a - f;
      if (lejos < 0 || lejos > 120) continue;
      if (n === 6 || n === 8) return TAPADO;
      const medio = i >= b ? t.slice(b, i) : t.slice(f, a);
      if (lejos > 60 || /\d/.test(medio)) continue;
      if (i >= b) { if (ANIO.test(m) ? JUNTO.test(medio) : UNE.test(medio) || lejos <= 3) return TAPADO; }
      else if (/^\W{1,3}(?:es|is|era|was|fue|ese\s+es|that'?s)(?![\p{L}])/iu.test(medio)) return TAPADO;
    }
    return m;
  });
}

/* 23 dic (S-76) · Cifras dichas con palabras (ES/EN), solas o mezcladas con números: «uno dos tres cuarenta y cinco 6789». Un tramo solo se tapa si la frase
   dice qué es (social, código, tarjeta…) y las cifras cuadran; un teléfono, un pedido o «una mesa para cuatro» se quedan. */
const PALABRAS: Record<string, number> = { cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000,
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
const llano = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const UNA = String.raw`(?:diecis[eé]is|veintid[oó]s|veintitr[eé]s|veintis[eé]is|${Object.keys(PALABRAS).sort((a, b) => b.length - a.length).join("|")})`;
const TRAMO = re(String.raw`(?<![\p{L}\d])(?:${UNA}(?![\p{L}])|\d{1,4}(?!\d))(?:(?:[ ,.\-]{1,3}|\n)(?:(?:y|and)\s)?(?:${UNA}(?![\p{L}])|\d{1,4})(?![\p{L}\d])){2,24}`, "giu");
/* «cuarenta y cinco» = 45; «ciento veintitrés» = 123; «seis mil setecientos…» = 67…; «cuatro ocho dos» = 482. */
function enCifras(m: string): string {
  let out = "", v = -1, hueco = 0;
  const suelta = () => { if (v >= 0) out += String(v); v = -1; hueco = 0; };
  for (const [x] of m.matchAll(/\d+|\p{L}+/gu)) {
    if (/\d/.test(x)) { suelta(); out += x; continue; }
    const p = llano(x);
    if (p === "y" || p === "and") continue;
    const n = PALABRAS[p]!;
    if (n >= 100 && v > 0 && v < n && (n === 1000 || p === "hundred")) { v *= n; hueco = n; continue; }
    if (v > 0 && n > 0 && n < hueco) { v += n; } else { suelta(); v = n; }
    hueco = n >= 1000 ? 1000 : n >= 100 ? 100 : n >= 20 && n % 10 === 0 ? 10 : 0;
  }
  suelta();
  return out;
}
function enPalabras(t: string): string {
  const dato = (m: string, i: number) => {
    if (!/\p{L}{2}/u.test(m)) return false;
    const n = enCifras(m), a = antes(t, i, 60), d = t.slice(i + m.length, i + m.length + 40);
    if ((DICE_CODIGO.test(a) ? DICHO_NUM : DICHO).test(a)) return false;
    const hay = (p: string) => re(p, "iu").test(a) || re(String.raw`^[^\p{L}\d]{0,3}(?:es|son|is|are)\s[^\d\n]{0,20}?(?:${p})`, "iu").test(d);
    return (n.length === 9 && hay(`${SOCIAL}|(?<![\\p{L}])social(?![\\p{L}])|${ALIEN}|routing|ruta|aba`)) || (n.length >= 5 && n.length <= 9 && hay(`${SOCIAL}|(?<![\\p{L}])social(?![\\p{L}])`)) || (n.length === 4 && hay(SOCIAL) && /[uú]ltim|last|termina|acaba|ends/iu.test(a + d))
      || (n.length >= 3 && n.length <= 4 && re(CVV, "iu").test(a)) || (n.length >= 13 && n.length <= 19 && (luhn(n) || hay("tarjeta|card|visa|mastercard|cuenta|account"))) // GUARDIAN-OK: tapar() quita ese dato antes de guardar; nunca lo lee ni lo guarda
      || (n.length >= 4 && n.length <= 8 && hay(String.raw`(?<![\p{L}])(?:c[oó]digo|c[oó]d|code|pin|nip|otp|token|passcode|clave|verificaci[oó]n|verification)(?![\p{L}])`) && !NO_ANTES.test(a) && !NO_DESPUES.test(a.replace(/^.*(?:c[oó]digo|code|pin|nip|otp|passcode|clave)/isu, "")));
  };
  // Si detrás o delante sigue otro número («… uno tres, 18201»), se prueba el tramo más corto.
  return t.replace(TRAMO, (m, i: number) => {
    if (!/\p{L}{2}/u.test(m)) return m;
    if (dato(m, i)) return TAPADO;
    const p = [...m.matchAll(/\d+|\p{L}+/gu)].map((x) => [x.index!, x.index! + x[0].length] as const);
    for (let b = p.length - 2; b >= 2; b--) { const c = m.slice(0, p[b]![1]); if (dato(c, i)) return TAPADO + m.slice(p[b]![1]); }
    for (let a = 1; a < p.length - 2; a++) { const c = m.slice(p[a]![0]); if (dato(c, i + p[a]![0])) return m.slice(0, p[a]![0]) + TAPADO; }
    return m;
  });
}

/* Lo demás de S-76: otras separaciones, códigos sin la palabra «código», contraseñas con apodo o de varias palabras, cuentas abreviadas y documentos. */
const APODO = String.raw`contrase[ñn]as?|passwords?|passcode|passwd|pwd|pswd|passphrase|clave|(?<!(?:boarding|press|day|bus|season|ski)\s)pass|pw|contra`;
const CON_CIFRA = String.raw`(?=[^\s]*\d)`;
const OTRAS: [RegExp, (m: string, ...g: string[]) => string][] = [
  // Seguro social: nueve cifras con lo que sea en medio, junto a «social»; «(123) 45-6789»; una letra que parece cifra; las últimas cuatro
  [re(String.raw`((?:${SOCIAL}|social|\bein)${ENLACE})(\d(?:[^\p{L}\d]{0,3}\d){8})(?!\d)`, "giu"), (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:mi|su|tu|el|my)\s+seguro[^\p{L}\d]{0,3}(?:(?:es|son|el|n[uú]mero)[^\p{L}\d]{1,3}){0,3})\d(?:[^\p{L}\d]{0,3}\d){8}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:pin|nip|clave|contrase[ñn]a)\s+(?:de\s+(?:la|mi|su)|del)\s+(?:tarjeta|cuenta|banco|cajero)[^\p{L}\d]{1,3}(?:es[^\p{L}\d]{1,3})?)\d{4,8}(?![\p{L}\d])/giu, (_m, a: string) => a + TAPADO],
  [re(String.raw`\(\d{3}\)${S}{0,2}\d{2}${S}{1,2}\d{4}(?!\d)`, "g"), () => TAPADO],
  [/(?<![\p{L}\d])(?=(?:[^\s]*\d){7})[\dlIO]{3}[- .][\dlIO]{2}[- .][\dlIO]{4}(?![\p{L}\d])/gu, () => TAPADO],
  [/((?:[uú]ltim[oa]s|last)[^\d\n]{0,12}(?:4|cuatro|four)?[^\d\n]{0,20}(?:seguro|social|ssn|itin)[^\d\n]{0,12})\d{4}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  [/((?:[uú]ltim[oa]s|last|termina|acaba|ends)[^\d\n]{0,12}(?:4(?!\d))?[^\d\n]{0,12})\d{4}(?=[^\p{L}\d]{1,3}(?:(?:de|del|of|mi|my|es|is|el|the)\s){0,3}(?:seguro\s+)?(?:social|ssn|itin)(?!\p{L}))/giu, (_m, a: string) => a + TAPADO],
  [/((?:social|ssn|itin)[^\p{L}\d\n[]{1,3})(?!(?:19|20)\d{2}(?!\d))\d{4}(?!\d|[ .,-]{1,2}\d)/giu, (_m, a: string) => a + TAPADO],
  [/((?:social|ssn|itin)(?!\p{L})[^\d\n]{0,12}(?:[uú]ltim[oa]s|last)\s{1,2}4[^\d\n]{1,8})\d{4}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  // Códigos que llegaron por mensaje sin decir «código», y los de letras y números revueltos
  [/((?<!\p{L})(?:me\s+(?:lleg[oó]|mandaron|enviaron|mand[oó])|recib[ií]|(?:texted|sent)\s+me|got\s+a\s+(?:text|message))(?!\p{L})(?:[^\p{L}\d\n]{1,3}(?:el|un|una|este|n[uú]mero|mensaje|texto|sms|que|dice|dec[ií]a|con|es|is|the|a|that|says|said|number|it|and)){1,6}[^\p{L}\d\n$]{1,3})(?:\d{6}|\d{3}[ -]\d{3})(?![\p{L}\d%]|[ .,\-]\d|\s+(?:pesos|d[oó]lares|dollars|personas|people|clientes))/giu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:use|usa|enter|ingresa|escribe|type)\s+)\d{4,8}(?=\s+(?:to|para)\s+(?:log|sign|entrar|verif|acceder|iniciar|continue))/giu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:c[oó]d\.?|c[oó]digo|code|pin|nip|otp)\s{0,2}(?:(?:es|is)\s{0,2}:?|[:=#])?\s{0,3})(?:(?=[A-Z\d]{5,8}(?![\p{L}\d]))(?:[A-Z]+\d+[A-Z]+|\d+[A-Z]+\d+)[A-Z\d]*)(?![\p{L}\d])/gu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:c[oó]digo|code|c[oó]d\.?|nip)\s{0,2}(?:(?:es|is)\s{0,2}:?|[:=#])?\s{0,3})(?:\d{3}\.\d{3}|\d{4}-\d{2})(?![\p{L}\d]|[.,]\d)/giu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:nip|clave|c[oó]d)\.?\s{0,2}(?:(?:es|is)\s{0,2}:?|[:=#])?\s{0,3})\d{4,8}(?![\p{L}\d])/giu, (_m, a: string) => a + TAPADO],
  [/(?<![\d.,$])\d{3}\.\d{3}(\s{1,3}(?:es|is)\s+(?:el|mi|the|my)\s+(?:c[oó]digo|code)(?!\p{L}))/giu, (_m, b: string) => TAPADO + b],
  // Contraseñas: entre comillas, enteras; «…: tres palabras»; la de varias palabras con números; con apodo o flecha; dos seguidas; «X como contraseña»
  [re(String.raw`((?<!\p{L})(?:${APODO})(?!\p{L})[^\n"“'«]{0,30}?(?:es|is|era|was|:|=)\s{0,3})(["“'«])[^"”'»\n]{3,60}["”'»]`, "giu"), (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:passphrase|frase\s+(?:secreta|de\s+paso))\s{0,2}(?:es|is|:|=)\s{0,3})[^\n.,;]{3,80}/giu, (_m, a: string) => a + TAPADO],
  [re(String.raw`((?<!\p{L})(?:contrase[ñn]a|password|clave)\s{1,3}(?:es|is|era|was)\s{1,3})(?:mi|my|el|la|the|un|una|a)(?:\s\p{L}{2,20}){1,4}\s?\d{1,8}(?![\p{L}\d])`, "giu"), (_m, a: string) => a + TAPADO],
  [re(String.raw`((?<!\p{L})contrase[ñn]as?\s{0,2}(?:son|es|:)\s{0,3})${CON_CIFRA}[^\s,]{3,40}(\s{1,2}(?:y|o)\s{1,2}|\s{0,2},\s{0,2})${CON_CIFRA}[^\s,]{3,40}`, "giu"), (_m, a: string, y: string) => a + TAPADO + y + TAPADO],
  [re(String.raw`((?<!\p{L})(?:${APODO})(?!\p{L})(?:['’]s)?\s{0,3}(?:(?:es|is|era|was)(?:\s{0,2}[:=]|\s)|:|=|→|->|-)?\s{0,3})(?!\[)${CON_CIFRA}(?=[^\s]*\p{L})[^\s,;]{4,80}`, "giu"), (_m, a: string) => a + TAPADO],
  [re(String.raw`(?<!\S)(?=[^\s]*\d)(?=[^\s]*\p{L})[^\s\[\]]{5,40}(\s{1,3}(?:(?:como|as)\s{1,3}(?:(?:mi|la|my|the)\s{1,3})?)?(?:contrase[ñn]a|password)(?!\p{L}))`, "giu"), (_m, b: string) => TAPADO + b],
  // Código de la tarjeta
  [/((?<!\p{L})(?:ccv|cid)\s{0,2}(?:es|is|:|#)?\s{0,3}|c[oó]digo\s+de\s+(?:la|mi)\s+tarjeta[^\d\n]{0,12}|exp\.?\s{0,2}\d{1,2}\/\d{2,4}[\s,]{1,3}\p{L}{2,9}\.?\s{1,3})\d{3,4}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  [/(?<!\d|\d[\s.\-])\d{3,4}(\s{1,3}(?:de\s+(?:atr[aá]s|detr[aá]s)|(?:on|from)\s+the\s+back)(?!\p{L}))/giu, (_m, b: string) => TAPADO + b],
  // Banco: cuentas abreviadas, IBAN y CLABE
  [/((?<!\p{L})(?:cta|acct|a\/c)\.?(?:\s{0,2}(?:no\.?|n[uú]m\.?|#|:|es|is))?\s{0,3})\d(?:[ -]?\d){5,16}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  [/(?<![\p{L}\d])[A-Z]{2}\d{2}(?:\s?[A-Z\d]{4}){3,7}(?:\s?[A-Z\d]{1,3})?(?![\p{L}\d])/gu, (m) => (m.replace(/\D/g, "").length >= 12 ? TAPADO : m)],
  [/((?<!\p{L})clabe(?!\p{L})[^\d\n]{0,20})\d(?:[ -]?\d){17}(?!\d)/giu, (_m, a: string) => a + TAPADO],
  [/((?<!\p{L})(?:routing|ruta|aba|rtn)(?!\p{L})[^\d\n[]{0,30})\d{3}[ -]?\d{3}[ -]?\d{3}(?![\d]|[ -]\d)/giu, (_m, a: string) => a + TAPADO],
  // Documentos de identidad de una persona (la licencia de un negocio no)
  [re(String.raw`((?:licencia\s+de\s+(?:conducir|manejar)|driver['’]?s?\s+licen[sc]e|pasaporte|passport|matr[ií]cula\s+consular)(?!\p{L})${ENLACE})[A-Z]{0,2}\d(?:[ -]?\d){5,11}(?!\d)`, "giu"), (_m, a: string) => a + TAPADO],
];

/* Devuelve el texto tapado y si hubo algo que tapar. `suelto`: un mensaje que es SOLO seis cifras es el código que le pidieron (por defecto sí; los datos
   de la cuenta, donde un número de pedido va solo en su campo, dicen que no). */
export function tapar(texto: string, o: { suelto?: boolean } = {}): { texto: string; tapado: boolean } {
  // Cifras de otro ancho o con un carácter invisible en medio se leen como cifras normales.
  const base = String(texto ?? "").replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/(?<=\d)[\u200B-\u200D\u2060\uFEFF\u00AD]+(?=\d)/g, "");
  let t = tarjetas(enPalabras(base));
  t = t.replace(/(?<![\d,])[3-6]\d{3},\s?\d{4},\s?\d{4},\s?\d{4}(?!\d|,\s?\d{4}(?!\d))/g, (m) => (luhn(cifras(m)) && !LISTA(m.split(/,\s?/)) ? TAPADO : m));
  for (const [r, f] of OTRAS) t = t.replace(r, f);
  // Tarjetas: primero (13–19 dígitos con espacios o guiones y Luhn).
  t = t.replace(/(?:\d[ -]?){12,18}\d/g, (m, i: number) => (DOS_FONOS.test(t.slice(i, i + 60)) || (/(?:^|[^\d+])\+$/.test(antes(t, i, 2)) && cifras(m).length <= 15) || ANIOS(m.trim().split(/[ -]+/)) ? m : luhn(m.replace(/\D/g, "")) ? TAPADO : m));
  for (const [r, f] of FORMAS) t = t.replace(r, f);
  for (const [re, f] of REGLAS) t = t.replace(re, f as (m: string, ...g: string[]) => string);
  t = nueve(codigos(banco(t)));
  if (o.suelto !== false) t = t.replace(/^([^\p{L}\d$€#]*)\d{3}[\s-]?\d{3}([^\p{L}\d$€#%]*)$/u, (_m, a: string, b: string) => `${a}${TAPADO}${b}`);
  return { texto: t, tapado: t !== base };
}

/* Lo mismo para cualquier dato (objeto, lista o texto): la última puerta antes del proveedor (modelo.ts, bloques()). Las llaves no se tocan. */
export function taparDato<T>(x: T): T {
  if (typeof x === "string") return tapar(x, { suelto: false }).texto as T;
  if (Array.isArray(x)) return x.map((v) => taparDato(v)) as T;
  if (x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, taparDato(v)])) as T;
  return x;
}

export const AVISO_TAPADO = { es: "No compartas eso aquí. Nunca te lo pedimos.", en: "Don't share that here. We never ask for it." };
