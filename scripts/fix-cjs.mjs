import { readdir, readFile, writeFile } from "node:fs/promises";
await writeFile(
  new URL("../dist/cjs/package.json", import.meta.url),
  JSON.stringify({ type: "commonjs" }) + "\n",
);
for (const file of await readdir(new URL("../dist/cjs/", import.meta.url))) {
  if (!file.endsWith(".js")) continue;
  const path = new URL(`../dist/cjs/${file}`, import.meta.url);
  const text = await readFile(path, "utf8");
  await writeFile(path, text.replaceAll(/require\("(\.\/[^"]+)\.js"\)/g, 'require("$1")'));
}
