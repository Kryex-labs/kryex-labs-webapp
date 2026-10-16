/* The real Kryex K mark for every share card (app/og and the
   opengraph-image files for /, /security and /demo) — the same white-circle
   icon as the favicon (app/icon.png), so a shared link matches the browser
   tab and the Google result. */
export async function brandMark() {
  const mark = await fetch(new URL("../app/icon.png", import.meta.url)).then((r) => r.arrayBuffer());
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={mark as unknown as string} width={46} height={46} />;
}
