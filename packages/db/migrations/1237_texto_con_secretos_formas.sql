-- 1237 · Seguridad · S-76 (23 dic, carril Confianza). texto_con_secretos rechaza por su cuenta las mismas formas que tapa el servidor (lib/compa/tapar.ts): una sola lista
-- de casos para las dos partes, pruebas/lib/casos-tapado.cjs, y la misma prueba (pruebas/e2e/tapar-formas.cjs). Es la segunda puerta: el servidor tapa ANTES de guardar,
-- así que aquí solo llega lo que alguien guardó sin pasar por tapar(). Nunca rechaza lo ya tapado, ni teléfonos, precios o números de pedido.
-- compatible: misma firma y mismo tipo; solo dice que sí a más formas, y la app anterior sigue tapando lo suyo antes de guardar.
-- Vuelta atrás: volver a crear texto_con_secretos como en 1220.
begin;
create or replace function texto_con_secretos(t text) returns boolean language plpgsql immutable as $$
declare
  m text[]; x text; y text; z text; l text; n int; -- l: en minúscula, para mirar la palabra antes de gastar en la expresión (la base solo guarda 32 compiladas)
  s constant text := '[ .·_/\-‐‑‒–—―−\n]';
  social constant text := '(\ms\.?s\.?n|\mitin|\mss ?#|seguro social|social security|n[uú]mero (de |del )?social|\m(mi|su|tu|el|my|your|his|her) social|\mein|\ms\.? ?s\.?( ?n\.?)?|\mtax id|\mtin)';
  num constant text := '\m(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci[a-zé]+|veinti[a-zóé]+|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|[a-z]+cientos|quinientos|mil|zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\M';
  codigo constant text := '(\mc[oó]digos?\M|\mcodes?\M|\mc[oó]d\M\.?|\mpin(?![a-z])|\mnip\M|\motp\M|\mtoken\M|\mpasscode\M|\mclave\M|verificaci[oó]n\M|verification\M)';
  pedido constant text := '\m(pedido|orden|order|cita|appointment|caso|case|ticket|boleto|factura|invoice|recibo|receipt|rastreo|tracking|gu[ií]a|reserva|reservaci[oó]n|booking|cotizaci[oó]n|quote|sku|upc|modelo|model|vin|serie|serial|ref|referencia|reference|folio|confirmaci[oó]n|confirmation|tel[eé]fono|tel|celular|cel|m[oó]vil|mobile|whatsapp|phone|cell|millas|miles|apto?|apartamento|suite|zip|postal)s?\M[^0-9\n]{0,16}$';
  no_codigo constant text := '(\m(zip|postal|area|country|promo|promotion|discount|coupon|gift|referral|dress|product|item|order|pickup|delivery|error|qr|bar|gate|door|garage) code|\m(c[oó]digo|c[oó]d|clave)\M\.? (de |del |para )?(la |el |mi |su )?(postal|[aá]rea|descuento|promo|cup[oó]n|producto|barra|qr|vestimenta|recog|entrega|pedido|reserva|boleto|pa[ií]s|error|regalo|puerta|port[oó]n|edificio|garaje|reja|wifi))';
