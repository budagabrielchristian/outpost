/** Installing the site as an app. Browsers disagree on how, so this works out which way this one offers. */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    __install?: InstallEvent | null;
  }
}

/** "prompt": the browser can ask right away. "ios"/"android": the person has to use the browser's menu. */
export type InstallWay = "prompt" | "ios" | "android" | null;

const CHANGED = "install-changed";

/** Runs before React: the browser may offer the install before the page is ready to listen. */
export const INSTALL_BOOT_SCRIPT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event('${CHANGED}'))});addEventListener('appinstalled',function(){window.__install=null;dispatchEvent(new Event('${CHANGED}'))});`;

export function watchInstall(onChange: () => void) {
  const app = window.matchMedia("(display-mode: standalone)");
  window.addEventListener(CHANGED, onChange);
  app.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    app.removeEventListener("change", onChange);
  };
}

export function installWay(): InstallWay {
  const inApp = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (inApp) return null;
  if (window.__install) return "prompt";
  const ua = navigator.userAgent;
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}

export async function askInstall() {
  const event = window.__install;
  if (!event) return;
  // The browser only lets each offer be used once.
  window.__install = null;
  await event.prompt();
  await event.userChoice;
  window.dispatchEvent(new Event(CHANGED));
}
