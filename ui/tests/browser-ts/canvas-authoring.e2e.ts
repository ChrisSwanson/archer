import { expect, test, type Page } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import type { AddressInfo } from "node:net";

let server: ViteDevServer, origin: string;
test.beforeAll(async () => {
  server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false, watch: null }, logLevel: "error" });
  await server.listen();
  origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await server?.close();
});
const node = (page: Page, id: string) => page.locator(`.react-flow__node[data-id="${id}"]`);

test("authoring supports real node drag, connection handle drag and direct label editing without changing layout", async ({
  page,
}) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  const client = node(page, "a"),
    target = node(page, "b");
  const canvasBox = (await page.getByRole("application", { name: "Diagram canvas" }).boundingBox())!;
  expect((await page.getByTestId("events").boundingBox())!.y).toBeGreaterThanOrEqual(canvasBox.y + canvasBox.height);
  await expect(client).toHaveClass(/\bdraggable\b/);
  await expect(client.locator(".react-flow__handle.source")).toBeVisible();
  const before = (await client.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 110, before.y + before.height / 2 - 65, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("events")).toContainText('"kind":"move","id":"a"');
  const moved = (await client.boundingBox())!;
  expect(moved.x).toBeGreaterThan(before.x + 50);
  const from = (await client.locator(".react-flow__handle.source").boundingBox())!,
    to = (await target.locator(".react-flow__handle.target").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("events")).toContainText('"kind":"connect","source":"a","target":"b"');
  await client.dblclick();
  await expect(page.getByRole("textbox", { name: "Edit label" })).toBeFocused();
  await expect(page.getByTestId("events")).toContainText('"kind":"node-label","id":"a"');
  await page.locator(".archer-edge-label").dblclick();
  await expect(page.getByRole("textbox", { name: "Edit label" })).toBeFocused();
  await expect(page.getByTestId("events")).toContainText('"kind":"edge-label","id":"e1"');
  await expect(page.getByTestId("layout-intact")).toHaveText("true");
});

