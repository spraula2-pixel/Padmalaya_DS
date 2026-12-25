import React, { useState, useEffect } from "react";
import dayjs from "dayjs";
import { X, Sun, Sunrise } from "lucide-react";
export const clock = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 16).replace("T", " ");
export const today = () => clock().slice(0, 10);
export const add = (d, n) => dayjs(d).add(n, "day").format("YYYY-MM-DD");
export const fmt = (d) => (d ? dayjs(d).format("DD MMM YYYY") : "—");
export const time = (t) => dayjs("2000-01-01T" + t).format("hh:mm A");
export const entryTime = (t) =>
  t ? dayjs("2000-01-01T" + t).format("hh:mm:ss A") : "—";
export const range = (s) => time(s.startTime) + " – " + time(s.endTime);
export const stamp = (t) =>
  t
    ? new Date(Date.parse(t) + 19800000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " ")
    : "—";
export async function api(
  path,
  body,
  method = body ? "POST" : "GET",
  background = false,
) {
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Padmalaya": "1",
      "X-Background": background ? "1" : "0",
    },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Please try again");
  return j.data;
}
export function useData(path, version = 0) {
  const [data, set] = useState(),
    [err, error] = useState("");
  useEffect(() => {
    let active = true;
    async function load(background = false) {
      try {
        const d = await api(path, undefined, "GET", background);
        if (active) {
          set(d);
          error("");
        }
      } catch (e) {
        if (active) {
          if (e.message === "Sign in again") location.reload();
          error(e.message);
        }
      }
    }
    if (path !== "admin/dashboard") set(undefined);
    load();
    const timer = setInterval(
      () => load(true),
      path === "student/profile" ? 5000 : 15000,
    );
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, version]);
  return [data, err];
}
export const Wait = ({ error }) =>
  error ? (
    <p role="alert">{error}</p>
  ) : (
    <div className="animate-pulse bg-slate-100 h-28 rounded-xl" />
  );
export function Modal({ title, close, children }) {
  return (
    <div className="shade" onKeyDown={(e) => e.key === "Escape" && close()}>
      <section role="dialog" aria-modal="true" aria-label={title}>
        <div className="row justify-between">
          <h2>{title}</h2>
          <button aria-label="Close" className="ghost" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export const Badge = ({ value }) => (
  <span className={"badge " + value}>{value}</span>
);
export const shifts = ["Morning", "Evening"];
export function Slots({ date, onDate, slot, select, end, exclude }) {
  const [shift, set] = useState(slot >= "14" ? "Evening" : "Morning");
  const [slots, err] = useData(
    "slots/availability?date=" +
      date +
      (end ? "&end=" + end : "") +
      (exclude ? "&exclude=" + exclude : ""),
  );
  return (
    <>
      <div className="row justify-between slot-controls">
        <div className="tabs">
          {shifts.map((s, i) => (
            <button
              key={s}
              className={shift === s ? "on" : ""}
              onClick={() => {
                set(s);
                select("");
              }}
            >
              {i ? <Sunrise /> : <Sun />}
              {s}
            </button>
          ))}
        </div>
        <label>
          Start date
          <input
            type="date"
            min={today()}
            value={date}
            onChange={(e) => {
              if (e.target.value) {
                onDate(e.target.value);
                select("");
              }
            }}
          />
        </label>
      </div>
      <p>
        {fmt(date)} – {fmt(end || add(date, 14))} ·{" "}
        {end ? "Remaining days" : "15 days"} · 30 min daily · IST
      </p>
      {!slots ? (
        <Wait error={err} />
      ) : (
        <div className="slot-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {slots
            .filter((s) => s.shift === shift)
            .map((s) => (
              <button
                key={s.id}
                title={s.status}
                className={"slot " + (slot === s.id ? "Selected" : s.status)}
                disabled={["Unavailable", "Booked"].includes(s.status)}
                onClick={() => select(s.id)}
              >
                {range(s)}
              </button>
            ))}
        </div>
      )}
      <div className="row text-xs">
        {["Available", "Booked", "Pending", "Unavailable", "Selected"].map(
          (value) => (
            <Badge key={value} value={value} />
          ),
        )}
      </div>
    </>
  );
}
export function Table({ headers, rows }) {
  const columns = headers.split("|");
  return rows.length ? (
    <div className="records overflow-x-auto" data-first={columns[0]}>
      <table>
        <thead>
          <tr>
            {columns.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j} data-label={columns[j]}>
                  <div>{x}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No records to show.</p>
  );
}
