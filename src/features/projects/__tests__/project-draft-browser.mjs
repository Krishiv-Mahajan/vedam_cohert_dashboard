// Set INVENTORY_BROWSER_TOOLS to the same external tooling as the rewards browser tests.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const requireTool = createRequire(
  resolve(process.env.INVENTORY_BROWSER_TOOLS, "package.json"),
);
const { chromium } = requireTool("playwright");
const { build } = requireTool("esbuild");
const bundle = await build({
  stdin: {
    contents: `
      import { createRoot } from "react-dom/client";
      import { ProjectDraftForm } from "./src/features/projects/project-draft-form";
      const root = createRoot(document.getElementById("root"));
      window.renderDraft = id => root.render(<ProjectDraftForm id={id} cohorts={[{id:"c",name:"Cohort"}]} />);
      window.renderDraft("first");
    `,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
  plugins: [
    {
      name: "interrupted-save",
      setup(builder) {
        builder.onResolve({ filter: /^\.\/save-project-draft$/ }, () => ({
          path: "save",
          namespace: "test",
        }));
        builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents: `export async function saveProjectDraft(_, form) {
          (window.calls ??= []).push(Object.fromEntries(form));
          window.renderDraft("second");
          if(window.calls.length === 1) throw new TypeError("Network error");
          return "Check the draft fields and try again.";
        }`,
        }));
      },
    },
  ],
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const name = page.getByLabel("Project name");
  await name.fill("Cohort project");
  const save = page.getByRole("button", { name: "Save draft" });
  await save.click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Check your connection" })
    .waitFor();
  assert.equal(await name.inputValue(), "Cohort project");
  await save.click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Check the draft fields" })
    .waitFor();
  const calls = await page.evaluate(() => window.calls);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(calls[1].id, "first");
  assert.equal(calls[1].name, "Cohort project");
} finally {
  await browser.close();
}
