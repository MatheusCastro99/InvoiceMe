import { Button } from "@mui/material";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";

/**
 * The three states a list can be in besides showing its rows (UI_Guidelines.md, "Shared parts"): empty,
 * failed, and the fade that brings loaded content in over its skeleton. The skeletons themselves are each
 * list's own markup, so they keep the shape of what will load.
 */

// An icon in a round chip, above a title and one sentence
const StateBody = ({ chip, icon, title, children, role }) => (
  <div role={role} className="flex flex-col items-center px-6 py-12 text-center">
    <span className={`flex h-12 w-12 items-center justify-center rounded-full text-xl ${chip}`} aria-hidden="true">
      <FontAwesomeIcon icon={icon} />
    </span>
    <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
    <p className="mt-1 max-w-md text-base text-muted">{children}</p>
  </div>
);

/**
 * A list with nothing in it: an icon, a title, one sentence on what to do next and one action.
 * `action` is a MUI Button (or a link made one) the caller passes in.
 */
export const EmptyState = ({ icon, title, children, action }) => (
  <div className="flex flex-col items-center">
    <StateBody chip="bg-primary-soft text-primary-hover border border-line" icon={icon} title={title}>
      {children}
    </StateBody>
    {action && <div className="-mt-6 mb-12">{action}</div>}
  </div>
);

/**
 * A list whose request failed: what happened, what to do, and a "Try again" button. It is announced
 * when it appears, and it is never shown for an empty list.
 */
export const FailedState = ({ title, children, onRetry }) => (
  <div className="flex flex-col items-center">
    <StateBody chip="bg-danger-soft text-danger" icon={faTriangleExclamation} title={title} role="alert">
      {children}
    </StateBody>
    <div className="-mt-6 mb-12">
      <Button variant="outlined" onClick={onRetry}>
        Try again
      </Button>
    </div>
  </div>
);

/** Loaded content that fades in where a skeleton stood; no motion under reduced motion */
export const FadeIn = ({ children, className = "" }) => <div className={`fade-in ${className}`}>{children}</div>;
