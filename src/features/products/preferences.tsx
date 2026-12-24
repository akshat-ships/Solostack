"use client";
import type { ShortcutSnapshot, Shortcuts, SaveResult } from "./shortcut-state";
import {
  createContext,
  useContext,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { savedProducts, type Slug } from "./catalog";

const changed = "stackivo:bundle";
const volatile = new Map<string, string>();
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(changed, update);
  };
}

function useBrowserBundle(scope: string) {
  const key = "stackivo:products:v1:" + scope;
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      if (volatile.has(key)) return volatile.get(key)!;
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  function save(ids: Slug[] | null) {
    const value = JSON.stringify(ids);
    try {
      if (ids === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      volatile.delete(key);
    } catch {
      volatile.set(key, value);
    }
    window.dispatchEvent(new Event(changed));
  }
  return {
    ids: savedProducts(raw),
    save,
    pending: false,
    warning: "",
    status: volatile.has(key) ? "Storage unavailable · this session only" : "Saved in this browser",
    canSync: false,
    /** Nothing has ever been chosen here, and the account can save a first choice. */
    fresh: false,
    /** Someone invited to help keeps the full menu until they trim it. */
    guest: false,
  };
}

type Bundle = ReturnType<typeof useBrowserBundle>;
const Account = createContext<{ scope: string; bundle: Bundle } | null>(null);

export function AccountShortcuts({
  scope,
  initial,
  persist,
  guest = false,
  children,
}: {
  scope: string;
  initial: ShortcutSnapshot | null;
  persist: (scope: string, expected: number, ids: Shortcuts) => Promise<SaveResult>;
  guest?: boolean;
  children: ReactNode;
}) {
  const browser = useBrowserBundle(scope);
  const [saved, setSaved] = useState(initial);
  const [pending, setPending] = useState(false);
  const [warning, setWarning] = useState("");
  const running = useRef(false);
  // Revision zero has no account selection. Keep older local preferences
  // until the owner explicitly syncs them or edits their menu.
  const snapshot = initial && (!saved || initial.revision > saved.revision) ? initial : saved;
  async function save(ids: Shortcuts) {
    if (running.current || !snapshot) return;
    running.current = true;
    setPending(true);
    setWarning("");
    try {
      const result = await persist(scope, snapshot.revision, ids);
      if (result.status === "saved") {
        setSaved(result.snapshot);
        browser.save(result.snapshot.ids);
      } else if (result.status === "conflict") {
        setWarning("Your shortcuts changed elsewhere. Reload to see the latest selection.");
      } else {
        setWarning("We couldn’t confirm this change. Reload and check your shortcuts.");
      }
    } catch {
      setWarning("Connection interrupted. Reload to check your shortcuts.");
    } finally {
      setPending(false);
      running.current = false;
    }
  }
  const bundle: Bundle = snapshot
    ? {
        ids: snapshot.revision ? snapshot.ids : browser.ids,
        save,
        pending,
        warning,
        canSync: snapshot.revision === 0 && browser.ids !== null,
        fresh: !guest && snapshot.revision === 0 && browser.ids === null,
        guest,
        status: pending
          ? "Saving…"
          : snapshot.revision
            ? "Saved to your account for this workspace"
            : browser.ids
              ? browser.status
              : "Changes save to your account",
      }
    : { ...browser, guest };
  return <Account.Provider value={{ scope, bundle }}>{children}</Account.Provider>;
}

export function useBundle(scope: string): Bundle {
  const account = useContext(Account);
  const browser = useBrowserBundle(scope);
  return account?.scope === scope ? account.bundle : browser;
}
