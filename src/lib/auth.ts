import type { NextAuthOptions, User as NextAuthUser } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

/** Cada cuanto se reconfirman agencyId y role contra la base. */
const TOKEN_REVALIDATION_INTERVAL_MS = 5 * 60 * 1000;

interface TenantUser extends NextAuthUser {
  agencyId: string;
  role: string;
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt"
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials): Promise<TenantUser | null> {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email }
        });
        if (!user) {
          return null;
        }

        const validPassword = await compare(parsed.data.password, user.hashedPassword);
        if (!validPassword) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          agencyId: user.agencyId,
          role: user.role
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const tenantUser = user as TenantUser;
        token.userId = tenantUser.id;
        token.agencyId = tenantUser.agencyId;
        token.role = tenantUser.role;
        token.checkedAt = Date.now();
        return token;
      }

      // El JWT lleva agencyId y role adentro: sin revalidar, un usuario eliminado o
      // degradado de rol conserva sus permisos viejos hasta que expire el token.
      if (Date.now() - (token.checkedAt ?? 0) < TOKEN_REVALIDATION_INTERVAL_MS) {
        return token;
      }

      const userId = token.userId ?? token.sub;
      const current = userId
        ? await prisma.user.findUnique({ where: { id: userId }, select: { agencyId: true, role: true } })
        : null;

      if (!current) {
        // Sin agencyId, getAgencyContext devuelve 401 y el middleware manda al login.
        token.agencyId = undefined;
        token.role = undefined;
        return token;
      }

      token.agencyId = current.agencyId;
      token.role = current.role;
      token.checkedAt = Date.now();
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId ?? token.sub ?? "");
        session.user.agencyId = String(token.agencyId ?? "");
        session.user.role = String(token.role ?? "");
      }
      return session;
    }
  },
  pages: {
    signIn: "/login"
  }
};
