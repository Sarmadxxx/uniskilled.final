-- Course suggestions while typing, and 28 more Qatar University topic lists (22 Dec 2026).
-- Adds one function and one column. Nothing existing is changed.

-- The course a student meant when their own name for it was too general ("Math" -> "MATH 101 Calculus I").
ALTER TABLE public.study_syllabi ADD COLUMN IF NOT EXISTS found_as text CHECK (found_as IS NULL OR char_length(found_as) BETWEEN 1 AND 120);

INSERT INTO public.course_syllabi (university, uni_key, label, keys, weeks, origin, source_url)
SELECT 'Qatar University', public.syllabus_uni_key('Qatar University'), code || ' ' || name,
       ARRAY(SELECT DISTINCT public.course_key(k) FROM unnest(ARRAY[code || ' ' || name, code, name]) k WHERE char_length(public.course_key(k)) >= 3),
       (SELECT jsonb_agg(jsonb_build_object('n', o, 'title', upper(left(btrim(t), 1)) || substr(btrim(t), 2)) ORDER BY o) FROM regexp_split_to_table(topics, ';') WITH ORDINALITY x(t, o)),
       'official', 'https://mybanner.qu.edu.qa/PROD/bwckctlg.p_disp_course_detail?cat_term_in=202410&subj_code_in=' || split_part(code, ' ', 1) || '&crse_numb_in=' || split_part(code, ' ', 2)
FROM (SELECT btrim(split_part(l, '|', 1)) AS code, btrim(split_part(l, '|', 2)) AS name, btrim(split_part(l, '|', 3)) AS topics FROM regexp_split_to_table($t$
INTA 101 | Political and Social Thought | Greek political thought; Christian and Islamic thought; modern political thought; state and society; ideal political systems; classical texts
INTA 102 | Introduction to Political Science | political analysis; approaches; concepts; theories
INTA 103 | Introduction to International Relations | international relations; foreign policy; power; war and diplomacy; globalization; terrorism
INTA 200 | Study and Practice of Diplomacy | art of diplomacy; diplomacy in the international system; theories of international relations; cases of international crises; diplomacy exercise
INTA 201 | Comparative Political Systems | comparative politics; political ideology and behavior; group decision-making in democracies; types of governments and regimes; state formation; interaction of political systems
INTA 203 | Women in Islam | role and rights of women in Islam; changing roles in Islamic history; gender identities; western interpretations; contemporary Muslim culture
INTA 204 | Middle East History I | rise of Islam; Ottoman period; Muslim institutions; Islamic theology and law; medieval cultural traditions; geo-strategic conditions
INTA 205 | Middle East History II | Ottoman society and politics; western imperialism; class and gender; nationalism; independence and revolutions; Israel, Palestinians and the Arab world
INTA 206 | Globalization | analytical frameworks; societal transformation; economic dimension; political dimension; environmental dimension; technological dimension
INTA 209 | Islam and the West | nation-states; westernization; colonization; Islamic fundamentalism; Western modernity; relations between Islam and the West
INTA 296 | International Organizations | evolution of international systems; United Nations; European Union; Arab League; peace and security; development and human rights
INTA 300 | Chinese Society and Politics in the 21st Century | recent history of China; domestic politics; society; economy; foreign relations; China in the Middle East and the Gulf
INTA 301 | Islamic Political Thought | Muslim thought; Islam and politics; secular intellectuals; discourse analysis; modern political legitimacy; Islamic identity
INTA 302 | Politics of Oil | oil politics; Gulf region; foreign intervention; nationalism; democratization; religion
INTA 306 | Gulf Studies | political systems of the Arabian Gulf; tradition and modernity; resurgent Islam; secularism
INTA 308 | International Political Economy | energy; environment; natural resources; economic growth; global warming
INTA 313 | Culture and Politics | culture; politics; representation; power; gender; nationhood
INTA 345 | The Arab-Israeli Conflict | origins of the conflict; western colonialism; Arab nationalism; Zionism; attempts at peace; role of major powers
INTA 350 | Foreign Policy of the United States | American Revolution onwards; both World Wars; Cold War; Afghanistan and Iraq; case studies
INTA 375 | Qatari Foreign Policy | foreign policy theories; small-state diplomacy; historical transformation; Qatar's regional role; GCC and Arab League; UN involvement
INTA 401 | International Relations Theory | morality and politics; methods and theory; foreign policy; global conflict; search for peace
INTA 403 | Security Studies | balance of power; organization theory; civil-military relations; war and politics
INTA 415 | History of the Middle East in the 20th Century | late Ottoman Empire; Fertile Crescent; Egypt; Turkey and Iran; Arabian peninsula; 9/11 and its aftermath
INTA 420 | Conflict Resolution and Human Rights | conflict theory; dynamics of conflict; human rights; military and humanitarian intervention; mediation skills
INTA 440 | Politics of Development | theories of development; Global South; colonialism; poverty and inequality; mainstream approaches; alternative proposals
INTA 450 | Ethics and International Relations | realism; morality and law; war and pacifism; nationalism and internationalism; cosmopolitanism; humanitarian intervention
MATH 102 | Calculus II | applications of the integral; techniques of integration; sequences and infinite series; power series; Taylor series; parametric equations and polar coordinates
MATH 119 | Business Mathematics I | mathematics of finance; linear equations and matrices; linear programming; sets and probability; computational tools in finance
$t$, '\n') l WHERE btrim(l) <> '') c
ON CONFLICT (uni_key, label) WHERE origin = 'official'
DO UPDATE SET keys = excluded.keys, weeks = excluded.weeks, source_url = excluded.source_url, updated_at = now();

