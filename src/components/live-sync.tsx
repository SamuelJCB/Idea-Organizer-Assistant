"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { clearSnapshot } from "@/lib/snapshot";
import { createClient } from "@/lib/supabase/browser";

const TABLES = ["projects", "project_logs", "todos", "project_order", "collection_items", "ideas"] as const;
/** Several changes in a row (a move saves twice) become one refresh. */
const SETTLE_MS = 100;
/** How often to check for changes while the live connection is unavailable. */
const FALLBACK_MS = 10_000;

/** Reloads the page's data whenever something changes on another device or through Claude. */
export function LiveSync() {
  const router = useRouter();
  const signedOut = usePathname() === "/login";

  useEffect(() => {
    if (signedOut) {
      clearSnapshot();
      return;
    }

    let live = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), SETTLE_MS);
    };
    // Devices drop the connection while asleep, so catch up on return.
    const onReturn = () => {
      if (document.visibilityState === "visible") refresh();
    };

    const supabase = createClient();
    const channel = supabase.channel("nova-changes");
    for (const table of TABLES) channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    channel.on("system", {}, (message) => {
      if (message.extension !== "postgres_changes") return;
      live = message.status === "ok";
      if (live) refresh();
    });
    // The connection must carry the login, or the database shares nothing with it.
    supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channel.subscribe((status) => {
        if (status !== "SUBSCRIBED") live = false;
      });
    });

    const poll = setInterval(() => {
      if (!live) onReturn();
    }, FALLBACK_MS);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    window.addEventListener("popstate", onReturn);

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
      window.removeEventListener("popstate", onReturn);
      void supabase.removeChannel(channel);
    };
  }, [router, signedOut]);

  return null;
}
