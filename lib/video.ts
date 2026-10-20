/* The Kryex product launch video. Set `youtubeId` (the part after
   "watch?v=" in the YouTube link) and the section appears on the homepage
   and the Kryex Code page; leave it null and nothing renders. The other
   fields feed the VideoObject schema Google uses for video results —
   fill them from the YouTube upload. */
export const LAUNCH_VIDEO: {
  youtubeId: string | null;
  title: string;
  description: string;
  /** ISO date the video was published on YouTube, e.g. "2026-10-20". */
  uploadDate: string;
  /** ISO 8601 duration, e.g. "PT2M30S" for 2 min 30 s. */
  duration: string;
} = {
  youtubeId: "V820GzbgF7E",
  title: "Introducing Kryex Code: a self-hosted coding agent where your server holds the credentials",
  description:
    "See how Kryex Code and Kryex Admin work together: the coding agent plans and runs real work, and every governed action is checked before it runs.",
  uploadDate: "2026-10-20T10:44:35-07:00",
  duration: "PT2M3S",
};
