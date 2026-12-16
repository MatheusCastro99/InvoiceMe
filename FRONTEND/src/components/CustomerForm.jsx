import { useState } from "react";
import { Button, TextField } from "@mui/material";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { STATE_HINT, ZIP_HINT } from "../utils/business";
import { formatPhoneNumber, isValidPhoneNumber } from "../utils/phone";
import { validateCustomerValues } from "../utils/customers";

/**
 * The customer form shared by Create and Edit (UI_Guidelines.md, "Create customer" and "Edit customer").
 * It keeps the values, the fields that were left and whether a save was tried in React state, and works the
 * errors out on each render with validateCustomerValues, which mirrors the server's validateCustomerData (ADR-003).
 * A field shows its state (valid or invalid) once it was left or a save was tried: the state is a text and an icon
 * beside the edge's colour, never the colour alone. It reads and changes no DOM (ADR-009).
 * `onSubmit(values)` is called only when the values pass the checks; `busy` disables the button while a save runs.
 */

// The fields whose value is checked: an empty one of these stays plain unless it is invalid
const CHECKED = ["companyName", "phoneNumber", "companyEmail", "stateAddress", "zipAddress"];

// A text field whose state shows under it: an invalid one in danger, a valid one in primary, each with an icon and words
export const Field = ({ error, valid, hint, ...props }) => {
  let helper = hint;
  if (error) {
    helper = (
      <>
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" className="mr-1.5" />
        {error}
      </>
    );
  } else if (valid) {
    helper = (
      <span className="text-primary">
        <FontAwesomeIcon icon={faCircleCheck} aria-hidden="true" className="mr-1.5" />
        Looks good
      </span>
    );
  }

  return (
    <TextField
      {...props}
      fullWidth
      error={Boolean(error)}
      helperText={helper}
      className={valid ? "[&_.MuiOutlinedInput-notchedOutline]:border-primary" : undefined}
      slotProps={{ formHelperText: { role: error ? "alert" : undefined }, ...props.slotProps }}
    />
  );
};

const CustomerForm = ({ initialValues, submitLabel, busy, onSubmit }) => {
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const errors = validateCustomerValues(values);
  const shown = (field) => submitted || Boolean(touched[field]);

  const bind = (field) => ({
    id: field,
    value: values[field],
    onChange: (event) => setValues((current) => ({ ...current, [field]: event.target.value })),
    onBlur: () => setTouched((current) => ({ ...current, [field]: true })),
    error: shown(field) ? errors[field] : undefined,
    valid: shown(field) && CHECKED.includes(field) && Boolean(values[field]) && !errors[field],
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      return;
    }
    onSubmit(values);
  };

  return (
    <div className="paper mt-6 p-4 sm:p-8">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-8">
        <section aria-labelledby="contact-section">
          <h2 id="contact-section" className="mb-4 text-lg font-semibold text-ink">Contact</h2>
          <div className="flex flex-col gap-4">
            <Field
              label="Company name (required)"
              autoComplete="organization"
              slotProps={{ htmlInput: { "aria-required": true } }}
              {...bind("companyName")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Phone (required)"
                type="tel"
                autoComplete="tel"
                slotProps={{ htmlInput: { "aria-required": true } }}
                {...bind("phoneNumber")}
                // A valid phone is shown formatted once it is left
                onBlur={() => {
                  setTouched((current) => ({ ...current, phoneNumber: true }));
                  if (isValidPhoneNumber(values.phoneNumber)) {
                    setValues((current) => ({ ...current, phoneNumber: formatPhoneNumber(current.phoneNumber.replace(/\D/g, "")) }));
                  }
                }}
              />
              <Field
                label="Email"
                autoComplete="email"
                slotProps={{ htmlInput: { inputMode: "email" } }}
                {...bind("companyEmail")}
              />
            </div>
            <Field label="Contact name" autoComplete="name" {...bind("contactName")} />
          </div>
        </section>

        <section aria-labelledby="address-section">
          <h2 id="address-section" className="mb-4 text-lg font-semibold text-ink">Address</h2>
          <div className="flex flex-col gap-4">
            <Field label="Street" autoComplete="address-line1" {...bind("streetAddress")} />
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1.2fr]">
              <Field label="City" autoComplete="address-level2" {...bind("cityAddress")} />
              <Field
                label="State"
                autoComplete="address-level1"
                hint={STATE_HINT}
                {...bind("stateAddress")}
                // Capitals only, as the server requires: typing "tx" gives "TX"
                onChange={(event) => setValues((current) => ({ ...current, stateAddress: event.target.value.toUpperCase() }))}
              />
              <Field label="ZIP code" autoComplete="postal-code" hint={ZIP_HINT} {...bind("zipAddress")} />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="submit" variant="contained" className="px-6 py-2 text-base" disabled={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CustomerForm;
