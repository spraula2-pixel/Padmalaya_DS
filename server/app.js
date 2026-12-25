import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcrypt";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import {
  db,
  date,
  now,
  add,
  ensure,
  write,
  details,
  name,
  phone,
  validateSlot,
  availability,
  courses,
  approve,
  refresh,
} from "./domain.js";
const app = express();
export default app;
app.disable("x-powered-by");
const prod = process.env.NODE_ENV === "production",
  origin = process.env.WEB_ORIGIN;
if (prod && !origin?.startsWith("https://")) throw Error("Set WEB_ORIGIN");
if (process.env.PROXY_HOPS)
  app.set("trust proxy", Number(process.env.PROXY_HOPS));
const limit = (max, windowMs = 60000) =>
  rateLimit({
    windowMs,
    limit: max,
    message: { error: "Too many attempts. Try again later." },
  });
app.use(
  helmet(),
  cors({ origin: origin || "http://localhost:5173", credentials: true }),
  limit(180),
  express.json({ limit: "12kb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET")
      ensure(
        req.get("X-Padmalaya") === "1" &&
          (!req.get("origin") || req.get("origin") === origin),
        "Invalid origin",
        403,
      );
    next();
  },
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const token = (req) =>
  hash(req.headers.cookie?.match(/(?:^|; )pad=([a-f0-9]+)/)?.[1] || "");
const cookie = { secure: prod, httpOnly: true, sameSite: "lax", path: "/" };
const expiry = (mins = 30) => new Date(Date.now() + mins * 60000);
async function session(req, res, role, subject, client = db) {
  const raw = randomBytes(32).toString("hex");
  await client.session.deleteMany({ where: { id: token(req) } });
  await client.session.create({
    data: { id: hash(raw), role, subject, expires: expiry() },
  });
  res.cookie("pad", raw, cookie);
}
async function authorize(req, role) {
  const id = token(req);
  const s = await db.session.findUnique({ where: { id } });
  ensure(s?.role === role && s.expires > new Date(), "Sign in again", 401);
  if (req.get("X-Background") !== "1")
    await db.session.update({ where: { id }, data: { expires: expiry() } });
  return s.subject;
}
const router = express.Router();
app.use("/api", router);
router.get("/health", async (req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ data: "ok" });
});
const route = (method, path, fn, ...middleware) =>
  router[method](path, ...middleware, async (req, res) =>
    res.json({ data: (await fn(req, res)) ?? true }),
  );
const get = (...a) => route("get", ...a),
  post = (...a) => route("post", ...a),
  patch = (...a) => route("patch", ...a);
get("/slots", () => db.timeSlot.findMany({ orderBy: { id: "asc" } }));
get(
  "/settings",
  async () =>
    (await db.settings.findUnique({ where: { id: "school" } }))?.data || {},
);
get("/slots/availability", async (req) => {
  const start = date.parse(req.query.date || now().slice(0, 10));
  if (req.query.exclude || req.query.end) await authorize(req, "admin");
  return availability(
    db,
    start,
    date.optional().parse(req.query.end),
    z.string().optional().parse(req.query.exclude),
  );
});
post(
  "/bookings",
  (req) =>
    write(async (tx) => {
      const p = details.parse(req.body),
        start = date.parse(req.body.date),
        id = req.body.slot;
      await validateSlot(tx, start, id);
      return tx.bookingRequest.create({
        data: {
          fullName: p.fullName,
          phoneNumber: p.phoneNumber,
          personalDetails: p,
          requestedStartDate: start,
          requestedEndDate: add(start, 14),
          requestedSlotId: id,
        },
        select: { requestCode: true, status: true },
      });
    }),
  limit(10),
);
const passwordInput = z
  .string()
  .refine((s) => Buffer.byteLength(s) <= 72, "Password exceeds 72 bytes");
