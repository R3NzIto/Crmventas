import { expect, test } from "@playwright/test";
import { cleanupE2eData, login } from "./helpers";

test.afterAll(async () => {
  await cleanupE2eData();
});

test("login opens the commercial dashboard", async ({ page }) => {
  await login(page);

  // El rediseno fusiono pipeline/leads/inbox en una sola cola priorizada:
  // ya no hay tres secciones separadas, hay un unico dashboard-queue.
  await expect(page.getByTestId("dashboard-title")).toBeVisible();
  await expect(page.getByTestId("dashboard-queue")).toBeVisible();
});

test("dashboard keeps an accessible heading structure", async ({ page }) => {
  await login(page);

  // Chequeo de accesibilidad separado: el testid no verifica que el titulo
  // siga siendo un heading real, y eso si es un contrato con el usuario.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