-- Up to 8 courses that fit what is being typed. Public course names from the universities' own pages only,
-- never what a student entered. Works before sign-up too, where the university comes from the form.
CREATE OR REPLACE FUNCTION public.syllabus_suggest(p_q text, p_uni text DEFAULT NULL) RETURNS TABLE (label text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH q AS (SELECT public.course_key(public.course_key(left(p_q, 120))) AS k,
      ARRAY(SELECT CASE w WHEN '1' THEN '=i' WHEN '2' THEN '=ii' WHEN '3' THEN '=iii' WHEN '4' THEN '=iv' ELSE w END
            FROM regexp_split_to_table(lower(left(p_q, 120)), '[^[:alnum:]]+') w
            WHERE w <> '' AND w NOT IN ('the','of','and','in','to','for','a','an','course')) AS ws),
  c AS (SELECT s.label, s.keys, regexp_split_to_array(lower(s.label), '[^[:alnum:]]+') AS ls
        FROM public.course_syllabi s
        WHERE s.origin = 'official' AND NOT s.hidden AND s.uni_key = public.syllabus_uni_key(coalesce(nullif(btrim(left(p_uni, 150)), ''), public.syllabus_my_uni())))
  SELECT c.label FROM c, q
  WHERE char_length(q.k) >= 2 AND (
    EXISTS (SELECT 1 FROM unnest(c.keys) x WHERE starts_with(x, q.k))
    OR (cardinality(q.ws) > 0 AND NOT EXISTS (SELECT 1 FROM unnest(q.ws) w WHERE NOT EXISTS (SELECT 1 FROM unnest(c.ls) l
          WHERE CASE WHEN w LIKE '=%' THEN l = substr(w, 2) ELSE starts_with(l, w) OR (char_length(w) > 4 AND w LIKE '%s' AND starts_with(l, left(w, -1))) END))))
  ORDER BY (q.k = ANY (c.keys)) DESC, EXISTS (SELECT 1 FROM unnest(c.keys) x WHERE starts_with(x, q.k)) DESC, c.label LIMIT 8
$$;
REVOKE ALL ON FUNCTION public.syllabus_suggest(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.syllabus_suggest(text, text) TO anon, authenticated;
