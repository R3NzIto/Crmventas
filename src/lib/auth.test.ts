import type { JWT } from "next-auth/jwt";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn()
    }
  }
}));

vi.mock("bcryptjs", () => ({
  compare: vi.fn()
}));

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

async function runJwtCallback(token: JWT): Promise<JWT> {
  const jwt = authOptions.callbacks?.jwt;
  if (!jwt) {
    throw new Error("jwt callback no configurado");
  }
  return jwt({ token, account: null } as Parameters<typeof jwt>[0]);
}

describe("auth jwt callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reuses the token without hitting the database inside the revalidation window", async () => {
    const token = await runJwtCallback({
      userId: "user-1",
      agencyId: "agency-1",
      role: "agency_admin",
      checkedAt: Date.now()
    });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(token.agencyId).toBe("agency-1");
    expect(token.role).toBe("agency_admin");
  });

  it("picks up a role change once the revalidation window expires", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ agencyId: "agency-1", role: "agency_user" } as never);

    const token = await runJwtCallback({
      userId: "user-1",
      agencyId: "agency-1",
      role: "agency_admin",
      checkedAt: Date.now() - FIVE_MINUTES_MS - 1000
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { agencyId: true, role: true }
    });
    expect(token.role).toBe("agency_user");
  });

  it("strips the agency from the token when the user no longer exists", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    const token = await runJwtCallback({
      userId: "deleted-user",
      agencyId: "agency-1",
      role: "agency_admin",
      checkedAt: Date.now() - FIVE_MINUTES_MS - 1000
    });

    // getAgencyContext exige agencyId string: sin el campo, la sesion queda invalida.
    expect(token.agencyId).toBeUndefined();
    expect(token.role).toBeUndefined();
  });
});
