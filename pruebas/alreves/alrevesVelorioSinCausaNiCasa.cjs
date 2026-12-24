// Prueba al revés de velorioSinCausaNiCasa (Ig-7, 23 dic; guardianes/fragmentos/velorio-sin-causa-ni-casa.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'velorioSinCausaNiCasa';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "'donde', ", "", "la lista de velorio_direccion_ok y la del código no son la misma: donde"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "[ .-]?[0-9]{4}' and not public.velorio_vetada(t)", "[ .-]?[0-9]{4}'", "pasan por la misma lista"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "between 6 and 80 and", "between 6 and 400 and", "el mismo tope corto"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "translate(coalesce(t, ''), '’‘ʼ´`', '''''''''''')", "coalesce(t, '')", "el apóstrofo del teléfono"],
  ["apps/web/lib/velorio-comun.ts", "(com|org|net|me|co|", "(com|net|me|co|", "«Rosa ayuda.org» no va en un aviso"],
  ["apps/web/lib/velorio-comun.ts", "replace(/[’‘ʼ´`]/g, \"'\").", "", "«O’Neill» es un nombre y se rechaza"],
  ["apps/web/lib/velorio-comun.ts", "\"my\"];", "\"my\", \"suite\"];", "es un lugar público y se rechaza"],
  ["apps/web/lib/velorio-comun.ts", " || palabrasDe(t).some((w) => PALABRAS_NO.includes(w));", ";", "no va en un aviso y se acepta"],
  ["apps/web/lib/velorio-comun.ts", "normalize(\"NFD\")", "normalize(\"NFC\")", "«Rosa CÁNCER» no va en un aviso"],
  ["apps/web/lib/velorio-comun.ts", " && !palabrasDe(x).some((w) => LUGAR_NO.includes(w));", ";", "no es la dirección de un lugar público"],
  ["apps/web/lib/velorio-comun.ts", "if (s.lugar === \"casa\") return `", "if (s.lugar === \"casa\") return `${s.direccion ?? \"\"} ", "en una casa sale solo la zona"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "'zelle', ", "", "la lista de velorio_vetada y la del código no son la misma: zelle"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "else public_kind is null and address is null and zone_id is not null end)", "else public_kind is null and zone_id is not null end)", "guarda solo la zona de la lista"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "when 'publico' then s.address when 'negocio' then", "when 'publico' then s.address when 'casa' then s.address when 'negocio' then", "no da dirección ni punto de una casa"],
  ["apps/web/app/(app)/aviso/[id]/Aviso.tsx", "{s.lugar !== \"casa\" && s.direccion &&", "{s.direccion &&", "no lleva «Cómo llegar»"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  zone_id     text,\n", "  zone_id     text,\n  note        text,\n", "sin texto libre): note"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "new.last_name := null; new.photo_id := null; new.photo_ok_id := null; new.share_photo := false;", "new.photo_ok_id := null; new.share_photo := false;", "de un menor, sin apellido"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "n.created_at) + 60)", "n.created_at) + 365)", "60 días desde que se creó"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  at          time not null,", "  at          timestamptz not null,", "fecha y hora locales"],
  ["apps/web/app/panel/Velorios.tsx", "max: DIR_MAX, ph:", "max: DIR_MAX, area: true, ph:", "ningún campo de texto libre"],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
