import { Fragment, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Collapse, FormControlLabel, InputBase, MenuItem, Select, Switch, useMediaQuery } from "@mui/material";
import { toast } from "react-toastify";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faDownload, faFileInvoice, faMagnifyingGlass, faTrashCan, faXmark } from "@fortawesome/free-solid-svg-icons";
import axios from "axios";
import API_ENDPOINTS from "../config/apiConfig";
import { downloadInvoicePdf } from "../pdf/downloadInvoicePdf";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import { EmptyState, FadeIn, FailedState } from "./ListState";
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

// The part of a text that the search matched: `match` is looked for, ignoring case, and its first occurrence is marked
const Highlight = ({ text, match }) => {
  const value = String(text ?? "");
  const at = match ? value.toLowerCase().indexOf(match.toLowerCase()) : -1;
  if (at < 0) return value;
  return (
    <>
      {value.slice(0, at)}
      <mark className="rounded-sm bg-primary-soft px-px text-ink ring-1 ring-primary">{value.slice(at, at + match.length)}</mark>
      {value.slice(at + match.length)}
    </>
  );
};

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
  // The invoice the delete confirmation is about, and whether it is open
  const [toDelete, setToDelete] = useState(null);
  const [confirming, setConfirming] = useState(false);
  // The search (Home only): the text typed, and whether its field is open
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef(null);
  const magnifierRef = useRef(null);
  const clearRef = useRef(null);
  const searchInputId = useId();
  // Under reduced motion the Details row opens and closes at once
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });

  // Opening the search puts the cursor in its field (the field can't take focus until it has stopped being inert)
  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  const saveInvoice = async (invoice) => {
    // A PDF made while the profile read failed would print without the business details
    if (businessStatus === "error") {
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

  const deleteInvoice = async (invoice) => {
    setConfirming(false);
    try {
      await axios.delete(API_ENDPOINTS.INVOICES.DELETE(invoice._id));
      toast.success("Invoice deleted");
      getInvoices();
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
    }
  };

  // The dialog's invoice stays set while the dialog fades out, so it keeps its words
  const askToDelete = (invoice) => {
    setToDelete(invoice);
    setConfirming(true);
  };

  const toggleDetail = (id) => setOpen((current) => ({ ...current, [id]: !current[id] }));

  const closeSearch = () => {
    setQuery("");
    setSearchOpen(false);
    magnifierRef.current?.focus();
  };

  const clearSearch = () => {
    if (!query) {
      closeSearch();
      return;
    }
    setQuery("");
    inputRef.current?.focus();
  };

  // Leaving the box with nothing typed closes it; moving between the magnifier, the field and the clear button doesn't
  const handleSearchBlur = (event) => {
    const next = event.relatedTarget;
    if (!searchOpen || query || next === magnifierRef.current || next === inputRef.current || next === clearRef.current) return;
    setSearchOpen(false);
  };

  const handleSearchKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (query) setQuery("");
    else closeSearch();
  };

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
  // The search only exists on Home. One leading "#" is dropped; digits match the start of the invoice number, and any text matches part of the customer's name.
  const searchText = showCustomer ? query.trim() : "";
  const needle = searchText.replace(/^#/, "");
  const numberSearch = /^\d+$/.test(needle);
  const numberMatches = (invoice) => numberSearch && String(invoice.invoiceNumber).startsWith(needle);
  const nameMatches = (invoice) => String(invoice.companyName ?? "").toLowerCase().includes(needle.toLowerCase());

  const visibleInvoices = invoices.filter((invoice) => {
    if (needle && !numberMatches(invoice) && !nameMatches(invoice)) return false;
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
        {/* The note grows leftward: the search slot, last, keeps its place at the bar's right end */}
        <div className="ml-auto flex items-end gap-x-6">
          <p className="text-sm text-muted" aria-live="polite">
            {countText} · Newest first
          </p>
          {showCustomer && (
            <div className="flex w-64 justify-end">
              <div
                onBlur={handleSearchBlur}
                className={`flex h-10 items-center rounded-md border border-field-border bg-white p-px has-[input:focus-visible]:border-primary has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-primary motion-safe:transition-[width] motion-safe:duration-200 ${searchOpen ? "w-64" : "w-10 motion-safe:delay-75"}`}
              >
                <Button
                  ref={magnifierRef}
                  variant="text"
                  size="small"
                  className="size-9 min-w-0! shrink-0 p-0!"
                  aria-label="Search invoices"
                  aria-expanded={searchOpen}
                  aria-controls={searchInputId}
                  onClick={() => (searchOpen ? inputRef.current?.focus() : setSearchOpen(true))}
                >
                  <FontAwesomeIcon icon={faMagnifyingGlass} />
                </Button>
                <InputBase
                  id={searchInputId}
                  inputRef={inputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Invoice # or customer"
                  inputProps={{ "aria-label": "Search invoices by number or customer", autoComplete: "off" }}
                  inert={!searchOpen}
                  className={`min-w-0 flex-1 px-1 text-sm motion-safe:transition-opacity ${searchOpen ? "opacity-100 motion-safe:delay-75 motion-safe:duration-150" : "opacity-0 motion-safe:duration-100"}`}
                />
                <Button
                  ref={clearRef}
                  variant="text"
                  size="small"
                  className={`size-8 min-w-0! shrink-0 p-0! motion-safe:transition-opacity ${searchOpen ? "opacity-100 motion-safe:delay-150 motion-safe:duration-150" : "opacity-0 motion-safe:duration-100"}`}
                  aria-label="Clear search"
                  inert={!searchOpen}
                  onClick={clearSearch}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      {visibleInvoices.length === 0 && needle ? (
        <EmptyState
          icon={faFileInvoice}
          title={`No invoices match "${searchText}"`}
          action={<Button variant="outlined" onClick={() => { setQuery(""); inputRef.current?.focus(); }}>Clear search</Button>}
        >
          Check the spelling, or search by invoice number.
        </EmptyState>
      ) : visibleInvoices.length === 0 ? (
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
                      <td className="px-4 py-3 tabular-nums text-muted">
                        #<Highlight text={String(invoice.invoiceNumber)} match={numberMatches(invoice) ? needle : ""} />
                      </td>
                      {showCustomer && (
                        <td className="px-4 py-3">
                          <Highlight text={invoice.companyName} match={needle} />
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
                            onClick={() => askToDelete(invoice)}
                          >
                            <FontAwesomeIcon icon={faTrashCan} />
                          </Button>
                          <Button
                            variant="text"
                            size="small"
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            aria-label={`Details for invoice ${number}`}
                            endIcon={<FontAwesomeIcon icon={faChevronDown} className={`motion-safe:transition-transform motion-safe:duration-200 ${expanded ? "rotate-180" : ""}`} />}
                            onClick={() => toggleDetail(invoice._id)}
                          >
                            Details
                          </Button>
                        </div>
                      </td>
                    </tr>
                    <tr id={detailId} className="bg-primary-soft">
                      <td colSpan={columnCount(showCustomer)} className="p-0">
                        <Collapse in={expanded} timeout={reducedMotion ? 0 : 200} easing="ease-out">
                          <div inert={!expanded} className="px-4 pb-4 pt-1">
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
                          </div>
                        </Collapse>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDeleteDialog
        open={confirming}
        title={`Delete invoice #${toDelete?.invoiceNumber}?`}
        body="This can't be undone."
        confirmLabel="Delete invoice"
        onConfirm={() => deleteInvoice(toDelete)}
        onClose={() => setConfirming(false)}
      />
    </FadeIn>
  );
};

export default TableInvoice;
