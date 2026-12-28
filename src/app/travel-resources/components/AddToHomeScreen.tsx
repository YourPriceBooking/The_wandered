'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface InstallChoice {
  outcome: 'accepted' | 'dismissed';
}

interface InstallPrompt extends Event {
  prompt(): Promise<InstallChoice | void>;
  userChoice: Promise<InstallChoice>;
}

interface InstallNavigator extends Navigator {
  install?: () => Promise<unknown>;
  standalone?: boolean;
}

// Chrome may fire its one-shot event before React hydrates. Keep it on this
// page's script element until the component can take over, not on window.
const capturePrompt = `(function (script) {
  script.capture = function (event) {
    event.preventDefault();
    script.pending = event;
  };
  window.addEventListener('beforeinstallprompt', script.capture, { once: true });
})(document.currentScript);`;

function installSteps() {
  const { userAgent, maxTouchPoints } = navigator;
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return <>
      <li>Open this page in <strong>Safari</strong> and tap <strong>Share</strong>.</li>
      <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
      <li>Tap <strong>Add</strong> to confirm.</li>
    </>;
  }
  if (/Android/.test(userAgent)) {
    return <>
      <li>Open this page in <strong>Chrome</strong> and tap the menu <strong>⋮</strong>.</li>
      <li>Choose <strong>Add to Home screen</strong> or <strong>Install and create shortcut</strong>.</li>
      <li>Tap <strong>Install</strong> or <strong>Create shortcut</strong> and confirm.</li>
    </>;
  }
  if (/Macintosh/.test(userAgent) && /Version\/.*Safari/.test(userAgent)) {
    return <><li>In Safari, choose <strong>File → Add to Dock</strong>.</li><li>Click <strong>Add</strong>.</li></>;
  }
  return <>
    <li>Open this page in <strong>Chrome</strong> or <strong>Edge</strong>.</li>
    <li>Click the install icon in the address bar, then select <strong>Install</strong>.</li>
    <li>In Chrome you can also choose <strong>Cast, save, and share → Install page as app</strong> from the menu.</li>
  </>;
}

export default function AddToHomeScreen() {
  const early = useRef<HTMLScriptElement & { capture?: EventListener; pending?: InstallPrompt }>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [busy, setBusy] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [help, setHelp] = useState(false);

  const closeHelp = useCallback(() => {
    dialog.current?.close?.();
    setHelp(false);
  }, []);

  useEffect(() => {
    const script = early.current;
    if (script?.capture) window.removeEventListener('beforeinstallprompt', script.capture);
    if ((navigator as InstallNavigator).standalone || window.matchMedia('(display-mode: standalone)').matches) {
      setStandalone(true);
      return;
    }
    if (script?.pending) {
      setPrompt(script.pending);
      delete script.pending;
    }
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const finish = () => {
      closeHelp();
      setPrompt(null);
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', finish);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', finish);
    };
  }, [closeHelp]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (element.showModal) element.showModal();
    else element.setAttribute('open', '');
  }, [help]);

  async function add() {
    if (busy || installed) return;
    const browser = navigator as InstallNavigator;
    if (!browser.install && !prompt) {
      setHelp(true);
      return;
    }
    closeHelp();
    setBusy(true);
    try {
      if (prompt && (!browser.install || help)) {
        setPrompt(null);
        const choice = (await prompt.prompt()) ?? await prompt.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } else if (browser.install) {
        await browser.install();
        setPrompt(null);
        setInstalled(true);
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') setHelp(true);
    } finally {
      setBusy(false);
    }
  }

  if (standalone) return null;
  return <>
    <script ref={early} dangerouslySetInnerHTML={{ __html: capturePrompt }} />
    <button type="button" onClick={add} aria-disabled={busy || installed}
      aria-live="polite" aria-busy={busy}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 11 12 2l10 9M5 9v12h14V9" />
        <path d={installed ? 'm9 14 2 2 4-5' : 'M9 14h6m-3-3v6'} />
      </svg>
      {installed ? 'Installed' : 'Add to Home Screen'}
    </button>
    {help && (
      <dialog ref={dialog} aria-labelledby="install-title" onClose={() => setHelp(false)}>
        <h2 id="install-title">Install Travel Tools</h2>
        <ol>{installSteps()}</ol>
        {prompt && <button type="button" onClick={add}>Install now</button>}
        <button type="button" onClick={closeHelp}>Close</button>
      </dialog>
    )}
  </>;
}
