import { expect, test } from "@playwright/test";

test("loads the catalogue and exposes the curated source", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Awesome Defence" })).toBeVisible();
  await expect(page.getByTestId("result-count")).toContainText("resources");
  await expect(page.getByRole("article").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear search" })).toBeHidden();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const fontFamilies = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    display: getComputedStyle(document.querySelector("#page-title")).fontFamily,
    mono: getComputedStyle(document.querySelector(".eyebrow")).fontFamily,
  }));
  expect(fontFamilies.body).toContain("Inter Variable");
  expect(fontFamilies.display).toContain("Archivo Variable");
  expect(fontFamilies.mono).toContain("Source Code Pro Variable");
  const taxonomy = await page.evaluate(async () => {
    const catalogue = await fetch("./catalog.json").then((response) => response.json());
    return {
      groups: catalogue.groups.length,
      mappedSections: catalogue.sections.every((section) => Boolean(section.groupId)),
    };
  });
  expect(taxonomy).toEqual({ groups: 8, mappedSections: true });
  await expect(page.getByRole("link", { name: "View source", exact: true })).toHaveAttribute(
    "href",
    /github\.com\/Ibtisam-Mohammad\/awesome-defense/,
  );
});

test("workflow data resolves only known resources and evidence sources", async ({ page }) => {
  await page.goto("/?mode=workflows");

  const integrity = await page.evaluate(async () => {
    const catalogue = await fetch("./catalog.json").then((response) => response.json());
    const resourceIds = new Set(catalogue.resources.map((resource) => resource.id));
    const sourceIds = new Set(catalogue.workflowSources.map((source) => source.id));
    const evidenceTypes = new Set(Object.keys(catalogue.evidenceTypes));
    const evidenceRefs = [];
    const evidenceKinds = [];

    const visit = (value) => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        if (key === "evidence" && Array.isArray(child)) evidenceRefs.push(...child);
        else if (key === "evidenceType") evidenceKinds.push(child);
        else visit(child);
      }
    };
    catalogue.workflows.forEach(visit);

    return {
      danglingEvidence: evidenceRefs.filter((id) => !sourceIds.has(id)),
      danglingResources: catalogue.workflows.flatMap((workflow) => (
        workflow.resourceIds.filter((id) => !resourceIds.has(id))
      )),
      handoffsSequential: catalogue.workflows.every((workflow) => (
        workflow.handoffs.every((handoff, index) => (
          handoff.from === workflow.stages[index].id
          && handoff.to === workflow.stages[index + 1].id
        ))
      )),
      sourceCount: catalogue.meta.workflowSourceCount,
      unknownEvidenceTypes: evidenceKinds.filter((type) => !evidenceTypes.has(type)),
      workflowCount: catalogue.meta.workflowCount,
    };
  });

  expect(integrity).toEqual({
    danglingEvidence: [],
    danglingResources: [],
    handoffsSequential: true,
    sourceCount: 19,
    unknownEvidenceTypes: [],
    workflowCount: 5,
  });
});

