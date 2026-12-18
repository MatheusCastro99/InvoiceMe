/**
 * The MUI theme. Every color is read from the CSS variables in the `@theme` block of `index.css`
 * (the one place colors are defined); nothing here holds a hex value. `nativeColor` lets MUI
 * derive its hover and focus shades from a `var()` with CSS color functions instead of parsing it.
 * The button kinds of UI_Guidelines.md are the defaults below: primary is `contained`, secondary
 * is `outlined`, danger is `contained` with `color="error"` (`outlined` with `color="error"` is the delete
 * dialog's danger button before it is held or armed) and quiet is `text`.
 */
import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  cssVariables: { nativeColor: true },
  palette: {
    primary: {
      main: "var(--color-primary)",
      dark: "var(--color-primary-hover)",
      light: "var(--color-primary-soft)",
      contrastText: "white",
    },
    error: {
      main: "var(--color-danger)",
      dark: "var(--color-danger)",
      light: "var(--color-danger-soft)",
      contrastText: "white",
    },
    text: {
      primary: "var(--color-ink)",
      secondary: "var(--color-muted)",
    },
    divider: "var(--color-line)",
    background: {
      default: "var(--color-canvas)",
      paper: "white",
    },
  },
  typography: {
    // The page's own font (Tailwind's system sans), not MUI's Roboto
    fontFamily: "inherit",
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 500,
          "&.Mui-disabled": { opacity: 0.5 },
        },
        contained: {
          "&.Mui-disabled": { color: "white" },
        },
      },
      variants: [
        {
          // A disabled button keeps its own fill (at the root's half opacity): inside `&.Mui-disabled`,
          // so it outranks MUI's own grey disabled background
          props: { variant: "contained", color: "primary" },
          style: { "&.Mui-disabled": { backgroundColor: "var(--color-primary)" } },
        },
        {
          props: { variant: "contained", color: "error" },
          style: { "&.Mui-disabled": { backgroundColor: "var(--color-danger)" } },
        },
        {
          // Secondary: white, a `line` edge, `ink` text
          props: { variant: "outlined", color: "primary" },
          style: {
            backgroundColor: "white",
            borderColor: "var(--color-line)",
            color: "var(--color-ink)",
            "&:hover": {
              backgroundColor: "var(--color-primary-soft)",
              borderColor: "var(--color-line)",
            },
          },
        },
        {
          // Danger outlined (the delete dialog's button until it is held or armed): white, a `danger` edge and text
          props: { variant: "outlined", color: "error" },
          style: {
            backgroundColor: "white",
            borderColor: "var(--color-danger)",
            color: "var(--color-danger)",
            "&:hover": { backgroundColor: "var(--color-danger-soft)", borderColor: "var(--color-danger)" },
          },
        },
        {
          // Quiet: no fill, `muted` text, `primary-soft` on hover
          props: { variant: "text", color: "primary" },
          style: {
            color: "var(--color-muted)",
            "&:hover": { backgroundColor: "var(--color-primary-soft)" },
          },
        },
        {
          // Quiet delete: `danger` text, `danger-soft` on hover
          props: { variant: "text", color: "error" },
          style: {
            color: "var(--color-danger)",
            "&:hover": { backgroundColor: "var(--color-danger-soft)" },
          },
        },
      ],
    },
    MuiSwitch: {
      styleOverrides: {
        root: {
          // The squash (UI_Guidelines.md, "Interaction patterns"): the thumb stretches while the switch is pressed and
          // eases back. A checked switch also moves the thumb left by the growth, so it stretches inward
          // and stays inside the track. Under reduced motion none of it applies.
          "@media (prefers-reduced-motion: no-preference)": {
            "& .MuiSwitch-thumb": { transition: "width 120ms ease-out" },
            "& .MuiSwitch-switchBase:active .MuiSwitch-thumb": { width: 26 },
            "& .MuiSwitch-switchBase.Mui-checked:active": { transform: "translateX(14px)" },
            "&.MuiSwitch-sizeSmall .MuiSwitch-switchBase:active .MuiSwitch-thumb": { width: 21 },
            "&.MuiSwitch-sizeSmall .MuiSwitch-switchBase.Mui-checked:active": { transform: "translateX(11px)" },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--color-field-border)" },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "var(--color-primary)",
            borderWidth: 2,
          },
          "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: "var(--color-danger)", borderWidth: 2 },
        },
      },
    },
    MuiPickersOutlinedInput: {
      // The date picker's own outlined input, so MuiOutlinedInput's rules don't reach it: the same edge, focus and error rules
      styleOverrides: {
        root: {
          "& .MuiPickersOutlinedInput-notchedOutline": { borderColor: "var(--color-field-border)" },
          "&.Mui-focused .MuiPickersOutlinedInput-notchedOutline": {
            borderColor: "var(--color-primary)",
            borderWidth: 2,
          },
          "&.Mui-error .MuiPickersOutlinedInput-notchedOutline": { borderColor: "var(--color-danger)", borderWidth: 2 },
        },
      },
    },
    MuiToggleButton: {
      // The segmented toggle (the invoice form's "Line items" | "One description"): a field edge and ink text; the selected
      // segment takes the soft fill, the primary edge and text, and a bolder weight (its check icon is in the markup)
      styleOverrides: {
        root: {
          textTransform: "none",
          color: "var(--color-ink)",
          borderColor: "var(--color-field-border)",
          "&.Mui-selected": {
            color: "var(--color-primary)",
            backgroundColor: "var(--color-primary-soft)",
            borderColor: "var(--color-primary)",
            fontWeight: 600,
            "&:hover": { backgroundColor: "var(--color-primary-soft)" },
          },
        },
      },
    },
    MuiPaginationItem: {
      styleOverrides: {
        root: {
          "&.Mui-selected": {
            backgroundColor: "var(--color-primary)",
            color: "white",
            fontWeight: 600,
            "&:hover": { backgroundColor: "var(--color-primary-hover)" },
            "&.Mui-focusVisible": { backgroundColor: "var(--color-primary)" },
          },
        },
      },
    },
  },
});

export default theme;
