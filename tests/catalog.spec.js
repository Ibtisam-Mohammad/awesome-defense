import { expect, test } from "@playwright/test";

const W1_SOURCES = 12;

test("companion projects have one direct link in each resource record", async ({ page }) => {
  const catalogue = await (await page.request.get("./catalog.json")).json();
  for (const [name, label, repo] of [
    ["MAGE Server", "MAGE Android", "ngageoint/mage-android"],
    ["SAPIENT Middleware And Test Harness", "BSI Flex 335 v2 Test Harness", "dstl/BSI-Flex-335-v2-Test-Harness"],
  ]) {
    const resource = catalogue.resources.find((entry) => entry.name === name);
    await page.goto("/?resource=" + resource.id);
    const link = page.getByRole("dialog").getByRole("link", { name: label });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "https://github.com/" + repo);
  }
});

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
    mono: getComputedStyle(document.querySelector(".host-label")).fontFamily,
  }));
  expect(fontFamilies.body).toContain("Inter Variable");
  expect(fontFamilies.display).toContain("Inter Variable");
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
    sourceCount: 40,
    unknownEvidenceTypes: [],
    workflowCount: 8,
  });
});

test("workflows expose boundaries, handoffs, validation, and catalogue provenance", async ({ page }, testInfo) => {
  await page.goto("/?mode=workflows");

  const mobileMode = page.getByRole("combobox", { name: "View" });
  if (testInfo.project.name.includes("mobile")) {
    await expect(mobileMode).toHaveValue("workflows");
  } else {
    await expect(page.getByRole("link", { name: /Workflows 8/ })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByRole("heading", { name: "Drone survey to orthophoto" })).toBeVisible();
  await expect(page.getByText(/An orthophoto open in QGIS in the right place/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Keep in mind" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Steps and handoffs" })).toBeVisible();
  await expect(page.locator(".workflow-stage")).toHaveCount(3);
  await expect(page.locator(".workflow-handoff")).toHaveCount(2);
  await expect(page.locator('.workflow-record .evidence-badge[data-evidence-type="cross-source"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "What to check" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
  await expect(page.locator(".workflow-source-ledger > li")).toHaveCount(W1_SOURCES);
  await expect(page.locator(".workflow-source-ledger").getByRole("link", { name: "Survey pattern", exact: true })).toHaveAttribute(
    "href",
    /docs\.qgroundcontrol\.com/,
  );

  await page.getByRole("button", { name: /View in catalogue/ }).first().click();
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

test("each workflow opens with a diagram that jumps to its steps", async ({ page }) => {
  await page.goto("/?mode=workflows");

  const map = page.locator("#workflow-map");
  await expect(map.locator(".flow-node")).toHaveCount(3);
  await expect(map.locator(".flow-edge")).toHaveCount(2);
  await expect(map.locator(".flow-edge.is-dashed")).toHaveCount(1);
  await expect(map.locator(".flow-edge-label")).toHaveText(["Geotagged photos", "GeoTIFF"]);
  await expect(page.locator(".workflow-map .flow-caption")).toContainText("Format match");

  await map.getByRole("link", { name: /Step 2, OpenDroneMap/ }).click();
  await expect(page.locator("#workflow-step-process-images")).toBeFocused();
  await expect(page).not.toHaveURL(/#/);

  await page.goto("/?mode=workflows&workflow=px4-log-to-flight-review");
  await expect(page.locator("#workflow-map .flow-edge-label")).toHaveText(["ULog (.ulg)"]);
  await expect(page.locator(".workflow-map .flow-caption")).toHaveCount(0);
});

test("compare mode reports documented facts without assigning scores", async ({ page }) => {
  await page.goto("/?mode=compare");
  await expect(page.locator("#compare-status")).toHaveText("0 of 4 selected");
  await page.getByRole("button", { name: "Load example" }).click();

  await expect(page.getByRole("heading", { name: "Compare", exact: true })).toBeVisible();
  await expect(page.getByText(/Compare up to four resources by licence/)).toBeVisible();
  await expect(page.locator(".comparison-table thead th")).toHaveCount(4);
  if (page.viewportSize().width <= 820) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    const table = page.locator(".comparison-scroll");
    expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await expect(page.getByRole("rowheader", { name: "Works with" })).toBeVisible();
  const transfer = page.locator(".comparison-table li").filter({ hasText: "Shared format to PDAL" });
  await expect(transfer).toContainText("Format match");
  await expect(transfer.getByRole("link")).toHaveAttribute("href", /mode=compatibility#handoff-/);
  await expect(page.locator(".comparison-table")).toContainText("Manual transfer from QGroundControl");
  await expect(page.getByText("Not documented", { exact: true })).toHaveCount(0);

  const selectedBefore = await page.locator("#compare-selection > span").count();
  await page.locator("#compare-selection button").first().click();
  await expect(page.locator("#compare-selection > span")).toHaveCount(selectedBefore - 1);
  await expect(page).toHaveURL(/mode=compare&compare=/);

  await page.getByRole("button", { name: /Inspect/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("each comparison evidence link opens the matching compatibility record", async ({ page }) => {
  await page.goto("/?mode=compare");
  await page.getByRole("button", { name: "Load example" }).click();
  const link = page.locator(".comparison-table li a").first();
  const fragment = (await link.getAttribute("href")).split("#")[1];
  await link.click();
  const record = page.locator(`.compatibility-record[id="${fragment}"]`);
  await expect(record).toBeFocused();
  await expect(record).toBeInViewport();
});

test("compare shows GitHub facts for tools outside the workflows", async ({ page }) => {
  await page.goto("/");
  const ids = await page.evaluate(async () => {
    const catalogue = await fetch("./catalog.json").then((response) => response.json());
    const inWorkflow = new Set(catalogue.workflows.flatMap((workflow) => workflow.resourceIds));
    return catalogue.resources
      .filter((resource) => resource.github && !inWorkflow.has(resource.id))
      .slice(0, 3)
      .map((resource) => resource.id);
  });
  await page.goto(`/?mode=compare&compare=${ids.join(",")}`);

  const rowHeaders = page.locator(".comparison-table tbody th");
  await expect(rowHeaders.filter({ hasText: "Licence" })).toHaveCount(1);
  await expect(rowHeaders.filter({ hasText: "Last push" })).toHaveCount(1);
  await expect(rowHeaders.filter({ hasText: "Stars" })).toHaveCount(1);
  await expect(rowHeaders.filter({ hasText: "Takes" })).toHaveCount(0);
  await expect(page.locator(".comparison-note").filter({ hasText: "None of these tools is in a workflow yet" })).toBeVisible();
  await expect(page.locator(".comparison-note").filter({ hasText: "fetched" })).toBeVisible();
});

test("a tool added to Compare from its record stays after the record closes", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search the catalogue" }).fill("PX4 Autopilot");
  await page.getByRole("button", { name: /Details for PX4 Autopilot/ }).first().click();
  await page.locator("#resource-dialog .compare-resource-button").click();
  await page.getByRole("button", { name: "Close resource details" }).click();
  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("combobox", { name: "View" }).selectOption("compare");
  } else {
    await page.getByRole("link", { name: "Compare", exact: true }).click();
  }
  await expect(page.locator("#compare-selection")).toContainText("PX4 Autopilot");
});

test("compatibility mode exposes only validated workflow handoffs", async ({ page }) => {
  await page.goto("/?mode=compatibility");

  await expect(page.getByRole("heading", { name: "Compatibility" })).toBeVisible();
  await expect(page.locator(".compatibility-record")).toHaveCount(11);
  await expect(page.getByText("11 of 11 handoffs")).toBeVisible();
  await expect(page.locator('.compatibility-record .evidence-badge[data-evidence-type="cross-source"]').first()).toBeVisible();

  await page.getByRole("searchbox", { name: "Search handoffs" }).fill("COPC");
  await expect(page.locator(".compatibility-record")).toHaveCount(1);
  await expect(page.locator(".compatibility-list").getByText("COPC point cloud (.copc.laz)")).toBeVisible();
  await page.locator(".compatibility-record").getByRole("button", { name: "Drone point cloud into QGIS" }).click();
  await expect(page).toHaveURL(/mode=workflows.*workflow=odm-point-cloud-to-qgis/);
  await expect(page.getByRole("heading", { name: "Drone point cloud into QGIS" })).toBeVisible();
});

test("the compatibility map shows every handoff and filters the list by tool", async ({ page }) => {
  await page.goto("/?mode=compatibility");

  const map = page.locator("#compatibility-map");
  await expect(map.locator("svg")).toHaveCount(5);
  await expect(map.locator(".flow-node")).toHaveCount(15);
  await expect(map.locator(".flow-edge")).toHaveCount(11);
  await expect(map.locator(".flow-edge.is-dashed")).toHaveCount(2);

  await map.getByRole("link", { name: "Show the 3 handoffs for OpenDroneMap" }).click();
  await expect(page).toHaveURL(/mode=compatibility.*ct=opendronemap-/);
  await expect(page.getByRole("combobox", { name: "Tool", exact: true })).toHaveValue(/^opendronemap-/);
  await expect(page.locator(".compatibility-record")).toHaveCount(3);
  await expect(page.getByText("3 of 11 handoffs")).toBeVisible();
  await expect(map.locator(".flow-node.is-dim")).toHaveCount(11);
  await expect(map.locator(".flow-node.is-selected")).toHaveCount(1);

  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator(".compatibility-record")).toHaveCount(11);
  await expect(map.locator(".flow-node.is-dim")).toHaveCount(0);
  await expect(page).not.toHaveURL(/ct=/);

  await page.getByRole("combobox", { name: "Tool", exact: true }).selectOption({ label: "TAK Server" });
  await expect(page.locator(".compatibility-record")).toHaveCount(1);
  await expect(page).toHaveURL(/ct=tak-server-/);
});

test("evidence mode separates documentation, worked examples, and usage reports", async ({ page }) => {
  await page.goto("/?mode=evidence");

  await expect(page.getByRole("heading", { name: "Evidence", exact: true })).toBeVisible();
  await expect(page.locator("#evidence-metrics > div").first()).toContainText("40");
  await expect(page.locator("#evidence-metrics > div").first()).toContainText("sources checked");
  await expect(page.locator("#evidence-metrics > div").last()).toContainText("2");
  await expect(page.locator("#evidence-metrics > div").last()).toContainText("real-world use reports");
  await expect(page.locator(".evidence-source-record")).toHaveCount(40);
  await expect(page.getByRole("heading", { name: "Reported in use" })).toBeVisible();

  await page.getByRole("combobox", { name: "Strength" }).selectOption("worked-example");
  await expect(page.locator(".evidence-source-record")).toHaveCount(8);
  await expect(page).toHaveURL(/mode=evidence&class=worked-example/);
  await expect(page.getByRole("link", { name: "ODMdata example datasets" })).toHaveAttribute("href", /OpenDroneMap\/ODMdata/);
});

test("reduced motion removes staged animations and view transitions", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  // The catalogue is fetched after the initial document can finish loading.
  const motion = await page.locator(".resource-card").first().evaluate((element) => {
    const card = getComputedStyle(element);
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
      .getByRole("button", { name: /Air Systems \d+$/ })
      .click();
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-view-transition", /.+/);
});

test("capability families provide a higher-level catalogue filter", async ({ page }, testInfo) => {
  const { resources } = await (await page.request.get("./catalog.json")).json();
  const count = resources.filter((resource) => resource.groups.includes("air-systems")).length;
  expect(count).toBeGreaterThan(0);
  await page.goto("/");

  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("combobox", { name: "Capability" }).selectOption("air-systems");
  } else {
    const domains = page.getByRole("navigation", { name: "Catalogue domains" });
    await domains.getByRole("button", { name: new RegExp(`Air Systems ${count}$`) }).click();
  }

  await expect(page.getByTestId("result-count")).toHaveText(`${count} resources`);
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
  await page.getByRole("button", { name: /More filters/ }).click();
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

  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/view=grid/);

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

  await page.getByRole("button", { name: "Details for OpenDroneMap" }).click();
  const dialog = page.getByRole("dialog", { name: "OpenDroneMap" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "In the README" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Used in workflows" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Drone survey to orthophoto/ })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Related" })).toBeVisible();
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

  await page.getByRole("button", { name: "Details for OpenDroneMap" }).click();
  await dialog.getByRole("button", { name: /Drone survey to orthophoto/ }).click();
  await expect(page.getByRole("heading", { name: "Drone survey to orthophoto" })).toBeVisible();
  await expect(page).toHaveURL(/mode=workflows/);
});

test("the shortlist persists and exports a working set", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search the catalogue" }).fill("ArduPilot");
  await expect(page).toHaveURL(/q=ArduPilot/);
  await expect(page.getByRole("article").first().locator("h3")).toHaveText("ArduPilot");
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

  await page.getByRole("button", { name: /Details for ArduPilot/ }).click();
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
  await expect(page.getByRole("heading", { name: "Drone survey to orthophoto" })).toBeVisible();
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
  await expect(page.locator(".evidence-source-record").first()).toBeVisible();
  const landscape = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(landscape.body).toBeLessThanOrEqual(landscape.viewport);
});

test("workflow titles, formats and repository facts are searchable", async ({ page }) => {
  await page.goto("/");
  const search = page.locator("#catalog-search");
  for (const q of ["orthophoto", "drone survey to orthophoto", "COPC"]) {
    await search.fill(q);
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(q);
    await expect(page.locator("#workflow-results a").first()).toBeVisible();
    await expect(page.getByRole("article").first()).toBeVisible();
  }
  await search.fill("GPL-3.0");
  await expect(page).toHaveURL(/q=GPL-3.0/);
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.locator("#toggle-quick").click();
  await page.locator("#filter-license").selectOption("MIT");
  await page.locator("#filter-language").selectOption("Python");
  await expect(page).toHaveURL(/license=MIT&language=Python/);
  await page.reload();
  await expect(page.locator("#filter-language")).toHaveValue("Python");
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await page.locator("#toggle-quick").click();
  await page.locator("#filter-maintenance").selectOption("Archived");
  await expect(page).toHaveURL(/maintenance=Archived/);
  await expect(page.getByRole("article").first()).toBeVisible();
});

test("blocked storage permits browsing, theme changes and in-memory saving", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Access denied", "SecurityError"); },
    });
  });
  await page.goto("/");
  await page.locator("#grid-view").click();
  await page.locator("#theme-toggle").click();
  await page.getByRole("button", { name: "Save ArduPilot to shortlist", exact: true }).click();
  await expect(page.locator("#shortlist-count")).toHaveText("1");
  await expect(page.getByRole("status")).toContainText("this tab only");
  await page.locator("#catalog-search").fill("QGIS");
  await expect(page).toHaveURL(/q=QGIS/);
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("returning from a later record retains the loaded range and focus", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Load more" }).click();
  const cards = page.getByRole("article");
  const inspect = cards.nth(70).locator(".details-button");
  await inspect.click();
  await page.getByRole("button", { name: "Close resource details" }).click();
  await expect(page).not.toHaveURL(/resource=/);
  await expect(cards).toHaveCount(96);
  await expect(inspect).toBeFocused();
  await expect(inspect).toBeInViewport();
  await page.goForward();
  await expect(page.locator("#resource-dialog")).toBeVisible();
  await page.goBack();
  await expect(cards).toHaveCount(96);
  await expect(inspect).toBeFocused();
});

