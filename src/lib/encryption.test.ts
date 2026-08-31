import { createCipheriv, randomBytes } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/encryption";

/** Cifra con la derivacion anterior: primeros 32 caracteres de la clave en UTF-8. */
function encryptWithLegacyKey(value: string, rawKey: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(rawKey.slice(0, 32), "utf8"), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}

describe("channel secret encryption", () => {
  beforeEach(() => {
    vi.stubEnv("CHANNEL_CONFIG_ENCRYPTION_KEY", "a".repeat(64));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("round-trips a secret with a hex key", () => {
    const encrypted = encryptSecret("twilio-auth-token");

    expect(encrypted).not.toContain("twilio-auth-token");
    expect(decryptSecret(encrypted)).toBe("twilio-auth-token");
  });

  it("round-trips a secret with a passphrase key", () => {
    vi.stubEnv("CHANNEL_CONFIG_ENCRYPTION_KEY", "una-frase-larga-de-mas-de-32-caracteres");

    expect(decryptSecret(encryptSecret("sendgrid-key"))).toBe("sendgrid-key");
  });

  it("still decrypts secrets written with the previous key derivation", () => {
    const rawKey = "una-frase-larga-de-mas-de-32-caracteres";
    vi.stubEnv("CHANNEL_CONFIG_ENCRYPTION_KEY", rawKey);
    const legacyValue = encryptWithLegacyKey("legacy-token", rawKey);

    expect(decryptSecret(legacyValue)).toBe("legacy-token");
  });

  it("returns plain values that were never encrypted", () => {
    expect(decryptSecret("not-encrypted")).toBe("not-encrypted");
  });

  it("refuses to derive a key in production without CHANNEL_CONFIG_ENCRYPTION_KEY", () => {
    vi.stubEnv("CHANNEL_CONFIG_ENCRYPTION_KEY", "");
    vi.stubEnv("NODE_ENV", "production");

    expect(() => encryptSecret("secret")).toThrow(/CHANNEL_CONFIG_ENCRYPTION_KEY/);
  });
});
