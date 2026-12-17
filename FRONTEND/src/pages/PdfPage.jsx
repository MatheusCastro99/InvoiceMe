import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button, useMediaQuery } from "@mui/material";
import { faFileInvoice } from "@fortawesome/free-solid-svg-icons";
import axios from "axios";
import { toast } from "react-toastify";
import API_ENDPOINTS from "../config/apiConfig";
import { useBusiness } from "../context/useBusiness";
import InvoicePreview from "../components/InvoicePreview";
import { EmptyState } from "../components/ListState";
import { downloadInvoicePdf } from "../pdf/downloadInvoicePdf";
import { normalizeInvoice } from "../pdf/invoiceValues";
import { formatDateOfService } from "../utils/date";

/**
 * The invoice's preview, with its actions. The invoice arrives in the router state: a new one from the invoice
 * form (it carries `customerInfo`, and can be saved), or a stored one from an invoice table. "Unsaved" is
 * derived from that state and from whether a save has succeeded here.
 */
const PreviewPage = () => {
  const location = useLocation();
  const { profile: business, status: businessStatus } = useBusiness();
  const businessFailed = businessStatus === "error";
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  // Bumped by "Try again": the preview mounts afresh and makes the PDF again
  const [previewKey, setPreviewKey] = useState(0);
  // The save's success stays on the button for about a second, then it pops and goes: `none`, `celebrating`, `popping`.
  // Under reduced motion it never starts, and the button goes at once.
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
  const [celebration, setCelebration] = useState("none");
  const celebrating = celebration !== "none";
  const downloadButton = useRef(null);
  // Set on the first click, before the next render, so a double click posts once
  const saveStarted = useRef(false);

  const invoice = location.state ?? {};
  const hasInvoice = Object.keys(invoice).length > 0;
  const { customerInfo, subtotalCents, finalPriceCents, dateOfService, invoiceNumber, jobDescription, lineItems } = invoice;
  const unsaved = Boolean(customerInfo) && !saved;
  const shown = normalizeInvoice(invoice);

  useEffect(() => {
    if (celebration === "celebrating") {
      const timer = setTimeout(() => setCelebration("popping"), 1220);
      return () => clearTimeout(timer);
    }
    if (celebration === "popping") {
      const timer = setTimeout(() => setCelebration("none"), 220);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [celebration]);

  // The Save button leaves once the save has succeeded and its celebration is over: focus goes to the button that is now the page's primary action
  useEffect(() => {
    if (saved && !celebrating) downloadButton.current?.focus();
  }, [saved, celebrating]);

  if (!hasInvoice) {
    return (
      <main className="mx-auto mt-6 w-full max-w-5xl sm:mt-8">
        <div className="paper">
          <EmptyState
            icon={faFileInvoice}
            title="No invoice to preview"
            action={<Button variant="outlined" component={Link} to="/invoice">Generate invoice</Button>}
          >
            Open an invoice from your list, or generate a new one.
          </EmptyState>
        </div>
      </main>
    );
  }

  const saveInvoice = async () => {
    if (saveStarted.current) return;
    if (!customerInfo?._id || customerInfo.companyName === undefined || dateOfService === undefined || finalPriceCents === undefined) {
      toast.error("Some of the invoice's details are missing. Edit the invoice and try again.");
      return;
    }
    saveStarted.current = true;
    setSaving(true);
    try {
      await axios.post(API_ENDPOINTS.INVOICES.CREATE, {
        customerId: customerInfo._id,
        companyName: customerInfo.companyName,
        phoneNumber: customerInfo.phoneNumber,
        companyEmail: customerInfo.companyEmail,
        streetAddress: customerInfo.streetAddress,
        cityAddress: customerInfo.cityAddress,
        stateAddress: customerInfo.stateAddress,
        zipAddress: customerInfo.zipAddress,
        subtotalCents,
        jobDescription,
        dateOfService,
        invoiceNumber,
        lineItems: (lineItems ?? []).map(({ description, quantity, unitPriceCents }) => ({ description, quantity, unitPriceCents })),
      });
      toast.success("Invoice saved");
      setSaved(true);
      if (!reducedMotion) setCelebration("celebrating");
    } catch (error) {
      saveStarted.current = false;
      toast.error(error.response?.data?.message ?? error.message);
    }
    setSaving(false);
  };

  const downloadPdf = async () => {
    // A PDF made while the profile read failed would print without the business details
    if (businessFailed) {
      toast.error("Your business details couldn't be loaded. Reload the page and try again.");
      return;
    }
    try {
      await downloadInvoicePdf({ invoice, business });
    } catch (error) {
      console.error(error);
      toast.error("The PDF couldn't be made. Try again.");
    }
  };

  const caption = [shown.companyName, formatDateOfService(shown.dateOfService)].filter(Boolean).join(", ");

  return (
    <main className="mx-auto mt-6 w-full max-w-5xl sm:mt-8">
      <header className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold text-ink">Invoice #{shown.invoiceNumber}</h1>
          {caption && <p className="mt-1 break-words text-base text-muted">{caption}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(unsaved || celebrating) && (
            <Button
              variant="contained"
              onClick={celebrating ? undefined : saveInvoice}
              disabled={saving}
              aria-label={celebrating ? "Invoice saved" : undefined}
              aria-disabled={celebrating ? true : undefined}
              className={`motion-safe:transition-[max-width] motion-safe:duration-200 ${celebrating ? "h-9 max-w-9 min-w-0! cursor-default rounded-full px-0!" : "max-w-32"} ${celebration === "popping" ? "save-pop" : ""}`}
            >
              {/* The label stays in the flow, hidden, so the button narrows to a circle without measuring it */}
              <span className={celebrating ? "invisible" : undefined}>{saving ? "Saving…" : "Save invoice"}</span>
              {celebrating && (
                <>
                  <span aria-hidden="true" className="save-ring pointer-events-none absolute -inset-1.25 rounded-full border-2 border-primary" />
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="absolute inset-0 m-auto size-5" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path className="save-check" d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </>
              )}
            </Button>
          )}
          <Button variant="outlined" component={Link} to="/invoice" state={invoice}>
            Edit invoice
          </Button>
          <Button ref={downloadButton} variant={unsaved || celebrating ? "outlined" : "contained"} onClick={downloadPdf}>
            Download PDF
          </Button>
        </div>
      </header>

      <div className="paper mt-6 overflow-hidden">
        {businessFailed ? (
          <div className="p-6">
            <p role="alert" className="rounded-lg border border-danger p-4 text-base text-danger">
              Your business details couldn't be loaded. Reload the page and try again.
            </p>
          </div>
        ) : (
          <InvoicePreview
            key={previewKey}
            invoice={invoice}
            business={business}
            number={shown.invoiceNumber}
            onRetry={() => setPreviewKey((key) => key + 1)}
          />
        )}
      </div>
    </main>
  );
};

/**
 * `/pdfPage`. The key is the history entry's, so a jump between two previews in the browser's history mounts
 * the page afresh: one invoice's PDF and saved state never show under another's title.
 */
const PdfPage = () => <PreviewPage key={useLocation().key} />;

export default PdfPage;
