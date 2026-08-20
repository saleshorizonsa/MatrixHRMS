-- 20260820000013_eosb_article80_grounds.sql
--
-- Hand-written, NOT emitted by scripts/gen-schema.cjs.
--
-- Adds the Article 80 fields to eosb_record. They also exist in
-- base44/entities/EOSBRecord.jsonc, so a from-scratch regeneration will fold
-- them into the tables migration instead. Both statements are
-- `add column if not exists`, so this file stays a harmless no-op in that case
-- rather than conflicting.
--
-- WHY THESE COLUMNS EXIST
--
-- Article 80 dismissal carries no end-of-service award. Before this change the
-- calculation treated termination_with_cause as a FULL award, so a dismissal for
-- cause paid out in full. Fixing that direction creates the opposite hazard: a
-- nil settlement produced by choosing a dropdown option, with nothing on record
-- justifying it.
--
-- Article 80 grounds are a closed statutory list, not employer discretion. The
-- calculation engine refuses to return a nil award unless both a recognised
-- ground and a written note are supplied; these columns are where that record
-- is kept.
--
-- THE ENUM BELOW IS UNVERIFIED. It has not been checked against the current
-- published statute text and Article 80 has been amended more than once. A
-- forfeiture recorded against a ground that is not actually in the statute is an
-- unlawful withholding. It must be reviewed by the payroll consultant before
-- any nil settlement is issued in production.

alter table public."eosb_record"
  add column if not exists "article80_grounds" text;

alter table public."eosb_record"
  add column if not exists "article80_note" text;

alter table public."eosb_record"
  drop constraint if exists "eosb_record_article80_grounds_check";

alter table public."eosb_record"
  add constraint "eosb_record_article80_grounds_check"
  check ("article80_grounds" in (
    'assault_on_employer_or_manager',
    'failure_to_perform_essential_obligations',
    'dishonesty_or_bad_faith',
    'deliberate_material_loss',
    'forged_credentials',
    'probation_period_dismissal',
    'unexcused_absence_exceeding_limits',
    'exploiting_position_for_personal_gain',
    'disclosing_workplace_secrets'
  ));

-- A nil award must never be recorded without its statutory basis. NOT VALID so
-- the constraint binds new and updated rows without failing on any historical
-- row written before this migration.
alter table public."eosb_record"
  drop constraint if exists "eosb_record_article80_recorded_check";

alter table public."eosb_record"
  add constraint "eosb_record_article80_recorded_check"
  check (
    "termination_type" <> 'termination_with_cause'
    or ("article80_grounds" is not null and "article80_note" is not null)
  ) not valid;

comment on column public."eosb_record"."article80_grounds" is
  'Article 80 statutory ground for dismissal without award. UNVERIFIED enum - review against current statute.';
comment on column public."eosb_record"."article80_note" is
  'Written record of the circumstances of an Article 80 dismissal.';
