import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  UserRound,
  ChevronDown,
  CalendarPlus,
  ArrowRight,
  ClipboardList,
  Eye,
  EyeOff,
  Sun,
  Sunset,
  CalendarDays,
  Phone,
  MapPin,
  Clock3,
} from "lucide-react";
import { api, useData, Modal, Slots, today, add } from "./ui";
import { Student, Verify, Booking } from "./student";
import Admin from "./admin";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./style.css";
function App() {
  const clicks = React.useRef([]);
  function handleProfile() {
    const now = performance.now();
    clicks.current = clicks.current.filter((t) => now - t <= 1200);
    clicks.current.push(now);
    if (menu || clicks.current.length === 3) {
      clicks.current = [];
      toggle(!menu);
    }
  }
  const [mode, set] = useState("Home"),
    [modal, open] = useState(""),
    [menu, toggle] = useState(false),
    [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [visible, show] = useState(false);
  const [date, onDate] = useState(add(today(), 1)),
    [slot, select] = useState(""),
    [settings] = useData("settings", mode);
  const close = () => {
    open("");
    show(false);
  };
  const enter = (m) => {
    set(m);
    close();
    window.scrollTo(0, 0);
  };
  const run = async (fn) => {
    if (busy) return;
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say(e.message);
      if (e.message === "Sign in again") enter("Home");
    } finally {
      wait(false);
    }
  };
  const logout = () =>
    run(async () => {
      await api(mode.toLowerCase() + "/logout", {});
      enter("Home");
    });
  return (
    <>
      <header>
        <div className="wrap row justify-between">
          <div className="brand row">
            {settings?.logo ? (
              <img src={settings.logo} alt="School logo" />
            ) : (
              <span
                className="school-emblem"
                role="img"
                aria-label="Padmalaya school logo"
              />
            )}
            <div>
              Padmalaya<small>Driving Training School</small>
            </div>
          </div>
          {mode === "Home" ? (
            <>
              <nav>
                <a href="#home">Home</a>
                <a href="#slots">Slot Availability</a>
                <a href="#contact">Contact</a>
              </nav>
              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    clicks.current = [];
                    toggle(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") toggle(false);
                }}
              >
                <button
                  className="profile touch-manipulation select-none"
                  aria-label="Profile"
                  aria-expanded={menu}
                  onClick={handleProfile}
                >
                  <UserRound />
                  <ChevronDown size={15} />
                </button>
                {menu && (
                  <button
                    className="menu"
                    onClick={() => {
                      toggle(false);
                      open("Admin Login");
                    }}
                  >
                    Admin Login
                  </button>
                )}
              </div>
            </>
          ) : (
            <button className="ghost" onClick={logout}>
              Logout
            </button>
          )}
        </div>
      </header>
      <main className="wrap" id="home">
        {mode === "Home" ? (
          <>
            <div className="hero">
              <div>
                <div className="eyebrow">
                  <span /> STUDENT PORTAL
                </div>
                <h1>
                  Welcome to
                  <br />
                  Padmalaya<span>.</span>
                </h1>
                <p>
                  Book your driving lessons and track your training in one
                  place.
                </p>
                <div className="row">
                  <CalendarDays />
                  15-day course <i /> <Clock3 />
                  30 min daily
                </div>
              </div>
            </div>
            <div className="actions">
              {[
                [
                  "New Booking",
                  "Register for a new 15-day driving training course.",
                  CalendarPlus,
                ],
                [
                  "See My Details",
                  "View your training schedule, personal information and daily attendance.",
                  ClipboardList,
                ],
              ].map(([title, desc, Icon]) => (
                <button key={title} onClick={() => open(title)}>
                  <b>
                    <Icon />
                  </b>
                  <div>
                    <h2>{title}</h2>
                    <p>{desc}</p>
                  </div>
                  <ArrowRight />
                </button>
              ))}
            </div>
            <section id="slots">
              <div className="row justify-between">
                <h2>Slot Availability</h2>
                <div className="row shifts">
                  <Sun />5 AM – 11 AM <Sunset />2 PM – 6 PM
                </div>
              </div>
              <Slots {...{ date, onDate, slot, select }} />
              {slot && (
                <button onClick={() => open("New Booking")}>
                  Book selected slot <ArrowRight />
                </button>
              )}
            </section>
            <footer id="contact">
              <h3>Contact the school admin</h3>
              <div className="row">
                {settings?.contact?.split(",").map((number) => {
                  const digits = number.replace(/\D/g, "");
                  return (
                    <a
                      key={number}
                      className="row font-semibold hover:underline"
                      href={
                        "tel:" +
                        (digits.length === 10
                          ? "+91"
                          : number.trim().startsWith("+")
                            ? "+"
                            : "") +
                        digits
                      }
                    >
                      <Phone />
                      {number.trim()}
                    </a>
                  );
                })}
                {settings?.address && (
                  <div className="flex items-center gap-2">
                    <MapPin />
                    {settings.address}
                  </div>
                )}
                {settings?.fees && <p>Course fees · {settings.fees}</p>}
                {!settings?.address && !settings?.contact && (
                  <p>Contact details have not been published.</p>
                )}
              </div>
            </footer>
          </>
        ) : mode === "Student" ? (
          <Student {...{ run, logout }} />
        ) : (
          <Admin {...{ run, logout }} />
        )}
      </main>
      {modal && (
        <Modal title={modal} close={close}>
          {modal === "New Booking" ? (
            <Booking initial={{ slot, date }} {...{ run, close }} />
          ) : modal === "See My Details" ? (
            <Verify run={run} success={() => enter("Student")} />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const password = e.target.password.value;
                run(async () => {
                  await api("admin/login", { password });
                  enter("Admin");
                });
              }}
            >
              <label>
                Password
                <div className="row flex-nowrap">
                  <input
                    name="password"
                    type={visible ? "text" : "password"}
                    required
                    autoFocus
                  />
                  <button
                    type="button"
                    aria-label="Toggle password"
                    className="ghost"
                    onClick={() => show(!visible)}
                  >
                    {visible ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </label>
              <div className="row">
                <button>Login</button>
                <button type="button" className="ghost" onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      {busy && <div className="busy">Working…</div>}
      {notice && (
        <button role="alert" className="toast" onClick={() => say("")}>
          {notice} ×
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
