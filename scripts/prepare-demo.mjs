import { cp, readFile, readdir } from "node:fs/promises";
const html = await readFile("dist-demo/index.html", "utf8");
if (!html.includes("/assets/"))
  throw new Error("Build the demo before preparing Hosting output.");
const assets = await readdir("dist-demo/assets");
if (!assets.some((file) => /^demoStore-.*\.js$/.test(file)))
  throw new Error(
    "Demo mode is missing. Remove any VITE_DEMO_MODE override and rebuild.",
  );
await cp("labs", "dist-demo/labs", { recursive: true });
console.log(
  "Firebase Hosting demo ready in dist-demo (including original lab pages).",
);
