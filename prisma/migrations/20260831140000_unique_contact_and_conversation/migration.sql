-- DropIndex
DROP INDEX "Contact_agencyId_email_idx";

-- CreateIndex
CREATE UNIQUE INDEX "Contact_agencyId_email_key" ON "Contact"("agencyId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_agencyId_phone_key" ON "Contact"("agencyId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_agencyId_contactId_channel_key" ON "Conversation"("agencyId", "contactId", "channel");
