import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, {
  alias: { "@": fileURLToPath(new URL("../../../", import.meta.url)) },
  jsx: { runtime: "automatic" },
});
await jiti.import("./reservations.test.ts");

await jiti.import("./reservations-local.test.ts");
