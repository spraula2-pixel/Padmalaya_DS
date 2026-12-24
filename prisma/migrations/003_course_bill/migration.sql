BEGIN;
CREATE TABLE "Bill" (
 id SERIAL PRIMARY KEY,
 "enrollmentId" text NOT NULL UNIQUE REFERENCES "Enrollment"(id),
 "studentName" text NOT NULL,
 "studentCode" text NOT NULL,
 "issuedAt" timestamptz NOT NULL,
 amount integer NOT NULL DEFAULT 4000 CHECK(amount=4000)
);
CREATE FUNCTION issue_course_bill(course_id text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "Bill" ("enrollmentId","studentName","studentCode","issuedAt")
 SELECT e.id,s."fullName",s."studentCode",max(a."entryTimestamp")
 FROM "Enrollment" e JOIN "Student" s ON e."studentId"=s.id
 JOIN "Attendance" a ON a."enrollmentId"=e.id
 WHERE e.id=course_id AND e.status<>'Cancelled' AND a.status='Present'
 GROUP BY e.id,s.id HAVING count(DISTINCT (a."entryTimestamp" AT TIME ZONE 'Asia/Kolkata')::date)=15
 ON CONFLICT ("enrollmentId") DO NOTHING;
 IF FOUND THEN
  UPDATE "Enrollment" SET status='Completed',"updatedAt"=now() WHERE id=course_id;
 END IF;
END $$;
CREATE FUNCTION bill_on_entry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM issue_course_bill(NEW."enrollmentId");
 RETURN NEW;
END $$;
CREATE TRIGGER course_billing AFTER INSERT OR UPDATE ON "Attendance"
 FOR EACH ROW WHEN (NEW.status='Present') EXECUTE FUNCTION bill_on_entry();
SELECT issue_course_bill(id) FROM "Enrollment" WHERE status<>'Cancelled';
UPDATE "Enrollment" e SET status='Active',"updatedAt"=now()
 WHERE status='Completed' AND NOT archived AND NOT EXISTS (SELECT 1 FROM "Bill" b WHERE b."enrollmentId"=e.id);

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
  IF r.status NOT IN ('Reserved','Makeup') OR r.course_status<>'Active' OR NEW."scheduledDate"<today OR EXISTS (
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
