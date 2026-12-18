import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Checkbox, FormControlLabel, Radio, RadioGroup, TextField } from "@mui/material";
import { toast } from "react-toastify";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { useBusiness } from "../context/useBusiness";
import LayoutThumbnail from "../components/LayoutThumbnail";
import {
  INVOICE_LAYOUTS,
  PAYMENT_METHODS,
  STATE_HINT,
  ZIP_HINT,
  validateBusinessValues,
  valuesFromProfile,
} from "../utils/business";

// Skip for now is the quiet button and Save the primary one (the theme's kinds); both are a size up from the default
const buttonSize = "px-6 py-2 text-base";

/**
 * A text field (the theme gives its edges, label and message their colors) whose error shows under it, with a danger border and an icon: a message, never colour alone.
 * `hint` is the quiet help shown while the field is valid.
 */
const Field = ({ error, hint, ...props }) => (
  <TextField
    {...props}
    fullWidth
    error={Boolean(error)}
    helperText={
      error ? (
        <>
          <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" className="mr-1.5" />
          {error}
        </>
      ) : (
        hint
      )
    }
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
      <main className="mx-auto mt-8 w-full max-w-2xl">
        <header className="glass-panel p-6">
          <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        </header>
        <div className="paper mt-6 p-8">
          <p role="alert" className="rounded-lg border border-danger p-4 text-base text-danger">
            We couldn't load your business details. Reload the page to try again.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto mt-6 w-full max-w-2xl sm:mt-8">
      <header className="glass-panel p-6">
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-base text-muted">Your business details. They print at the top of every invoice you make.</p>
      </header>

      <div className="paper mt-6 p-4 sm:p-8">
        {showWelcome && (
          <div role="status" className="rounded-lg border border-primary bg-primary-soft p-4 text-base text-ink">
            <p>
              <strong className="font-semibold">Welcome to InvoiceMe.</strong> Add your business details so your invoices show who
              they're from.
            </p>
            <p className="mt-1 text-sm text-muted">You can skip this and add them later from "Add your business" in the menu.</p>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className={`${showWelcome ? "mt-8" : ""} flex flex-col gap-8`}>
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
                    />
                  }
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="m-0 border-0 p-0">
            <legend id="invoice-layout-legend" className="p-0 text-lg font-semibold text-ink">Invoice layout</legend>
            <p id="invoice-layout-help" className="mb-3 text-sm text-muted">Every invoice PDF uses it, including ones you download again.</p>
            <RadioGroup
              name="invoiceLayout"
              value={values.invoiceLayout}
              onChange={(event) => setValues((current) => ({ ...current, invoiceLayout: event.target.value }))}
              aria-labelledby="invoice-layout-legend"
              aria-describedby="invoice-layout-help"
              className="grid grid-cols-3 gap-3"
            >
              {INVOICE_LAYOUTS.map((layout) => {
                const selected = values.invoiceLayout === layout.value;
                return (
                  <label
                    key={layout.value}
                    className={`flex cursor-pointer flex-col gap-3 rounded-lg border p-3 ${
                      selected ? "border-primary bg-primary-soft ring-1 ring-primary" : "border-field-border bg-white hover:bg-primary-soft"
                    }`}
                  >
                    <LayoutThumbnail layout={layout.value} />
                    <span className="flex items-center gap-1">
                      <Radio value={layout.value} size="small" className="p-1!" />
                      <span className="text-base font-medium text-ink">{layout.name}</span>
                    </span>
                    <span className="text-sm text-muted">{layout.line}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-4">
            {showWelcome && (
              <Button type="button" variant="text" className={buttonSize} disabled={busy} onClick={handleSkip}>
                Skip for now
              </Button>
            )}
            <Button type="submit" variant="contained" className={buttonSize} disabled={busy}>
              {showWelcome ? "Save and continue" : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
};

export default BusinessPage;
