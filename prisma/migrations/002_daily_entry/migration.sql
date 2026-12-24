BEGIN;
ALTER TABLE "Attendance" ADD COLUMN "dailyPhone" text;
ALTER TABLE "Attendance" DISABLE TRIGGER attendance_guard;
UPDATE "Attendance" a SET "dailyPhone"=s."phoneNumber"
FROM "Enrollment" e JOIN "Student" s ON s.id=e."studentId"
WHERE a."enrollmentId"=e.id AND a."entryTimestamp" IS NOT NULL;
-- Reopen only today's automatically expired, unrecorded checks.
UPDATE "Attendance" SET status='Pending' WHERE status='Absent'
 AND "entryTimestamp" IS NULL AND "scheduledDate"=(now() AT TIME ZONE 'Asia/Kolkata')::date::text;
UPDATE "Enrollment" SET status='Active' WHERE status='Completed'
 AND "endDate"=(now() AT TIME ZONE 'Asia/Kolkata')::date::text AND NOT archived;
ALTER TABLE "Attendance" ENABLE TRIGGER attendance_guard;
CREATE UNIQUE INDEX one_daily_entry ON "Attendance"
 ("dailyPhone", (("entryTimestamp" AT TIME ZONE 'Asia/Kolkata')::date))
 WHERE "entryTimestamp" IS NOT NULL;
CREATE OR REPLACE FUNCTION check_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 instant timestamptz := clock_timestamp();
 today text := (instant AT TIME ZONE 'Asia/Kolkata')::date::text;
 r record;
BEGIN
 IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND OLD.status <> 'Pending') THEN RAISE EXCEPTION 'Locked'; END IF;
 SELECT a.status, e.status AS course_status,s."phoneNumber" INTO STRICT r
 FROM "SlotReservation" a JOIN "Enrollment" e ON e.id=a."enrollmentId"
 JOIN "Student" s ON s.id=e."studentId"
 WHERE a.id=NEW."reservationId" AND a."scheduledDate"=NEW."scheduledDate" AND a."enrollmentId"=NEW."enrollmentId";
 IF NEW."entryTimestamp" IS NOT NULL THEN RAISE EXCEPTION 'Automatic time only'; END IF;
 IF NEW.status='Present' THEN
  IF r.status<>'Reserved' OR r.course_status<>'Active' OR NEW."scheduledDate"<today OR EXISTS (
   SELECT 1 FROM "Attendance" a WHERE a."enrollmentId"=NEW."enrollmentId"
   AND a.status='Pending' AND a."dayNumber"<NEW."dayNumber"
  ) THEN RAISE EXCEPTION 'Only next pending session allowed'; END IF;
  NEW."dailyPhone":=r."phoneNumber";
  NEW."entryTimestamp":=instant;
 ELSIF NEW.status='Absent' AND NEW."scheduledDate">=today THEN RAISE EXCEPTION 'Too early';
 END IF;
 RETURN NEW;
END $$;
COMMIT;
