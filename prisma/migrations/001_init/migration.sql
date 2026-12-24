-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "passwordHash" TEXT NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "studentCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "email" TEXT,
    "dateOfBirth" TEXT,
    "address" TEXT NOT NULL,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeSlot" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "shift" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TimeSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingRequest" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "requestCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "personalDetails" JSONB NOT NULL,
    "requestedSlotId" TEXT NOT NULL,
    "requestedStartDate" TEXT NOT NULL,
    "requestedEndDate" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "rejectionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "BookingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "studentId" TEXT NOT NULL,
    "bookingRequestId" TEXT NOT NULL,
    "currentSlotId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "totalDays" INTEGER NOT NULL DEFAULT 15,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlotReservation" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "scheduledDate" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Reserved',

    CONSTRAINT "SlotReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "scheduledDate" TEXT NOT NULL,
    "entryTimestamp" TIMESTAMPTZ,
    "status" TEXT NOT NULL DEFAULT 'Pending',

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockedSlot" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "slotId" TEXT NOT NULL,
    "blockedDate" TEXT NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "BlockedSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "previousValue" JSONB,
    "newValue" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "role" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "payload" JSONB,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Student_studentCode_key" ON "Student"("studentCode");

-- CreateIndex
CREATE INDEX "Student_phoneNumber_idx" ON "Student"("phoneNumber");

-- CreateIndex
CREATE UNIQUE INDEX "TimeSlot_startTime_key" ON "TimeSlot"("startTime");

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_requestCode_key" ON "BookingRequest"("requestCode");

-- CreateIndex
CREATE INDEX "BookingRequest_phoneNumber_status_idx" ON "BookingRequest"("phoneNumber", "status");

-- CreateIndex
CREATE INDEX "BookingRequest_status_requestedStartDate_idx" ON "BookingRequest"("status", "requestedStartDate");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_bookingRequestId_key" ON "Enrollment"("bookingRequestId");

-- CreateIndex
CREATE INDEX "Enrollment_studentId_status_idx" ON "Enrollment"("studentId", "status");

-- CreateIndex
CREATE INDEX "SlotReservation_scheduledDate_slotId_idx" ON "SlotReservation"("scheduledDate", "slotId");

-- CreateIndex
CREATE UNIQUE INDEX "SlotReservation_enrollmentId_scheduledDate_key" ON "SlotReservation"("enrollmentId", "scheduledDate");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_reservationId_key" ON "Attendance"("reservationId");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_enrollmentId_scheduledDate_key" ON "Attendance"("enrollmentId", "scheduledDate");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_enrollmentId_dayNumber_key" ON "Attendance"("enrollmentId", "dayNumber");

-- CreateIndex
CREATE UNIQUE INDEX "BlockedSlot_slotId_blockedDate_key" ON "BlockedSlot"("slotId", "blockedDate");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

-- AddForeignKey
ALTER TABLE "BookingRequest" ADD CONSTRAINT "BookingRequest_requestedSlotId_fkey" FOREIGN KEY ("requestedSlotId") REFERENCES "TimeSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_bookingRequestId_fkey" FOREIGN KEY ("bookingRequestId") REFERENCES "BookingRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_currentSlotId_fkey" FOREIGN KEY ("currentSlotId") REFERENCES "TimeSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotReservation" ADD CONSTRAINT "SlotReservation_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotReservation" ADD CONSTRAINT "SlotReservation_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "TimeSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "SlotReservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockedSlot" ADD CONSTRAINT "BlockedSlot_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "TimeSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
