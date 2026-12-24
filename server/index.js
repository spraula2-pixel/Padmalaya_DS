import app from "./app.js";
import { refresh } from "./domain.js";
await refresh();
setInterval(() => refresh().catch((e) => console.error(e.code)), 30000);
app.listen(
  process.env.PORT || 3000,
  process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
  () => console.log("Padmalaya API ready"),
);
