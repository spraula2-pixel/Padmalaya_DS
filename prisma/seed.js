import "dotenv/config";
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const time = (n) =>
  String(Math.floor(n / 2)).padStart(2, "0") + (n % 2 ? ":30" : ":00");
for (let n = 10; n < 36; n++) {
  if (n >= 22 && n < 28) continue;
  const id = time(n);
  await db.timeSlot.upsert({
    where: { id },
    update: {},
    create: {
      id,
      startTime: id,
      endTime: time(n + 1),
      shift: n < 22 ? "Morning" : "Evening",
    },
  });
}
const school = await db.settings.findUnique({where:{id:"school"}});
const data = {
  ...school?.data,
  contact:"9776374444, 9776751111",
  address:"Khodasingi Main Road, Near Printcraft, Berhampur"
};
await db.settings.upsert({where:{id:"school"},create:{id:"school",data},update:{}});
console.log(await db.timeSlot.count(), "slots");
await db.$disconnect();
