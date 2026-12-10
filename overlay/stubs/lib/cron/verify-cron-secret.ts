import { timingSafeEqual } from "node:crypto";

function safeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export function verifyCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return false;
  }

  const auth = request.headers.get("authorization")?.trim() ?? "";
  if (auth.startsWith("Bearer ") && safeEqualString(auth.slice("Bearer ".length), secret)) {
    return true;
  }

  const header = request.headers.get("x-cron-secret")?.trim() ?? "";
  return header.length > 0 && safeEqualString(header, secret);
}
