import { expect, test } from "@playwright/test";
import { cleanupE2eData, login } from "./helpers";

test.afterAll(async () => {
  await cleanupE2eData();
});

test("login opens the commercial dashboard", async ({ page }) => {
  await login(page);

  // Los data-testid sobreviven a cambios de copy y de estructura: el rediseno
  // puede reescribir estos titulos sin volver rojo el test.
  await expect(page.getByTestId("dashboard-title")).toBeVisible();
  await expect(page.getByTestId("dashboard-pipeline-section")).toBeVisible();
  await expect(page.getByTestId("dashboard-leads-section")).toBeVisible();
  await expect(page.getByTestId("dashboard-inbox-section")).toBeVisible();
});

test("dashboard keeps an accessible heading structure", async ({ page }) => {
  await login(page);

  // Chequeo de accesibilidad separado: los testid no verifican que el titulo
  // siga siendo un heading real, y eso si es un contrato con el usuario.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
