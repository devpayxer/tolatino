-- 0397 · Comunidad: teléfonos y datos personales escondidos con trucos de Unicode (encargo OP1, hallazgo C de las pruebas exploratorias). Idempotente;
-- nada se borra.
-- · com_sin_datos() buscaba sobre el texto CRUDO: «５７０５５５０１２３» (dígitos de ancho completo), «570​555​0123» (con U+200B, U+2060 o U+00AD entre
--   los números), «٥٧٠…» (otros sistemas de dígitos), «570·555·0123» o «570/555/0123» (otros separadores) y «ana＠correo．com» pasaban.
-- · com_normal(t): el texto como se LEE, para buscar (nunca para guardar; el detalle, junto a la función): NFKC, sin invisibles ni marcas que se
--   combinan, los dígitos de todos los sistemas a 0–9 y, SOLO en lo que tiene forma de teléfono (3-3-4), los separadores raros a «-». La misma regla
--   que lib/texto-datos.ts.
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

-- El texto como se lee (solo para buscar; la misma regla que lib/texto-datos.ts, que es la primera línea):
-- · NFKC (ancho completo, en círculo, matemáticos → ASCII) y fuera las marcas que se combinan, los de formato (Unicode Mn, Me, Cf: U+00AD,
--   U+200B–U+200F, U+2060–U+206F, U+202A–U+202E, U+20E3 de 5️⃣…), los selectores de variante, los rellenos invisibles de Hangul y U+E0000–U+E0FFF.
-- · Los dígitos de todos los sistemas (Unicode Nd, 670 fuera de ASCII, BMP y más allá) → 0–9.
-- · Solo lo que tiene FORMA de teléfono (3-3-4, con o sin el 1 y paréntesis) con separadores raros en medio (·, /, _, raya, |, ~, *) se lee como
--   570-555-0123. Nunca se pasan esos separadores a «-» en todo el texto: fechas como 12/13/2026 11/12/2026 o «2026 · 14 · 5» se volverían
--   «teléfonos» (revisión de OP1 · C). Listas generadas con Unicode 15.1.0 (en una versión posterior, algún dígito o marca nuevo
--   lo caza solo la app).
create or replace function com_normal(t text) returns text language sql immutable parallel safe as $$
  select regexp_replace(
           translate(regexp_replace(normalize(t, NFKC),
             '[\u00AD\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1-\u05C2\u05C4-\u05C5\u05C7\u0600-\u0605\u0610-\u061A\u061C\u064B-\u065F\u0670\u06D6-\u06DD'
             '\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED\u070F\u0711\u0730-\u074A\u07A6-\u07B0\u07EB-\u07F3\u07FD\u0816-\u0819\u081B-\u0823\u0825-\u0827\u0829-\u082D'
             '\u0859-\u085B\u0890-\u0891\u0898-\u089F\u08CA-\u0902\u093A\u093C\u0941-\u0948\u094D\u0951-\u0957\u0962-\u0963\u0981\u09BC\u09C1-\u09C4\u09CD'
             '\u09E2-\u09E3\u09FE\u0A01-\u0A02\u0A3C\u0A41-\u0A42\u0A47-\u0A48\u0A4B-\u0A4D\u0A51\u0A70-\u0A71\u0A75\u0A81-\u0A82\u0ABC\u0AC1-\u0AC5\u0AC7-\u0AC8'
             '\u0ACD\u0AE2-\u0AE3\u0AFA-\u0AFF\u0B01\u0B3C\u0B3F\u0B41-\u0B44\u0B4D\u0B55-\u0B56\u0B62-\u0B63\u0B82\u0BC0\u0BCD\u0C00\u0C04\u0C3C\u0C3E-\u0C40'
             '\u0C46-\u0C48\u0C4A-\u0C4D\u0C55-\u0C56\u0C62-\u0C63\u0C81\u0CBC\u0CBF\u0CC6\u0CCC-\u0CCD\u0CE2-\u0CE3\u0D00-\u0D01\u0D3B-\u0D3C\u0D41-\u0D44\u0D4D'
             '\u0D62-\u0D63\u0D81\u0DCA\u0DD2-\u0DD4\u0DD6\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EBC\u0EC8-\u0ECE\u0F18-\u0F19\u0F35\u0F37\u0F39'
             '\u0F71-\u0F7E\u0F80-\u0F84\u0F86-\u0F87\u0F8D-\u0F97\u0F99-\u0FBC\u0FC6\u102D-\u1030\u1032-\u1037\u1039-\u103A\u103D-\u103E\u1058-\u1059\u105E-\u1060'
             '\u1071-\u1074\u1082\u1085-\u1086\u108D\u109D\u115F-\u1160\u135D-\u135F\u1712-\u1714\u1732-\u1733\u1752-\u1753\u1772-\u1773\u17B4-\u17B5\u17B7-\u17BD'
             '\u17C6\u17C9-\u17D3\u17DD\u180B-\u180F\u1885-\u1886\u18A9\u1920-\u1922\u1927-\u1928\u1932\u1939-\u193B\u1A17-\u1A18\u1A1B\u1A56\u1A58-\u1A5E\u1A60'
             '\u1A62\u1A65-\u1A6C\u1A73-\u1A7C\u1A7F\u1AB0-\u1ACE\u1B00-\u1B03\u1B34\u1B36-\u1B3A\u1B3C\u1B42\u1B6B-\u1B73\u1B80-\u1B81\u1BA2-\u1BA5\u1BA8-\u1BA9'
             '\u1BAB-\u1BAD\u1BE6\u1BE8-\u1BE9\u1BED\u1BEF-\u1BF1\u1C2C-\u1C33\u1C36-\u1C37\u1CD0-\u1CD2\u1CD4-\u1CE0\u1CE2-\u1CE8\u1CED\u1CF4\u1CF8-\u1CF9'
             '\u1DC0-\u1DFF\u200B-\u200F\u202A-\u202E\u2060-\u206F\u20D0-\u20F0\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\u302A-\u302D\u3099-\u309A\u3164\uA66F-\uA672'
             '\uA674-\uA67D\uA69E-\uA69F\uA6F0-\uA6F1\uA802\uA806\uA80B\uA825-\uA826\uA82C\uA8C4-\uA8C5\uA8E0-\uA8F1\uA8FF\uA926-\uA92D\uA947-\uA951\uA980-\uA982'
             '\uA9B3\uA9B6-\uA9B9\uA9BC-\uA9BD\uA9E5\uAA29-\uAA2E\uAA31-\uAA32\uAA35-\uAA36\uAA43\uAA4C\uAA7C\uAAB0\uAAB2-\uAAB4\uAAB7-\uAAB8\uAABE-\uAABF\uAAC1'
             '\uAAEC-\uAAED\uAAF6\uABE5\uABE8\uABED\uFB1E\uFE00-\uFE0F\uFE20-\uFE2F\uFEFF\uFFA0\uFFF9-\uFFFB\U000101FD\U000102E0\U00010376-\U0001037A'
             '\U00010A01-\U00010A03\U00010A05-\U00010A06\U00010A0C-\U00010A0F\U00010A38-\U00010A3A\U00010A3F\U00010AE5-\U00010AE6\U00010D24-\U00010D27'
             '\U00010EAB-\U00010EAC\U00010EFD-\U00010EFF\U00010F46-\U00010F50\U00010F82-\U00010F85\U00011001\U00011038-\U00011046\U00011070\U00011073-\U00011074'
             '\U0001107F-\U00011081\U000110B3-\U000110B6\U000110B9-\U000110BA\U000110BD\U000110C2\U000110CD\U00011100-\U00011102\U00011127-\U0001112B'
             '\U0001112D-\U00011134\U00011173\U00011180-\U00011181\U000111B6-\U000111BE\U000111C9-\U000111CC\U000111CF\U0001122F-\U00011231\U00011234'
             '\U00011236-\U00011237\U0001123E\U00011241\U000112DF\U000112E3-\U000112EA\U00011300-\U00011301\U0001133B-\U0001133C\U00011340\U00011366-\U0001136C'
             '\U00011370-\U00011374\U00011438-\U0001143F\U00011442-\U00011444\U00011446\U0001145E\U000114B3-\U000114B8\U000114BA\U000114BF-\U000114C0'
             '\U000114C2-\U000114C3\U000115B2-\U000115B5\U000115BC-\U000115BD\U000115BF-\U000115C0\U000115DC-\U000115DD\U00011633-\U0001163A\U0001163D'
             '\U0001163F-\U00011640\U000116AB\U000116AD\U000116B0-\U000116B5\U000116B7\U0001171D-\U0001171F\U00011722-\U00011725\U00011727-\U0001172B'
             '\U0001182F-\U00011837\U00011839-\U0001183A\U0001193B-\U0001193C\U0001193E\U00011943\U000119D4-\U000119D7\U000119DA-\U000119DB\U000119E0'
             '\U00011A01-\U00011A0A\U00011A33-\U00011A38\U00011A3B-\U00011A3E\U00011A47\U00011A51-\U00011A56\U00011A59-\U00011A5B\U00011A8A-\U00011A96'
             '\U00011A98-\U00011A99\U00011C30-\U00011C36\U00011C38-\U00011C3D\U00011C3F\U00011C92-\U00011CA7\U00011CAA-\U00011CB0\U00011CB2-\U00011CB3'
             '\U00011CB5-\U00011CB6\U00011D31-\U00011D36\U00011D3A\U00011D3C-\U00011D3D\U00011D3F-\U00011D45\U00011D47\U00011D90-\U00011D91\U00011D95\U00011D97'
             '\U00011EF3-\U00011EF4\U00011F00-\U00011F01\U00011F36-\U00011F3A\U00011F40\U00011F42\U00013430-\U00013440\U00013447-\U00013455\U00016AF0-\U00016AF4'
             '\U00016B30-\U00016B36\U00016F4F\U00016F8F-\U00016F92\U00016FE4\U0001BC9D-\U0001BC9E\U0001BCA0-\U0001BCA3\U0001CF00-\U0001CF2D\U0001CF30-\U0001CF46'
             '\U0001D167-\U0001D169\U0001D173-\U0001D182\U0001D185-\U0001D18B\U0001D1AA-\U0001D1AD\U0001D242-\U0001D244\U0001DA00-\U0001DA36\U0001DA3B-\U0001DA6C'
             '\U0001DA75\U0001DA84\U0001DA9B-\U0001DA9F\U0001DAA1-\U0001DAAF\U0001E000-\U0001E006\U0001E008-\U0001E018\U0001E01B-\U0001E021\U0001E023-\U0001E024'
             '\U0001E026-\U0001E02A\U0001E08F\U0001E130-\U0001E136\U0001E2AE\U0001E2EC-\U0001E2EF\U0001E4EC-\U0001E4EF\U0001E8D0-\U0001E8D6\U0001E944-\U0001E94A'
             '\U000E0000-\U000E0FFF]', '', 'g'),
             '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹߀߁߂߃߄߅߆߇߈߉०१२३४५६७८९০১২৩৪৫৬৭৮৯੦੧੨੩੪੫੬੭੮੯૦૧૨૩૪૫૬૭૮૯୦୧୨୩୪୫୬୭୮୯௦௧௨௩௪௫௬௭௮௯౦౧౨౩౪౫౬౭౮౯'
             '೦೧೨೩೪೫೬೭೮೯൦൧൨൩൪൫൬൭൮൯෦෧෨෩෪෫෬෭෮෯๐๑๒๓๔๕๖๗๘๙໐໑໒໓໔໕໖໗໘໙༠༡༢༣༤༥༦༧༨༩၀၁၂၃၄၅၆၇၈၉႐႑႒႓႔႕႖႗႘႙០១២៣៤៥៦៧៨៩᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙'
             '᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙꘠꘡꘢꘣꘤꘥꘦꘧꘨꘩꣐꣑꣒꣓꣔꣕꣖꣗꣘꣙'
             '꤀꤁꤂꤃꤄꤅꤆꤇꤈꤉꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙꧰꧱꧲꧳꧴꧵꧶꧷꧸꧹꩐꩑꩒꩓꩔꩕꩖꩗꩘꩙꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹０１２３４５６７８９𐒠𐒡𐒢𐒣𐒤𐒥𐒦𐒧𐒨𐒩𐴰𐴱𐴲𐴳𐴴𐴵𐴶𐴷𐴸𐴹𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯𑃰𑃱𑃲𑃳𑃴𑃵𑃶𑃷𑃸𑃹'
             '𑄶𑄷𑄸𑄹𑄺𑄻𑄼𑄽𑄾𑄿𑇐𑇑𑇒𑇓𑇔𑇕𑇖𑇗𑇘𑇙𑋰𑋱𑋲𑋳𑋴𑋵𑋶𑋷𑋸𑋹𑑐𑑑𑑒𑑓𑑔𑑕𑑖𑑗𑑘𑑙𑓐𑓑𑓒𑓓𑓔𑓕𑓖𑓗𑓘𑓙𑙐𑙑𑙒𑙓𑙔𑙕𑙖𑙗𑙘𑙙𑛀𑛁𑛂𑛃𑛄𑛅𑛆𑛇𑛈𑛉𑜰𑜱𑜲𑜳𑜴𑜵𑜶𑜷𑜸𑜹𑣠𑣡𑣢𑣣𑣤𑣥𑣦𑣧𑣨𑣩𑥐𑥑𑥒𑥓𑥔𑥕𑥖𑥗𑥘𑥙'
             '𑱐𑱑𑱒𑱓𑱔𑱕𑱖𑱗𑱘𑱙𑵐𑵑𑵒𑵓𑵔𑵕𑵖𑵗𑵘𑵙𑶠𑶡𑶢𑶣𑶤𑶥𑶦𑶧𑶨𑶩𑽐𑽑𑽒𑽓𑽔𑽕𑽖𑽗𑽘𑽙𖩠𖩡𖩢𖩣𖩤𖩥𖩦𖩧𖩨𖩩𖫀𖫁𖫂𖫃𖫄𖫅𖫆𖫇𖫈𖫉𖭐𖭑𖭒𖭓𖭔𖭕𖭖𖭗𖭘𖭙𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫'
             '𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿𞅀𞅁𞅂𞅃𞅄𞅅𞅆𞅇𞅈𞅉𞋰𞋱𞋲𞋳𞋴𞋵𞋶𞋷𞋸𞋹𞓰𞓱𞓲𞓳𞓴𞓵𞓶𞓷𞓸𞓹𞥐𞥑𞥒𞥓𞥔𞥕𞥖𞥗𞥘𞥙🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹',
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789'
             '0123456789012345678901234567890123456789012345678901234567890123456789'),
           '(^|[^0-9])(?:\+?1[[:space:].()‐‑‒–—―−·•∙⋅・･/_|~*-]*)?\(?([0-9]{3})\)?[[:space:].()‐‑‒–—―−·•∙⋅・･/_|~*-]*([0-9]{3})[[:space:].()‐‑‒–—―−·•∙⋅・･/_|~*-]*([0-9]{4})(?![0-9])', '\1\2-\3-\4', 'g')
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
  if not com_sin_datos_normal('Del 12/13/2026-12/14/2026 abrimos') or not com_sin_datos_normal('Mi cumple es 12/13/2026 11/12/2026')
     or not com_sin_datos_normal('Evento 12/13 12/14 12/15 12/16 12/17') or not com_sin_datos_normal('2026 · 14 · 5 · 7 · 9 · 12')
     or not com_sin_datos_normal('Fui el 12 de marzo a las 3, éramos 5 en la mesa') or not com_sin_datos_normal(E'La familia \U0001F468\u200D\U0001F469\u200D\U0001F467 fue al parque') then
    raise exception '0397: com_sin_datos_normal rechaza un texto normal';
  end if;
end $$;
select tolatino_privilegios();
commit;
