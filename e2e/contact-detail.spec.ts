import { expect, test } from "@playwright/test";
import { cleanupE2eData, demoAgencyId, login, prisma } from "./helpers";

test.beforeEach(async () => {
  await cleanupE2eData();
});

test.afterAll(async () => {
  await cleanupE2eData();
  await prisma.$disconnect();
});

test("contact detail records a note and a follow-up task", async ({ page }) => {
  const agencyId = await demoAgencyId();
  const stamp = String(Date.now());
  const contact = await prisma.contact.create({
    data: {
      agencyId,
      firstName: "E2EDetail",
      lastName: stamp,
      email: `detail-${stamp}@e2e.local`,
      tags: [],
      customFields: {},
      source: "e2e"
    }
  });

  await login(page);
  await page.goto(`/dashboard/contacts/${contact.id}`);

  await expect(page.getByTestId("contact-detail-name")).toContainText(`E2EDetail ${stamp}`);

  // Nota: se persiste y vuelve en el timeline que arma el server component.
  await page.fill("#noteBody", `Llamado de prueba ${stamp}`);
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByTestId("contact-timeline")).toContainText(`Llamado de prueba ${stamp}`);

  // Tarea: se crea pendiente y se marca hecha desde el checkbox.
  await page.fill("#taskTitle", `Volver a llamar ${stamp}`);
  await page.getByRole("button", { name: "Agregar tarea" }).click();
  const tasks = page.getByTestId("contact-tasks");
  await expect(tasks).toContainText(`Volver a llamar ${stamp}`);

  await tasks.getByRole("checkbox").first().check();

  await expect
    .poll(async () => {
      const task = await prisma.task.findFirst({ where: { contactId: contact.id }, select: { status: true } });
      return task?.status;
    })
    .toBe("done");

  const notes = await prisma.note.findMany({ where: { contactId: contact.id } });
  expect(notes).toHaveLength(1);
  expect(notes[0].body).toBe(`Llamado de prueba ${stamp}`);
});
