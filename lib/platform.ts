import { headers } from "next/headers";
import type { Platform } from "./release";

/* Shared by the home page (Hero) and the download page: reads the
   request's own User-Agent header server-side, so whichever platform is
   highlighted/ordered first is correct in the very first HTML the browser
   paints — no client-side flash of the wrong one, no hydration
   mismatch to work around. Never used to decide what's actually offered;
   both platforms are always shown, this only decides which one is
   presented as "yours". Defaults to Windows for anything that isn't
   recognizably a Mac, including mobile devices, which can't run either
   desktop build anyway. */
export async function detectPlatform(): Promise<Platform> {
  const ua = (await headers()).get("user-agent") ?? "";
  const isMac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  return isMac ? "mac" : "windows";
}
