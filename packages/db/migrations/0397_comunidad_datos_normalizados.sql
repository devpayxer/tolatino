-- 0397 · Comunidad: teléfonos y datos personales escondidos con trucos de Unicode (encargo OP1, hallazgo C de las pruebas exploratorias). Idempotente;
-- nada se borra.
-- · com_sin_datos() buscaba sobre el texto CRUDO: «５７０５５５０１２３» (dígitos de ancho completo), «570​555​0123» (con U+200B, U+2060 o U+00AD entre
--   los números), «٥٧٠…» (otros sistemas de dígitos), «570·555·0123» o «570/555/0123» (otros separadores) y «ana＠correo．com» pasaban.
-- · com_normal(t): el texto como se LEE, para buscar (nunca para guardar): NFKC (ancho completo, superíndices, círculos y matemáticos → ASCII), sin
--   invisibles (U+00AD, U+034F, U+061C, U+115F, U+1160, U+17B4–U+17B5, U+180B–U+180F, U+200B–U+200F, U+202A–U+202E, U+2060–U+206F, U+3164, U+FE00–U+FE0F,
--   U+FEFF, U+FFA0, U+E0000–U+E0FFF) ni marcas que se combinan (U+0300–U+036F, U+20D0–U+20FF: el 5️⃣ del teclado), los dígitos de otros 35 sistemas a 0–9
--   y los separadores raros (rayas, puntos medios, barra, guion bajo, barra vertical, tilde, asterisco) a «-». La misma regla que lib/texto-datos.ts.
-- · com_sin_datos_normal(t) = com_sin_datos(com_normal(t)), y un disparador por tabla (antes de insertar o de cambiar el texto) la impone en
--   com_posts.body (y sus «para…» y opciones de encuesta), com_comments.body, community_profiles.bio, dm_messages.body y com_host_questions.body, con el error de la restricción de siempre
--   (check_violation, constraint «<tabla>_datos»: la app ya lo traduce a «No publiques teléfonos ni datos de nadie»).
--   Por qué un disparador y no reemplazar com_sin_datos dentro de los checks: un check se vuelve a mirar en CADA update de la fila (los contadores de votos
--   y comentarios, el rango del perfil, ocultar una publicación). Una fila vieja que ya trajera un truco dejaría de poder votarse, ocultarse o sumar puntos.
--   El disparador mira solo cuando el TEXTO entra o cambia; los checks de 0097 siguen como estaban (la regla cruda, que la normal contiene).
-- compatible: la app anterior escribe por las mismas rutas y ya filtra con su regla; ahora la base además rechaza textos con trucos que la anterior dejaba
-- pasar, con el mismo error de restricción que ya maneja (la persona ve «No publiques teléfonos ni datos de nadie»). Nada de lo guardado cambia.
-- Volver atrás: drop trigger de los siete disparadores (la app anterior funciona igual).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- El texto como se lee (solo para buscar). translate: 35 sistemas de dígitos (cero a nueve de cada uno) → 0–9 y separadores raros → «-»; la barra,
-- solo entre dígitos (570/555/0123), para que «wa.me/» siga siendo «wa.me/».
create or replace function com_normal(t text) returns text language sql immutable parallel safe as $$
  select regexp_replace(translate(
           regexp_replace(normalize(t, NFKC),
             '[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\U000E0000-\U000E0FFF\u0300-\u036F\u20D0-\u20FF]', '', 'g'),
           '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹߀߁߂߃߄߅߆߇߈߉०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯෦෧෨෩෪෫෬෭෮෯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉႐႑႒႓႔႕႖႗႘႙០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙꘠꘡꘢꘣꘤꘥꘦꘧꘨꘩꣐꣑꣒꣓꣔꣕꣖꣗꣘꣙꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹‐‑‒–—―−·•∙⋅・_|~*',
           '01234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789----------------'), '(\d)\s*/\s*(?=\d)', '\1-', 'g')
$$;
create or replace function com_sin_datos_normal(t text) returns boolean language sql immutable parallel safe as $$
  select t is null or com_sin_datos(com_normal(t))
