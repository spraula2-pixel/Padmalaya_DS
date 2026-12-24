CREATE UNIQUE INDEX reserved ON "SlotReservation" ("slotId","scheduledDate") WHERE status='Reserved';
CREATE UNIQUE INDEX pending ON "BookingRequest" ("phoneNumber") WHERE status='Pending';
CREATE FUNCTION check_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t timestamp := clock_timestamp() AT TIME ZONE 'Asia/Kolkata'; r record;
BEGIN
IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND OLD.status <> 'Pending') THEN RAISE EXCEPTION 'Locked'; END IF;
SELECT a.*,s."startTime",s."endTime" INTO STRICT r FROM "SlotReservation" a JOIN "TimeSlot" s ON s.id=a."slotId" WHERE a.id=NEW."reservationId" AND a."scheduledDate"=NEW."scheduledDate" AND a."enrollmentId"=NEW."enrollmentId";
IF NEW."entryTimestamp" IS NOT NULL THEN RAISE EXCEPTION 'Automatic time only'; END IF;
IF NEW.status='Present' THEN
IF r.status<>'Reserved' OR t < (r."scheduledDate"||' '||r."startTime")::timestamp OR t >= (r."scheduledDate"||' '||r."endTime")::timestamp THEN RAISE EXCEPTION 'Outside slot'; END IF;
NEW."entryTimestamp":=t AT TIME ZONE 'Asia/Kolkata';
ELSIF NEW.status='Absent' AND t < (r."scheduledDate"||' '||r."endTime")::timestamp THEN RAISE EXCEPTION 'Too early';
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER attendance_guard BEFORE INSERT OR UPDATE OR DELETE ON "Attendance" FOR EACH ROW EXECUTE FUNCTION check_entry();
CREATE FUNCTION protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
IF (OLD."scheduledDate"||' '||(SELECT "startTime" FROM "TimeSlot" WHERE id=OLD."slotId"))::timestamp <= clock_timestamp() AT TIME ZONE 'Asia/Kolkata' THEN RAISE EXCEPTION 'Historical session'; END IF;
RETURN NEW;
END $$;
CREATE TRIGGER preserve BEFORE UPDATE ON "SlotReservation" FOR EACH ROW EXECUTE FUNCTION protect_history();