test("placement uses flow coordinates and reader/disabled/grouped nodes remain fixed", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  await expect(node(page, "a")).toBeVisible();
  await page.getByRole("button", { name: "Place box" }).click();
  const expectedPosition = await page.locator(".react-flow").evaluate((element) => {
    const rect = element.getBoundingClientRect(),
      viewport = element.querySelector(".react-flow__viewport")!;
    const matrix = new DOMMatrix(getComputedStyle(viewport).transform);
    return { x: (120 - matrix.e) / matrix.a, y: (500 - matrix.f) / matrix.d, left: rect.left, top: rect.top };
  });
  await page.locator(".react-flow__pane").click({ position: { x: 120, y: 500 } });
  await expect(page.getByTestId("events")).toContainText('"kind":"place"');
  const placed = JSON.parse((await page.getByTestId("events").textContent())!)[0];
  expect(placed.position.x).toBeCloseTo(expectedPosition.x, 1);
  expect(placed.position.y).toBeCloseTo(expectedPosition.y, 1);
  for (const mode of ["reader", "disabled", "grouped"]) {
    await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html?${mode}=1`);
    const client = node(page, "a");
    await expect(client).not.toHaveClass(/\bdraggable\b/);
    const before = (await client.boundingBox())!;
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(before.x + before.width / 2 + 100, before.y + before.height / 2 + 50, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByTestId("events")).toHaveText("[]");
    await expect(page.getByTestId("layout-intact")).toHaveText("true");
  }
});

async function clickConnection(page: Page) {
  const point = await page
    .locator('.react-flow__edge[data-id="e1"] path.react-flow__edge-path')
    .evaluate((element: SVGPathElement) => {
      const at = element.getPointAtLength(element.getTotalLength() / 5).matrixTransform(element.getScreenCTM()!);
      return { x: at.x, y: at.y };
    });
  await page.mouse.click(point.x, point.y);
}

test("selecting a connection keeps it on the same drawing layer", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  const edge = page.locator('.react-flow__edge[data-id="e1"]');
  const layer = () => edge.evaluate((element) => getComputedStyle(element.closest("svg")!).zIndex);
  await expect(edge).toBeVisible();
  const before = await layer();
  await clickConnection(page);
  await expect(edge).toHaveClass(/\bselected\b/);
  expect(await layer()).toBe(before);
});

test("one pixel on a movable node neither selects nor repositions it", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  const client = node(page, "a");
  await expect(client).toHaveClass(/\bdraggable\b/);
  const box = (await client.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 1, y);
  await page.mouse.up();
  await expect(client).not.toHaveClass(/\bselected\b/);
  await expect(page.getByTestId("events")).toHaveText("[]");
  await client.click();
  await expect(client).toHaveClass(/\bselected\b/);
});

test("the first marquee movement selects the node it reaches", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  await expect(page.locator(".react-flow")).toHaveAttribute("data-framed", "true");
  // The lower node is clear of the auto-pan band along the top of the viewport.
  const serverNode = node(page, "b");
  const box = (await serverNode.boundingBox())!;
  await page.mouse.move(box.x - 8, box.y - 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.mouse.up();
  await expect(serverNode).toHaveClass(/\bselected\b/);
  await expect(node(page, "a")).not.toHaveClass(/\bselected\b/);
});

for (const gesture of ["Hand", "middle button", "Space"] as const) {
  test(`${gesture} pans by one pixel`, async ({ page }) => {
    await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
    await expect(page.locator(".react-flow")).toHaveAttribute("data-framed", "true");
    if (gesture === "Hand") await page.getByRole("button", { name: "Hand mode", exact: true }).click();
    if (gesture === "Space") await page.keyboard.down("Space");
    const button = gesture === "middle button" ? "middle" : "left";
    const viewport = page.locator(".react-flow__viewport");
    const left = () => viewport.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).e);
    const pane = (await page.locator(".react-flow__pane").boundingBox())!;
    const x = Math.round(pane.x + 120);
    const y = Math.round(pane.y + 500);
    const before = await left();
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x + 1, y);
    await page.mouse.up({ button });
    if (gesture === "Space") await page.keyboard.up("Space");
    expect(await left()).toBeCloseTo(before + 1, 4);
  });
}

for (const drop of ["body", "handle"] as const) {
  test(`dragging the selected arrow's target to another node's ${drop} reattaches it once`, async ({ page }) => {
    await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html?reconnect=1`);
    await expect(page.locator(".react-flow")).toHaveAttribute("data-framed", "true");
    await clickConnection(page);
    const end = page.locator(".react-flow__edge.selected .react-flow__edgeupdater-target");
    const target = node(page, "c");
    const from = (await end.boundingBox())!;
    const to = (await (drop === "body" ? target : target.locator(".react-flow__handle.target").first()).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByTestId("events")).toHaveText(
      JSON.stringify([{ kind: "reconnect", id: "e1", end: "target", target: "c" }]),
    );
  });
}

test("dragging the selected arrow's source to another node's body reattaches it once", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html?reconnect=1`);
  await expect(page.locator(".react-flow")).toHaveAttribute("data-framed", "true");
  await clickConnection(page);
  const from = (await page.locator(".react-flow__edge.selected .react-flow__edgeupdater-source").boundingBox())!;
  const to = (await node(page, "c").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("events")).toHaveText(
    JSON.stringify([{ kind: "reconnect", id: "e1", end: "source", target: "c" }]),
  );
});

test("a movable node shows the grab cursor and changes to grabbing during a drag", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  const target = node(page, "b");
  await expect(target).toHaveCSS("cursor", "grab");
  await target.hover();
  const box = (await target.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2);
  await expect(target).toHaveCSS("cursor", "grabbing");
  await page.mouse.up();
});

test("after panning, a one-pixel left movement on the pane still places the box", async ({ page }) => {
  await page.goto(`${origin}/tests/browser-ts/fixtures/authoring-canvas.html`);
  await expect(page.locator(".react-flow")).toHaveAttribute("data-framed", "true");
  await page.getByRole("button", { name: "Place box" }).click();
  const pane = (await page.locator(".react-flow__pane").boundingBox())!;
  const x = Math.round(pane.x + 120);
  const y = Math.round(pane.y + 500);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(x + 10, y);
  await page.mouse.up({ button: "middle" });
  await page.mouse.down();
  await page.mouse.move(x + 11, y);
  await page.mouse.up();
  await expect(page.getByTestId("events")).toContainText('"kind":"place"');
  expect(JSON.parse((await page.getByTestId("events").textContent())!)).toHaveLength(1);
});
