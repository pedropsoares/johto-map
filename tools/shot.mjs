// Abre o SPA no Chrome headless, coleta erros de console e tira prints.
import puppeteer from "puppeteer-core";

const OUT = process.argv[2] ?? ".";
const URL_BASE = process.env.BASE ?? "http://localhost:8123";

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
  args: ["--force-device-scale-factor=1"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

const problems = [];
page.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text()));
page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
page.on("requestfailed", (r) => problems.push("net: " + r.url() + " " + r.failure()?.errorText));
page.on("response", (r) => r.status() >= 400 && problems.push(`http ${r.status()}: ${r.url()}`));

await page.goto(URL_BASE, { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: `${OUT}/01-overview.png` });

const stats = await page.evaluate(() => ({
  markers: document.querySelectorAll(".mk").length,
  items: document.querySelectorAll(".item").length,
  chips: [...document.querySelectorAll(".chip")].map((c) => c.textContent.trim()),
  tiles: document.querySelectorAll(".leaflet-tile-loaded").length,
}));

// busca por um Pokémon
await page.type("#q", "Heracross");
await new Promise((r) => setTimeout(r, 400));
const search = await page.evaluate(() =>
  [...document.querySelectorAll(".item")].map((i) => i.textContent.replace(/\s+/g, " ").trim())
);
await page.screenshot({ path: `${OUT}/02-search.png` });

// abre um detalhe e dá zoom máximo
await page.click(".item");
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${OUT}/03-detail.png` });
const detail = await page.evaluate(() => document.querySelector("#detail h2")?.textContent);

await page.click("#d-zoom");
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${OUT}/04-maxzoom.png` });

// mobile
const m = await browser.newPage();
await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await m.goto(URL_BASE, { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 1500));
await m.screenshot({ path: `${OUT}/05-mobile.png` });

console.log(JSON.stringify({ stats, search, detail, problems }, null, 2));
await browser.close();
