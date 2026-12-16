import { existsSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE } from "../config";
import { admin, person, school, userWithRole, type Client } from "./client";

const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const PAGES = ["/dashboard", "/map", "/reports", "/reports?report=employment", "/students", "/students/new", "/generations", "/programs", "/programs?tab=classes", "/academics", "/academics?tab=curriculum", "/academics?tab=grading", "/results", "/careers", "/careers?tab=internships", "/import-export", "/import-export?tab=export", "/import-export?tab=history", "/settings", "/settings?tab=users", "/settings?tab=roles", "/settings?tab=geography", "/settings?tab=audit"];

describe.skipIf(!executablePath)("in a browser", () => {
  let browser: Browser, a: Client, s: Awaited<ReturnType<typeof school>>, studentId: string;
  const problems: string[] = [];
  const open = async (c: Client, width: number, height = 800, extra: Parameters<Browser["newContext"]>[0] = {}): Promise<[BrowserContext, Page]> => {
    const context = await browser.newContext({ viewport: { width, height }, ...extra });
    const [name, value] = c.cookie.split("=");
    await context.addCookies([{ name, value, url: BASE }]);
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`${page.url()}: ${m.text()}`); });
    return [context, page];
  };
  const choose = async (page: Page, label: string, option: string) => {
    await page.getByRole("combobox", { name: label }).or(page.getByRole("button", { name: label })).first().click();
    await page.getByRole("option", { name: option }).first().click();
  };
  beforeAll(async () => {
    browser = await chromium.launch({ executablePath });
    a = await admin();
    s = await school(a, 2026, "BRW");
    studentId = (await a.post("/students", person(s.generationId, { programId: s.programId, permanent: { provinceCode: "02" } }))).id;
  });
  afterAll(() => browser?.close());

  it.each([360, 768, 1280])("fits every page at %i pixels without errors", async (width) => {
    const [context, page] = await open(a, width);
    for (const path of [...PAGES, `/students/${studentId}`, `/students/${studentId}/edit`, `/generations/${s.generationId}`]) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
      expect(await page.getByRole("heading", { level: 1 }).count(), path).toBe(1);
    }
    expect(problems).toEqual([]);
    await context.close();
  }, 180_000);

  it("signs in, refuses a wrong password and returns to login after sign-out", async () => {
    const u = await userWithRole(a, "Read-only Staff", "browser@test.local");
    const page = await browser.newPage();
    await page.goto(`${BASE}/students`);
    await page.waitForURL("**/login**");
    await page.fill("input[type=email]", u.email); await page.fill("input[type=password]", "wrong");
    await page.click("button[type=submit]");
    await page.getByText("Incorrect email or password").waitFor();
    await page.fill("input[type=password]", u.password); await page.click("button[type=submit]");
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));
    // A read-only user sees no actions they cannot use.
    await page.goto(`${BASE}/students`, { waitUntil: "networkidle" });
    expect(await page.getByRole("link", { name: "Register student" }).count()).toBe(0);
    expect(await page.getByRole("link", { name: "Settings" }).count()).toBe(0);
    await page.close();
  });

  it.each([360, 1280])("answers a visitor who is not signed in at %i pixels", async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 800 } }), page = await context.newPage(), errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(BASE, { waitUntil: "networkidle" });
    const map = page.getByRole("img", { name: /Map of Cambodia/ });
    await map.waitFor();
    // The page is the map: nothing to scroll, and the map takes most of the width.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    expect((await map.boundingBox())!.width).toBeGreaterThan(width * 0.9);
    await page.getByRole("button", { name: "Provinces", exact: true }).click();
    await page.getByRole("button", { name: /Battambang/ }).click();
    await page.getByRole("link", { name: "Search", exact: true }).click();
    await page.getByLabel("Your question").fill("2028 how many male or female students each class");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.getByRole("table").waitFor();
    const answer = page.getByRole("region", { name: "Answer" });
    await answer.getByText("Generation 2028", { exact: true }).waitFor();
    expect(new URL(page.url()).pathname).toBe("/search");
    expect(await map.count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // A follow-up question, then one made in the sentence builder.
    await answer.getByRole("button", { name: "By province", exact: true }).click();
    await answer.getByRole("button", { name: "province", exact: true }).waitFor();
    await choose(page, "Who", "female students");
    expect(await page.getByLabel("Your question").inputValue()).toMatch(/^female students in generation 2028/);
    await page.getByRole("button", { name: "Show answer" }).click();
    await answer.getByRole("button", { name: "class", exact: true }).waitFor();
    // Suggestions work from the keyboard.
    const box = page.getByLabel("Your question");
    await box.fill("students from batt");
    await box.press("ArrowDown"); await box.press("Enter");
    expect(await box.inputValue()).toBe("students from Battambang ");
    await box.press("Escape"); await box.press("Enter");
    await page.waitForURL(/q=students\+from\+Battambang/);
    await answer.getByText("From Battambang").waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await box.fill("how are you?"); await box.press("Enter");
    await page.getByRole("heading", { name: "Hello! Ask me about our students" }).waitFor();
    expect(await page.getByRole("table").count()).toBe(0);
    await page.getByRole("link", { name: "Sign in" }).click();
    await page.waitForURL("**/login");
    expect(errors).toEqual([]);
    await context.close();
  });

  it("registers a student on a phone, through every step", async () => {
    const [context, page] = await open(a, 375, 780, { hasTouch: true, isMobile: true });
    await page.goto(`${BASE}/students/new`, { waitUntil: "networkidle" });
    const next = () => page.getByRole("button", { name: "Continue" }).click();
    await next();
    await page.getByText("Select a gender").first().waitFor();
    await page.getByLabel("Last name (Khmer)").fill("សុខ"); await page.getByLabel("First name (Khmer)").fill("មករា");
    await page.getByLabel("Last name (English)").fill("Sok"); await page.getByLabel("First name (English)").fill("Makara");
    await choose(page, "Gender", "Male");
    await page.getByLabel("Date of birth").fill("2006-02-03");
    await next();
    await choose(page, "Province", "Battambang");
    await next(); await next(); await next();
    await choose(page, "Generation", "2028");
    await next();
    await page.getByRole("button", { name: /^Register/ }).click();
    await page.waitForURL(/\/students\/[0-9a-f-]{36}/);
    await page.getByText("សុខ មករា").first().waitFor();
    await page.getByText("Battambang").first().waitFor();
    await context.close();
  });

  it("imports a file through the wizard", async () => {
    const [context, page] = await open(a, 1280);
    await page.goto(`${BASE}/import-export`, { waitUntil: "networkidle" });
    await page.getByLabel("Student file").setInputFiles({ name: "wizard.csv", mimeType: "text/csv", buffer: Buffer.from("Full name,Sex,DOB,Shoe size\nWizard One,F,01/02/2006,38\nWizard Two,X,01/02/2006,39\n") });
    await page.getByText("Choose the target generation").waitFor();
    await choose(page, "Target generation", "2028");
    await page.getByRole("button", { name: "Check records" }).click();
    await page.getByText("is not a recognised gender").waitFor();
    await page.getByRole("button", { name: "Import 1 student" }).click();
    await page.getByRole("heading", { name: "Import finished" }).waitFor();
    await page.getByRole("link", { name: "View students" }).click();
    await page.getByRole("link", { name: "Wizard One" }).or(page.locator("td", { hasText: "Wizard One" })).first().waitFor();
    await context.close();
  });

  it("enters scores and shows the calculated grade", async () => {
    const { id: courseId } = await a.post("/courses", { code: "BR1", name: "Browser course", description: "" });
    const { id: termId } = await a.post("/terms", { academicYearId: s.y1.academicYearId, name: "Term 1", sequence: 1, startDate: "", endDate: "" });
    const { id } = await a.post("/offerings", { generationYearId: s.y1.id, programId: s.programId, courseId, termId, credits: 3, assessments: [{ name: "Exam", weight: 100, maxScore: 50 }] });
    const [context, page] = await open(a, 1280);
    await page.goto(`${BASE}/results?generationId=${s.generationId}&programId=${s.programId}&course=${id}`, { waitUntil: "networkidle" });
    const cell = page.locator('input[data-cell="t-0-0"]');
    await cell.fill("60");
    expect(await page.getByRole("button", { name: /Save 1 change/ }).isDisabled()).toBe(true);
    await cell.fill("45");
    await page.getByText("90%").first().waitFor();
    await page.getByRole("button", { name: /Save 1 change/ }).click();
    await page.getByRole("button", { name: "Saved" }).waitFor();
    await page.reload({ waitUntil: "networkidle" });
    expect(await cell.inputValue()).toBe("45");
    await context.close();
  });

  it("opens the students behind a province on the map", async () => {
    const [context, page] = await open(a, 1280);
    await page.goto(`${BASE}/map`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Battambang/ }).click();
    await page.getByRole("link", { name: "Open student list" }).click();
    await page.waitForURL(/provinceCode=02/);
    await page.locator("td", { hasText: "Battambang" }).first().waitFor();
    await context.close();
  });
});
