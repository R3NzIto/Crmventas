import { expect, test } from "@playwright/test";
import { cleanupE2eData, createManualDealContact, demoAgencyId, expectNoVisibleText, login, prisma } from "./helpers";

test.beforeEach(async () => {
  await cleanupE2eData();
});

test.afterAll(async () => {
  await cleanupE2eData();
  await prisma.$disconnect();
});

test("pipeline creates, edits and deletes a manual deal", async ({ page }) => {
  const agencyId = await demoAgencyId();
  const stamp = String(Date.now());
  await createManualDealContact(agencyId, stamp);
  const title = `E2E manual deal ${stamp}`;
  const updatedTitle = `E2E updated deal ${stamp}`;

  await login(page);
  await page.goto("/dashboard/pipelines");

  await page.getByTestId("pipeline-new-deal").click();
  await page.fill("#dealTitle", title);
  await page.fill("#dealValue", "777");
  await page.selectOption("#dealContact", { label: `E2EPipeline ${stamp}` });
  await page.getByTestId("pipeline-deal-submit").click();

  // Se ubica la tarjeta por su titulo (que es dato del test) y desde ahi se
  // baja a sus controles. Asi el test no depende de como este maquetada.
  const card = page.getByTestId("deal-card").filter({ hasText: title });
  await expect(card).toBeVisible();

  await card.getByTestId("deal-edit").click();
  await page.fill("#editDealTitle", updatedTitle);
  await page.fill("#editDealValue", "999");
  await page.selectOption("#editDealStatus", "won");
  await page.getByTestId("pipeline-deal-save").click();

  const updatedCard = page.getByTestId("deal-card").filter({ hasText: updatedTitle });
  await expect(updatedCard).toBeVisible();
  await expect(updatedCard.getByTestId("deal-status")).toHaveText("Ganado");

  await updatedCard.getByTestId("deal-edit").click();
  await page.getByTestId("pipeline-deal-delete").click();

  await expectNoVisibleText(page, updatedTitle);
});
