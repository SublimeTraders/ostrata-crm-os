import "server-only";

import QRCode from "qrcode";

import { TOTP_QR_DISPLAY_PX } from "@/lib/auth/totp-qr-display";

const QR_MARGIN_MODULES = 2;

/** TOTP QR from otpauth URI (no center logo — keeps modules scannable). */
export async function generateTotpQrDataUrl(uri: string): Promise<string> {
  return QRCode.toDataURL(uri, {
    errorCorrectionLevel: "M",
    width: TOTP_QR_DISPLAY_PX,
    margin: QR_MARGIN_MODULES,
    color: { dark: "#000000", light: "#ffffff" },
  });
}
