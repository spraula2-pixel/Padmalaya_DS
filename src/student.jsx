import React, { useState } from "react";
import {
  Slots,
  Wait,
  useData,
  api,
  fmt,
  time,
  entryTime,
  stamp,
  range,
  add,
  today,
  Badge,
  Table,
} from "./ui";
const fields = {
  fullName: "Full name",
  phoneNumber: "Mobile number",
  alternatePhone: "Alternate mobile",
  email: "Email address",
  dateOfBirth: "Date of birth",
  address: "Address",
};
export function Details({ p }) {
  return (
    <dl>
      {Object.entries(fields).map(([k, label]) => (
        <div key={k}>
          <dt>{label}</dt>
          <dd>{p[k] || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Form({ p, set, edit, verify }) {
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      {Object.entries(fields)
        .filter(
          ([k]) =>
            !(edit && k === "phoneNumber") &&
            (!verify || ["fullName", "phoneNumber"].includes(k)),
        )
        .map(([k, label]) => {
          const mobile = ["phoneNumber", "alternatePhone"].includes(k),
            required = ["fullName", "phoneNumber", "address"].includes(k);
          return (
            <label className={k === "address" ? "sm:col-span-2" : ""} key={k}>
              {label}
              {required ? " *" : " (optional)"}
              <input
                name={k}
                value={p[k] || ""}
                onChange={(e) => set({ ...p, [k]: e.target.value })}
                required={required}
                minLength={k === "address" ? 3 : 2}
                maxLength={k === "address" ? 500 : 100}
                type={
                  mobile
                    ? "tel"
                    : k === "email"
                      ? "email"
                      : k === "dateOfBirth"
                        ? "date"
                        : "text"
                }
                max={k === "dateOfBirth" ? today() : undefined}
                pattern={mobile ? "(?:[+]?91|0)?[6-9][0-9]{9}" : undefined}
                title={mobile ? "Enter a 10-digit Indian mobile number" : ""}
              />
            </label>
          );
        })}
    </div>
  );
}
export function Booking({ initial, run, close }) {
  const [p, set] = useState({}),
    [date, onDate] = useState(initial.date),
    [slot, select] = useState(initial.slot),
    [step, next] = useState(1),
    [result, done] = useState();
  if (result)
    return (
      <>
        <Badge value="Pending" />
        <h3>Request ID {result.requestCode}</h3>
        <p>
          Your booking request has been submitted successfully. Please wait for
          approval from Padmalaya Driving Training School.
        </p>
        <button onClick={close}>Done</button>
      </>
    );
  return (
    <>
      <p>
        Step {step} of 3 ·{" "}
        {
          [
            "Personal information",
            "Training preferences",
            "Review and confirm",
          ][step - 1]
        }
      </p>
      <progress value={step} max="3" />
      {step === 1 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            next(2);
          }}
        >
          <Form {...{ p, set }} />
          <button>Continue</button>
        </form>
      ) : step === 2 ? (
        <>
          <Slots {...{ date, onDate, slot, select }} />
          <div className="row">
            <button className="ghost" onClick={() => next(1)}>
              Back
            </button>
            <button disabled={!slot} onClick={() => next(3)}>
              Review booking
            </button>
          </div>
        </>
      ) : (
        <>
          <Details p={p} />
          <h3>
            {slot < "12" ? "Morning" : "Evening"} · {time(slot)} IST
          </h3>
          <p>
            {fmt(date)} – {fmt(add(date, 14))} · 15 days · 30 min daily
          </p>
          <div className="row">
            <button className="ghost" onClick={() => next(1)}>
              Edit Details
            </button>
            <button
              onClick={() =>
                run(async () =>
                  done(await api("bookings", { ...p, date, slot })),
                )
              }
            >
              Submit Booking Request
            </button>
          </div>
        </>
      )}
    </>
  );
}
export function Verify({ run, success }) {
  const [p, set] = useState({});
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await api("students/verify", p);
          success();
        });
      }}
    >
      <Form {...{ p, set }} verify />
      <button>View My Details</button>
    </form>
  );
}
export const count = (c, status) =>
  c.days.filter((d) => d.entry.status === status).length;
