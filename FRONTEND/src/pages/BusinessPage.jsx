import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Checkbox, FormControlLabel, TextField } from "@mui/material";
import { toast } from "react-toastify";
import { useBusiness } from "../context/useBusiness";
import {
  PAYMENT_METHODS,
  STATE_HINT,
  ZIP_HINT,
  validateBusinessValues,
  valuesFromProfile,
} from "../utils/business";

// MUI's outlined field in the app's tokens: a primary border on focus, a danger border and message when invalid
const fieldClass =
  "[&_.MuiInputLabel-root]:text-muted! [&_.MuiInputLabel-root.Mui-focused]:text-primary! [&_.MuiInputLabel-root.Mui-error]:text-danger! " +
  "[&_.MuiOutlinedInput-root.Mui-focused_fieldset]:border-primary! [&_.MuiOutlinedInput-root.Mui-error_fieldset]:border-danger! " +
  "[&_.MuiOutlinedInput-root.Mui-error_fieldset]:border-2! [&_.MuiOutlinedInput-input]:text-ink! " +
  "[&_.MuiFormHelperText-root]:text-muted! [&_.MuiFormHelperText-root.Mui-error]:text-danger!";

const primaryButton = "bg-primary! hover:bg-primary-hover! text-white! normal-case! text-base! font-medium! px-6! py-2!";
const textButton = "text-primary! hover:bg-primary-soft! normal-case! text-base! font-medium! px-6! py-2!";

/**
 * A text field whose error shows under it, with a danger border: a message, never colour alone.
 * `hint` is the quiet help shown while the field is valid.
 */
const Field = ({ error, hint, ...props }) => (
  <TextField
    {...props}
    fullWidth
    className={fieldClass}
    error={Boolean(error)}
    helperText={error || hint}
    slotProps={{ formHelperText: { role: error ? "alert" : undefined }, ...props.slotProps }}
  />
);

/**
 * `/business`: the signed-in user's business profile, the details the invoice PDF prints at the top.
 * Right after a first sign-in it carries a welcome notice and "Skip for now" (ADR-015); saving or
 * skipping goes to Home. The title shows the saved name, so it changes after a save, not while typing.
 */
const BusinessPage = () => {
  const { status, profile, showWelcome, save, skip } = useBusiness();
  const navigate = useNavigate();
  const [values, setValues] = useState(() => valuesFromProfile(profile));
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const errors = validateBusinessValues(values);
  // An error shows once its field was left, or once a save was tried
  const errorFor = (field) => (submitted || touched[field] ? errors[field] : undefined);

  const bind = (field) => ({
    value: values[field],
    onChange: (event) => setValues((current) => ({ ...current, [field]: event.target.value })),
    onBlur: () => setTouched((current) => ({ ...current, [field]: true })),
    error: errorFor(field),
  });

  const togglePaymentMethod = (method) =>
    setValues((current) => {
      const ticked = new Set(current.paymentMethods);
      if (ticked.has(method)) {
        ticked.delete(method);
      } else {
        ticked.add(method);
      }
      // Kept in the list's order, which is the order the PDF prints them in
      return { ...current, paymentMethods: PAYMENT_METHODS.filter((item) => ticked.has(item)) };
    });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setBusy(true);
    try {
      const { message, profile: saved } = await save(values);
      toast.success(message ?? "Business details saved.");
      if (showWelcome) {
        navigate("/");
      } else {
        setValues(valuesFromProfile(saved));
        setTouched({});
        setSubmitted(false);
      }
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
    }
    setBusy(false);
  };

  const handleSkip = async () => {
    setBusy(true);
    try {
      await skip();
      navigate("/");
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
    }
    setBusy(false);
  };

  const title = profile?.businessName || "Add your business";

  if (status === "error") {
    return (
      <main className="mx-auto mt-8 w-full max-w-2xl rounded-lg border-t-4 border-t-primary bg-white p-8 shadow-md">
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        <p role="alert" className="mt-6 rounded-lg border border-danger p-4 text-base text-danger">
          We couldn't load your business details. Reload the page to try again.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto mt-6 w-full max-w-2xl rounded-lg border-t-4 border-t-primary bg-white p-4 shadow-md sm:mt-8 sm:p-8">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      <p className="mt-2 text-base text-muted">Your business details. They print at the top of every invoice you make.</p>

      {showWelcome && (
        <div role="status" className="mt-6 rounded-lg border border-primary bg-primary-soft p-4 text-base text-ink">
          <p>
            <strong className="font-semibold">Welcome to InvoiceMe.</strong> Add your business details so your invoices show who
            they're from.
          </p>
          <p className="mt-1 text-sm text-muted">You can skip this and add them later from "Add your business" in the menu.</p>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-8">
        <section aria-labelledby="business-section">
          <h2 id="business-section" className="mb-4 text-lg font-semibold text-ink">Business</h2>
          <div className="flex flex-col gap-4">
            <Field
              id="businessName"
              label="Business name (required)"
              autoComplete="organization"
              slotProps={{ htmlInput: { "aria-required": true } }}
              {...bind("businessName")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="phoneNumber"
                label="Phone (required)"
                type="tel"
                autoComplete="tel"
                slotProps={{ htmlInput: { "aria-required": true } }}
                {...bind("phoneNumber")}
              />
              <Field
                id="email"
                label="Email"
                autoComplete="email"
                slotProps={{ htmlInput: { inputMode: "email" } }}
                {...bind("email")}
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="address-section">
          <h2 id="address-section" className="mb-4 text-lg font-semibold text-ink">Address</h2>
          <div className="flex flex-col gap-4">
            <Field id="streetAddress" label="Street" autoComplete="address-line1" {...bind("streetAddress")} />
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1.2fr]">
              <Field id="cityAddress" label="City" autoComplete="address-level2" {...bind("cityAddress")} />
              <Field
                id="stateAddress"
                label="State"
                autoComplete="address-level1"
                hint={STATE_HINT}
                {...bind("stateAddress")}
                // Capitals only, as the server requires: typing "tx" gives "TX"
                onChange={(event) => setValues((current) => ({ ...current, stateAddress: event.target.value.toUpperCase() }))}
              />
              <Field id="zipAddress" label="ZIP code" autoComplete="postal-code" hint={ZIP_HINT} {...bind("zipAddress")} />
            </div>
          </div>
        </section>

        <fieldset className="m-0 border-0 p-0">
          <legend className="p-0 text-lg font-semibold text-ink">Payment methods you accept</legend>
          <p className="mb-3 text-sm text-muted">The invoice lists the ones you tick.</p>
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {PAYMENT_METHODS.map((method) => (
              <FormControlLabel
                key={method}
                label={method}
                control={
                  <Checkbox
                    checked={values.paymentMethods.includes(method)}
                    onChange={() => togglePaymentMethod(method)}
                    className="text-muted! [&.Mui-checked]:text-primary!"
                  />
                }
              />
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-end gap-4">
          {showWelcome && (
            <Button type="button" variant="text" className={textButton} disabled={busy} onClick={handleSkip}>
              Skip for now
            </Button>
          )}
          <Button type="submit" variant="contained" disableElevation className={primaryButton} disabled={busy}>
            {showWelcome ? "Save and continue" : "Save changes"}
          </Button>
        </div>
      </form>
    </main>
  );
};

export default BusinessPage;
