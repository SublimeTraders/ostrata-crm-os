type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Listener = (event: BeforeInstallPromptEvent | null) => void;

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<Listener>();
let listening = false;

function emit() {
  for (const listener of listeners) {
    listener(deferred);
  }
}

function onBeforeInstallPrompt(event: Event) {
  event.preventDefault();
  deferred = event as BeforeInstallPromptEvent;
  emit();
}

function onAppInstalled() {
  deferred = null;
  emit();
}

/** Start capturing beforeinstallprompt early (any authenticated/marketing page). */
export function ensurePwaInstallListener() {
  if (typeof window === "undefined" || listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  window.addEventListener("appinstalled", onAppInstalled);
}

export function getDeferredInstallPrompt() {
  return deferred;
}

export function clearDeferredInstallPrompt() {
  deferred = null;
  emit();
}

export function subscribeDeferredInstallPrompt(listener: Listener) {
  listeners.add(listener);
  listener(deferred);
  return () => {
    listeners.delete(listener);
  };
}

export type { BeforeInstallPromptEvent };
