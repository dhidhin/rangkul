import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptField,
  decryptOptionalField,
  encryptField,
  encryptOptionalField,
  FieldEncryptionError,
  parseEncryptionKeyRing,
} from "@/lib/crypto/field-encryption";

function makeBase64Key(): string {
  return crypto.randomBytes(32).toString("base64");
}

describe("field-encryption (AES-256-GCM)", () => {
  it("encrypts and decrypts UTF-8 text roundtrip with unique IVs", () => {
    const keyRing = parseEncryptionKeyRing(
      JSON.stringify({ k1: makeBase64Key() }),
    );
    const plaintext =
      "Kronologi kejadian perundungan di koridor lantai 2 — sensitif 🔒";

    const first = encryptField(plaintext, { keyRing, activeKeyId: "k1" });
    const second = encryptField(plaintext, { keyRing, activeKeyId: "k1" });

    expect(first.keyId).toBe("k1");
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.ciphertext.startsWith("v1:k1:")).toBe(true);
    expect(decryptField(first.ciphertext, { keyRing })).toBe(plaintext);
    expect(decryptField(second.ciphertext, { keyRing })).toBe(plaintext);
  });

  it("supports key rotation while decrypting legacy keyId payloads", () => {
    const k1 = makeBase64Key();
    const k2 = makeBase64Key();
    const keyRing = parseEncryptionKeyRing(JSON.stringify({ k1, k2 }));

    const oldRecord = encryptField("catatan lama", {
      keyRing,
      activeKeyId: "k1",
    });
    const newRecord = encryptField("catatan baru", {
      keyRing,
      activeKeyId: "k2",
    });

    expect(decryptField(oldRecord.ciphertext, { keyRing })).toBe("catatan lama");
    expect(decryptField(newRecord.ciphertext, { keyRing })).toBe("catatan baru");
  });

  it("detects tampering in ciphertext, auth tag, or keyId AAD", () => {
    const keyRing = parseEncryptionKeyRing(
      JSON.stringify({ k1: makeBase64Key(), k2: makeBase64Key() }),
    );
    const encrypted = encryptField("rahasia siswa", {
      keyRing,
      activeKeyId: "k1",
    });
    const parts = encrypted.ciphertext.split(":");
    expect(parts).toHaveLength(5);

    // Tamper ciphertext byte
    const tamperedCipher = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3]}:AAAA`;
    expect(() => decryptField(tamperedCipher, { keyRing })).toThrowError(
      FieldEncryptionError,
    );

    // Tamper keyId (AAD mismatch)
    const tamperedKeyId = `${parts[0]}:k2:${parts[2]}:${parts[3]}:${parts[4]}`;
    expect(() => decryptField(tamperedKeyId, { keyRing })).toThrowError(
      FieldEncryptionError,
    );
  });

  it("handles optional fields and rejects invalid key lengths", () => {
    const keyRing = parseEncryptionKeyRing(
      JSON.stringify({ k1: makeBase64Key() }),
    );
    expect(encryptOptionalField(null, { keyRing, activeKeyId: "k1" })).toBeNull();
    expect(decryptOptionalField(undefined, { keyRing })).toBeNull();

    expect(() =>
      parseEncryptionKeyRing(
        JSON.stringify({ k1: Buffer.from("short").toString("base64") }),
      ),
    ).toThrowError(FieldEncryptionError);
  });
});
