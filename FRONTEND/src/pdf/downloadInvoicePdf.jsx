// Makes the invoice's PDF and hands it to the browser as a download: the one place both callers (the preview and the invoice tables) use
import { pdf } from "@react-pdf/renderer";
import { saveAs } from "file-saver";
import InvoiceDocument from "./InvoiceDocument";
import { normalizeInvoice } from "./invoiceValues";

// Rejects when the PDF can't be made; the caller shows the message
export const downloadInvoicePdf = async ({ invoice, business }) => {
  const blob = await pdf(<InvoiceDocument invoice={invoice} business={business} />).toBlob();
  const { invoiceNumber, companyName } = normalizeInvoice(invoice);
  saveAs(blob, `#${invoiceNumber} - ${companyName}.pdf`);
};
