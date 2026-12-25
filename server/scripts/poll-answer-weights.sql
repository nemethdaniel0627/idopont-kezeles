-- For a database made before poll answers had weights (how good a slot is: 1, 2 or 3; a slot not marked is 0).
-- Earlier answers keep an empty list, which counts as 3 for each of their slots.
-- Run it before deploying the version that needs it; it can be run again, and the earlier version works with it too.
ALTER TABLE "pollAnswers" ADD COLUMN IF NOT EXISTS "weights" SMALLINT[] NOT NULL DEFAULT '{}';
