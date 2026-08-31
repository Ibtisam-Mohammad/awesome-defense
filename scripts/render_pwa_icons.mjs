import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "public", "favicon.svg");
const browser = await chromium.launch();

try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: size, height: size },
    });
    await page.goto(pathToFileURL(source).href);
    await page.evaluate((dimension) => {
      const svg = document.documentElement;
      svg.setAttribute("width", String(dimension));
      svg.setAttribute("height", String(dimension));
      Object.assign(svg.style, {
        display: "block",
        height: "100%",
        width: "100%",
      });
    }, size);
    await page.screenshot({
      path: path.join(root, "public", `pwa-${size}x${size}.png`),
      omitBackground: true,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
