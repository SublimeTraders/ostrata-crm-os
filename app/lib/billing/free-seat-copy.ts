import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";

function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_FREE_SEAT_POOL_SIZE;
  return Math.max(1, Math.round(count));
}

function isFrench(locale: string): boolean {
  return locale.toLowerCase().startsWith("fr");
}

/** e.g. "3 people" / "3 personnes" */
export function freeSeatPeoplePhrase(locale: string, count: number): string {
  const n = normalizeCount(count);
  const fr = isFrench(locale);
  const plural = new Intl.PluralRules(fr ? "fr" : "en").select(n);
  if (fr) {
    return plural === "one" ? `${n} personne` : `${n} personnes`;
  }
  return plural === "one" ? `${n} person` : `${n} people`;
}

/** e.g. "3 seats" / "3 sièges" */
export function freeSeatSeatsPhrase(locale: string, count: number): string {
  const n = normalizeCount(count);
  const fr = isFrench(locale);
  const plural = new Intl.PluralRules(fr ? "fr" : "en").select(n);
  if (fr) {
    return plural === "one" ? `${n} siège` : `${n} sièges`;
  }
  return plural === "one" ? `${n} seat` : `${n} seats`;
}

/** e.g. "3 free seats" / "3 sièges gratuits" */
export function freeSeatFreeSeatsPhrase(locale: string, count: number): string {
  const n = normalizeCount(count);
  const fr = isFrench(locale);
  const plural = new Intl.PluralRules(fr ? "fr" : "en").select(n);
  if (fr) {
    return plural === "one" ? `${n} siège gratuit` : `${n} sièges gratuits`;
  }
  return plural === "one" ? `${n} free seat` : `${n} free seats`;
}

/** e.g. "up to 3 people" / "jusqu’à 3 personnes" */
export function freeSeatUpToPeople(locale: string, count: number): string {
  const people = freeSeatPeoplePhrase(locale, count);
  return isFrench(locale) ? `jusqu’à ${people}` : `up to ${people}`;
}

/** e.g. "up to 3 seats" / "jusqu’à 3 sièges" */
export function freeSeatUpToSeats(locale: string, count: number): string {
  const seats = freeSeatSeatsPhrase(locale, count);
  return isFrench(locale) ? `jusqu’à ${seats}` : `up to ${seats}`;
}

/** e.g. "up to 3 free seats" / "jusqu’à 3 sièges gratuits" */
export function freeSeatUpToFreeSeats(locale: string, count: number): string {
  const seats = freeSeatFreeSeatsPhrase(locale, count);
  return isFrench(locale) ? `jusqu’à ${seats}` : `up to ${seats}`;
}

/** Ordinal for the first member that needs a paid seat (free pool + 1). */
export function freeSeatOverflowMemberOrdinal(locale: string, count: number): string {
  const n = normalizeCount(count) + 1;
  const fr = isFrench(locale);
  if (fr) {
    return `${n}ᵉ`;
  }
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Replace free-seat placeholders in raw marketing / help / SEO copy.
 * Supported tokens: {upToPeople}, {upToSeats}, {upToFreeSeats}, {people},
 * {seats}, {freeSeats}, {overflowMember}, {count}.
 */
export function fillFreeSeatPlaceholders(
  text: string,
  locale: string,
  count: number = DEFAULT_FREE_SEAT_POOL_SIZE,
): string {
  const n = normalizeCount(count);
  return text
    .replaceAll("{upToPeople}", freeSeatUpToPeople(locale, n))
    .replaceAll("{upToSeats}", freeSeatUpToSeats(locale, n))
    .replaceAll("{upToFreeSeats}", freeSeatUpToFreeSeats(locale, n))
    .replaceAll("{people}", freeSeatPeoplePhrase(locale, n))
    .replaceAll("{seats}", freeSeatSeatsPhrase(locale, n))
    .replaceAll("{freeSeats}", freeSeatFreeSeatsPhrase(locale, n))
    .replaceAll("{overflowMember}", freeSeatOverflowMemberOrdinal(locale, n))
    .replaceAll("{count}", String(n));
}

/** Guide / marketing raw strings that may include {price} and free-seat tokens. */
export function fillGuideCopyPlaceholders(
  text: string,
  locale: string,
  opts: { price?: string; freeSeatPoolSize?: number } = {},
): string {
  const withPrice =
    opts.price !== undefined ? text.replaceAll("{price}", opts.price) : text;
  return fillFreeSeatPlaceholders(
    withPrice,
    locale,
    opts.freeSeatPoolSize ?? DEFAULT_FREE_SEAT_POOL_SIZE,
  );
}
