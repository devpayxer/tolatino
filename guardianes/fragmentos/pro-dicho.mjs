/* proDicho (24 dic, Profesionales · PR-2a C) · Nada de fábrica se publica: días, garantía, presupuesto, compañías, «compara», plan de pagos y urgentes salen solo si la oficina lo dijo
   (pro_settings.said). Lo que tiene valor de partida es para el panel, no para el cliente.
   1. Todo lo que enseña esos datos pasa por dichoPro: la ficha, el resumen del panel y del Super Admin, y los filtros de Buscar.
   2. Guardar un campo lo da por dicho, aunque sea el valor de fábrica; «Sin decir» lo retira.
   3. La página no promete lo que la app todavía no hace («te mandan la prueba», «lo revisan y te dicen el precio»).
   4. El alta no contesta por nadie: «Primera consulta gratis» y «Por video o teléfono» empiezan en no.
   Al revés: pruebas/alreves/alrevesProDicho.cjs. Lo que pasa de verdad: pruebas/e2e/pro-dicho.cjs. */
export const NOMBRE = "proDicho";
export function proDicho({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const C = "apps/web/lib/salud-pro-comun.ts", S = "apps/web/lib/salud-pro.ts", F = "apps/web/app/(app)/n/[id]/Pro.tsx", A = "apps/web/app/panel/acciones-salud-pro.ts", P = "apps/web/app/panel/SaludPro.tsx", D = "apps/web/lib/onb/datos.ts";
  const mal = (f, m) => falla(NOMBRE, f, 0, m), c = lee(C), i = c.indexOf("function dichoPro"), q = c.slice(i, c.indexOf("}; }", i));
  for (const k of ["days", "warr", "cos", "est", "cmp", "plan", "urgente"]) if (i < 0 || !q.includes(`D.has("${k}")`)) mal(C, `dichoPro enseña «${k}» solo si la oficina lo dijo`);
  const SUELTO = /\b(?:h|S|pp\.h)\.(?:days|warr|est|cos|cmp|plan|urgente)\b/;
  if (SUELTO.test(lee(F))) mal(F, "la ficha enseña lo que la oficina dijo (dichoPro), nunca el valor de fábrica");
  const r = c.slice(c.indexOf("const ok = lic?.ok"));
  if (SUELTO.test(r.slice(0, 1200))) mal(C, "el resumen del panel y del Super Admin sale de dichoPro");
  if (!lee(S).includes('if (x.plan) F.add("plan"); if (x.urgente) F.add("urgente");') || !lee(S).includes("const x = dichoPro(h);") || /fv\.has\("(?:plan|urgente)"\)/.test(lee(S))) mal(S, "los filtros «plan» y «urgente» salen de lo que la oficina dijo");
  if (!lee(A).includes("unnest(said || $${vals.length - 1}::text[]) k where k <> all($${vals.length}::text[])") || (lee(A).match(/dice\.push\(/g) ?? []).length !== 4) mal(A, "guardar un campo lo da por dicho y «Sin decir» lo retira");
  for (const k of ["cos", "days", "warr"]) if (!lee(P).includes(`n === NADA ? (d < 0 ? NADA : S.${k})`)) mal(P, `con «Sin decir», el − de «${k}» no publica nada`);
  if (/tgOn: S\.(?:est|cmp|plan|urgente)/.test(lee(P))) mal(P, "el panel enseña encendido solo lo que la oficina dijo");
  if (/Te mandan la prueba|Lo revisan y te dicen el precio/.test(lee(F))) mal(F, "la página no promete lo que la app todavía no hace");
  for (const k of ["free1", "video"]) { const m = lee(D).match(new RegExp(`\\{ k: '${k}', type: 'yn'[^}]*\\}`, "g")) ?? []; if (!m.length || m.some((x) => !x.includes("def: false"))) mal(D, `el alta no contesta «${k}» por nadie`); }
}
