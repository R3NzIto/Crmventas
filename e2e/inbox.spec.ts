import { expect, test } from "@playwright/test";
import { cleanupE2eData, createInboxConversation, demoAgencyId, login, prisma } from "./helpers";

test.beforeEach(async () => {
  await cleanupE2eData();
});

test.afterAll(async () => {
  await cleanupE2eData();
  await prisma.$disconnect();
});

test("inbox creates sales follow-up, marks hot lead and changes status", async ({ page }) => {
  const agencyId = await demoAgencyId();
  const stamp = String(Date.now());
  const { contactId, conversationId } = await createInboxConversation({ agencyId, stamp });

  await login(page);
  await page.goto("/dashboard/inbox");
  await page.getByTestId("inbox-search").fill(stamp);

  // El nombre del contacto es dato, no presentacion: se sigue afirmando por texto.
  await expect(page.getByTestId("inbox-contact-name")).toHaveText(`E2EInbox ${stamp}`);
  await expect(page.getByTestId("inbox-deal-title")).toHaveText("Sin oportunidad abierta");

  await page.getByTestId("inbox-create-deal").click();
  await expect(page.getByTestId("inbox-deal-title")).toContainText("Lead manual:");

  await page.getByTestId("inbox-mark-hot-lead").click();
  await expect(page.getByTestId("inbox-hot-lead-badge")).toBeVisible();

  await page.getByTestId("inbox-snooze").click();
  await expect(page.getByTestId("inbox-status-badge")).toHaveText("Pospuesta");

  await page.getByTestId("inbox-toggle-status").click();
  await expect(page.getByTestId("inbox-status-badge")).toHaveText("Pendiente");

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { contact: { include: { deals: true } } }
  });

  expect(conversation?.status).toBe("OPEN");
  expect(conversation?.contact.tags).toContain("hot-lead");
  expect(conversation?.contact.deals.some((deal) => deal.contactId === contactId && deal.title.startsWith("Lead manual:"))).toBe(true);
});