test("workflows expose boundaries, handoffs, validation, and catalogue provenance", async ({ page }, testInfo) => {
  await page.goto("/?mode=workflows");

  const mobileMode = page.getByRole("combobox", { name: "View" });
  if (testInfo.project.name.includes("mobile")) {
    await expect(mobileMode).toHaveValue("workflows");
  } else {
    await expect(page.getByRole("link", { name: /Workflows 5/ })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByRole("heading", { name: "UAV survey to orthophoto review" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What this recipe does not claim" })).toBeVisible();
  await expect(page.getByText(/not evidence of a native three-application integration/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tools and handoffs" })).toBeVisible();
  await expect(page.locator(".workflow-stage")).toHaveCount(3);
  await expect(page.locator(".workflow-handoff")).toHaveCount(2);
  await expect(page.locator('.workflow-record .evidence-badge[data-evidence-type="cross-source"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Validation gates" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Evidence ledger" })).toBeVisible();
  await expect(page.locator(".workflow-source-ledger > li")).toHaveCount(7);
  await expect(page.locator(".workflow-source-ledger").getByRole("link", { name: "Survey (Plan Pattern)", exact: true })).toHaveAttribute(
    "href",
    /docs\.qgroundcontrol\.com/,
  );

  await page.getByRole("button", { name: /Inspect catalogue record/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "QGroundControl" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/mode=workflows.*resource=qgroundcontrol-/);
  await page.getByRole("button", { name: "Close resource details" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/mode=workflows/);

  if (testInfo.project.name.includes("mobile")) {
    await mobileMode.selectOption("catalogue");
  } else {
    await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  }
  await expect(page.getByRole("searchbox", { name: "Search the catalogue" })).toBeVisible();
  await expect(page).not.toHaveURL(/mode=workflows/);
});

test("compare mode reports documented facts without assigning scores", async ({ page }) => {
  await page.goto("/?mode=compare");

  await expect(page.getByRole("heading", { name: "Compare", exact: true })).toBeVisible();
  await expect(page.getByText("No inferred ranking", { exact: true })).toBeVisible();
  await expect(page.locator(".comparison-table thead th")).toHaveCount(4);
  await expect(page.getByRole("rowheader", { name: "Verified handoffs" })).toBeVisible();
  await expect(page.getByText(/Produces: Georeferenced LAZ point cloud/)).toBeVisible();
  await expect(page.getByText(/No source-backed workflow coverage/)).toHaveCount(0);

  const selectedBefore = await page.locator("#compare-selection > span").count();
  await page.locator("#compare-selection button").first().click();
  await expect(page.locator("#compare-selection > span")).toHaveCount(selectedBefore - 1);
  await expect(page).toHaveURL(/mode=compare&compare=/);

  await page.getByRole("button", { name: /Inspect/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("compatibility mode exposes only validated workflow handoffs", async ({ page }) => {
  await page.goto("/?mode=compatibility");

  await expect(page.getByRole("heading", { name: "Compatibility" })).toBeVisible();
  await expect(page.locator(".compatibility-record")).toHaveCount(8);
  await expect(page.getByText("8 of 8 verified handoffs")).toBeVisible();
  await expect(page.locator('.compatibility-record .evidence-badge[data-evidence-type="cross-source"]').first()).toBeVisible();

  await page.getByRole("searchbox", { name: "Search relationships" }).fill("COPC");
  await expect(page.locator(".compatibility-record")).toHaveCount(1);
  await expect(page.getByText("COPC point cloud (.copc.laz)")).toBeVisible();
  await page.locator(".compatibility-record").getByRole("button", { name: "ODM point cloud to QGIS review" }).click();
  await expect(page).toHaveURL(/mode=workflows.*workflow=odm-point-cloud-to-qgis/);
  await expect(page.getByRole("heading", { name: "ODM point cloud to QGIS review" })).toBeVisible();
});

test("evidence mode separates documentation, worked examples, and usage reports", async ({ page }) => {
  await page.goto("/?mode=evidence");

  await expect(page.getByRole("heading", { name: "Evidence", exact: true })).toBeVisible();
  await expect(page.locator("#evidence-metrics > div").first()).toContainText("19");
  await expect(page.locator("#evidence-metrics > div").first()).toContainText("reviewed sources");
  await expect(page.locator("#evidence-metrics > div").last()).toContainText("0");
  await expect(page.locator("#evidence-metrics > div").last()).toContainText("named usage reports");
  await expect(page.locator(".evidence-source-record")).toHaveCount(19);
  await expect(page.getByRole("heading", { name: "Named public usage report" })).toBeVisible();

  await page.getByRole("combobox", { name: "Evidence class" }).selectOption("worked-example");
  await expect(page.locator(".evidence-source-record")).toHaveCount(4);
  await expect(page).toHaveURL(/mode=evidence&class=worked-example/);
  await expect(page.getByRole("link", { name: /ODMData Example Dataset Index/ })).toHaveAttribute("href", /OpenDroneMap\/ODMdata/);
});

test("reduced motion removes staged animations and view transitions", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const motion = await page.evaluate(() => {
    const card = getComputedStyle(document.querySelector(".resource-card"));
    const dialog = getComputedStyle(document.querySelector("#resource-dialog"));
    return {
      cardDelay: card.animationDelay,
      cardDuration: card.animationDuration,
      dialogDurations: dialog.transitionDuration.split(", "),
    };
  });
  expect(Number.parseFloat(motion.cardDelay)).toBe(0);
  expect(Number.parseFloat(motion.cardDuration)).toBeLessThanOrEqual(0.00001);
  expect(motion.dialogDurations.every((duration) => Number.parseFloat(duration) <= 0.00001)).toBe(true);

  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("combobox", { name: "Capability" }).selectOption("air-systems");
  } else {
    await page.getByRole("navigation", { name: "Catalogue domains" })
      .getByRole("button", { name: /Air Systems 82$/ })
      .click();
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-view-transition", /.+/);
});

test("capability families provide a higher-level catalogue filter", async ({ page }, testInfo) => {
  await page.goto("/");

  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("combobox", { name: "Capability" }).selectOption("air-systems");
  } else {
    const domains = page.getByRole("navigation", { name: "Catalogue domains" });
    await domains.getByRole("button", { name: /Air Systems 82$/ }).click();
  }

  await expect(page.getByTestId("result-count")).toHaveText("82 resources");
  await expect(page).toHaveURL(/group=air-systems/);
  await expect(page.locator("#active-filters").getByRole("button", { name: "Air Systems" })).toBeVisible();
});

test("search, tag filters, and clear state work together", async ({ page }) => {
  await page.goto("/");

  const search = page.getByRole("searchbox", { name: "Search the catalogue" });
  await search.fill("OpenDroneMap");
  await expect(page.getByRole("heading", { name: "OpenDroneMap" })).toBeVisible();
  await expect(page.getByTestId("result-count")).toContainText("1 resource");

  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByRole("button", { name: "Filter by Dataset" }).click();
  await expect(page).toHaveURL(/tags=Dataset/);
  await expect(page.getByTestId("result-count")).toContainText("resources");

  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(search).toHaveValue("");
});

test("domain, layout, theme, and pagination controls preserve state", async ({ page }, testInfo) => {
  await page.goto("/");

  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("combobox", { name: "Domain", exact: true }).selectOption("Radar");
  } else {
    const domains = page.getByRole("navigation", { name: "Catalogue domains" });
    await domains.getByRole("button", { name: /Radar 9$/ }).click();
  }
  await expect(page.getByTestId("result-count")).toHaveText("9 resources");
  await expect(page).toHaveURL(/section=Radar/);

  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/view=list/);

  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Use light theme" })).toBeVisible();

  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(page.getByRole("article")).toHaveCount(48);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByRole("article")).toHaveCount(96);
});

test("resource records expose provenance, related entries, and stable deep links", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search the catalogue" });
  await search.fill("OpenDroneMap");
  await expect(page.getByTestId("result-count")).toHaveText("1 resource");

  await page.getByRole("button", { name: "Inspect OpenDroneMap" }).click();
  const dialog = page.getByRole("dialog", { name: "OpenDroneMap" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Curation trail" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Used in workflows" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /UAV survey to orthophoto review/ })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Related in the catalogue" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Open project/ })).toHaveAttribute("href", /github\.com\/OpenDroneMap\/ODM/);
  await expect(page).toHaveURL(/resource=opendronemap-/);

  const firstRelated = dialog.locator("[data-open-resource]").first();
  const relatedName = (await firstRelated.locator("strong").textContent()).trim();
  await firstRelated.click();
  const relatedDialog = page.getByRole("dialog", { name: relatedName });
  await expect(relatedDialog.getByRole("heading", { name: relatedName })).toBeVisible();
  await expect(page).toHaveURL(/resource=/);

  await page.getByRole("button", { name: "Close resource details" }).click();
  await expect(relatedDialog).toBeHidden();
  await expect(page).not.toHaveURL(/resource=/);

  await page.getByRole("button", { name: "Inspect OpenDroneMap" }).click();
  await dialog.getByRole("button", { name: /UAV survey to orthophoto review/ }).click();
  await expect(page.getByRole("heading", { name: "UAV survey to orthophoto review" })).toBeVisible();
  await expect(page).toHaveURL(/mode=workflows/);
});

test("the shortlist persists and exports a working set", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search the catalogue" }).fill("ArduPilot");
  await expect(page.getByTestId("result-count")).toHaveText("17 resources");
  await page.getByRole("button", { name: "Save ArduPilot to shortlist", exact: true }).click();
  await expect(page.locator("#shortlist-count")).toHaveText("1");

  const savedOnly = page.getByRole("checkbox", { name: /Saved 1/ });
  await savedOnly.focus();
  await savedOnly.press("Space");
  await expect(savedOnly).toBeChecked();
  await expect(page).toHaveURL(/saved=1/);
  await expect(page.getByTestId("result-count")).toHaveText("1 resource");
  await page.reload();
  await expect(page.locator("#shortlist-count")).toHaveText("1");

  await page.getByRole("button", { name: /Open shortlist, 1 resource saved/ }).click();
  const dialog = page.getByRole("dialog", { name: "1 resource saved" });
  await expect(dialog.getByText("ArduPilot", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Copy Markdown" }).click();
  await expect(page.getByRole("status")).toHaveText("Shortlist copied as Markdown");
  await expect(page.getByRole("status")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("awesome-defence-shortlist.md");
});

test("mobile layout stays within the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");

  await expect(page.getByRole("combobox", { name: "Domain", exact: true })).toBeVisible();
  const portrait = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(portrait.body).toBeLessThanOrEqual(portrait.viewport);

  await page.getByRole("button", { name: /Inspect ArduPilot/ }).click();
  const drawer = await page.locator("#resource-dialog").evaluate((dialog) => ({
    width: dialog.getBoundingClientRect().width,
    viewport: document.documentElement.clientWidth,
    scrollWidth: dialog.scrollWidth,
  }));
  expect(drawer.width).toBeLessThanOrEqual(drawer.viewport);
  expect(drawer.scrollWidth).toBeLessThanOrEqual(drawer.viewport);
  await page.getByRole("button", { name: "Close resource details" }).click();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/?mode=workflows");
  await expect(page.getByRole("heading", { name: "UAV survey to orthophoto review" })).toBeVisible();
  const narrowWorkflow = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    header: document.querySelector(".site-header").scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(narrowWorkflow.body).toBeLessThanOrEqual(narrowWorkflow.viewport);
  expect(narrowWorkflow.header).toBeLessThanOrEqual(narrowWorkflow.viewport);

  for (const mode of ["compare", "compatibility", "evidence"]) {
    await page.goto(`/?mode=${mode}`);
    await expect(page.getByRole("heading", { name: new RegExp(`^${mode}$`, "i") })).toBeVisible();
    const narrowView = await page.evaluate(() => ({
      body: document.body.scrollWidth,
      header: document.querySelector(".site-header").scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    expect(narrowView.body).toBeLessThanOrEqual(narrowView.viewport);
    expect(narrowView.header).toBeLessThanOrEqual(narrowView.viewport);
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  const landscape = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(landscape.body).toBeLessThanOrEqual(landscape.viewport);
});
