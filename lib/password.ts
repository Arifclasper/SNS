import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const SCHEME = "scrypt";
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const HEX = /^[0-9a-f]+$/i;

/** Promise wrapper around Node's callback-based scrypt. */
function deriveKey(password: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

/**
 * Hashes a password with a fresh random salt. The stored value has the shape
 * `scrypt$<salt hex>$<hash hex>` so the parameters can be checked on verify.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = await deriveKey(password, salt, KEY_BYTES);
  return `${SCHEME}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Verifies a password against a stored scrypt hash. Malformed or tampered
 * values simply fail the check instead of throwing.
 */
export async function verifyStoredPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  try {
    const parts = String(stored ?? "").split("$");
    if (parts.length !== 3) return false;

    const [scheme, saltHex, hashHex] = parts;
    if (scheme !== SCHEME) return false;
    if (saltHex.length !== SALT_BYTES * 2 || hashHex.length !== KEY_BYTES * 2) {
      return false;
    }
    if (!HEX.test(saltHex) || !HEX.test(hashHex)) return false;

    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    if (salt.length !== SALT_BYTES || expected.length !== KEY_BYTES) return false;

    const actual = await deriveKey(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