$$;

-- El disparador: solo cuando el texto entra o cambia (un update de otra columna no lo mira). tg_argv: columna, nombre de la restricción.
create or replace function com_texto_sin_datos() returns trigger language plpgsql as $$
declare j jsonb := to_jsonb(new) -> tg_argv[0]; v text;
begin
  if tg_op = 'UPDATE' and j is not distinct from (to_jsonb(old) -> tg_argv[0]) then return new; end if;
  -- Una lista («para…», opciones) se mira unida con espacios, como el check de 0097 (array_to_string): un número partido en dos opciones también cuenta.
  v := case when jsonb_typeof(j) = 'array' then (select string_agg(x, ' ') from jsonb_array_elements_text(j) x) else j #>> '{}' end;
  if not com_sin_datos_normal(v) then
    raise exception using errcode = 'check_violation', constraint = tg_argv[1], table = tg_table_name, column = tg_argv[0],
      message = format('new row for relation "%s" violates check constraint "%s"', tg_table_name, tg_argv[1]),
      detail = 'com_sin_datos_normal: teléfono, correo o número privado (con el texto normalizado: NFKC, sin invisibles)';
  end if;
  return new;
end $$;
drop trigger if exists com_posts_datos_normal on com_posts;
create trigger com_posts_datos_normal before insert or update of body on com_posts for each row execute function com_texto_sin_datos('body', 'com_posts_datos');
-- Lo que busca la gente en una publicación («para…») y las opciones de una encuesta: el mismo check de 0097 las mira; aquí, normalizadas.
drop trigger if exists com_posts_para_datos_normal on com_posts;
create trigger com_posts_para_datos_normal before insert or update of looking_for on com_posts for each row execute function com_texto_sin_datos('looking_for', 'com_posts_datos');
drop trigger if exists com_posts_opciones_datos_normal on com_posts;
create trigger com_posts_opciones_datos_normal before insert or update of poll_options on com_posts for each row execute function com_texto_sin_datos('poll_options', 'com_posts_datos');
drop trigger if exists com_comments_datos_normal on com_comments;
create trigger com_comments_datos_normal before insert or update of body on com_comments for each row execute function com_texto_sin_datos('body', 'com_comments_datos');
drop trigger if exists community_profiles_datos_normal on community_profiles;
create trigger community_profiles_datos_normal before insert or update of bio on community_profiles for each row execute function com_texto_sin_datos('bio', 'community_profiles_bio_datos');
drop trigger if exists dm_messages_datos_normal on dm_messages;
create trigger dm_messages_datos_normal before insert or update of body on dm_messages for each row execute function com_texto_sin_datos('body', 'dm_messages_body_datos');
drop trigger if exists com_host_questions_datos_normal on com_host_questions;
create trigger com_host_questions_datos_normal before insert or update of body on com_host_questions for each row execute function com_texto_sin_datos('body', 'com_host_questions_body_check');

-- Comprobación (si no, nada de esto se aplica): los trucos no pasan y lo normal sí.
do $$ begin
  if com_sin_datos_normal('Llámame al ５７０５５５０１２３') or com_sin_datos_normal(E'570\u200B555\u200B0123') or com_sin_datos_normal(E'570\u00AD555\u00AD0123')
     or com_sin_datos_normal(E'5\u20607\u206005550123') or com_sin_datos_normal('٥٧٠٥٥٥٠١٢٣') or com_sin_datos_normal('570·555·0123') or com_sin_datos_normal('ana＠correo．com')
     or com_sin_datos_normal('570/555/0123') or com_sin_datos_normal(E'wa\u200B.me/') then
    raise exception '0397: com_sin_datos_normal deja pasar un truco';
  end if;
  if not com_sin_datos_normal('Fui el 12 de marzo a las 3, éramos 5 en la mesa') or not com_sin_datos_normal(E'La familia \U0001F468\u200D\U0001F469\u200D\U0001F467 fue al parque') then
    raise exception '0397: com_sin_datos_normal rechaza un texto normal';
  end if;
end $$;
select tolatino_privilegios();
commit;
