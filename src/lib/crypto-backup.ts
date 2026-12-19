export interface EncryptedBackupEnvelope {
  crypto_version: number;
  kdf_iterations: number;
  salt_b64: string;
  iv_b64: string;
  ciphertext_b64: string;
  checksum_sha256: string;
}

const DEFAULT_KDF_ITERATIONS = 250000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function ensureWebCrypto(): SubtleCrypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new Error('Tu dispositivo no soporta cifrado Web Crypto AES-256.');
  }
  return globalThis.crypto.subtle;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = ensureWebCrypto();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupPayload(
  plaintextJson: string,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  const cleanPass = passphrase || '';
  if (cleanPass.length < 8) {
    throw new Error('La clave de respaldo debe tener al menos 8 caracteres.');
  }
  const subtle = ensureWebCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPass, salt, DEFAULT_KDF_ITERATIONS);

  const plainBytes = new TextEncoder().encode(plaintextJson);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plainBytes
  );
  const cipherBytes = new Uint8Array(cipherBuffer);
  const digestBuffer = await subtle.digest('SHA-256', cipherBytes);
  const checksumHex = bytesToHex(new Uint8Array(digestBuffer));

  return {
    crypto_version: 1,
    kdf_iterations: DEFAULT_KDF_ITERATIONS,
    salt_b64: bytesToBase64(salt),
    iv_b64: bytesToBase64(iv),
    ciphertext_b64: bytesToBase64(cipherBytes),
    checksum_sha256: checksumHex,
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<string> {
  const cleanPass = passphrase || '';
  if (cleanPass.length < 8) {
    throw new Error('Ingresa tu clave de respaldo (mínimo 8 caracteres).');
  }
  if (
    typeof envelope.kdf_iterations !== 'number' ||
    !Number.isFinite(envelope.kdf_iterations) ||
    envelope.kdf_iterations < 100000 ||
    envelope.kdf_iterations > 1000000
  ) {
    throw new Error('Formato de respaldo cifrado inválido.');
  }
  const subtle = ensureWebCrypto();
  const salt = base64ToBytes(envelope.salt_b64);
  const iv = base64ToBytes(envelope.iv_b64);
  if (salt.length !== 16 || iv.length !== 12) {
    throw new Error('Formato de respaldo cifrado inválido.');
  }
  const cipherBytes = base64ToBytes(envelope.ciphertext_b64);

  const digestBuffer = await subtle.digest('SHA-256', cipherBytes as BufferSource);
  const actualChecksum = bytesToHex(new Uint8Array(digestBuffer));
  if (
    envelope.checksum_sha256 &&
    actualChecksum.toLowerCase() !== envelope.checksum_sha256.toLowerCase()
  ) {
    throw new Error('El respaldo en la nube falló la verificación de integridad.');
  }

  const key = await deriveAesKey(cleanPass, salt, envelope.kdf_iterations);
  try {
    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Clave de respaldo incorrecta o respaldo dañado.');
  }
}
