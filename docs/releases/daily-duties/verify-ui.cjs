const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: await (
      await import("@sparticuz/chromium")
    ).default.executablePath(),
    args: ["--no-sandbox"],
  });
  try {
    const page = await b.newPage();
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    const btn = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => btn(name).first().click();
    await page.goto(
      "file://" +
        require("path").resolve(process.argv[2] || "./FETS-My-Desk.html"),
    );
    for (const width of [1366, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      for (const s of ["Opening", "Check-in", "Exam session", "Closing"]) {
        await click(s);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          s + " " + width,
        );
        if (s === "Check-in" && width === 1366)
          await page.screenshot({ path: "/tmp/handoff.png" });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await click("Opening");
    await page.locator("summary").first().click();
    assert.ok(await page.getByText(/Open the entrance/).isVisible());
    assert.equal(await btn("My duties").count(), 0);
    assert.equal(await btn("Breaks").count(), 0);
    assert.equal(await page.locator(".fd-journey").count(), 0);
    await click("Log time for Unlock the centre");
    await click("Edit times for Unlock the centre");
    await page.getByLabel("Recorded time 1").fill("07:52");
    await click("Save task");
    assert.equal(
      await btn("Edit times for Unlock the centre").innerText(),
      "7:52 am",
    );
    await click("Check-in");
    await click("Log time for Screen each candidate");
    await click("Edit Screen each candidate");
    await click("Add time");
    await page.getByLabel("Recorded time 2").fill("09:42");
    await click("Save task");
    assert.match(
      await btn("Edit times for Screen each candidate").innerText(),
      /2 logs/,
    );
    await click("Opening");
    await click("Add task");
    await page.locator("dialog input").fill("Prepare spare equipment");
    await page.locator("dialog select").selectOption("1");
    await click("Save task");
    assert.equal(
      await page
        .locator("article")
        .nth(1)
        .getByText("Prepare spare equipment")
        .count(),
      1,
    );
    await click("Edit Prepare spare equipment");
    await page.locator("dialog input").fill("Prepare headset");
    await click("Save task");
    await click("Edit Prepare headset");
    await click("Delete");
    await click("Confirm delete");
    assert.equal(await page.getByText("Prepare headset").count(), 0);
    await page.getByLabel("Assign Front office").selectOption("c");
    assert.equal(await page.getByLabel("Assign Lab").inputValue(), "a");
    await click("Edit Morning break for Front office");
    await page.getByLabel("Start time · IST").fill("10:10");
    assert.ok(await btn("Save break").isDisabled());
    await page.getByLabel("Start time · IST").fill("09:45");
    await click("Save break");
    await click("Start Morning break for Front office");
    await page.locator("dialog select").selectOption("b");
    await click("Start break");
    assert.ok(await btn("Start Lunch break for Admin").isDisabled());
    await click("End break");
    assert.ok(await btn("Start Morning break for Front office").isDisabled());
    await click("Opening");
    await page.getByLabel("Duty date").fill("2027-01-05");
    await page.waitForTimeout(100);
    assert.equal(await btn("Edit times for Unlock the centre").count(), 0);
    await page.getByLabel("Duty date").fill("2027-01-04");
    await page.waitForTimeout(100);
    assert.equal(
      await btn("Edit times for Unlock the centre").innerText(),
      "7:52 am · Anu",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Passed responsive, details, whole team, repeat times, editable breaks, task CRUD, swaps, breaks and date isolation",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
