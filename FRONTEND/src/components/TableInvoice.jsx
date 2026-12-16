import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { Button, FormControlLabel, MenuItem, Select, Switch } from "@mui/material";
import { toast } from "react-toastify";
import { pdf, View, Text } from "@react-pdf/renderer";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faDownload, faFileInvoice, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { saveAs } from "file-saver";
import Swal from "sweetalert2";
import axios from "axios";
import API_ENDPOINTS from "../config/apiConfig";
import MyDocument from "./PdfDocument";
import { EmptyState, FadeIn, FailedState } from "./ListState";
import { tableDataStyle } from "../pdfStyle";
import { formatDateOfService, formatMonthKey, monthKeyOfService } from "../utils/date";
import { formatCents } from "../utils/money";
import { useBusiness } from "../context/useBusiness";

// The month filter's value for "no month chosen"
const ALL_MONTHS = "all";

// Cells in a row, which the full-width detail row spans: the Customer column is only on Home
const columnCount = (showCustomer) => (showCustomer ? 7 : 6);

const headerCell = "px-4 py-2 text-sm font-medium text-muted";
const moneyCell = "px-4 py-3 text-right tabular-nums";

// A quiet icon-only button: the accessible name carries the invoice number
const iconButton = "min-w-0! p-2!";

// A skeleton that keeps the table's shape: a header strip and rows of bars, announced as one status
const InvoiceSkeleton = () => (
  <div role="status" className="paper overflow-hidden">
    <span className="sr-only">Loading invoices</span>
    <div aria-hidden="true" className="motion-safe:animate-pulse">
      <div className="h-10 bg-canvas" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-6 border-t border-line px-4 py-4">
          <div className="h-4 w-12 rounded bg-line" />
          <div className="h-4 w-48 rounded bg-line" />
          <div className="h-4 w-24 rounded bg-line" />
          <div className="ml-auto h-4 w-20 rounded bg-line" />
          <div className="h-4 w-16 rounded bg-line" />
          <div className="h-4 w-24 rounded bg-line" />
        </div>
      ))}
    </div>
  </div>
);

/**
 * The invoice table: Home's list of every invoice and a customer profile's list of that customer's.
 * `status` is the list's request (`loading`, `ready` or `error`); `showCustomer` is true on Home,
 * where the table has a Customer column and the "Only deleted customers" switch, and false on a
 * profile. `customersStatus` says whether `customers` was read: until it is `ready`, no invoice
 * is tagged as a deleted customer's and the switch is off.
 */
