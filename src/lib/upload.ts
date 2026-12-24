import { AppError } from "./api";

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_UPLOAD_BYTES = 500 * 1024; // 500 KB limit

/**
 * Validates uploaded image data URLs strictly (MIME allowlist + decoded size cap).
 * Blocks image/svg+xml and arbitrary payloads to prevent stored XSS.
 */
export function validateLogoDataUrl(
  input: string | null | undefined
): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
    trimmed
  );
  if (!match) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Logo must be a valid PNG, JPEG, or WebP image file.",
      400
    );
  }
  const mime = match[1]!.toLowerCase();
  const base64 = match[2]!;
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Only PNG, JPEG, and WebP logos are allowed (SVG uploads are blocked for security).",
      400
    );
  }

  const decoded = Buffer.from(base64, "base64");
  if (decoded.length === 0 || decoded.length > MAX_UPLOAD_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Logo file size must be under ${Math.round(MAX_UPLOAD_BYTES / 1024)} KB.`,
      400
    );
  }

  // Basic magic-byte check matching declared MIME type
  const isPng =
    decoded.length >= 8 &&
    decoded[0] === 0x89 &&
    decoded[1] === 0x50 &&
    decoded[2] === 0x4e &&
    decoded[3] === 0x47;
  const isJpeg =
    decoded.length >= 3 &&
    decoded[0] === 0xff &&
    decoded[1] === 0xd8 &&
    decoded[2] === 0xff;
  const isWebp =
    decoded.length >= 12 &&
    decoded.toString("ascii", 0, 4) === "RIFF" &&
    decoded.toString("ascii", 8, 12) === "WEBP";

  if (
    (mime === "image/png" && !isPng) ||
    (mime === "image/jpeg" && !isJpeg) ||
    (mime === "image/webp" && !isWebp)
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Uploaded file contents do not match the declared image format.",
      400
    );
  }

  return trimmed;
}
