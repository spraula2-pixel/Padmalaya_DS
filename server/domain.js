import { PrismaClient } from "@prisma/client";
import dayjs from "dayjs";
import { z } from "zod";
export const db = new PrismaClient();
export const now = () =>
  dayjs(Date.now() + 19800000)
    .toDate()
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
export const add = (date, n) => dayjs(date).add(n, "day").format("YYYY-MM-DD");
export const date = z.iso.date();
export const phone = z
  .string()
  .transform((s) =>
    s.replace(/[ ()-]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, ""),
  )
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid Indian mobile number"));
export const name = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .transform((s) => s.normalize("NFKC").replace(/\s+/g, " "));
export const details = z.object({
  fullName: name,
  phoneNumber: phone,
  address: z.string().trim().min(3).max(500),
  alternatePhone: phone.or(z.literal("")).optional(),
  dateOfBirth: date
    .refine((d) => d < now().slice(0, 10), "Check date of birth")
    .or(z.literal(""))
    .optional(),
  email: z.email().or(z.literal("")).optional(),
});
export function ensure(ok, message = "Record unavailable", status = 409) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const courseInclude = {
  bill: true,
  student: true,
  slot: true,
  days: {
    include: { entry: true, slot: true },
    orderBy: { scheduledDate: "asc" },
  },
};
export const courses = async (client, where = {}) => {
  const rows = await client.enrollment.findMany({
    where,
    include: courseInclude,
    orderBy: { createdAt: "desc" },
  });
  return rows.map((c) => {
    const next = c.days.find(
      (d) =>
        d.status === "Reserved" &&
        d.scheduledDate + " " + d.slot.endTime > now(),
    );
    return next ? { ...c, slot: next.slot, currentSlotId: next.slotId } : c;
  });
};
// Serialize all schedule writers, including blocks and approvals, across replicas.
export const write = (fn) =>
  db.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(789042)");
      return fn(tx);
    },
    { timeout: 15000 },
  );
export async function availability(tx, start, end = add(start, 14), exclude) {
  const range = { gte: start, lte: end };
  const slots = await tx.timeSlot.findMany({
    orderBy: { startTime: "asc" },
    include: {
      days: {
        where: {
          scheduledDate: range,
          status: "Reserved",
          ...(exclude ? { enrollmentId: { not: exclude } } : {}),
        },
        select: { id: true },
      },
      blocks: { where: { blockedDate: range }, select: { id: true } },
      requests: {
        where: {
          status: "Pending",
          requestedStartDate: { lte: end },
          requestedEndDate: { gte: start },
        },
        select: { id: true },
      },
    },
  });
  return slots.map(({ days, blocks, requests, ...s }) => ({
    ...s,
    status: days.length
      ? "Booked"
      : !s.isActive || blocks.length || start + " " + s.id <= now()
        ? "Unavailable"
        : requests.length
          ? "Pending"
          : "Available",
  }));
}
export async function validateSlot(tx, start, id, end, exclude) {
  const open = (await availability(tx, date.parse(start), end, exclude)).filter(
    (s) => ["Available", "Pending"].includes(s.status),
  );
  ensure(
    open.some((s) => s.id === id),
    "Slot unavailable. Alternatives (IST) " +
      (open.map((s) => s.id).join(", ") || "— choose another date"),
  );
}
export async function refresh() {
  await db.$executeRawUnsafe(
    `UPDATE "Attendance" SET status='Absent',"updatedAt"=now() WHERE status='Pending' AND "scheduledDate" < (now() AT TIME ZONE 'Asia/Kolkata')::date::text`,
  );

  await db.session.deleteMany({ where: { expires: { lt: new Date() } } });
}
export async function approve(tx, b, start, slotId) {
  const end = add(start, 14);
  await validateSlot(tx, start, slotId);
  ensure(
    !(await tx.enrollment.findFirst({
      where: {
        student: { phoneNumber: b.phoneNumber },
        status: "Active",
        startDate: { lte: end },
        endDate: { gte: start },
      },
    })),
    "Student already enrolled during these dates",
  );
  const student = await tx.student.create({
    data: details.parse(b.personalDetails),
  });
  const course = await tx.enrollment.create({
    data: {
      studentId: student.id,
      bookingRequestId: b.id,
      startDate: start,
      endDate: end,
      currentSlotId: slotId,
    },
  });
  const rows = await tx.slotReservation.createManyAndReturn({
    data: Array.from({ length: 15 }, (_, i) => ({
      scheduledDate: add(start, i),
      slotId,
      enrollmentId: course.id,
    })),
  });
  await tx.attendance.createMany({
    data: rows
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
      .map((r, i) => ({
        reservationId: r.id,
        enrollmentId: course.id,
        dayNumber: i + 1,
        scheduledDate: r.scheduledDate,
      })),
  });
  await tx.bookingRequest.update({
    where: { id: b.id },
    data: {
      status: "Approved",
      requestedStartDate: start,
      requestedEndDate: end,
      requestedSlotId: slotId,
      reviewedAt: new Date(),
    },
  });
  return course;
}
