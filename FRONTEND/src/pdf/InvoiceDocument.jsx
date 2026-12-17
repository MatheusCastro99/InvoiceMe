// The invoice PDF: one document, drawn in the layout the business profile chose; no profile, or an unknown choice, is Letterhead
import { Document } from "@react-pdf/renderer";
import { normalizeInvoice } from "./invoiceValues";
import Letterhead from "./layouts/Letterhead";
import SideColumn from "./layouts/SideColumn";
import EmeraldBand from "./layouts/EmeraldBand";

// The keys are NODEAPI/utils/constants.js (INVOICE_LAYOUTS)
const LAYOUTS = { letterhead: Letterhead, "side-column": SideColumn, "emerald-band": EmeraldBand };

/**
 * `invoice` is a new invoice as the router state carries it (with `customerInfo`) or a stored one;
 * `business` is the user's profile or null.
 */
const InvoiceDocument = ({ invoice, business }) => {
  const i = normalizeInvoice(invoice);
  const choice = business?.invoiceLayout;
  const Layout = Object.hasOwn(LAYOUTS, choice) ? LAYOUTS[choice] : Letterhead;
  return (
    <Document title={`#${i.invoiceNumber} / ${i.companyName}`}>
      <Layout invoice={i} business={business ?? null} />
    </Document>
  );
};

export default InvoiceDocument;
