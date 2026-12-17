/**
 * A drawn thumbnail of one invoice PDF layout, for the choice on the Business page. It is a sketch in the
 * tokens (never a picture of a real page): bars stand for text, so it is `aria-hidden` and the card's
 * name and line say what the layout is. The values are the keys of `INVOICE_LAYOUTS` in utils/business.js.
 */

// A row of the line-item table: a long bar for the description and a short one for the amount
const Row = ({ y, width }) => (
  <>
    <rect x="0" y={y} width={width * 0.45} height="2.5" rx="1" className="fill-line" />
    <rect x={width - 12} y={y} width="12" height="2.5" rx="1" className="fill-line" />
  </>
);

// The table and the totals: the same in every layout, set at `x` and `width` on the page
const Work = ({ x, y, width }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="0" y="0" width={width} height="1.2" className="fill-ink" />
    {[6, 13, 20, 27].map((row) => (
      <Row key={row} y={row} width={width} />
    ))}
    <g transform={`translate(${width - 34} 40)`}>
      <rect x="0" y="0" width="34" height="2.5" rx="1" className="fill-line" />
      <rect x="0" y="5" width="34" height="2.5" rx="1" className="fill-line" />
      <rect x="0" y="11" width="34" height="1.6" className="fill-primary" />
      <rect x="0" y="15" width="34" height="4.5" rx="1" className="fill-primary" />
    </g>
  </g>
);

const Letterhead = () => (
  <>
    <rect x="8" y="10" width="38" height="5" rx="1" className="fill-ink" />
    <rect x="8" y="18" width="30" height="2.5" rx="1" className="fill-line" />
    <rect x="70" y="11" width="22" height="3.5" rx="1" className="fill-primary" />
    <rect x="76" y="17" width="16" height="2.5" rx="1" className="fill-line" />
    <rect x="8" y="26" width="84" height="1.6" className="fill-primary" />
    <rect x="8" y="35" width="14" height="2.5" rx="1" className="fill-ink" />
    <rect x="8" y="40" width="26" height="2.5" rx="1" className="fill-line" />
    <rect x="8" y="45" width="20" height="2.5" rx="1" className="fill-line" />
    <Work x={8} y={57} width={84} />
  </>
);

const SideColumn = () => (
  <>
    <rect x="0" y="0" width="30" height="130" className="fill-canvas" />
    <rect x="5" y="10" width="18" height="3.5" rx="1" className="fill-primary" />
    <rect x="5" y="16" width="14" height="2.5" rx="1" className="fill-line" />
    <rect x="5" y="30" width="10" height="2.5" rx="1" className="fill-ink" />
    <rect x="5" y="35" width="20" height="2.5" rx="1" className="fill-line" />
    <rect x="5" y="40" width="16" height="2.5" rx="1" className="fill-line" />
    <rect x="5" y="55" width="20" height="2.5" rx="1" className="fill-line" />
    <rect x="37" y="10" width="34" height="5" rx="1" className="fill-ink" />
    <rect x="37" y="18" width="26" height="2.5" rx="1" className="fill-line" />
    <Work x={37} y={34} width={56} />
  </>
);

const EmeraldBand = () => (
  <>
    <rect x="0" y="0" width="100" height="27" className="fill-primary" />
    <rect x="8" y="9" width="38" height="5" rx="1" className="fill-white" />
    <rect x="8" y="17" width="30" height="2.5" rx="1" className="fill-white" opacity="0.7" />
    <rect x="70" y="10" width="22" height="3.5" rx="1" className="fill-white" />
    <rect x="76" y="16" width="16" height="2.5" rx="1" className="fill-white" opacity="0.7" />
    <rect x="8" y="35" width="14" height="2.5" rx="1" className="fill-ink" />
    <rect x="8" y="40" width="26" height="2.5" rx="1" className="fill-line" />
    <rect x="8" y="45" width="20" height="2.5" rx="1" className="fill-line" />
    <Work x={8} y={57} width={84} />
  </>
);

const SKETCHES = { letterhead: Letterhead, "side-column": SideColumn, "emerald-band": EmeraldBand };

const LayoutThumbnail = ({ layout }) => {
  const Sketch = SKETCHES[layout];
  return (
    <svg viewBox="0 0 100 130" aria-hidden="true" focusable="false" className="mx-auto block h-auto w-full max-w-36">
      <rect x="0.5" y="0.5" width="99" height="129" rx="2" className="fill-white stroke-line" />
      <clipPath id={`thumb-${layout}`}>
        <rect x="0.5" y="0.5" width="99" height="129" rx="2" />
      </clipPath>
      <g clipPath={`url(#thumb-${layout})`}>
        <Sketch />
      </g>
    </svg>
  );
};

export default LayoutThumbnail;
