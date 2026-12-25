import "dotenv/config";
import request from "supertest";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
const url = new URL(process.env.DATABASE_URL);
assert(["localhost", "127.0.0.1"].includes(url.hostname));
const schema = "qa_" + randomUUID().replaceAll("-", "");
url.searchParams.set("schema", schema);
process.env.DATABASE_URL = url.href;
process.env.ADMIN_PASSWORD = randomUUID();

process.env.WEB_ORIGIN = "http://127.0.0.1:5187";
const run = (file, ...args) =>
  execFileSync(process.execPath, [file, ...args], { stdio: "inherit" });
run("node_modules/prisma/build/index.js", "migrate", "deploy");
run("prisma/seed.js");
run("server/admin.js");
const { default: app } = await import("../server/app.js");
const { db, now, add, refresh } = await import("../server/domain.js");
const admin = request.agent(app),
  student = request.agent(app),
  other = request.agent(app);
async function call(
  agent,
  path,
  body,
  method = body ? "post" : "get",
  expected = 200,
) {
  const r = await agent[method]("/api/" + path)
    .set("X-Padmalaya", "1")
    .send(body);
  if (expected) assert.equal(r.status, expected, path + " " + r.body.error);
  return expected ? r.body.data : r.status;
}
try {
  const today = now().slice(0, 10),
    date = add(today, 30);
  await call(other, "admin/dashboard", undefined, "get", 401);
  if (process.env.UI_TEST)
    await (await import("./browser.js")).browserTest(app);
  await call(admin, "admin/login", { password: process.env.ADMIN_PASSWORD });
  const people = ["9876543210", "8765432109"].map((phoneNumber, i) => ({
    fullName: "Test Student " + i,
    phoneNumber,
    date,
    slot: "05:00",
    address: "Test address",
  }));
  for (const p of people) await call(student, "bookings", p);
  const requests = (await call(admin, "admin/dashboard")).requests.filter(
    (b) => b.status === "Pending",
  );
  assert.equal(requests.length, 2);
  const results = await Promise.all(
    requests.map((b) =>
      call(admin, "admin/bookings/" + b.id + "/approve", {}, "patch", 0),
    ),
  );
  assert.deepEqual(results.sort(), [200, 409]);
  const c = (await call(admin, "admin/students")).find((c) =>
    c.student.fullName.startsWith("Test Student"),
  );
  assert.equal(c.days.length, 15);
  const loser = requests.find((b) => b.id !== c.bookingRequestId);
  await call(
    admin,
    "admin/bookings/" + loser.id + "/reject",
    { reason: "Full" },
    "patch",
  );
  async function verify(agent, p) {
    await call(agent, "students/verify", {
      fullName: " " + p.fullName.toUpperCase(),
      phoneNumber: "+91 " + p.phoneNumber,
    });
  }
  await call(
    student,
    "students/verify",
    { fullName: loser.fullName, phoneNumber: c.student.phoneNumber },
    "post",
    404,
  );
  await call(
    student,
    "students/verify",
    { fullName: c.student.fullName, phoneNumber: loser.phoneNumber },
    "post",
    404,
  );
  await call(student, "student/profile", undefined, "get", 401);
  await verify(student, c.student);
  await verify(other, loser);
  assert.equal((await call(other, "student/profile")).status, "Rejected");
  await call(student, "student/profile", { address: "Changed" }, "patch");
  assert.equal(
    (await call(student, "student/profile")).personalDetails.address,
    "Changed",
  );
  await call(student, "student/profile", { status: "Approved" }, "patch", 400);
  const check = "student/attendance/check-in";
  const r = c.days[0];
  await call(other, check, {}, "post", 409);
  const attempts = await Promise.all(
    [1, 2].map(() =>
      call(student, check, { entryTimestamp: "2001-01-01" }, "post", 0),
    ),
  );
  assert.deepEqual(attempts.sort(), [200, 409]);
  const hit = await db.attendance.findUnique({ where: { id: r.entry.id } });
  await assert.rejects(
    db.attendance.update({
      where: { id: c.days[1].entry.id },
      data: { status: "Present" },
    }),
    { code: "P2002" },
  );
  assert(Math.abs(Date.parse(hit.entryTimestamp) - Date.now()) < 5000);
  await call(student, check, {}, "post", 409);
  await assert.rejects(db.attendance.delete({ where: { id: r.entry.id } }));
  await assert.rejects(
    db.attendance.update({
      where: { id: r.entry.id },
      data: { entryTimestamp: new Date() },
    }),
  );
  await call(
    admin,
    "admin/enrollments/" + c.id + "/change-slot",
    { date: add(date, 1), slot: "14:00" },
    "patch",
  );
  const days = await call(student, "student/schedule");
  assert.equal(days[0].entry.entryTimestamp, hit.entryTimestamp.toISOString());
  assert.equal(days[1].slotId, "14:00");
  await call(
    admin,
    "admin/slots/block",
    { date: add(date, 1), slot: "14:00", reason: "" },
    "post",
    409,
  );
  const block = await call(admin, "admin/slots/block", {
    date,
    slot: "06:00",
    reason: "",
  });
  await call(admin, "admin/slots/block/" + block.id, {}, "delete");
  const past = add(today, -1),
    last = days.at(-1);
  await db.slotReservation.update({
    where: { id: last.id },
    data: { scheduledDate: past },
  });
  await db.attendance.update({
    where: { id: last.entry.id },
    data: { scheduledDate: past },
  });
  await db.enrollment.update({ where: { id: c.id }, data: { endDate: past } });
  await refresh();
  assert.equal(
    (await db.enrollment.findUnique({ where: { id: c.id } })).status,
    "Active",
  );
  assert.equal(
    (await db.attendance.findUnique({ where: { id: last.entry.id } })).status,
    "Absent",
  );
  await assert.rejects(
    db.attendance.update({
      where: { id: last.entry.id },
      data: { status: "Present" },
    }),
  );
  assert.equal(
    (await call(student, "slots/availability?date=" + add(date, 15))).find(
      (s) => s.id === "14:00",
    ).status,
    "Available",
  );
  assert.equal((await call(student, "student/profile")).course.bill, null);
  await call(admin, "admin/enrollments/" + c.id + "/archive", {}, "patch", 409);
  // Simulate 14 prior check-ins and the missed last day in this isolated schema.
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      'ALTER TABLE "Attendance" DISABLE TRIGGER attendance_guard',
    );
    await tx.$executeRaw`UPDATE "Attendance" SET status='Present',"dailyPhone"=${c.student.phoneNumber},"entryTimestamp"=now()-"dayNumber"*interval '1 day' WHERE "enrollmentId"=${c.id} AND "dayNumber"<=14`;
    await tx.$executeRawUnsafe(
      'ALTER TABLE "Attendance" ENABLE TRIGGER attendance_guard',
    );
  });
  assert.equal((await call(student, "student/profile")).course.bill, null);
  await call(student, check, {});
  await call(student, check, {}, "post", 409);
  const completed = (await call(student, "student/profile")).course;
  assert.equal(completed.bill.amount, 4000);
  assert.equal(completed.status, "Completed");
  assert.equal(
    completed.days.filter((d) => d.entry.status === "Absent").length,
    1,
  );
  assert.equal(await db.bill.count({ where: { enrollmentId: c.id } }), 1);
  await call(admin, "admin/enrollments/" + c.id + "/archive", {}, "patch");
  await call(other, "student/select", { id: c.bookingRequestId }, "post", 403);
  await call(
    student,
    "student/profile",
    { phoneNumber: "9123456780" },
    "patch",
    400,
  );
  await call(admin, "admin/settings", { contact: "QA" }, "patch");
  assert.equal((await call(other, "settings")).contact, "QA");
  const extra = await call(other, "bookings", {
    ...people[0],
    date: add(date, 20),
  });
  const booking = (await call(admin, "admin/bookings")).find(
    (b) => b.requestCode === extra.requestCode,
  );
  const course = await call(
    admin,
    "admin/bookings/" + booking.id + "/approve",
    {},
    "patch",
  );
  const [missed] = await db.slotReservation.findMany({
    where: { enrollmentId: course.id },
    include: { entry: true },
  });
  await db.slotReservation.update({
    where: { id: missed.id },
    data: { scheduledDate: past },
  });
  await db.attendance.update({
    where: { id: missed.entry.id },
    data: { scheduledDate: past },
  });
  await refresh();
  const mark = "admin/attendance/" + missed.entry.id + "/present";
  await call(student, mark, {}, "patch", 401);
  await call(admin, mark, {}, "patch");
  await call(admin, mark, {}, "patch", 409);
  assert.equal(
    await db.auditLog.count({ where: { entityId: missed.entry.id } }),
    1,
  );
  await call(admin, "admin/enrollments/" + course.id + "/cancel", {}, "patch");
  assert.equal(
    await db.attendance.count({
      where: { enrollmentId: course.id, status: "Cancelled" },
    }),
    14,
  );
  const previous = process.env.ADMIN_PASSWORD,
    newPassword = randomUUID();
  const credentials = {
    currentPassword: previous,
    newPassword,
    confirmPassword: newPassword,
  };
  const otherAdmin = request.agent(app);
  await call(otherAdmin, "admin/login", { password: previous });
  await call(student, "admin/password", credentials, "patch", 401);
  await call(
    admin,
    "admin/password",
    { ...credentials, currentPassword: "incorrect" },
    "patch",
    403,
  );
  await call(
    admin,
    "admin/password",
    { ...credentials, confirmPassword: "different" },
    "patch",
    400,
  );
  await call(admin, "admin/password", credentials, "patch");
  await call(otherAdmin, "admin/students", undefined, "get", 401);
  await call(admin, "admin/logout", {});
  await call(otherAdmin, "admin/login", { password: previous }, "post", 401);
  await call(otherAdmin, "admin/login", { password: newPassword });
  await call(admin, "admin/students", undefined, "get", 401);
  console.log("Integration checks passed");
} finally {
  await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
  await db.$disconnect();
}
