import type { ReactNode } from "react";
import CopyPageButton from "./CopyPageButton";

type Props = {
  icon: (p: { className?: string }) => React.ReactElement;
  kicker: string;
  title: string;
  lede: ReactNode;
};

/* Shared head for every guide page — kicker, h1, lede, and the copy-page
   button aligned top-right (same spot Claude's docs put it). Extracted
   once every guide needed the identical block, so it can't drift
   per-page (spacing, button placement) the way four hand-copied blocks
   eventually would. */
export default function DocsPageHead({ icon: Icon, kicker, title, lede }: Props) {
  return (
    <div className="docs-page-head">
      <div className="docs-page-head-top">
        <span className="docs-kicker">
          <Icon className="ico ico-sm" />
          {kicker}
        </span>
        <CopyPageButton />
      </div>
      <h1>{title}</h1>
      <p className="docs-lede">{lede}</p>
    </div>
  );
}
