/** Render size in CSS pixels (1:1 with generated PNG). */
export const TOTP_QR_DISPLAY_PX = 280;

/** Normalize QR payload for `<img src>` (data URL, remote URL, or raw SVG). */
export function totpQrImageSrc(qrCode: string): string {
  const trimmed = qrCode.trim();
  if (trimmed.startsWith("data:") || trimmed.startsWith("http")) {
    return trimmed;
  }
  if (trimmed.startsWith("<svg")) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
  }
  return trimmed;
}
