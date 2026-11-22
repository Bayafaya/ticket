/**
 * Токен личной ссылки ученика (/s/<token>).
 * 24 случайных байта в base64url = 32 символа. Работает и в Node, и в браузере.
 */
export const generateAccessToken = (): string => {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const isValidAccessToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{32,64}$/.test(value);

export const STUDENT_CABINET_PATH = "/s";
