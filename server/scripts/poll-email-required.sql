-- Lets a poll ask every respondent for an email address (idopont.sql has it for new installs). Existing polls keep
-- it optional. Run it before deploying the version that needs it. Safe to run more than once.
ALTER TABLE polls ADD COLUMN IF NOT EXISTS "emailRequired" BOOLEAN NOT NULL DEFAULT false;
