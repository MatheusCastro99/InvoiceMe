import { useEffect, useId, useRef, useState } from "react";
import { Button, Dialog, useMediaQuery } from "@mui/material";

// A press this short is a quick press (it arms the button); the hold that deletes lasts HOLD_MS; an armed button waits ARM_MS
const QUICK_MS = 250;
const HOLD_MS = 1000;
const ARM_MS = 4000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const HINTS = {
  idle: "Hold to delete, or press twice.",
  holding: "Keep holding…",
  early: "Keep holding to delete. Nothing was deleted.",
  armed: "Press again within 4 seconds to delete.",
};

/**
 * The confirmation before a customer or invoice is deleted (UI_Guidelines.md, "Shared parts"): a MUI `Dialog`
 * (`role="alertdialog"`) with Cancel first and focused, and a danger button that deletes when it is held for 1s
 * or pressed twice. `phase` is the button's state: `idle`, `holding` (the fill sweeps), `early` (released
 * too soon, nothing deleted) or `armed` (a quick press; the next press deletes). Under reduced motion there is no
 * hold: the button is solid and one press deletes. `onConfirm` runs the delete, once per opening; the caller closes the dialog.
 */
const ConfirmDeleteDialog = ({ open, title, body, confirmLabel, onConfirm, onClose }) => {
  const reducedMotion = useMediaQuery(REDUCED_MOTION, { noSsr: true });
  const [phase, setPhase] = useState("idle");
  const holdTimer = useRef(0);
  const armTimer = useRef(0);
  // The press in progress (its start, and whether the button was already armed), or null
  const press = useRef(null);
  // True from a press's start until its own click is let through, so that click is not counted as a second press
  const pressClick = useRef(false);
  // True once this opening has deleted, so a later release, click or double-click can't delete again during the fade-out
  const confirmed = useRef(false);
  const id = useId();
  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;
  const hintId = `${id}-hint`;

  // Closing, or leaving the page, must not let a timer delete afterwards
  useEffect(() => {
    if (!open) return undefined;
    confirmed.current = false;
    return () => {
      clearTimeout(holdTimer.current);
      clearTimeout(armTimer.current);
      press.current = null;
      pressClick.current = false;
    };
  }, [open]);

  // Deletes once per opening
  const confirm = () => {
    if (confirmed.current) return;
    confirmed.current = true;
    clearTimeout(armTimer.current);
    onConfirm();
  };

  const arm = () => {
    clearTimeout(armTimer.current);
    setPhase("armed");
    armTimer.current = setTimeout(() => setPhase("idle"), ARM_MS);
  };

  const startPress = () => {
    if (press.current || confirmed.current) return;
    const armed = phase === "armed";
    press.current = { at: Date.now(), armed };
    pressClick.current = true;
    // An armed button deletes when this press ends; otherwise the press starts a hold
    if (armed) return;
    setPhase("holding");
    holdTimer.current = setTimeout(() => {
      press.current = null;
      confirm();
    }, HOLD_MS);
  };

  // `aborted` is a pointer that left the button, a cancelled touch or a lost focus, which is not a release
  const endPress = (aborted) => {
    const current = press.current;
    if (!current) return;
    press.current = null;
    clearTimeout(holdTimer.current);
    if (aborted) pressClick.current = false;
    if (current.armed) {
      if (!aborted) confirm();
      return;
    }
    if (!aborted && Date.now() - current.at < QUICK_MS) arm();
    else setPhase("early");
  };

  // A click that no pointer or key press started is an activation by assistive technology: a quick press
  const handleClick = () => {
    if (confirmed.current) return;
    if (reducedMotion) {
      confirm();
      return;
    }
    if (pressClick.current) {
      pressClick.current = false;
      return;
    }
    if (phase === "armed") confirm();
    else arm();
  };

  const isPressKey = (event) => event.key === " " || event.key === "Enter";

  const holdHandlers = reducedMotion
    ? {}
    : {
        onPointerDown: (event) => {
          if (event.button === 0) startPress();
        },
        onPointerUp: () => endPress(false),
        onPointerLeave: () => endPress(true),
        onPointerCancel: () => endPress(true),
        onContextMenu: (event) => event.preventDefault(),
        onKeyDown: (event) => {
          if (!isPressKey(event)) return;
          event.preventDefault();
          if (!event.repeat) startPress();
        },
        onKeyUp: (event) => {
          if (!isPressKey(event)) return;
          event.preventDefault();
          endPress(false);
          // A browser may still follow a key release with a click; it is let through, then forgotten
          setTimeout(() => {
            pressClick.current = false;
          }, 0);
        },
        onBlur: () => endPress(true),
      };

  const armed = phase === "armed";
  const holding = phase === "holding";
  const solid = reducedMotion || armed;
  const label = armed ? "Press again to delete" : confirmLabel;
  const hintTone = phase === "early" || armed ? "text-danger" : "text-muted";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      transitionDuration={reducedMotion ? 0 : undefined}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      slotProps={{
        backdrop: { className: "bg-ink/40!" },
        paper: { className: "paper m-4 w-full max-w-md p-6 shadow-card" },
        transition: { onExited: () => setPhase("idle") },
      }}
    >
      <h2 id={titleId} className="text-lg font-semibold text-ink">{title}</h2>
      <p id={bodyId} className="mt-2 text-base text-muted">{body}</p>
      <div className="mt-6 flex items-center justify-end gap-2">
        <Button variant="outlined" autoFocus onClick={onClose}>Cancel</Button>
        <Button
          variant={solid ? "contained" : "outlined"}
          color="error"
          disableRipple
          aria-describedby={reducedMotion ? undefined : hintId}
          onClick={handleClick}
          className="relative touch-none select-none overflow-hidden"
          {...holdHandlers}
        >
          {label}
          {!reducedMotion && !solid && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-danger text-white transition-[clip-path] ease-linear ${holding ? "duration-1000 [clip-path:inset(0_0_0_0)]" : "duration-250 [clip-path:inset(0_100%_0_0)]"}`}
            >
              {label}
            </span>
          )}
        </Button>
      </div>
      {!reducedMotion && (
        <p id={hintId} aria-live="polite" className={`mt-2 min-h-5 text-right text-xs ${hintTone}`}>{HINTS[phase]}</p>
      )}
    </Dialog>
  );
};

export default ConfirmDeleteDialog;
