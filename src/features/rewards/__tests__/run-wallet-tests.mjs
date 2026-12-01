import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

// Use the locked toolchain; no additional test dependencies are required.
const jiti = createJiti(import.meta.url, {
  alias: { "@": fileURLToPath(new URL("../../../", import.meta.url)) },
  jsx: { runtime: "automatic" },
});
await jiti.import("./wallet.test.ts");
await jiti.import("./wallet-view.test.ts");
await jiti.import("./wallet-local.test.ts");
