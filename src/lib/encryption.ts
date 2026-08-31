import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";

const DEV_FALLBACK_KEY = "development-channel-config-key";

function getEncryptionKey(): Buffer {
  const rawKey = process.env.CHANNEL_CONFIG_ENCRYPTION_KEY ?? "";

  // Sin esta guarda, un deploy que olvide la variable cifra las credenciales de todos
  // los tenants con una clave que esta publicada en el repositorio.
  if (!rawKey && process.env.NODE_ENV === "production") {
    throw new Error("CHANNEL_CONFIG_ENCRYPTION_KEY es obligatoria en produccion");
  }

  if (/^[a-f0-9]{64}$/i.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }
  // Derivar por hash cubre base64 y frases arbitrarias, y siempre da 32 bytes exactos.
  // Cortar a 32 caracteres UTF-8 podia producir mas de 32 bytes e invalidar la clave.
  return createHash("sha256")
    .update(rawKey || DEV_FALLBACK_KEY)
    .digest();
}

export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(".");
}

/**
 * Derivacion anterior: los primeros 32 caracteres de la clave en UTF-8.
 * Se conserva solo para poder descifrar secretos guardados antes del cambio.
 */
function legacyEncryptionKey(): Buffer | null {
  const rawKey = process.env.CHANNEL_CONFIG_ENCRYPTION_KEY ?? "";
  if (/^[a-f0-9]{64}$/i.test(rawKey) || rawKey.length < 32) {
    return null;
  }
  const key = Buffer.from(rawKey.slice(0, 32), "utf8");
  return key.length === 32 ? key : null;
}

function decryptWith(key: Buffer, iv: string, tag: string, encrypted: string): string {
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()]);
  return decrypted.toString("utf8");
}

export function decryptSecret(value: string): string {
  const [iv, tag, encrypted] = value.split(".");
  if (!iv || !tag || !encrypted) {
    return value;
  }
  try {
    return decryptWith(getEncryptionKey(), iv, tag, encrypted);
  } catch (error) {
    const legacyKey = legacyEncryptionKey();
    if (!legacyKey) {
      throw error;
    }
    return decryptWith(legacyKey, iv, tag, encrypted);
  }
}
