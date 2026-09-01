import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      agencyId: string;
      role: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    agencyId?: string;
    role?: string;
    /** Epoch ms de la ultima revalidacion contra la base. */
    checkedAt?: number;
  }
}
