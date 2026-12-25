import React, { useState } from "react";
import {
  useData,
  Wait,
  api,
  Slots,
  Modal,
  Table,
  Badge,
  shifts,
  today,
  fmt,
  clock,
  stamp,
  range,
  add,
} from "./ui";
import { Details, Form, History, count } from "./student";
import dayjs from "dayjs";
const pages = [
  "Dashboard",
  "Booking Requests",
  "All Students",
  "Slot Management",
  "Attendance Records",
  "Settings",
];
function Filter({ label, options, value, set }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">All {label}</option>
      {options.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
function csv(rows) {
  const text = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[\s=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv" }),
  );
  link.download = "attendance.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Review({ b, act }) {
  const [date, onDate] = useState(b.requestedStartDate),
    [slot, select] = useState(b.requestedSlotId),
    [reason, set] = useState("");
  const path = "bookings/" + b.id + "/";
  return (
    <>
      <Details p={b.personalDetails} />
      <p>
        {b.requestCode} · {b.status} · {fmt(b.requestedStartDate)} –{" "}
        {fmt(b.requestedEndDate)} · {range(b.slot)} {b.rejectionReason}
      </p>
      {b.status === "Pending" && (
        <>
          <Slots {...{ date, onDate, slot, select }} />
          <div className="row">
            <button
              disabled={!slot}
              onClick={() => act(path + "approve", { date, slot })}
            >
              Approve
            </button>
            <button
              disabled={!slot}
              className="ghost"
              onClick={() => act(path + "propose", { date, slot })}
            >
              Save proposal
            </button>
          </div>
          <label>
            Rejection reason
            <input value={reason} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            className="Rejected"
            disabled={!reason.trim()}
            onClick={() => act(path + "reject", { reason })}
          >
            Reject
          </button>
        </>
      )}
    </>
  );
}
function Profile({ c, act }) {
  const [p, set] = useState(),
    [date, onDate] = useState(
      c.days.find((d) => d.scheduledDate + " " + d.slotId > clock())
        ?.scheduledDate,
    ),
    [slot, select] = useState(""),
    [change, show] = useState(false);
  const path = "enrollments/" + c.id + "/";
  return (
    <>
      {p ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act("students/" + c.studentId, p);
          }}
        >
          <Form {...{ p, set }} edit />
          <button>Save details</button>
        </form>
      ) : (
        <>
          <Details p={c.student} />
          <div className="row">
            <button
              onClick={() => {
                const {
                  fullName,
                  address,
                  alternatePhone,
                  email,
                  dateOfBirth,
                } = c.student;
                set({
                  fullName,
                  address,
                  alternatePhone: alternatePhone || "",
                  email: email || "",
                  dateOfBirth: dateOfBirth || "",
                });
              }}
            >
              Edit details
            </button>
            {c.status === "Completed" && !c.archived && (
              <button onClick={() => act(path + "archive")}>Archive</button>
            )}
            {c.status === "Active" && date && (
              <>
                <button onClick={() => show(!change)}>Change Slot</button>
                <button
                  className="Rejected"
                  onClick={() =>
                    confirm("Cancel all future training sessions?") &&
                    act(path + "cancel")
                  }
                >
                  Cancel future sessions
                </button>
              </>
            )}
          </div>
        </>
      )}
      {change && (
        <>
          <h3>
            Effective date ·{" "}
            {c.days.filter((d) => d.scheduledDate >= date).length} days from
            this date
          </h3>
          <p>Assigned slot {range(c.slot)}</p>
          <Slots
            {...{ date, onDate, slot, select }}
            end={c.endDate}
            exclude={c.id}
          />
          <button
            disabled={!slot}
            onClick={() =>
              confirm(
                "Move remaining sessions from " +
                  date +
                  " to " +
                  slot +
                  " IST?",
              ) && act(path + "change-slot", { date, slot })
            }
          >
            Confirm change
          </button>
        </>
      )}
      <History
        c={c}
        markPresent={(id) => act("attendance/" + id + "/present")}
      />
    </>
  );
}
function PasswordForm({ run }) {
  const [visible, show] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="border-t pt-5"
      onInput={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        run(async () => {
          await api("admin/password", values, "PATCH");
          form.reset();
          show(false);
          setSaved(true);
        });
      }}
    >
      <h3>Change admin password</h3>
      <p>
        Use at least 14 characters. Other admin sessions will be signed out.
      </p>
      {Object.entries({
        currentPassword: "Current password",
        newPassword: "New password",
        confirmPassword: "Confirm new password",
      }).map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            required
            name={name}
            type={visible ? "text" : "password"}
            autoComplete={
              name === "currentPassword" ? "current-password" : "new-password"
            }
            minLength={name === "currentPassword" ? 1 : 14}
            maxLength={72}
          />
        </label>
      ))}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={visible}
          onChange={(e) => show(e.target.checked)}
        />{" "}
        Show passwords
      </label>
      <button>Change Password</button>
      {saved && (
        <p role="status" className="text-emerald-700">
          Admin password changed. You’re still signed in on this device.
        </p>
      )}
    </form>
  );
}
function Settings({ act, run }) {
  const [data, error] = useData("settings"),
    [logs] = useData("admin/audit-logs");
  if (!data) return <Wait error={error} />;
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act("settings", Object.fromEntries(new FormData(e.target)));
        }}
      >
        {Object.entries({
          address: "School address",
          contact: "Contact number",
          fees: "Course fees",
          logo: "Logo URL (HTTPS)",
        }).map(([k, label]) => (
          <label key={k}>
            {label}
            <input name={k} defaultValue={data[k]} />
          </label>
        ))}
        <button>Save settings</button>
      </form>
      <PasswordForm run={run} />
      <h3>Audit log</h3>
      <Table
        headers="Date (IST)|Action|Record"
        rows={(logs || []).map((l) => [
          stamp(l.createdAt),
          l.action,
          l.entityId,
        ])}
      />
    </>
  );
}
function Timetable({ act, view, students, version }) {
  const [date, set] = useState(today()),
    [shift, change] = useState(""),
    [status, filter] = useState(""),
    [calendar, show] = useState(false);
  const [slots, error] = useData("slots"),
    [schedule, err] = useData("admin/schedule?date=" + date, version);
  const start = dayjs(date).startOf("month");
  return (
    <>
      <div className="row calendar-controls">
        <button onClick={() => set(add(date, -1))}>Previous</button>
        <input
          type="date"
          aria-label="Date"
          value={date}
          onChange={(e) => e.target.value && set(e.target.value)}
        />
        <button onClick={() => set(add(date, 1))}>Next</button>
        <button className="ghost" onClick={() => set(today())}>
          Today
        </button>
        <button onClick={() => show(!calendar)}>
          {calendar ? "Daily view" : "Calendar"}
        </button>
      </div>
      {calendar && (
        <div className="grid grid-cols-7 gap-1 text-center">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <b key={d}>{d}</b>
          ))}
          {Array.from({ length: start.daysInMonth() }, (_, i) => {
            const d = start.add(i, "day").format("YYYY-MM-DD"),
              n = students.filter((c) =>
                c.days.some(
                  (r) => r.scheduledDate === d && r.status === "Reserved",
                ),
              ).length;
            return (
              <button
                key={d}
                style={{ gridColumnStart: i ? undefined : start.day() + 1 }}
                className={"flex-col px-0 " + (date === d ? "" : "ghost")}
                onClick={() => set(d)}
              >
                {i + 1}
                <small>{n}/20</small>
              </button>
            );
          })}
        </div>
      )}
      <div className="row">
        <Filter label="shifts" options={shifts} value={shift} set={change} />
        <Filter
          label="statuses"
          options={["Available", "Booked", "Blocked", "Unavailable"]}
          value={status}
          set={filter}
        />
      </div>
      {!slots || !schedule ? (
        <Wait error={error || err} />
      ) : (
        shifts
          .filter((s) => !shift || shift === s)
          .map((s) => (
            <React.Fragment key={s}>
              <h3>{s}</h3>
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {slots
                  .filter((t) => t.shift === s)
                  .map((t) => {
                    const d = schedule.days.find((d) => d.slotId === t.id),
                      b = schedule.blocks.find((b) => b.slotId === t.id),
                      state = d
                        ? "Booked"
                        : b
                          ? "Blocked"
                          : date + " " + t.id <= clock() || !t.isActive
                            ? "Unavailable"
                            : "Available";
                    if (status && state !== status) return null;
                    return (
                      <div
                        key={t.id}
                        className="border rounded-xl p-4 space-y-2"
                      >
                        <strong>{range(t)}</strong> <Badge value={state} />
                        {d ? (
                          <>
                            <p>
                              {d.course.student.fullName} · Day{" "}
                              {d.entry.dayNumber}
                            </p>
                            <button
                              onClick={() =>
                                view(
                                  students.find((c) => c.id === d.enrollmentId),
                                )
                              }
                            >
                              View Student
                            </button>
                          </>
                        ) : b ? (
                          <>
                            <p>{b.reason}</p>
                            <button
                              onClick={() =>
                                act("slots/block/" + b.id, {}, "DELETE")
                              }
                            >
                              Unblock
                            </button>
                          </>
                        ) : state === "Available" ? (
                          <button
                            className="ghost"
                            onClick={() => {
                              const reason = prompt(
                                "Reason for blocking " + t.id,
                              );
                              if (reason !== null)
                                act(
                                  "slots/block",
                                  { slot: t.id, date, reason },
                                  "POST",
                                );
                            }}
                          >
                            Block
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
            </React.Fragment>
          ))
      )}
    </>
  );
}
export default function Admin({ run, logout }) {
  const [page, go] = useState(0),
    [version, reload] = useState(0),
    [modal, open] = useState(),
    [message, notify] = useState("");
  const [data, error] = useData("admin/dashboard", version);
  const [q, search] = useState(""),
    [bookingStatus, setBookingStatus] = useState("Pending"),
    [shift, setShift] = useState(""),
    [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [wise, group] = useState(false);
  const act = (path, p = {}, method = "PATCH") =>
    run(async () => {
      await api("admin/" + path, p, method);
      if (!path.startsWith("attendance/")) open(null);
      reload(version + 1);
      notify("Changes saved");
      setTimeout(() => notify(""), 3000);
    });
  const view = (c) => open({ title: "Student profile", c }),
    review = (b) => open({ title: "Booking request", b });
  const navigate = (i) => {
    go(i);
    search("");
    setBookingStatus("Pending");
    setShift("");
    setStatus("");
    setFrom(i === 4 ? today() : "");
    setTo(i === 4 ? today() : "");
  };
  if (!data) return <Wait error={error} />;
  const { summary, students, requests } = data;
  const match = (p) =>
    [p.fullName, p.phoneNumber, p.studentCode, p.requestCode]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  const within = (a, b = a) => (!from || b >= from) && (!to || a <= to);
  const filters = (
    <div className="row record-filters">
      <input
        placeholder="Search name, mobile or ID"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {page !== 1 && (
        <>
          <Filter
            label="shifts"
            value={shift}
            set={setShift}
            options={shifts}
          />
          <Filter
            label="statuses"
            value={status}
            set={setStatus}
            options={
              page === 2
                ? ["Active", "Cancelled", "Completed", "Archived"]
                : ["Present", "Absent", "Pending", "Cancelled"]
            }
          />
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </>
      )}
    </div>
  );
  const entries = students
    .flatMap((c) => c.days.map((d) => ({ ...d, c })))
    .filter((d) =>
      page === 0
        ? d.scheduledDate === today() && d.status === "Reserved"
        : match(d.c.student) &&
          within(d.scheduledDate) &&
          (!shift || d.slot.shift === shift) &&
          (!status || d.entry.status === status),
    )
    .sort(
      (a, b) =>
        (wise ? a.c.student.fullName.localeCompare(b.c.student.fullName) : 0) ||
        a.scheduledDate.localeCompare(b.scheduledDate) ||
        a.slotId.localeCompare(b.slotId),
    );
  const headings = "Student|Student ID|Date|Shift|Slot|Day|Status|Entry (IST)";
  const rows = entries.map((d) => [
    d.c.student.fullName,
    d.c.student.studentCode,
    d.scheduledDate,
    d.slot.shift,
    range(d.slot),
    d.entry.dayNumber,
    d.entry.status,
    stamp(d.entry.entryTimestamp),
  ]);
  const finished = entries.filter((d) =>
    ["Absent", "Present"].includes(d.entry.status),
  );
  return (
    <div className="admin">
      <aside>
        {pages.map((p, i) => (
          <button
            key={p}
            className={i === page ? "" : "ghost"}
            onClick={() => navigate(i)}
          >
            {p}
          </button>
        ))}
        <button onClick={logout}>Logout</button>
      </aside>
      <section>
        <h2>{pages[page]}</h2>
        {message && <Badge value={message} />}
        {page === 0 && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(summary).map(([k, v]) => (
                <div className="bg-slate-50 p-4 rounded-xl" key={k}>
                  {k}
                  <h2>{v}</h2>
                </div>
              ))}
            </div>
            <h3>Today’s training · {fmt(today())}</h3>
            <Table headers={headings} rows={rows} />
            <h3>Recent requests</h3>
          </>
        )}
        {page === 1 && (
          <div className="row" role="group" aria-label="Booking status">
            {["Pending", "Approved", "Rejected"].map((state) => (
              <button
                key={state}
                aria-pressed={bookingStatus === state}
                className={bookingStatus === state ? "" : "ghost"}
                onClick={() => setBookingStatus(state)}
              >
                {state}
                <span className={"badge " + state}>
                  {
                    requests.filter((b) => b.status === state && match(b))
                      .length
                  }
                </span>
              </button>
            ))}
          </div>
        )}
        {[1, 2, 4].includes(page) && filters}
        {page < 2 && (
          <Table
            headers="Request ID|Name|Mobile|Shift|Time|Start|Submitted (IST)|Status|Actions"
            rows={requests
              .filter((b) => match(b) && (!page || b.status === bookingStatus))
              .slice(0, page ? undefined : 5)
              .map((b) => [
                b.requestCode,
                b.fullName,
                b.phoneNumber,
                b.slot.shift,
                range(b.slot),
                fmt(b.requestedStartDate),
                stamp(b.createdAt),
                <Badge value={b.status} />,
                <button onClick={() => review(b)}>View request</button>,
              ])}
          />
        )}
        {page === 2 && (
          <Table
            headers="Student ID|Name|Mobile|Shift|Time|Start|End|Present|Status|Actions"
            rows={students
              .filter(
                (c) =>
                  match(c.student) &&
                  within(c.startDate, c.endDate) &&
                  (!shift || c.slot.shift === shift) &&
                  (status === "Archived"
                    ? c.archived
                    : !c.archived && (!status || status === c.status)),
              )
              .map((c) => [
                c.student.studentCode,
                c.student.fullName,
                c.student.phoneNumber,
                c.slot.shift,
                range(c.slot),
                fmt(c.startDate),
                fmt(c.endDate),
                count(c, "Present") + "/15",
                <Badge value={c.status} />,
                <button onClick={() => view(c)}>View Student</button>,
              ])}
          />
        )}
        {page === 3 && <Timetable {...{ act, view, students, version }} />}
        {page === 4 && (
          <>
            <div className="row">
              <button
                onClick={() => {
                  group(!wise);
                  setFrom(wise ? today() : "");
                  setTo(wise ? today() : "");
                }}
              >
                {wise ? "Daily view" : "Group by student"}
              </button>
              <button onClick={() => csv([headings.split("|"), ...rows])}>
                Export CSV
              </button>
              <strong>
                Attendance{" "}
                {finished.length
                  ? Math.round(
                      (100 *
                        finished.filter((d) => d.entry.status === "Present")
                          .length) /
                        finished.length,
                    ) + "%"
                  : "—"}
              </strong>
            </div>
            <Table headers={headings} rows={rows} />
          </>
        )}
        {page === 5 && <Settings key={version} act={act} run={run} />}
      </section>
      {modal && (
        <Modal title={modal.title} close={() => open(null)}>
          {modal.b ? (
            <Review b={modal.b} act={act} />
          ) : (
            <Profile
              c={students.find((c) => c.id === modal.c.id) || modal.c}
              act={act}
            />
          )}
        </Modal>
      )}
    </div>
  );
}
