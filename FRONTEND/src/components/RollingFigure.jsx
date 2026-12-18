import { useState } from "react";
import { useMediaQuery } from "@mui/material";

// A reel shows each digit three times over; it comes to rest on the third cycle
const DIGITS = Array.from({ length: 30 }, (_, index) => index % 10);
const isDigit = (character) => /\d/.test(character);

/**
 * A figure whose digits roll like odometer reels when it changes (UI_Guidelines.md, "Interaction patterns").
 * `text` is the figure as it is shown ("$1,234.56") or "—" while there is none. The first figure, or one whose
 * length changed, rolls every digit; later ones roll only the digits that changed from the last figure shown,
 * so the "—" shown while the server answers an edit doesn't count. They stop from left to right. Screen readers
 * get the plain `text`; the reels are hidden. Under reduced motion, and for "—", it is plain text.
 */
const RollingFigure = ({ text }) => {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
  // The last figure shown (not "—"), the one before it, and a count that gives a restarted reel a new key
  const [shown, setShown] = useState({ text, figure: text, from: text, version: 0 });
  if (shown.text !== text) {
    setShown(text === "—"
      ? { ...shown, text }
      : { text, figure: text, from: shown.figure, version: shown.version + 1 });
  }

  if (reducedMotion || text === "—") return text;

  const { from, version } = shown;
  const sameShape = from !== "—" && from.length === text.length;
  let order = 0;

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex leading-[1.2]">
        {[...text].map((character, index) => {
          if (!isDigit(character)) return <span key={`c${index}`}>{character}</span>;
          const was = sameShape && isDigit(from[index]) ? Number(from[index]) : null;
          const rolls = version > 0 && was !== Number(character);
          return (
            <span key={rolls ? `${index}-${version}` : `${index}-rest`} className="inline-block h-[1.2em] overflow-hidden">
              <span
                className={`reel-strip flex flex-col ${rolls ? "reel-roll" : ""}`}
                style={{
                  "--from": was ?? 0,
                  "--to": 20 + Number(character),
                  "--roll-ms": `${600 + 90 * (rolls ? order++ : 0)}ms`,
                }}
              >
                {DIGITS.map((digit, position) => <span key={position} className="block h-[1.2em]">{digit}</span>)}
              </span>
            </span>
          );
        })}
      </span>
    </>
  );
};

export default RollingFigure;