begin
  if t is null then return false; end if;
  -- Cifras de otro ancho o con un carácter invisible en medio.
  t := regexp_replace(translate(t, '０１２３４５６７８９', '0123456789'), '[\u200B-\u200D\u2060\uFEFF\u00AD]', '', 'g');
  -- Un teléfono de otro país (con +, hasta 15 cifras) no es una tarjeta ni un seguro social.
  t := regexp_replace(t, '\+[0-9]{1,3}([ .()-]{0,2}[0-9]){7,12}(?![0-9])', ' ¦0 ', 'g');

  l := lower(t);
  n := length(regexp_replace(t, '[^0-9]', '', 'g')); -- cuántas cifras hay en todo el texto

  -- y: sin teléfonos, fechas ni dinero, para lo que se decide por la palabra de al lado (el servidor tampoco los tapa).
  y := t; z := t;
  if n >= 7 then y := regexp_replace(y, '(^|[^0-9])(1[ .-])?\(?[0-9]{3}\)?[ .-]{0,2}[0-9]{3}[ .-]?[0-9]{4}(?![0-9])', ' ¦0 ', 'g'); end if;
  if n > 0 then y := regexp_replace(y, '[0-9]([ .,-]?[0-9])*[ ]{0,2}(pesos|d[oó]lares|dollars|usd|bucks|%)', ' ¦0 ', 'gi'); z := regexp_replace(t, '[0-9]([ .,-]?[0-9])*[ ]{0,2}(pesos|d[oó]lares|dollars|usd|bucks|%)', ' ¦0 ', 'gi'); end if;
  if n > 0 and y ~ '[$/]' then y := regexp_replace(y, '[$] ?[0-9][0-9.,]*|[0-9]{1,2}/[0-9]{1,2}/[0-9]{2,4}', ' ¦0 ', 'g'); end if;

  -- ── Con cifras ──
  if n > 0 then
    -- Seguro social / ITIN
    if t ~ ('(^|[^0-9])[0-9]{3}' || s || '{1,3}[0-9]{2}' || s || '{1,3}[0-9]{4}([^0-9]|$)') then return true; end if;
    if n >= 9 and t ~ '(^|[^0-9,])[0-9]{3},[0-9]{2},[0-9]{4}([^0-9,]|$)' or t like '%(%' and t ~ '\([0-9]{3}\)[ .-]{0,2}[0-9]{2}[ .-][0-9]{4}([^0-9]|$)' then return true; end if;
    if n >= 7 and t ~ '[0-9][lIO]|[lIO][0-9]' and t ~ '(^|[^0-9A-Za-zÀ-ÿ])[0-9lIO]{3}[ .-][0-9lIO]{2}[ .-][0-9lIO]{4}([^0-9A-Za-zÀ-ÿ]|$)' and t ~ '[0-9]{2,3}[ .-][0-9lIO]{2}[ .-][0-9lIO]{3}|[0-9]{2}[ .-][0-9]{2}[ .-][0-9]{4}' then return true; end if;
    if n >= 9 and l like any (array['%social%','%ss%','%s.s%','%itin%','%ss%','%s.%','%ein%','%tax id%','%tin%','%seguro%']) and (y ~* (social || '[^0-9\n\[$]{0,40}[0-9]([^0-9A-Za-záéíóúñ]{0,3}[0-9]){8}([^0-9]|$)')
       or y ~* '(social|\m(mi|su|tu|el|my) seguro)[^0-9A-Za-zÀ-ÿ\n\[$]{0,3}((es|son|is|el|n[uú]mero|number)[^0-9A-Za-zÀ-ÿ\n\[$]{1,3}){0,3}[0-9]([^0-9A-Za-záéíóúñ]{0,3}[0-9]){8}([^0-9]|$)') then return true; end if;
    if l like any (array['%social%','%ss%','%s.s%','%itin%','%seguro%']) and (y ~* '([uú]ltim[oa]s|\mlast|termina|acaba|\mends)[^0-9\n\[]{0,16}(4[^0-9])?[^0-9\n\[]{0,24}(social|s\.?s\.?n|itin|seguro)[^0-9\n\[]{0,16}[0-9]{4}(?![0-9]|[ .,-]{1,2}[0-9])'
       or y ~* '(social|s\.?s\.?n|itin)[^0-9\n\[]{0,16}([uú]ltim[oa]s|\mlast|termina|acaba|\mends)[^0-9\n\[]{0,14}(4 )?[0-9]{4}(?![0-9]|[ .,-]{1,2}[0-9])'
       or y ~* '(social|s\.?s\.?n|itin)\M[^0-9A-Za-zÀ-ÿ\n\[]{1,3}[0-9]{4}(?![0-9]|[ .,-]{1,2}[0-9\[])' and y !~* '(social|s\.?s\.?n|itin)[^0-9A-Za-zÀ-ÿ]{1,3}(19|20)[0-9]{2}([^0-9]|$)'
       or y ~* '([uú]ltim[oa]s|\mlast|termina|acaba|\mends)[^0-9\n\[]{0,14}(4[^0-9][^0-9\n\[]{0,14})?[0-9]{4}[^0-9A-Za-zÀ-ÿ\n]{1,3}((de|del|of|mi|my|es|is|el|the) ){0,3}(seguro )?(social|s\.?s\.?n|itin)\M'
       or y ~* '(^|[^0-9])[0-9]{4}[^0-9A-Za-zÀ-ÿ]{1,3}(son|es|is|are) (los |las |the |mis |my )?([uú]ltim[oa]s|last)[^0-9\n]{0,24}(social|s\.?s\.?n|itin)\M') then return true; end if;
    -- Número A, recibo de USCIS, documentos
    if n >= 7 and l like '%a%' and (t ~ '(^|[^0-9A-Za-zÀ-ÿ])A[ .#:-]{0,3}[0-9]{3}[ .-]{0,2}[0-9]{3}[ .-]{0,2}[0-9]{2,3}([^0-9]|$)' or t ~ '(^|[^0-9A-Za-zÀ-ÿ])A[-#]?[0-9]{7}([^0-9A-Za-zÀ-ÿ]|$)' or t ~ '(^|[^0-9A-Za-zÀ-ÿ/._-])a[-#]?[0-9]{8,9}([^0-9A-Za-zÀ-ÿ]|$)') then return true; end if;
    if n >= 7 and l like any (array['%alien%','%extranjer%','%uscis%']) and t ~* '(\malien( registration)?( number)?|n[uú]mero (de )?extranjer[oa]|\muscis)\M[^0-9\n\[]{0,40}[0-9]([ .-]{0,3}[0-9]){6,8}([^0-9]|$)' or n >= 10 and l like any (array['%eac%','%wac%','%lin%','%src%','%nbc%','%msc%','%ioe%','%ysc%','%mct%']) and t ~* '\m(EAC|WAC|LIN|SRC|NBC|MSC|IOE|YSC|MCT)[ -]?[0-9]{2}[ -]?[0-9]{3}[ -]?[0-9]{5}([^0-9]|$)' then return true; end if;
    if n >= 6 and l like any (array['%licen%','%pasaporte%','%passport%','%consular%']) and y ~* '(licencia de (conducir|manejar)|driver[''’]?s? licen[sc]e|pasaporte|passport|matr[ií]cula consular)\M[^0-9\n\[]{0,20}([0-9]{6,12}|[0-9]{2,3}[ -][0-9]{3}[ -][0-9]{3})(?![0-9]|[ -][0-9])' then return true; end if;
    -- Nueve cifras sueltas: un social, un ITIN o una ruta sin su nombre
    m := null;
    if n >= 9 then for m in select regexp_matches(z, '(?:^|[^0-9A-Za-zÀ-ÿ$#/+_.,:-])(?:[0-9]{9}|[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{3}|[0-9]( [0-9]){8})(?![0-9A-Za-zÀ-ÿ]|[.,:][0-9]|[ .-]{1,3}[0-9])', 'g') loop exit; end loop; end if;
    if m is not null then
      x := substring(z from '^(.*?)(?:^|[^0-9A-Za-zÀ-ÿ$#/+_.,:-])(?:[0-9]{9}|[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{3}|[0-9](?: [0-9]){8})(?![0-9A-Za-zÀ-ÿ]|[.,:][0-9]|[ .-]{1,3}[0-9])');
      if coalesce(x, '') !~* pedido and coalesce(x, '') !~* 'tel[eé]fono|celular|phone|whatsapp|pedido' and t !~ '(^|[^0-9])[0-9]{2}[05] [0-9]{2}[05] [0-9]{2}[05]([^0-9]|$)' then return true; end if;
    end if;
    -- Tarjetas. Las cifras seguidas o cuatro grupos de cuatro: solo si es una tarjeta (Luhn) o si empieza como una. «1001 1002 1003 1004» son cuatro pedidos.
    if n >= 13 then
    for m in select regexp_matches(t, '(?<![0-9])([0-9]{13,19}|[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4}' || s || '{1,3}[0-9]{4}|[3-6][0-9]{3}, ?[0-9]{4}, ?[0-9]{4}, ?[0-9]{4})(?![0-9])', 'g') loop
      if luhn_ok(regexp_replace(m[1], '[^0-9]', '', 'g')) and m[1] !~ '^((19|20)[0-9]{2}[^0-9]+){3}(19|20)[0-9]{2}$' and m[1] !~ '^([0-9]{3}[05][^0-9]+){3}[0-9]{3}[05]$' then return true; end if;
    end loop;
    if t ~* '(tarjeta|\mcard|\mvisa|mastercard)\M[^0-9\n]{0,16}[3-6][0-9]{3}[ .-][0-9]{4}[ .-][0-9]{4}[ .-][0-9]{4}([^0-9]|$)' or t ~ '^[^0-9]*(4242|4[0-9]{3}|5[1-5][0-9]{2}) [0-9]{4} [0-9]{4} [0-9]{4}[^0-9]*$' and t !~ '([0-9]{3}[05] ){3}[0-9]{3}[05]' then return true; end if;
    for m in select regexp_matches(t, '((?:[0-9][ -]?){12,18}[0-9])', 'g') loop
      if luhn_ok(regexp_replace(m[1], '[^0-9]', '', 'g'))
         and m[1] !~ '^(1[ -])?([0-9]{10}|[0-9]{3}[ -][0-9]{3}[ -][0-9]{4})[ -]+(1[ -])?([0-9]{9}|[0-9]{3}[ -][0-9]{3}[ -][0-9]{2,3})'
         and m[1] !~ '^((19|20)[0-9]{2}[ -]+){3}(19|20)[0-9]{2}$' then return true; end if;
    end loop;
    end if;
    -- El código de la tarjeta
    if l like any (array['%cv%','%csc%','%cid%','%digo de %','%clave de %','%security %','%tres%','%three%','%3 %','%atr_s%','%back%','%exp%']) and (y ~* '(\mcvv2?|\mcvc2?|\mccv|\mcsc|\mcid|\mcv2|(c[oó]digo|clave) de (seguridad|atr[aá]s)|security (code|number on the back)|c[oó]digo de (la|mi) tarjeta|(3|tres|three) (n[uú]meros|d[ií]gitos|cifras|digits|numbers) [^0-9\n]{0,20}(atr[aá]s|detr[aá]s|reverso|back))[^0-9\n\[]{0,30}[0-9]{3,4}([^0-9]|$)'
       or y ~* '(^|[^0-9])[0-9]{3,4} (de (atr[aá]s|detr[aá]s)|on the back|(es|is) (el |mi |the |my )?(cvv|cvc))\M' or y ~* '\mexp\.? {0,2}[0-9]{1,2}/[0-9]{2,4}[ ,]{1,3}[a-z]{2,9}\.? {1,3}[0-9]{3,4}([^0-9]|$)') then return true; end if;
    -- Banco
    if n >= 6 and l like any (array['%cta%','%acct%','%a/c%','%iban%','%clabe%','%routing%','%ruta%','%aba%','%rtn%']) and (t ~* '(\mcta|\macct|\ma/c)\M\.?[ #:]{0,3}(no\.? |es |is )?[0-9]([ -]?[0-9]){5,16}([^0-9]|$)' or t ~ '(^|[^0-9A-Za-zÀ-ÿ])[A-Z]{2}[0-9]{2}( ?[0-9A-Z]{4}){3,7}( ?[0-9A-Z]{1,3})?([^0-9A-Za-zÀ-ÿ]|$)' and t ~* '\miban\M'
       or t ~* '\mclabe\M[^0-9\n\[]{0,20}[0-9]([ -]?[0-9]){17}([^0-9]|$)' or t ~* '(\mrouting|\mruta|\maba|\mrtn)\M[^0-9\n\[]{0,30}[0-9]{3}[ -]?[0-9]{3}[ -]?[0-9]{3}([^0-9 -]|$)') then return true; end if;
    if n >= 8 and l like any (array['%cuenta%','%account%','%checking%','%savings%']) and t ~* '(\mcuenta|\maccount|\mchecking|\msavings)\M[^0-9$#+(\n\[.:;]{0,30}: ?[0-9]([ -]?[0-9]){7,16}([^0-9]|$)|(\mcuenta|\maccount|\mchecking|\msavings)\M[^0-9$#+(\n\[.:;]{0,30}[0-9]([ -]?[0-9]){7,16}([^0-9]|$)' and t !~* '(tel[eé]fono|celular|phone|ll[aá]m|\mcall|whatsapp|pedido|orden|order)'
       and t !~ '[0-9]{3}[ -][0-9]{3}[ -][0-9]{4}' then return true; end if;
    -- Códigos de verificación
    if n >= 2 and l like any (array['%digo%','%code%','%cod%','%c_d%','%pin%','%contra%','%nip%','%otp%','%token%','%clave%','%verific%','%lleg%','%mand%','%envi%','%recib%','%texted%','%sent me%','%got a%']) then
    x := y;
    x := regexp_replace(x, '\m(pedido|orden|order|cita|caso|case|ticket|boleto|factura|invoice|recibo|receipt|tracking|rastreo)s?\M[^0-9\n]{0,16}[0-9]+( [0-9]{3}(?![0-9]))*', ' ', 'gi');
    x := regexp_replace(x, '[$#][ ]?[0-9]([ .,-]?[0-9])*(?![0-9])', '#', 'g');
    x := regexp_replace(x, '[0-9][0-9.,]* ?(pesos|d[oó]lares|dollars|usd|personas|people|clientes|millas|miles|%)', ' ', 'gi');
    if x !~* no_codigo then
      if x ~* (codigo || '[^0-9\[¦]{0,60}(^|[^0-9A-Za-zÀ-ÿ$/+.,:-])([0-9]{6}|[0-9]{8}|[0-9]{3}[ -][0-9]{3}|[0-9]{4} [0-9]{4}|[0-9]{2}[ -][0-9]{2}[ -][0-9]{2}|[0-9]{3}\.[0-9]{3}|[0-9]([ -][0-9]){3,7}|[0-9]{4}-[0-9]{2})(?![0-9A-Za-zÀ-ÿ%]|[.,:/-][0-9]| [0-9])')
         or x ~* (codigo || '[ :=#]{0,3}((es|is|era|was|fue)[ :]{1,3})?#? ?[0-9]{4,8}(?![0-9A-Za-zÀ-ÿ%]|[.,:/-][0-9])') and x !~* (codigo || ' (19|20)[0-9]{2}([^0-9]|$)')
         or x ~* (codigo || '[^0-9\[]{0,60}\m(es|is|era|was|fue|lleg[oó]|dice|says|n[uú]mero|sent)\M[^0-9A-Za-zÀ-ÿ\[]{1,3}[0-9]{4,8}(?![0-9A-Za-zÀ-ÿ%]|[.,:/-][0-9])')
         or x ~* (codigo || '[^0-9\[]{0,60}: ?[0-9]{4,8}(?![0-9A-Za-zÀ-ÿ%]|[.,:/-][0-9])')
         or x ~* '(^|(?<![0-9])[^0-9A-Za-zÀ-ÿ$/+.,:-])([0-9]{4,8}|[0-9]{3}[ .-][0-9]{3}|[0-9]( [0-9]){3,7}) (es|is) (el |mi |the |my |your )[^0-9\n]{0,30}(c[oó]digo|\mcode|\mpin|\motp)\M' or x ~* '(^|[^0-9A-Za-zÀ-ÿ$/+.,:-])[0-9]{6} [^0-9\n\[]{0,60}(c[oó]digo|\mcode|\mpin|\motp)\M'
         or x ~ '(^|[^0-9A-Za-zÀ-ÿ])([Cc][oó]d(igo)?\.?|[Cc]ode|PIN|pin|NIP|OTP)[ :]{1,3}((es|is) )?([A-Z]+[0-9]+[A-Z]+|[0-9]+[A-Z]+[0-9]+)[A-Z0-9]*(?![0-9A-Za-zÀ-ÿ])' then return true; end if;
    end if;
    if t ~* '\m(pin|nip|clave|contrase[ñn]a) (de (la|mi|su)|del) (tarjeta|cuenta|banco|cajero)[^0-9A-Za-zÀ-ÿ\[]{1,3}(es[^0-9A-Za-zÀ-ÿ\[]{1,3})?[0-9]{4,8}(?![0-9A-Za-zÀ-ÿ])'
       or t ~* '\m(c[oó]digo|code|pin|otp) {0,2}# ?[0-9]{4,8}([^0-9]|$)'
       or x ~* '\m(me (lleg[oó]|mandaron|enviaron|mand[oó])|recib[ií]|(texted|sent) me|got a (text|message))\M[^0-9A-Za-zÀ-ÿ\n]{1,3}((el|un|una|este|n[uú]mero|mensaje|texto|sms|que|dice|dec[ií]a|con|es|is|the|a|that|says|said|number|it|and)[^0-9A-Za-zÀ-ÿ\n$]{1,3}){1,6}[0-9]{3}[ -]?[0-9]{3}(?![0-9A-Za-zÀ-ÿ%]|[ .,-][0-9])' then return true; end if;
    end if;
    if t like '%G-%' and t ~ '(^|[^0-9A-Za-zÀ-ÿ])G-[0-9]{6}([^0-9]|$)' or n = 6 and length(t) < 40 and t ~ '^[^0-9A-Za-zÀ-ÿ]*[0-9]{3}[ -]?[0-9]{3}[^0-9A-Za-zÀ-ÿ]*$' and t !~ '[$€#%]'
       or l like any (array['%use %','%usa %','%enter %','%ingresa %','%escribe %','%type %']) and t ~* '\m(use|usa|enter|ingresa|escribe|type) [0-9]{4,8} (to|para) (log|sign|entrar|verif|acceder|iniciar|continue)' then return true; end if;
    -- Contraseñas con cifras
    if l like any (array['%contra%','%pass%','%pwd%','%pswd%','%pw%','%clave%']) and (y ~* '(contrase[ñn]as?|\mpasswords?|\mpasscode|\mpasswd|\mpwd|\mpswd|\mclave|(?<!(boarding|press|day|bus|season|ski) )\mpass|\mpw|\mcontra)\M[^.,;:\n0-9\[¦]{0,40}(\m(es|is|era|was)\M|[:=→])[ \n"“(]{0,3}[^ \n\[]{0,30}[0-9][^ \n]*' and y ~* '(\m(es|is|era|was)\M|[:=→])[ \n"“(]{0,3}(?=[^ \n]*[a-zñ])(?=[^ \n]*[0-9])[^ \n\[]{4,}'
       or y ~* '(contrase[ñn]a|\mpassword|\mpwd|\mpswd|\mclave)\M([''’]s)?[ \n(→]{1,3}(?=[^ \n]*[a-zñ])(?=[^ \n]*[0-9])[^ \n\[]{4,}' or y ~* '(^| )(?=[^ \n]*[a-zñ])(?=[^ \n]*[0-9])[^ \n\[\]]{5,40} ((es|is) (mi|la|my|the) |(como|as) ((mi|la|my|the) )?)?(contrase[ñn]a|password)\M'
       or y ~* '(contrase[ñn]a|\mpassword|\mclave)\M (es|is|era|was) ["“]?(mi|my|el|la|the|un|una|a)( [a-zñáéíóú]{2,20}){1,4} ?[0-9]{1,8}') then return true; end if;
  end if;

  -- ── Dicho con palabras ──
  if l like any (array['%passphrase%','%frase %']) and t ~* '\m(passphrase|frase (secreta|de paso)) {0,2}(es|is|:|=) {0,3}[^ \[\n.,;]{3,}' then return true; end if;
  if l like any (array['%social%','%ss%','%s.s%','%itin%','%digo%','%code%','%cod%','%pin%','%nip%','%otp%','%token%','%clave%','%verific%','%cvv%','%cvc%','%ccv%','%tarjeta%','%card%','%cuenta%','%account%']) and t ~* num and t !~* 'tel[eé]fono|celular|phone|pedido|\morder\M' then
    if t ~* ('(\ms\.?s\.?n|\mitin|social)\M[^\n\[]{0,30}(' || num || '|\m[0-9]{1,4}\M)([ ,.-]{1,3}((y|and) )?(' || num || '|\m[0-9]{1,4}\M)){4,}')
       or t ~* ('(\ms\.?s\.?n|\mitin|social)\M[^\n\[]{0,30}([uú]ltim[oa]s|\mlast|termina|acaba|\mends)[^0-9\n\[]{0,14}' || num || '([ ,.-]{1,3}' || num || '){3}')
       or t ~* ('(\ms\.?s\.?n|\mitin|social)\M[^0-9\n\[]{0,30}[0-9]{3}[ ,.-]{1,3}' || num || '( (y|and))?( ' || num || ')?[ ,.-]{1,3}[0-9]{4}\M') or t ~* ('(' || num || '[ ,.-]{1,3}){6,}' || num || ' (es|is) (mi |my |el |the )?[^\n]{0,12}(s\.?s\.?n|itin|social)\M')
       or t ~* (codigo || '[^0-9\n\[]{0,40}(' || num || '|\m[0-9]\M)([ ,.-]{1,3}(' || num || '|\m[0-9]{1,4}\M)){3,}') and t !~* no_codigo or t ~* ('(\mcvv2?|\mcvc2?|\mccv)\M[^0-9\n\[]{0,20}' || num || '([ ,.-]{1,3}' || num || '){2,}')
       or t ~* ('(tarjeta|\mcard|\mcuenta|\maccount)\M[^0-9\n\[]{0,20}(' || num || '[ ,.-]{1,3}){10,}') then return true; end if;
  end if;
  return false;
end $$;
commit;
