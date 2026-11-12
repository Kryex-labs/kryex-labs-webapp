"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";
import { LAUNCH_VIDEO } from "@/lib/video";
import { SITE_URL } from "@/lib/seo";

/* ═══════════════════════════════════════════════════════════════════════
   Product video section (homepage + /kryex-code).

   Browsers never allow autoplay WITH sound, so: nothing loads until the
   section is near the viewport (a poster image stands in — no YouTube
   script on first paint). When at least half of it is on screen it plays
   muted; scrolled away, it pauses. "Play with sound" restarts it from the
   beginning with audio. Reduced motion: no autoplay, a normal play button.

   Controlled through the YouTube IFrame API's postMessage commands, so no
   extra script is loaded. Renders nothing until LAUNCH_VIDEO.youtubeId is
   set (lib/video.ts).
   ═══════════════════════════════════════════════════════════════════════ */

function command(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
}

export default function LaunchVideo({
  id = "product-video",
  title = "Kryex Code and Kryex Admin,",
  muted = "working together.",
}: { id?: string; title?: string; muted?: string }) {
  const v = LAUNCH_VIDEO;
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [load, setLoad] = useState(false);
  const [withSound, setWithSound] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  /* Load the player (with autoplay, muted) the first time half the frame
     is on screen; after that, pause when it leaves and resume when it
     comes back. Reduced motion: never autoplay — the button starts it. */
  useEffect(() => {
    const el = wrap.current;
    if (!el || !v.youtubeId) return;
    const io = new IntersectionObserver(
      ([e]) => {
        const inView = e.intersectionRatio >= 0.5;
        if (inView && !reduced) setLoad(true);
        if (inView) command(frame.current, "playVideo");
        else command(frame.current, "pauseVideo");
      },
      { threshold: [0, 0.5] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [v.youtubeId, reduced]);

  if (!v.youtubeId) return null;

  const params = new URLSearchParams({
    enablejsapi: "1", autoplay: withSound ? "1" : reduced ? "0" : "1", mute: withSound ? "0" : "1", playsinline: "1", rel: "0", modestbranding: "1", cc_load_policy: "1",
    loop: "1", playlist: v.youtubeId, origin: SITE_URL,
  });
  const src = `https://www.youtube-nocookie.com/embed/${v.youtubeId}?${params.toString()}`;

  /* After a click the browser allows sound, so the player simply reloads
     from the start with sound on (the src changes with `withSound`). */
  const playWithSound = () => {
    setWithSound(true);
    setLoad(true);
  };

  const schema = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: v.title,
    description: v.description,
    thumbnailUrl: `https://i.ytimg.com/vi/${v.youtubeId}/maxresdefault.jpg`,
    embedUrl: `https://www.youtube.com/embed/${v.youtubeId}`,
    contentUrl: `https://www.youtube.com/watch?v=${v.youtubeId}`,
    ...(v.uploadDate ? { uploadDate: v.uploadDate } : {}),
    ...(v.duration ? { duration: v.duration } : {}),
    publisher: { "@type": "Organization", name: "Kryex Labs", url: SITE_URL },
  };

  return (
    <section className="lv" id={id} aria-label="Kryex product video">
      <div className="wrap">
        <div className="lv-head">
          <span className="lv-eyebrow">See it in action</span>
          <h2 className="lv-h2">{title} <span className="lv-muted">{muted}</span></h2>
        </div>
        <div className="lv-frame" ref={wrap}>
          {load ? (
            <iframe
              ref={frame}
              src={src}
              title={v.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              loading="lazy"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`https://i.ytimg.com/vi/${v.youtubeId}/maxresdefault.jpg`} alt="" className="lv-poster" />
          )}
          {!withSound && (
            <button type="button" className="lv-sound" onClick={playWithSound}>
              <I.Play className="ico" />
              Play with sound
            </button>
          )}
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
    </section>
  );
}
