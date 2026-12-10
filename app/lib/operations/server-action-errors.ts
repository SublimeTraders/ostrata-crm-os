/** Next.js client error when a server action response is interrupted (HMR, navigation, etc.). */
export function isServerActionTransportError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("An unexpected response was received from the server")
  );
}

/** Fetch / network interruption while a pilot API request is in flight. */
export function isPilotApiTransportError(error: unknown): boolean {
  if (isServerActionTransportError(error)) {
    return true;
  }
  if (error instanceof TypeError) {
    return true;
  }
  return (
    error instanceof Error &&
    (/failed to fetch|networkerror|load failed/i.test(error.message) ||
      error.message === "not_found")
  );
}

/** Swallow dev/HMR transport failures; log everything else. */
export function logUnlessPilotTransportError(
  scope: string,
  error: unknown,
): void {
  if (!isPilotApiTransportError(error)) {
    console.error(scope, error);
  }
}

export function catchPilotTransportError<T>(
  promise: Promise<T>,
  scope: string,
): Promise<T | undefined> {
  return promise.catch((error) => {
    logUnlessPilotTransportError(scope, error);
    return undefined;
  });
}
