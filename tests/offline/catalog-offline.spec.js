import { expect, test } from "@playwright/test";
import { startDistServer, stopDistServer } from "./dist-server.js";

let server;

test.beforeAll(async () => {
  server = await startDistServer();
});

test.afterAll(async () => {
  await stopDistServer(server);
});

test("the production catalogue remains searchable offline", async ({ context, page, request }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Awesome Defence" })).toBeVisible();

  const manifestResponse = await request.get("manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((entry) => entry.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );

  await page.waitForFunction(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const registration = await navigator.serviceWorker.ready;
    return Boolean(registration.active);
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  const cacheState = await page.evaluate(async () => ({
    catalogue: Boolean(await caches.match(
      new URL("./catalog.json", window.location.href).href,
      { ignoreSearch: true },
    )),
    cacheCount: (await caches.keys()).length,
  }));
  expect(cacheState.catalogue).toBe(true);
  expect(cacheState.cacheCount).toBeGreaterThan(0);

  const { meta } = await (await request.get("catalog.json")).json();
  await context.setOffline(true);
  try {
    await page.goto("./?mode=compatibility", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Compatibility", exact: true })).toBeVisible();
    await expect(page.locator(".compatibility-record")).toHaveCount(meta.compatibilityCount);
    const map = page.locator("#compatibility-map");
    await expect(map.locator(".flow-node")).toHaveCount(meta.evidencedResourceCount);
    const toolLinkPath = await map.locator("a.flow-node").first().evaluate(
      (link) => new URL(link.getAttribute("href"), window.location.href).pathname,
    );
    expect(toolLinkPath).toBe("/awesome-defense/");
    await map.getByRole("link", { name: "Show the 3 handoffs for OpenDroneMap" }).click();
    await expect(page.locator(".compatibility-record")).toHaveCount(3);
    await expect(page).toHaveURL(/\/awesome-defense\/\?mode=compatibility&ct=opendronemap-/);

    await page.getByRole("link", { name: "Catalogue", exact: true }).click();
    const search = page.getByRole("searchbox", { name: "Search the catalogue" });
    await search.fill("PDAL");
    await expect(page.getByRole("link", { name: "Open PDAL project", exact: true })).toBeVisible();
    await page.goto("./?mode=workflows&workflow=wntr-net1-pressure", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".workflow-sample-section")).toContainText("25 hourly rows");
  } finally {
    await context.setOffline(false);
  }
});
