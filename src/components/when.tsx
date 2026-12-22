"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * A short date, like "Dec 22", with the year added when it isn't this year.
 * Written by the browser only, so every date uses your own time zone and date style.
 */
export function When({ iso }: { iso: string }) {
  // False on the server and during the browser's first pass, then true.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!inBrowser) return <time dateTime={iso} />;

  const date = new Date(iso);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  const text = date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(thisYear ? {} : { year: "numeric" }),
  });
  return (
    <time dateTime={iso} title={date.toLocaleString()}>
      {text}
    </time>
  );
}