post(
  "/admin/login",
  async (req, res) => {
    const admin = await db.admin.findUnique({ where: { id: "owner" } });
    ensure(
      admin &&
        (await bcrypt.compare(
          passwordInput.parse(req.body.password),
          admin.passwordHash,
        )),
      "Incorrect password",
      401,
    );
    await write(async (tx) => {
      ensure(
        await tx.admin.findFirst({
          where: { id: admin.id, passwordHash: admin.passwordHash },
        }),
        "Password changed. Sign in again.",
        401,
      );
      await session(req, res, "admin", admin.id, tx);
    });
  },
  limit(6, 900000),
);
post(
  "/students/verify",
  async (req, res) => {
    const { fullName, phoneNumber } = z
      .object({ fullName: name, phoneNumber: phone })
      .strict()
      .parse(req.body);
    const booking = await db.bookingRequest.findFirst({
      where: {
        phoneNumber,
        fullName: { equals: fullName, mode: "insensitive" },
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    ensure(
      booking,
      "No booking matches that name and mobile number. Check both and try again.",
      404,
    );
    await session(req, res, "student", booking.id);
  },
  limit(10, 600000),
);
for (const role of ["student", "admin"]) {
  router.use("/" + role, async (req, res, next) => {
    req.subject = await authorize(req, role);
    await refresh();
    next();
  });
  post("/" + role + "/logout", async (req, res) => {
    await db.session.deleteMany({ where: { id: token(req) } });
    res.clearCookie("pad", cookie);
  });
}
patch(
  "/admin/password",
  async (req) => {
    const { currentPassword, newPassword, confirmPassword } = z
      .object({
        currentPassword: passwordInput,
        newPassword: passwordInput,
        confirmPassword: passwordInput,
      })
      .strict()
      .parse(req.body);
    ensure(
      newPassword.trim().length >= 14,
      "Use at least 14 characters for the new password.",
      400,
    );
    ensure(newPassword === confirmPassword, "New passwords do not match.", 400);
    ensure(
      newPassword !== currentPassword,
      "Choose a different password.",
      400,
    );
    const id = req.subject;
    const admin = await db.admin.findUniqueOrThrow({ where: { id } });
    ensure(
      await bcrypt.compare(currentPassword, admin.passwordHash),
      "Current password is incorrect.",
      403,
    );
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await write(async (tx) => {
      const result = await tx.admin.updateMany({
        where: { id, passwordHash: admin.passwordHash },
        data: { passwordHash },
      });
      ensure(
        result.count === 1,
        "Password already changed. Sign in again.",
        409,
      );
      await tx.session.deleteMany({
        where: { role: "admin", subject: id, id: { not: token(req) } },
      });
      await tx.auditLog.create({
        data: {
          adminId: id,
          action: "Password changed",
          entityType: "Admin",
          entityId: id,
        },
      });
    });
  },
  limit(6, 900000),
);
async function edit(tx, id, changes) {
  const b = await tx.bookingRequest.findUniqueOrThrow({
    where: { id },
    include: { course: true },
  });
  const p = details.parse({ ...b.personalDetails, ...changes });
  if (b.course)
    await tx.student.update({ where: { id: b.course.studentId }, data: p });
  await tx.bookingRequest.update({
    where: { id },
    data: {
      fullName: p.fullName,
      phoneNumber: p.phoneNumber,
      personalDetails: p,
    },
  });
}
const updateProfile = (id, p) => write((tx) => edit(tx, id, p));
async function enteredToday(client, dailyPhone) {
  return !!(await client.attendance.findFirst({
    where: {
      dailyPhone,
      entryTimestamp: { gte: new Date(now().slice(0, 10) + "T00:00:00+05:30") },
    },
    select: { id: true },
  }));
}
const profile = async (req) => {
  const b = await db.bookingRequest.findUniqueOrThrow({
    where: { id: req.subject },
    include: { slot: true },
  });
  const records = await db.bookingRequest.findMany({
    where: {
      phoneNumber: b.phoneNumber,
      fullName: { equals: b.fullName, mode: "insensitive" },
    },
    select: {
      id: true,
      status: true,
      requestedStartDate: true,
      requestCode: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return {
    ...b,
    records,
    enteredToday: await enteredToday(db, b.phoneNumber),
    course: (await courses(db, { bookingRequestId: b.id }))[0],
  };
};
get("/student/profile", profile);
post("/student/select", async (req, res) => {
  const { records } = await profile(req);
  ensure(
    records.some((b) => b.id === req.body.id),
    "Unknown request",
    403,
  );
  await session(req, res, "student", req.body.id);
});
get("/student/booking-status", async (req) => {
  const { status, rejectionReason } = await profile(req);
  return { status, rejectionReason };
});
for (const path of ["attendance", "schedule"])
  get(
    "/student/" + path,
    async (req) => (await profile(req)).course?.days || [],
  );
patch("/student/profile", (req) =>
  updateProfile(
    req.subject,
    details.omit({ phoneNumber: true }).partial().strict().parse(req.body),
  ),
);
post("/student/attendance/check-in", (req) =>
  write(async (tx) => {
    let r = await tx.slotReservation.findFirst({
      where: {
        course: { bookingRequestId: req.subject, status: "Active" },
        status: "Reserved",
        entry: { status: "Pending" },
        scheduledDate: { gte: now().slice(0, 10) },
      },
      orderBy: { scheduledDate: "asc" },
      include: { entry: true, course: { include: { student: true } } },
    });
    if (!r) {
      const today = now().slice(0, 10);
      const c = await tx.enrollment.findFirst({
        where: {
          bookingRequestId: req.subject,
          status: "Active",
          endDate: { lt: today },
        },
        include: { student: true, _count: { select: { entries: true } } },
      });
      ensure(c, "No pending sessions remain");
      ensure(
        !(await enteredToday(tx, c.student.phoneNumber)),
        "You have already marked attendance today.",
      );
      // An extra attendance row preserves the missed session without reserving another vehicle slot.
      const makeup = await tx.slotReservation.create({
        data: {
          enrollmentId: c.id,
          slotId: c.currentSlotId,
          status: "Makeup",
          scheduledDate: today,
        },
      });
      return tx.attendance.create({
        data: {
          reservationId: makeup.id,
          enrollmentId: c.id,
          scheduledDate: today,
          dayNumber: c._count.entries + 1,
          status: "Present",
        },
      });
    }
    ensure(
      !(await enteredToday(tx, r.course.student.phoneNumber)),
      "You have already marked attendance today.",
    );
    return tx.attendance.update({
      where: { id: r.entry.id },
      data: { status: "Present" },
    });
  }),
);
const bookings = () =>
  db.bookingRequest.findMany({
    include: { slot: true },
    orderBy: { createdAt: "desc" },
  });
get("/admin/dashboard", async () => {
  const students = await courses(db),
    requests = await bookings(),
    today = now().slice(0, 10);
  const blocks = await db.blockedSlot.findMany({
    where: { blockedDate: today },
  });
  const days = students.flatMap((c) =>
    c.days.filter((d) => d.scheduledDate === today && d.status === "Reserved"),
  );
  const count = (items, status) =>
    items.filter((i) => i.status === status).length;
  const shift = (s) => days.filter((d) => d.slot.shift === s).length;
  return {
    students,
    requests,
    blocks,
    summary: {
      "Registered students": students.length,
      "Active students": count(students, "Active"),
      "Pending requests": count(requests, "Pending"),
      "Completed courses": count(students, "Completed"),
      "Present today": students
        .flatMap((c) => c.days)
        .filter(
          (d) =>
            d.entry.entryTimestamp &&
            new Date(d.entry.entryTimestamp.getTime() + 19800000)
              .toISOString()
              .slice(0, 10) === today,
        ).length,
      "Absent today": count(
        days.map((d) => d.entry),
        "Absent",
      ),
      "Morning occupancy": shift("Morning") + " / 12",
      "Evening occupancy": shift("Evening") + " / 8",
      "Vacant today": 20 - days.length - blocks.length,
    },
  };
});
get("/admin/bookings", bookings);
get("/admin/students", () => courses(db));
get("/admin/students/:id", async (req) => {
  const [c] = await courses(db, { studentId: req.params.id });
  ensure(c);
  return c;
});
get("/admin/attendance", () =>
  db.attendance.findMany({
    include: {
      course: { include: { student: true } },
      reservation: { include: { slot: true } },
    },
  }),
);
get("/admin/schedule", async (req) => {
  const scheduledDate = date.parse(req.query.date);
  return {
    days: await db.slotReservation.findMany({
      where: { scheduledDate, status: "Reserved" },
      include: {
        course: { include: { student: true } },
        entry: true,
        slot: true,
      },
    }),
    blocks: await db.blockedSlot.findMany({
      where: { blockedDate: scheduledDate },
    }),
  };
});
get("/admin/audit-logs", () =>
  db.auditLog.findMany({ orderBy: { createdAt: "desc" } }),
);
function action(path, fn, method = "patch") {
  route(method, "/admin/" + path, (req) =>
    write(async (tx) => {
      const id = req.params.id || "school";
      const [previousValue, newValue] = await fn(
        tx,
        id,
        req.body || {},
        req.subject,
      );
      await tx.auditLog.create({
        data: {
          adminId: req.subject,
          entityType: path.split("/")[0],
          entityId: id,
          action: path,
          previousValue,
          newValue,
        },
      });
      return newValue;
    }),
  );
}
action("attendance/:id/present", async (tx, id, body, adminId) => {
  z.object({}).strict().parse(body);
  const prior = await tx.attendance.findUniqueOrThrow({
    where: { id },
    include: { course: { select: { status: true } } },
  });
  ensure(
    prior.course.status === "Active" &&
      ["Pending", "Absent"].includes(prior.status),
    "This session is already recorded or closed.",
  );
  await tx.$queryRaw`SELECT set_config('padmalaya.marking_admin',${adminId},true)`;
  const updated = await tx.attendance.update({
    where: { id },
    data: { status: "Present" },
  });
  return [prior, updated];
});
for (const op of ["approve", "reject", "propose"])
  action("bookings/:id/" + op, async (tx, id, p) => {
    const b = await tx.bookingRequest.findUniqueOrThrow({ where: { id } });
    ensure(b.status === "Pending", "Already reviewed");
    const start = date.parse(p.date ?? b.requestedStartDate),
      slot = p.slot ?? b.requestedSlotId;
    if (op === "approve") return [b, await approve(tx, b, start, slot)];
    if (op === "propose") await validateSlot(tx, start, slot);
    const data =
      op === "reject"
        ? {
            status: "Rejected",
            reviewedAt: new Date(),
            rejectionReason: z.string().trim().min(1).max(500).parse(p.reason),
          }
        : {
            requestedSlotId: slot,
            requestedStartDate: start,
            requestedEndDate: add(start, 14),
          };
    return [b, await tx.bookingRequest.update({ where: { id }, data })];
  });
action("students/:id", async (tx, id, p) => {
  const c = await tx.enrollment.findFirstOrThrow({
    where: { studentId: id },
    include: { student: true },
  });
  const changes = details
    .omit({ phoneNumber: true })
    .partial()
    .strict()
    .parse(p);
  await edit(tx, c.bookingRequestId, changes);
  return [c.student, changes];
});
for (const op of ["cancel", "archive", "change-slot"])
  action("enrollments/:id/" + op, async (tx, id, p) => {
    const c = await tx.enrollment.findUniqueOrThrow({
      where: { id },
      include: { days: { include: { entry: true } } },
    });
    if (op === "archive") {
      ensure(c.status === "Completed", "Course still open");
      await tx.enrollment.update({ where: { id }, data: { archived: true } });
      return [false, true];
    }
    ensure(c.status === "Active");
    const cancel = op === "cancel";
    const start = cancel ? now().slice(0, 10) : date.parse(p.date);
    const days = c.days.filter(
      (d) =>
        d.entry.status === "Pending" &&
        d.scheduledDate >= start &&
        d.scheduledDate + " " + d.slotId > now(),
    );
    ensure(
      days.length && (cancel || days.some((d) => d.scheduledDate === start)),
      "Choose a future scheduled day",
    );
    if (!cancel) await validateSlot(tx, start, p.slot, c.endDate, id);
    const ids = days.map((d) => d.id);
    await tx.slotReservation.updateMany({
      where: { id: { in: ids } },
      data: cancel ? { status: "Cancelled" } : { slotId: p.slot },
    });
    if (cancel)
      await tx.attendance.updateMany({
        where: { reservationId: { in: ids } },
        data: { status: "Cancelled" },
      });
    await tx.enrollment.update({
      where: { id },
      data: cancel ? { status: "Cancelled" } : { currentSlotId: p.slot },
    });
    return [days, { start, slot: cancel ? "Cancelled" : p.slot }];
  });
action(
  "slots/block",
  async (tx, id, p) => {
    const blockedDate = date.parse(p.date);
    await validateSlot(tx, blockedDate, p.slot, blockedDate);
    return [
      undefined,
      await tx.blockedSlot.create({
        data: {
          blockedDate,
          slotId: p.slot,
          reason: z.string().max(200).parse(p.reason),
        },
      }),
    ];
  },
  "post",
);
action(
  "slots/block/:id",
  async (tx, id) => [await tx.blockedSlot.delete({ where: { id } }), true],
  "delete",
);
action("settings", async (tx, id, p) => {
  const field = z.string().trim().max(300).optional();
  const data = z
    .object({
      address: field,
      contact: field,
      fees: field,
      logo: z
        .url({ protocol: /^https$/ })
        .or(z.literal(""))
        .optional(),
    })
    .parse(p);
  const old = await tx.settings.findUnique({ where: { id } });
  await tx.settings.upsert({
    where: { id },
    update: { data },
    create: { id, data },
  });
  return [old?.data, data];
});
app.use((req, res) => res.status(404).json({ error: "Unknown route" }));
app.use((e, req, res, next) => {
  const invalid = e instanceof z.ZodError;
  const status = invalid
    ? 400
    : e.code === "P2002"
      ? 409
      : e.code === "P2025"
        ? 404
        : e.status || 500;
  if (status >= 500) console.error("Request failed", e.code || e.name);
  res.status(status).json({
    error: invalid
      ? e.issues[0].path.join(".") + " " + e.issues[0].message
      : e.code === "P2002"
        ? "A pending request or reservation already exists"
        : status >= 500
          ? "Service unavailable"
          : e.message,
  });
});
