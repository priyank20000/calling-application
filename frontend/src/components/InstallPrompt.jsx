import { useEffect, useState } from 'react';
import { Download, Share, X, SquarePlus as PlusSquare } from 'lucide-react';

const DISMISS_KEY = 'wave-install-dismissed';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Mobile install banner: native prompt on Android/Chrome, an Add to Home
// Screen guide on iOS Safari. Hidden on desktop and once installed.
export default function InstallPrompt() {
  const [installEvent, setInstallEvent] = useState(null);
  const [showBanner, setShowBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [iosDevice, setIosDevice] = useState(false);

  useEffect(() => {
    if (isStandalone()) return undefined;
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return undefined;
    } catch { /* storage unavailable */ }

    const onPromptAvailable = (event) => {
      event.preventDefault();
      setInstallEvent(event);
      setIosDevice(false);
      setShowBanner(true);
    };
    const onInstalled = () => setShowBanner(false);
    window.addEventListener('beforeinstallprompt', onPromptAvailable);
    window.addEventListener('appinstalled', onInstalled);

    // Chrome fires beforeinstallprompt on its own schedule; iOS never fires it,
    // so after a short wait assume iOS and offer the manual guide instead.
    const timer = setTimeout(() => {
      setIosDevice((device) => {
        if (!device) setShowBanner((visible) => visible || isIos());
        return device;
      });
    }, 2500);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPromptAvailable);
      window.removeEventListener('appinstalled', onInstalled);
      clearTimeout(timer);
    };
  }, []);

  if (!showBanner || isStandalone()) return null;

  function dismiss() {
    setShowBanner(false);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* storage unavailable */ }
  }

  function installClick() {
    if (installEvent) {
      installEvent.prompt();
      installEvent.userChoice.finally(() => setShowBanner(false));
    } else if (isIos()) {
      setShowIosGuide(true);
    }
  }

  return (
    <>
      <div
        className="fixed inset-x-3 bottom-[calc(70px+env(safe-area-inset-bottom,0px))] z-40 xl:hidden"
        role="dialog"
        aria-label="Install wave"
      >
        <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface-1/95 p-3 shadow-[var(--shadow-pop)] backdrop-blur-xl animate-[fade-up_0.4s_var(--ease-out-soft)]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-600">
            <Download size={18} className="text-white" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[13px] font-semibold text-ink-0">Get the wave app</p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink-2">Full-screen calls and chats, right from your home screen.</p>
          </div>
          <button
            onClick={installClick}
            className="shrink-0 rounded-full bg-accent-600 px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-accent-500"
          >
            {installEvent ? 'Install' : 'Add'}
          </button>
          <button
            onClick={dismiss}
            aria-label="Dismiss install banner"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-0"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-5" onClick={() => setShowIosGuide(false)}>
          <div
            className="w-full max-w-[340px] rounded-[var(--radius-lg)] border border-line bg-surface-1 p-5 shadow-[var(--shadow-pop)] animate-[pop-in_0.28s_var(--ease-out-soft)]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Add to Home Screen guide"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-[16px] font-bold tracking-tight text-ink-0">Add wave to your Home Screen</h3>
              <button
                onClick={() => setShowIosGuide(false)}
                aria-label="Close guide"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-0"
              >
                <X size={14} />
              </button>
            </div>
            <ol className="mt-4 flex flex-col gap-3 text-[13px] leading-relaxed text-ink-1">
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/15 text-[11px] font-bold text-accent-600 dark:text-accent-300">1</span>
                <span>Tap the <Share size={15} className="inline -translate-y-0.5 text-accent-500" /> <strong className="font-semibold text-ink-0">Share</strong> icon in Safari's toolbar.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/15 text-[11px] font-bold text-accent-600 dark:text-accent-300">2</span>
                <span>Scroll down and tap <strong className="font-semibold text-ink-0">Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500/15 text-[11px] font-bold text-accent-600 dark:text-accent-300">3</span>
                <span>Tap <PlusSquare size={15} className="inline -translate-y-0.5 text-accent-500" /> <strong className="font-semibold text-ink-0">Add</strong> — wave opens full-screen like an app.</span>
              </li>
            </ol>
            <button
              onClick={() => setShowIosGuide(false)}
              className="mt-5 w-full rounded-full bg-accent-600 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-500"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