export function History({ c, check, enteredToday, markPresent }) {
  const next = c.days.find(
    (d) => d.entry.status === "Pending" && d.scheduledDate >= today(),
  );
  const canEnter =
    check &&
    !enteredToday &&
    c.status === "Active" &&
    (next || c.endDate < today());
  const present = count(c, "Present"),
    miss = count(c, "Absent"),
    pct = Math.round((present * 100) / 15);
  return (
    <>
      <h3>
        {c.student.fullName} · {c.student.studentCode}
      </h3>
      <p>
        {fmt(c.startDate)} – {fmt(c.endDate)} · {c.status} · {c.slot.shift} ·{" "}
        {range(c.slot)} IST
      </p>
      <progress max="15" value={present} />
      <p>
        {present} of 15 completed ({pct}%) · {miss} missed ·{" "}
        {c.status === "Cancelled" ? 0 : 15 - present} remaining
      </p>
      {c.bill && (
        <article className="bill rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="row justify-between">
            <h2>Training bill</h2>
            <strong>#{String(c.bill.id).padStart(6, "0")}</strong>
          </div>
          <h3>Padmalaya Driving Training School</h3>
          <p>
            Issued {fmt(stamp(c.bill.issuedAt).split(" ")[0])} ·{" "}
            {c.bill.studentName}
          </p>
          <p>Student ID {c.bill.studentCode}</p>
          <div className="row justify-between border-y py-4">
            <strong>Driving course · 15 sessions completed</strong>
            <h2>₹{c.bill.amount.toLocaleString("en-IN")}</h2>
          </div>
          <button onClick={() => window.print()}>Print / Save PDF</button>
        </article>
      )}
      {check &&
        !c.bill &&
        (enteredToday ? (
          <p role="status">
            Attendance recorded today. One entry per day (IST).
          </p>
        ) : canEnter ? (
          <div className="row">
            <button onClick={check}>Mark Entry</button>
            <p>Session {present + 1} of 15 · Once per day, anytime (IST)</p>
          </div>
        ) : null)}
      <Table
        headers="Day|Entry date|Time slot|Entry time (IST)|Status|Action"
        rows={c.days.map(({ scheduledDate: d, slot: s, entry: a }) => {
          const t = stamp(a.entryTimestamp),
            upcoming = d > today() && !(canEnter && next?.entry.id === a.id);
          return [
            a.dayNumber,
            a.entryTimestamp ? fmt(t.split(" ")[0]) : "—",
            a.dayNumber > 15 ? "Makeup" : range(s),
            entryTime(t.split(" ")[1]),
            <Badge
              value={upcoming && a.status === "Pending" ? "Upcoming" : a.status}
            />,
            markPresent &&
            (a.status === "Present" ||
              (c.status === "Active" &&
                ["Pending", "Absent"].includes(a.status))) ? (
              <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-5 h-5 min-h-0 accent-emerald-700"
                  aria-label={"Present for day " + a.dayNumber}
                  checked={a.status === "Present"}
                  disabled={a.status === "Present"}
                  onChange={() => markPresent(a.id)}
                />
                Present
              </label>
            ) : a.status === "Present" ? (
              "Locked"
            ) : (
              "—"
            ),
          ];
        })}
      />
      <p>
        {markPresent
          ? "Check Present to record a session immediately. Saved entries are locked."
          : "Attendance includes student check-ins and entries recorded by the school."}
      </p>
    </>
  );
}
export function Student({ run, logout }) {
  const [version, reload] = useState(0),
    [b, error] = useData("student/profile", version),
    [p, set] = useState();
  if (!b) return <Wait error={error} />;
  return (
    <section>
      <div className="row justify-between">
        <h2>My training</h2>
      </div>
      <div className="row request-reference">
        <Badge value={b.status} /> Request {b.requestCode}
      </div>
      {b.records.length > 1 && (
        <label>
          My requests
          <select
            value={b.id}
            onChange={(e) => {
              const id = e.target.value;
              run(async () => {
                await api("student/select", { id });
                set(null);

                reload(version + 1);
              });
            }}
          >
            {b.records.map((r) => (
              <option key={r.id} value={r.id}>
                {fmt(r.requestedStartDate)} · {r.status} · {r.requestCode}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>{b.rejectionReason}</p>
      {p ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { phoneNumber, ...data } = p;
              await api("student/profile", data, "PATCH");
              set(null);
              reload(version + 1);
            });
          }}
        >
          <Form {...{ p, set }} edit />
          <button>Save details</button>{" "}
          <button className="ghost" type="button" onClick={() => set(null)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <Details p={b.personalDetails} />
          <div className="row">
            <button onClick={() => set(b.personalDetails)}>Edit details</button>
          </div>
        </>
      )}
      {b.course ? (
        <History
          c={b.course}
          enteredToday={b.enteredToday}
          check={() =>
            run(async () => {
              if (confirm("Confirm Entry for this session?")) {
                await api("student/attendance/check-in", {});
                reload(version + 1);
              }
            })
          }
        />
      ) : (
        <p>
          {fmt(b.requestedStartDate)} – {fmt(b.requestedEndDate)} ·{" "}
          {range(b.slot)} IST
        </p>
      )}
    </section>
  );
}