test("comparison changes inside details survive close and browser Back", async ({ page }) => {
  await page.goto("/?mode=compare");
  const catalogue = await page.request.get("/catalog.json").then((r) => r.json());
  const ids = ["ArduPilot", "Open-DIS"].map((name) => catalogue.resources.find((r) => r.name === name).id);
  for (const id of ids) {
    await page.locator("#compare-resource-picker").selectOption(id);
    await page.locator("#compare-resource-add").click();
  }
  await expect(page.locator(".comparison-table")).toContainText("GitHub profile or organisation");
  for (const [i, id] of ids.entries()) {
    await page.locator(`#comparison-output [data-open-resource="${id}"]`).click();
    await page.locator("#resource-dialog .compare-resource-button").click();
    if (i === 0) await page.getByRole("button", { name: "Close resource details" }).click();
    else await page.goBack();
    await expect(page).not.toHaveURL(/resource=/);
    await expect(page.locator("#compare-selection > span")).toHaveCount(1 - i);
    expect(new URL(page.url()).searchParams.get("compare")).toBe(i === 0 ? ids[1] : null);
  }
});

test("long configuration names fit a narrow workflow view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/?mode=workflows&workflow=adsb-decoder-to-tak-server");
  await expect(page.locator(".workflow-record")).toContainText("PYTAK_TLS_CLIENT_CERT");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("usage reports have bounded claims and link back to their stages", async ({ page }) => {
  await page.goto("/?mode=evidence&class=usage-report");
  const reports = page.locator(".evidence-source-record");
  await expect(reports).toHaveCount(2);
  await expect(reports.first()).toContainText("Training exercise");
  const incident = reports.filter({ hasText: "Almaty" });
  await expect(incident).toContainText("QGIS only");
  await incident.getByRole("button", { name: "OpenAerialMap basemap in QGIS" }).click();
  await expect(page.locator(".workflow-stage .workflow-report").last()).toContainText("Almaty");
  await expect(page.getByRole("link", { name: /Report a result/ })).toHaveAttribute("href", /workflow=oam-qgis-basemap/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("sample run results stay attached to the tested recipes", async ({ page }) => {
  for (const [id, result] of [["px4-battery-csv", "2,480 rows"], ["wntr-net1-pressure", "25 hourly rows"]]) {
    await page.goto("/?mode=workflows&workflow=" + id);
    await expect(page.getByLabel("System requirements")).toBeVisible();
    await expect(page.locator(".workflow-sample-section .workflow-report")).toContainText(result);
    await expect(page.getByRole("link", { name: "Repeat the sample checks" })).toHaveAttribute("href", /docs\/reproduction.md/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto("/?mode=workflows&workflow=px4-log-to-flight-review");
  await expect(page.getByRole("heading", { name: "PX4 flight log review" })).toBeVisible();
  await expect(page.locator(".workflow-sample-section .workflow-report")).toHaveCount(0);
});

test("empty evidence results explain the category and provide a reset", async ({ page }) => {
  await page.route("**/catalog.json*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.workflowSources = json.workflowSources.filter((source) => source.evidenceClass !== "usage-report");
    await route.fulfill({ response, json });
  });
  await page.goto("/?mode=evidence&class=usage-report");
  await expect(page.locator("#evidence-source-list")).toContainText("named organisation");
  await page.getByRole("button", { name: "Show all sources" }).click();
  await expect(page.locator(".evidence-source-record").first()).toBeVisible();
});

test("a saved record offers the same visible and accessible action in the saved filter", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Save ArduPilot to shortlist", exact: true }).click();
  await page.goto("/?saved=1");
  await page.locator(".details-button").first().click();
  const action = page.locator("#resource-dialog [data-save-resource]");
  await expect(action).toHaveText("Remove");
  await expect(action).toHaveAccessibleName("Remove ArduPilot from shortlist");
  await action.click();
  await expect(action).toHaveText("Save");
  await expect(action).toHaveAccessibleName("Save ArduPilot to shortlist");
  await expect(action).toHaveAttribute("aria-pressed", "false");
  await action.click();
  await expect(action).toHaveText("Remove");
  await expect(action).toHaveAttribute("aria-pressed", "true");
});

test("search keeps word boundaries and Enter moves past the sidebar", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search the catalogue" });
  await search.fill("fusim ");
  await expect(page).toHaveURL(/q=fusim/);
  await expect(search).toHaveValue("fusim ");
  await search.pressSequentially("digital");
  await expect(page.getByTestId("result-count")).toHaveText("1 resource");
  await search.press("Enter");
  await expect(page.getByRole("link", { name: "Open FüSim Digital project" })).toBeFocused();
  await search.fill("drone survey");
  await search.press("Enter");
  await expect(page.locator("#workflow-results a").first()).toBeFocused();
});

test("guide, filter disclosure and plain-language tags work at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const help = page.getByRole("button", { name: "How to use" });
  await help.click();
  await expect(page.getByRole("dialog")).toContainText("Shortlist");
  await page.keyboard.press("Escape");
  await expect(help).toBeFocused();
  const toggle = page.getByRole("button", { name: /More filters/ });
  await expect(page.getByRole("article").first().locator("h3")).toBeInViewport();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Filter by Hardware" })).toBeVisible();
  await page.getByRole("button", { name: "Filter by Open source", exact: true }).click();
  await expect(page).toHaveURL(/tags=OSS/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await toggle.click();
  await expect(page.locator("#more-filters")).toBeHidden();
  await page.locator("#active-filters").getByRole("button", { name: "Open source" }).click();
  await expect(page).not.toHaveURL(/tags=/);
});

test("phone domain options follow the selected capability", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?group=air-systems");
  const domain = page.locator("#mobile-domain");
  const capability = page.locator("#mobile-group");
  await expect(capability).toHaveValue("air-systems");
  await expect(domain.locator("optgroup")).toHaveCount(1);
  await domain.selectOption("Drone Hardware And FPV");
  await expect(page).toHaveURL(/section=Drone/);
  await expect(capability).toHaveValue("air-systems");
  await domain.selectOption("");
  await expect(page).toHaveURL(/group=air-systems/);
  await capability.selectOption("");
  await expect(domain.locator("option[value='Radar']")).toHaveCount(1);
});

test("comparison search narrows the picker and resets after adding", async ({ page }) => {
  await page.goto("/?mode=compare");
  const search = page.getByRole("searchbox", { name: "Find by name" });
  await expect(page.locator("#compare-status")).toHaveText("0 of 4 selected");
  await search.fill("no-such-tool-123456");
  await expect(page.locator("#compare-resource-add")).toBeDisabled();
  await search.fill("opendronemap");
  await expect(page.locator("#compare-resource-picker option")).toHaveCount(1);
  await page.locator("#compare-resource-add").click();
  await expect(page.locator("#compare-selection")).toContainText("OpenDroneMap");
  await expect(search).toHaveValue("");
});

test("selecting a workflow brings its steps into reach", async ({ page }) => {
  await page.goto("/?mode=workflows");
  await page.locator("#workflow-index button").nth(1).click();
  await expect(page.locator("#workflow-detail")).toBeFocused();
  await expect(page.locator("#workflow-detail-title")).toBeInViewport();
});
