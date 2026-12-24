import "./index.js";
import { createServer } from "vite";
const vite = await createServer({ server: { strictPort: true } });
await vite.listen();
vite.printUrls();
