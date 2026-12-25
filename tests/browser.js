import express from "express";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
export async function browserTest(app) {
  mkdirSync(".local", { recursive: true });
  const server = express()
    .use(express.static("dist"))
    .use(app)
    .listen(5187, "127.0.0.1");
  const browser = await chromium.launch({
    channel: process.env.BROWSER || "msedge",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(4500);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const fill = (key, val) =>
    page.locator('input[name="' + key + '"]').fill(val);
  const check = async (title) => {
    await page
      .getByRole("heading", { name: title, exact: true })
      .first()
      .waitFor();
    for (const width of [320, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            "html,section,aside,.records,.hero,.actions,.slot-grid",
          ),
        )
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName),
      );
      assert.deepEqual(
        overflow,
        [],
        title + " " + width + "px overflow: " + overflow,
      );
    }
  };
  try {
    await page.goto("http://127.0.0.1:5187");
    await page.locator(".slot").first().waitFor();
    await check("New Booking");
    await page.screenshot({ path: ".local/mobile.png" });
    await page.setViewportSize({ width: 1366, height: 940 });
    await page.screenshot({ path: ".local/desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText("New Booking", { exact: true }).click();
    const identity = async () => {
      await fill("fullName", "Browser Test");
      await fill("phoneNumber", "7666666666");
    };
    await identity();
    await fill("address", "Test street");
    await click("Continue");
    await page.locator("[role=dialog] .slot.Available").first().click();
    await check("New Booking");
    await click("Review booking");
    await click("Submit Booking Request");
    await click("Done");
    await page.getByText("See My Details", { exact: true }).click();
    await identity();
    await click("View My Details");
    await check("My training");
    await click("Logout");
    for (let i = 0; i < 2; i++) {
      await click("Profile");
      assert.equal(
        await page.getByRole("button", { name: "Admin Login" }).count(),
        0,
      );
    }
    await click("Profile");
    await click("Admin Login");
    await fill("password", process.env.ADMIN_PASSWORD);
    await click("Login");
    await check("Dashboard");
    for (const name of [
      "Booking Requests",
      "All Students",
      "Slot Management",
      "Attendance Records",
      "Settings",
    ]) {
      await click(name);
      await check(name);
      if (name === "Settings") {
        const next = crypto.randomUUID();
        await fill("currentPassword", process.env.ADMIN_PASSWORD);
        await fill("newPassword", next);
        await fill("confirmPassword", next);
        await click("Change Password");
        await page.getByText(/Admin password changed/).waitFor();
        process.env.ADMIN_PASSWORD = next;
      }
      if (name === "Booking Requests") {
        await page.screenshot({ path: ".local/requests.png" });
        await click("View request");
        await click("Approve");
        await page.getByText("Changes saved").waitFor();
      }
      if (name === "All Students") {
        await click("View Student");
        await check("Student profile");
        for (const day of [5, 3]) {
          const box = page.getByRole("checkbox", {
            name: "Present for day " + day,
            exact: true,
          });
          await box.click();
          await page
            .locator(
              'input[aria-label="Present for day ' +
                day +
                '"]:checked:disabled',
            )
            .waitFor();
        }
        await click("Close");
      }
      if (name === "Slot Management") {
        await click("Calendar");
        await click("Daily view");
      }
    }
    await click("Logout");
    await page.getByText("See My Details", { exact: true }).click();
    await identity();
    await click("View My Details");
    await check("My training");
    await page.locator("tbody tr").nth(14).waitFor();
    assert.equal(await page.locator("tbody tr").count(), 15);
    assert.equal(
      await page.getByRole("columnheader", { name: "Entry date" }).count(),
      1,
    );
    const dates = await page.locator("tbody td:nth-child(2)").allTextContents();
    assert.deepEqual(
      dates.map((d, i) => (d === "—" ? null : i + 1)).filter(Boolean),
      [3, 5],
    );
    assert.equal(await page.getByRole("checkbox").count(), 0);
    page.once("dialog", (dialog) => dialog.accept());
    await click("Mark Entry");
    await page.getByText(/Attendance recorded today/).waitFor();
    await check("My training");
    assert.equal(
      await page.getByRole("button", { name: "Mark Entry" }).count(),
      0,
    );
    assert.equal(await page.getByText("Locked", { exact: true }).count(), 3);
    // Simulate fourteen prior days only in the temporary test schema.
    const { db } = await import("../server/domain.js");
    assert.match(
      new URL(process.env.DATABASE_URL).searchParams.get("schema"),
      /^qa_[a-f0-9]{32}$/,
    );
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'ALTER TABLE "Attendance" DISABLE TRIGGER attendance_guard',
      );
      await tx.$executeRawUnsafe(
        `UPDATE "Attendance" SET status='Present',"dailyPhone"='7666666666',"entryTimestamp"=now()-"dayNumber"*interval '1 day' WHERE "dayNumber"<=14`,
      );
      await tx.$executeRawUnsafe(
        'ALTER TABLE "Attendance" ENABLE TRIGGER attendance_guard',
      );
    });
    assert.equal(await db.bill.count(), 0);
    await click("Logout");
    await page.getByText("See My Details", { exact: true }).click();
    await identity();
    await click("View My Details");
    page.once("dialog", (dialog) => dialog.accept());
    await click("Mark Entry");
    await page.getByText("₹4,000", { exact: true }).waitFor();
    assert.equal(await db.bill.count(), 1);
    assert.equal(
      await db.enrollment.count({ where: { status: "Completed" } }),
      1,
    );
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } catch (e) {
    console.log(
      errors,
      await page
        .locator("body")
        .innerText()
        .then((s) => s.slice(-350)),
    );
    throw e;
  } finally {
    await browser.close();
    server.close();
  }
}
