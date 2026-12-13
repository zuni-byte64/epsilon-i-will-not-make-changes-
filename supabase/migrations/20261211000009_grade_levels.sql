-- =====================================================================
-- 009  Study levels: Grade 8 and Grade 9 (replace "Lower than O-Level")
-- ---------------------------------------------------------------------
--  * Team leader and member study level options are now:
--      Grade 8, Grade 9, O Level / Matric, A Level / Intermediate.
--  * New registrations can no longer choose "Lower than O-Level".
--  * Existing registrations are NOT changed: any already saved with
--    "below-o-level" keep that value, and the Google Sheets export still
--    shows it as "Lower than O-Level".
-- Additive and safe to run more than once. No RLS policy is changed.
-- =====================================================================

with doc as (select $form_rules$
{
  "version": "2026-12-11-v4",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "grade-8", "label": "Grade 8" },
          { "value": "grade-9", "label": "Grade 9" },
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "email", "label": "Team leader's email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half", "help": "Each email address can be registered only once — as a team leader or as a member." },
      { "name": "phone", "label": "Team leader's phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "placeholder": "+92 300 1234567", "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "School / college", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "full" },
      { "name": "members", "label": "Other team members", "type": "members", "required": true, "column": true, "minItems": 4, "maxItems": 6, "span": "full",
        "help": "Teams have 5 to 7 people in total: the team leader plus 4 to 6 members. Individual entries are not accepted. Every member needs their own email address and contact number.",
        "itemFields": [
          { "name": "full_name", "label": "Full name", "type": "text", "required": true, "minLength": 2, "maxLength": 120 },
          { "name": "level", "label": "Study Level", "type": "select", "required": true, "placeholder": "Study Level",
            "options": [
              { "value": "grade-8", "label": "Grade 8" },
              { "value": "grade-9", "label": "Grade 9" },
              { "value": "o-level", "label": "O Level / Matric" },
              { "value": "a-level", "label": "A Level / Intermediate" }
            ] },
          { "name": "email", "label": "Email address", "type": "email", "required": true, "maxLength": 254, "placeholder": "Email address" },
          { "name": "phone", "label": "Contact number", "type": "tel", "required": true, "minLength": 7, "maxLength": 20, "placeholder": "Contact number" }
        ] },
      { "name": "modules", "label": "Modules", "type": "modules", "required": true, "column": true, "minItems": 1, "maxItems": 4, "span": "full", "help": "Select at least 1 and at most 4 modules." },
      { "name": "notes", "label": "Accessibility needs or anything we should know", "type": "textarea", "required": false, "maxLength": 500, "span": "full" },
      { "name": "agree_rules", "label": "I have read and agree to the", "linkText": "competition rules", "linkHref": "/rules", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "agree_terms", "label": "I have read the", "linkText": "privacy notice", "linkHref": "/privacy", "labelAfter": "and agree to Epsilon storing these details to run the event.", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "guardian_consent", "label": "If any team member is under 18, I confirm their parent or guardian has agreed to their participation and to their details being shared with Epsilon.", "type": "consent", "required": true, "column": true, "span": "full" }
    ]
  },
  "ambassador": {
    "fields": [
      { "name": "full_name", "label": "Full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "email", "label": "Email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half" },
      { "name": "phone", "label": "Phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "Institution you would represent", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "half" },
      { "name": "year", "label": "Study Level", "type": "select", "required": false, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "social", "label": "Social profile", "type": "text", "required": false, "maxLength": 200, "placeholder": "@handle or link", "span": "half" },
      { "name": "motivation", "label": "Why do you want to be an Epsilon ambassador?", "type": "textarea", "required": true, "column": true, "minLength": 30, "maxLength": 1200, "span": "full" },
      { "name": "agree_rules", "label": "I agree to follow the Epsilon", "linkText": "rules and code of conduct", "linkHref": "/rules", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "agree_terms", "label": "I have read the", "linkText": "privacy notice", "linkHref": "/privacy", "labelAfter": "and agree to Epsilon storing these details.", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "guardian_consent", "label": "If I am under 18, my parent or guardian has agreed to this application.", "type": "consent", "required": true, "column": true, "span": "full" }
    ]
  }
}
$form_rules$::jsonb as j)
insert into private.form_rules (form, version, rules)
select f.key, doc.j->>'version', f.value
from doc, jsonb_each(doc.j - 'version') f
on conflict (form) do update set version = excluded.version, rules = excluded.rules, updated_at = now();

-- Readable labels for the Sheets export, including retired values.
create or replace function private.level_label(p_value text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select o->>'label'
     from private.form_rules fr,
          jsonb_array_elements(fr.rules->'fields') f,
          jsonb_array_elements(f->'options') o
     where fr.form = 'registration' and f->>'name' = 'captain_level' and o->>'value' = p_value
     limit 1),
    case p_value when 'below-o-level' then 'Lower than O-Level' end,
    p_value);
$$;
revoke all on function private.level_label(text) from public;