const TableInvoice = ({ invoices, status, onRetry, getInvoices, customers, customersStatus, showCustomer = false }) => {
  const { profile: business, status: businessStatus } = useBusiness();
  // "Only deleted customers": list only the invoices whose customer no longer exists
  const [showDeleted, setShowDeleted] = useState(false);
  // The month filter: a "YYYY-MM" key, or ALL_MONTHS
  const [month, setMonth] = useState(ALL_MONTHS);
  // The invoices whose detail row is open, by id
  const [open, setOpen] = useState({});
  const styles = tableDataStyle;

  const saveInvoice = (invoice) => {
      // A PDF made while the profile read failed would print without the business details
      if (businessStatus === "error") {
        toast.error("Your business details couldn't be loaded. Reload the page and try again.");
        return;
      }

      pdf(<MyDocument
        customerInfo = {invoice.customerInfo}
        companyName = {invoice.companyName}
        phoneNumber = {invoice.phoneNumber}
        companyEmail = {invoice.companyEmail}
        streetAddress = {invoice.streetAddress}
        cityAddress = {invoice.cityAddress}
        stateAddress = {invoice.stateAddress}
        zipAddress = {invoice.zipAddress}
        subtotalCents = {invoice.subtotalCents}
        taxRate = {invoice.taxRate}
        taxCents = {invoice.taxCents}
        jobDescription = {invoice.jobDescription}
        finalPriceCents = {invoice.finalPriceCents}
        dateOfService = {invoice.dateOfService}
        invoiceNumber = {invoice.invoiceNumber}
        business = {business}
        handleTableData = {handleTableData(invoice.lineItems)}/>)
        .toBlob()
        .then((blob) => saveAs(blob, `#${invoice.invoiceNumber} - ${invoice.customerInfo?.companyName || invoice.companyName}`));
  }

  const deleteInvoice = async (invoice) => {
    const result = await Swal.fire({
      title: `Delete invoice #${invoice.invoiceNumber}?`,
      text: "This can't be undone.",
      showCancelButton: true,
      cancelButtonText: "Cancel",
      confirmButtonText: "Delete invoice",
      reverseButtons: true,
      focusCancel: true,
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(API_ENDPOINTS.INVOICES.DELETE(invoice._id));
        toast.success("Invoice deleted");
        getInvoices();
      } catch (error) {
        toast.error(error.response?.data?.message ?? error.message);
      }
    }
  };

  const toggleDetail = (id) => setOpen((current) => ({ ...current, [id]: !current[id] }));

  const clearFilters = () => {
    setMonth(ALL_MONTHS);
    setShowDeleted(false);
  };

  // The tags and the switch need the customer list: with it unread, every invoice would look deleted
  const customersReady = showCustomer && customersStatus === "ready";

  // An invoice's customer is gone when no customer has its id; an invoice with no id (stored before v2.3) is matched by company name
  const customerIsGone = (invoice) => {
    if (!customersReady) return false;
    const list = Array.isArray(customers) ? customers : [];
    if (invoice.customerId) return !list.some((customer) => customer._id === invoice.customerId);
    return !list.some((customer) => customer.companyName === invoice.companyName);
  }

  // A stored invoice from before cents has no lineItems, so it has no table
  const handleTableData = (lineItems) => {
    if(!Array.isArray(lineItems) || lineItems.length === 0) return;

      return (
        <View style={styles.table} id="Table">
          <View style={styles.tableRow} id="HeaderRow">
            <View style={styles.tableColHeader} id="ColHeader">
              <Text style={styles.tableCell}>Description</Text>
            </View>
            <View style={styles.tableColHeader} id="ColHeader">
              <Text style={styles.tableCell}>Quantity</Text>
            </View>
            <View style={styles.tableColHeader} id="ColHeader">
              <Text style={styles.tableCell}>Price</Text>
            </View>
            <View style={styles.tableColHeader} id="ColHeader">
              <Text style={styles.tableCell}>Item Total</Text>
            </View>
          </View>
          {lineItems.map((row, index) => (
            <View style={styles.tableRow} key={index}>
              <View style={styles.tableCol}>
                <Text style={styles.tableCell}>{row.description}</Text>
              </View>
              <View style={styles.tableCol}>
                <Text style={styles.tableCell}>{row.quantity}</Text>
              </View>
              <View style={styles.tableCol}>
                <Text style={styles.tableCell}>{formatCents(row.unitPriceCents)}</Text>
              </View>
              <View style={styles.tableCol}>
                <Text style={styles.tableCell}>{formatCents(row.lineTotalCents)}</Text>
              </View>
            </View>
          ))}

        </View>
      )}

  if (status === "loading") return <InvoiceSkeleton />;

  if (status === "error") {
    return (
      <div className="paper">
        <FailedState title="Invoices didn't load" onRetry={onRetry}>
          The server didn't answer. Check that it's running, then try again.
        </FailedState>
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <FadeIn className="paper">
        <EmptyState
          icon={faFileInvoice}
          title="No invoices yet"
          action={<Button variant="outlined" component={Link} to="/invoice">Generate invoice</Button>}
        >
          Generate an invoice for a job, and it will be listed here.
        </EmptyState>
      </FadeIn>
    );
  }

  // The month options: each month-and-year the list has invoices in, newest first
  const monthKeys = [...new Set(invoices.map((invoice) => monthKeyOfService(invoice.dateOfService)).filter(Boolean))].sort().reverse();
  // A month whose last invoice was deleted is no longer an option, so the filter falls back to all months
  const activeMonth = monthKeys.includes(month) ? month : ALL_MONTHS;
  const onlyDeleted = customersReady && showDeleted;

  // The list is derived from the invoices given, which are never changed here, in the order given (newest first).
  // A customer's profile gets only that customer's invoices from the API (found by id); the month filter narrows either list.
  const visibleInvoices = invoices.filter((invoice) => {
    if (onlyDeleted && !customerIsGone(invoice)) return false;
    if (activeMonth !== ALL_MONTHS && monthKeyOfService(invoice.dateOfService) !== activeMonth) return false;
    return true;
  });

  const noun = (count) => `${count} ${count === 1 ? "invoice" : "invoices"}`;
  const countText = visibleInvoices.length === invoices.length ? noun(invoices.length) : `${visibleInvoices.length} of ${noun(invoices.length)}`;

  const emptyTitle = () => {
    if (activeMonth !== ALL_MONTHS && onlyDeleted) return `No invoices in ${formatMonthKey(activeMonth)} for deleted customers`;
    if (activeMonth !== ALL_MONTHS) return `No invoices in ${formatMonthKey(activeMonth)}`;
    return "No invoices for deleted customers";
  };

  return (
    <FadeIn className="paper overflow-hidden">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-line p-4">
        <div className="flex flex-col gap-1">
          <span id="invoice-month-label" className="text-sm font-medium text-ink">Month</span>
          <Select
            size="small"
            value={activeMonth}
            onChange={(event) => setMonth(event.target.value)}
            labelId="invoice-month-label"
            className="w-52 bg-white"
          >
            <MenuItem value={ALL_MONTHS}>All months</MenuItem>
            {monthKeys.map((key) => (
              <MenuItem key={key} value={key}>{formatMonthKey(key)}</MenuItem>
            ))}
          </Select>
        </div>
        {showCustomer && (
          <FormControlLabel
            disabled={!customersReady}
            control={<Switch checked={onlyDeleted} onChange={(event) => setShowDeleted(event.target.checked)} />}
            label="Only deleted customers"
            slotProps={{ typography: { className: `text-sm font-medium ${customersReady ? "text-ink" : "text-muted"}` } }}
          />
        )}
        <p className="ml-auto text-sm text-muted" aria-live="polite">
          {countText} · Newest first
        </p>
      </div>
      {visibleInvoices.length === 0 ? (
        <EmptyState
          icon={faFileInvoice}
          title={emptyTitle()}
          action={<Button variant="outlined" onClick={clearFilters}>Show all invoices</Button>}
        >
          Change the filters above to see more.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-4xl text-left text-base text-ink">
            <thead className="bg-canvas">
              <tr>
                <th scope="col" className={headerCell}>Invoice #</th>
                {showCustomer && <th scope="col" className={headerCell}>Customer</th>}
                <th scope="col" className={headerCell}>Date of service</th>
                <th scope="col" className={`${headerCell} text-right`}>Subtotal</th>
                <th scope="col" className={`${headerCell} text-right`}>Tax</th>
                <th scope="col" className={`${headerCell} text-right`}>Final price</th>
                <th scope="col" className={headerCell}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visibleInvoices.map((invoice) => {
                const expanded = Boolean(open[invoice._id]);
                const detailId = `invoice-detail-${invoice._id}`;
                const number = `#${invoice.invoiceNumber}`;
                const lines = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
                return (
                  <Fragment key={invoice._id}>
                    <tr className={`border-t border-line ${expanded ? "bg-primary-soft" : "hover:bg-primary-soft"}`}>
                      <td className="px-4 py-3 tabular-nums text-muted">{number}</td>
                      {showCustomer && (
                        <td className="px-4 py-3">
                          {invoice.companyName}
                          {customerIsGone(invoice) && (
                            <span className="ml-2 inline-block whitespace-nowrap rounded-full border border-line px-2 py-0.5 text-xs text-muted">Deleted customer</span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 tabular-nums">{formatDateOfService(invoice.dateOfService)}</td>
                      <td className={`${moneyCell} text-muted`}>{formatCents(invoice.subtotalCents)}</td>
                      <td className={`${moneyCell} text-muted`}>{formatCents(invoice.taxCents)}</td>
                      <td className={`${moneyCell} font-semibold text-ink`}>{formatCents(invoice.finalPriceCents)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="text"
                            size="small"
                            component={Link}
                            to="/pdfPage"
                            state={{companyName: invoice.companyName, phoneNumber: invoice.phoneNumber, companyEmail: invoice.companyEmail, streetAddress: invoice.streetAddress, cityAddress: invoice.cityAddress, stateAddress: invoice.stateAddress, zipAddress: invoice.zipAddress, subtotalCents: invoice.subtotalCents, taxRate: invoice.taxRate, taxCents: invoice.taxCents, jobDescription: invoice.jobDescription, finalPriceCents: invoice.finalPriceCents, dateOfService: invoice.dateOfService, invoiceNumber: invoice.invoiceNumber, lineItems: invoice.lineItems}}
                            aria-label={`Preview invoice ${number}`}
                          >
                            Preview
                          </Button>
                          <Button
                            variant="text"
                            size="small"
                            className={iconButton}
                            aria-label={`Download PDF ${number}`}
                            title={`Download PDF ${number}`}
                            onClick={() => saveInvoice(invoice)}
                          >
                            <FontAwesomeIcon icon={faDownload} />
                          </Button>
                          <Button
                            variant="text"
                            color="error"
                            size="small"
                            className={iconButton}
                            aria-label={`Delete invoice ${number}`}
                            title={`Delete invoice ${number}`}
                            onClick={() => deleteInvoice(invoice)}
                          >
                            <FontAwesomeIcon icon={faTrashCan} />
                          </Button>
                          <Button
                            variant="text"
                            size="small"
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            aria-label={`Details for invoice ${number}`}
                            endIcon={<FontAwesomeIcon icon={faChevronDown} className={expanded ? "rotate-180" : ""} />}
                            onClick={() => toggleDetail(invoice._id)}
                          >
                            Details
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr id={detailId} className="bg-primary-soft">
                        <td colSpan={columnCount(showCustomer)} className="px-4 pb-4 pt-1">
                          <p className="text-sm font-medium text-muted">Job description</p>
                          <p className="mt-1 text-base text-ink">{invoice.jobDescription || "No description was saved."}</p>
                          {lines.length > 0 && (
                            <table className="mt-3 w-full max-w-3xl text-left text-sm">
                              <thead>
                                <tr className="text-muted">
                                  <th scope="col" className="py-1 pr-4 font-medium">Description</th>
                                  <th scope="col" className="px-4 py-1 text-right font-medium">Quantity</th>
                                  <th scope="col" className="px-4 py-1 text-right font-medium">Price</th>
                                  <th scope="col" className="py-1 pl-4 text-right font-medium">Line total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {lines.map((line, index) => (
                                  <tr key={index} className="border-t border-line">
                                    <td className="py-1 pr-4 text-ink">{line.description}</td>
                                    <td className="px-4 py-1 text-right tabular-nums text-ink">{line.quantity}</td>
                                    <td className="px-4 py-1 text-right tabular-nums text-muted">{formatCents(line.unitPriceCents)}</td>
                                    <td className="py-1 pl-4 text-right tabular-nums text-ink">{formatCents(line.lineTotalCents)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </FadeIn>
  );
};

export default TableInvoice;
