import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
import readline from "node:readline";
import { Writable } from "node:stream";
let password = process.env.ADMIN_PASSWORD;
if (!password && process.stdin.isTTY) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: new Writable({
      write(chunk, encoding, next) {
        next();
      },
    }),
    terminal: true,
  });
  const ask = (prompt) =>
    new Promise((resolve) => {
      process.stdout.write(prompt);
      rl.question("", (answer) => {
        process.stdout.write("\n");
        resolve(answer);
      });
    });
  password = await ask("New admin password (hidden, minimum 14 characters): ");
  const confirm = await ask("Repeat password: ");
  rl.close();
  if (password !== confirm) throw Error("Passwords do not match");
}
if (!password || password.length < 14 || Buffer.byteLength(password) > 72)
  throw Error(
    "Provide ADMIN_PASSWORD (14 characters minimum, 72 bytes maximum)",
  );
const passwordHash = await bcrypt.hash(password, 12);
await db.$transaction([
  db.admin.upsert({
    where: { id: "owner" },
    update: { passwordHash },
    create: { id: "owner", passwordHash },
  }),
  db.session.deleteMany({ where: { role: "admin" } }),
]);
await db.$disconnect();
console.log("Admin password configured");
