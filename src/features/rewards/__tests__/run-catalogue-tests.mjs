import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, {
  alias: { "@": fileURLToPath(new URL("../../../", import.meta.url)) },
  jsx: { runtime: "automatic" },
});
await jiti.import("./catalogue.test.ts");
await jiti.import("./catalogue-view.test.ts");
await jiti.import("./catalogue-local.test.ts");

await jiti.import("./catalogue-import-preview.test.ts");
