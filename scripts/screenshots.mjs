import { chromium } from "playwright";

const BASE = "http://localhost:3100";
const OUT = process.argv[2] ?? ".";

const browser = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  colorScheme: "dark",
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));

async function shot(path, name, fullPage = false) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

await shot("/login", "01-login");
await shot("/today", "02-today", true);

// Check off a few items → partial state
const boxes = page.getByRole("checkbox");
const count = await boxes.count();
for (let i = 0; i < Math.min(3, count); i++) {
  await boxes.nth(i).click();
  await page.waitForTimeout(180);
}
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/03-today-partial.png` });

// Check everything → overall streak bump + glow
for (let i = 3; i < count; i++) {
  await boxes.nth(i).click();
  await page.waitForTimeout(90);
}
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/04-today-complete.png`, fullPage: true });

await shot("/style", "05-style");
await shot("/skin", "06-skin");
await shot("/fitness", "07-fitness");
await shot("/nutrition", "08-nutrition");
await shot("/settings", "09-settings", true);

await browser.close();

if (errors.length) {
  console.log("CONSOLE ERRORS:");
  for (const e of errors) console.log(" -", e);
  process.exit(1);
}
console.log("done, no console errors");
