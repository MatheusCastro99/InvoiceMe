import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";
import { Autocomplete, Button, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faCircleExclamation, faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import dayjs from "dayjs";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import CustomerInfo from "../components/CustomerInfo";
import { Field } from "../components/CustomerForm";
import RollingFigure from "../components/RollingFigure";
import TableDescription from "../components/TableDescription";
import API_ENDPOINTS from "../config/apiConfig";
import { fetchAllCustomers } from "../utils/customers";
import { isValidDateOfService } from "../utils/date";
import { parseDollarsToCents, formatCents, centsToDollarString } from "../utils/money";

const digitsOnly = (value) => String(value ?? "").replace(/\D/g, "");

// The invoice number's state against the invoices already stored: { kind: "error" | "warning" | "valid", message }.
// Same rule as the server (ADR-003): blank and an exact match (after trimming) of a stored number are blocked ("error").
// A gap or a lower number compared with the newest invoice only warns ("warning"); the number stays usable.
// The one exception is the number the form was opened with ("Edit Invoice"): it is the invoice being edited, so it is not flagged.
// Saving that copy is still refused by the server as a duplicate.
const checkInvoiceNum = (value, invoices, carriedNumber) => {
  const num = value.trim();
  const newestNum = invoices[0]?.invoiceNumber?.trim();

  if (num === "") return { kind: "error", message: "Enter an invoice number" };
  if (typeof carriedNumber === "string" && carriedNumber.trim() === num) return { kind: "valid" };
  if (invoices.some((invoice) => invoice.invoiceNumber?.trim() === num)) {
    return { kind: "error", message: `Invoice #${num} already exists. Use another number.` };
  }
  if (newestNum && /^\d+$/.test(num) && /^\d+$/.test(newestNum)) {
    const expected = BigInt(newestNum) + BigInt(1);
    if (BigInt(num) > expected) return { kind: "warning", message: `This skips numbers after #${newestNum}. You can still use it.` };
    if (BigInt(num) < expected) return { kind: "warning", message: `This is lower than the last invoice, #${newestNum}. You can still use it.` };
  }
  return { kind: "valid" };
};

const InvoicePage = () => {
    // The invoice carried back from the PDF page ("Edit Invoice"), in either of its two shapes; none when opened from the home page.
    // Amounts in it are integer cents (ADR-012); a stored invoice from before cents has none, and starts with empty amounts.
    const carried = useLocation().state;
    const carriedLines = Array.isArray(carried?.lineItems) ? carried.lineItems : [];
    const carriedRows = carriedLines.map((line) => ({
        description: line.description,
        quantity: String(line.quantity),
        price: centsToDollarString(line.unitPriceCents),
    }));

    const [manualSubtotal, setManualSubtotal] = useState(() => (carriedLines.length === 0 ? centsToDollarString(carried?.subtotalCents) : ""));
    const [jobDescription, setJobDescription] = useState(carried?.jobDescription);
    const [customers, setCustomers] = useState([]);
    const [tempCustomer, setTempCustomer] = useState([]);
    // The company chosen in the dropdown, set at once on a pick (tempCustomer follows when the customer arrives)
    const [pickedId, setPickedId] = useState("");
    const [correspondingTax, setCorrespondingTax] = useState();
    // The server's answer for one subtotal at one rate; it counts only while both still match the page
    const [totals, setTotals] = useState(null);
    const [dateOfService, setDateOfService] = useState(carried?.dateOfService || '');
    const [invoiceNumber, setInvoiceNumber]= useState(carried?.invoiceNumber);
    const [dateTouched, setDateTouched] = useState(false);
    // The invoice number's state once it was left (see checkInvoiceNum); null before. A tried Generate PDF shows every field's state.
    const [invoiceNumState, setInvoiceNumState] = useState(null);
    const [submitted, setSubmitted] = useState(false);
    const [invoicesArr, setInvoicesArr] = useState([]);
    const [openTable, setOpenTable] = useState(carriedRows.length > 0);
    // The table's valid lines (each with its displayed line total) and whether every filled row is valid
    const [tableLines, setTableLines] = useState(() => ({ lineItems: carriedLines, valid: true }));

    // Only the displayed line totals and subtotal are derived here (ADR-004): the sum of the line totals, or the typed amount.
    // null when an amount is invalid or too large; the total is then held.
    const lineItems = openTable ? tableLines.lineItems : [];
    const linesSum = lineItems.reduce((sum, line) => sum + line.lineTotalCents, 0);
    let subtotalCents = null;
    if (openTable) {
        subtotalCents = tableLines.valid && Number.isSafeInteger(linesSum) ? linesSum : null;
    } else if (manualSubtotal.trim() === "") {
        subtotalCents = 0;
    } else {
        subtotalCents = parseDollarsToCents(manualSubtotal);
    }
    // No amount at all (an empty field, or a table with no valid line) is refused; an explicit $0 is accepted.
    const subtotalMissing = openTable ? lineItems.length === 0 : manualSubtotal.trim() === "";
    const subtotalInvalid = !openTable && manualSubtotal.trim() !== "" && subtotalCents === null;

    const totalsCurrent = totals !== null && totals.subtotalCents === subtotalCents && totals.taxRate === correspondingTax;
    const totalReady = subtotalCents === 0 || totalsCurrent;
    const taxCents = subtotalCents === 0 ? 0 : totals?.taxCents;
    const finalPriceCents = subtotalCents === 0 ? 0 : totals?.finalPriceCents;

    // Numbers each customer pick; a reply for an older pick is dropped, so the latest pick wins.
    const pickCounter = useRef(0);

    // Asks the server for the state's rate; the total follows from the effect below.
    const selectCustomer = async (id) => {
        const pick = ++pickCounter.current;
        const isLatest = () => pick === pickCounter.current;
        // The dropdown shows the pick now, and the old company's rate is dropped so no total is built on it
        setPickedId(id);
        setCorrespondingTax();
        try {
            const info = await axios.get(API_ENDPOINTS.CUSTOMERS.GET_BY_ID(id));
            if (!isLatest()) return;
            const payload = info?.data?.data ?? info?.data ?? {};
            setTempCustomer(payload);
            await handleTax(payload.stateAddress, isLatest);
        } catch (error) {
            if (!isLatest()) return;
            // A refused rate (a customer with no state or one the tax table lacks, say) is shown, not swallowed
            setTempCustomer([]);
            setCorrespondingTax();
            setPickedId("");
            toast.error(error.response?.data?.message ?? error.message);
        }
    }

    // The total always comes from the server (ADR-004), only for a valid subtotal above 0 and a known rate.
    // Nothing is requested while a row or the typed amount is invalid, and an answer for an older subtotal is dropped.
    useEffect(() => {
        if (!subtotalCents || correspondingTax === undefined) return;
        let stale = false;
        axios.post(API_ENDPOINTS.TAX.CALCULATE, { subtotalCents, taxRate: correspondingTax })
            .then((response) => {
                if (stale) return;
                const data = response?.data?.data ?? response?.data;
                setTotals({ subtotalCents, taxRate: correspondingTax, taxCents: data?.taxCents, finalPriceCents: data?.finalPriceCents });
            })
            .catch((error) => {
                if (stale) return;
                setTotals(null);
                toast.error(error.response?.data?.message ?? error.message);
            });
        return () => { stale = true; };
    }, [subtotalCents, correspondingTax]);

    // A pick asks for the company's record and rate; clearing the field drops them, and a reply still in flight with it
    const requestInfo = (customer) => {
        if (!customer) {
          pickCounter.current++;
          setPickedId("");
          setTempCustomer([]);
          setCorrespondingTax();
          return;
        }
        selectCustomer(customer._id);
    }

    const getInvoices = async() => {
      try {
          const response = await axios.get(API_ENDPOINTS.INVOICES.LIST);
          //console.log(response.data);
          const payload = response?.data?.data ?? response?.data ?? [];
          setInvoicesArr(payload);
          // A number carried back from the PDF page is checked against the list just fetched.
          if (typeof carried?.invoiceNumber === "string" && carried.invoiceNumber.trim() !== "") {
            validateInvoiceNum(carried.invoiceNumber, payload);
          }
        } catch (error) {
          toast.error(error.response?.data?.message ?? error.message);
        }
  }

    // A rate that isn't a finite number is an error, never 0%; a real 0 rate (OR, DE...) is valid.
    const handleTax = async(state, isLatest = () => true) => {
      const getTaxRate = await axios.post(API_ENDPOINTS.TAX.GET_RATE, {state:state});
      if (!isLatest()) return;
      const fetchedRate = getTaxRate?.data?.data ?? getTaxRate?.data;
      const parsedRate = typeof fetchedRate === "object" ? fetchedRate?.taxRate : fetchedRate;
      const readable = typeof parsedRate === "number" || (typeof parsedRate === "string" && parsedRate.trim() !== "");
      const rate = readable ? Number(parsedRate) : NaN;
      if (!Number.isFinite(rate)) throw new Error("Couldn't read the tax rate");
      setCorrespondingTax(rate);
      return rate;
    }

    const validateInvoiceNum = (value, invoices = invoicesArr) => {
      setInvoiceNumState(checkInvoiceNum(value, invoices, carried?.invoiceNumber));
    }

    // A warning leaves the number usable; only an error blocks
    const newestInvoiceNum = invoicesArr[0]?.invoiceNumber?.trim();
    // The hint is rendered whenever an invoice exists, and hidden (not removed) while an error shows, so the field block keeps one height
    const hasLastInvoice = Boolean(newestInvoiceNum);
    const showLastInvoice = hasLastInvoice && invoiceNumState?.kind !== "error";

    const dateIsValid = isValidDateOfService(dateOfService);
    const dateHasError = (dateTouched || submitted) && !dateIsValid;

    const checkValidity = (e) => {
      setSubmitted(true);
      // A number never left (a blank one, or an Edit Invoice number before the invoice list answered) is checked now and shows its state
      const numState = invoiceNumState ?? checkInvoiceNum(invoiceNumber ?? "", invoicesArr, carried?.invoiceNumber);
      if (invoiceNumState === null) setInvoiceNumState(numState);
      if(!(dateIsValid && numState.kind !== "error") || subtotalCents === null || subtotalMissing) {
        e.preventDefault();
        toast.error("Check the date, the invoice number and the amounts");
      } else if (correspondingTax === undefined || !totalReady) {
        // The fields are fine; the rate (a company is picked) or the server's total is what's missing
        e.preventDefault();
        toast.error(correspondingTax === undefined && !pickedId
          ? "Pick a company to get the tax and total"
          : "The total isn't ready yet");
      }
    }
    // Choosing the selected button again gives null: the mode stays as it is
    const handleMode = (_, mode) => {
      if (mode !== null) setOpenTable(mode === "lines");
    }

    const fetchData = async () => {
        try {
            const payload = await fetchAllCustomers();
            setCustomers(payload)
            // The carried customer is selected by id, or else by the one customer whose phone digits match (a stored invoice has no id).
            const carriedPhone = digitsOnly(carried?.customerInfo?.phoneNumber ?? carried?.phoneNumber);
            const byId = carried?.customerInfo?._id && payload.find((c) => c._id === carried.customerInfo._id);
            const byPhone = carriedPhone ? payload.filter((c) => digitsOnly(c.phoneNumber) === carriedPhone) : [];
            const match = byId || (byPhone.length === 1 ? byPhone[0] : null);
            if (match) {
                selectCustomer(match._id);
            }
        } catch (error) {
            toast.error(error.response?.data?.message ?? error.message);
        }};

    // Run once on mount: the carried invoice (if any) is read from router state and checked against the lists just fetched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect( () => {fetchData(), getInvoices()},[]);

    const taxLabel = correspondingTax === undefined
        ? "Tax"
        : `Tax, ${tempCustomer.stateAddress ? `${tempCustomer.stateAddress} ` : ""}at ${correspondingTax}%`;
    const shownSubtotal = subtotalCents === null || subtotalMissing ? "—" : formatCents(subtotalCents);
    // With no amount there is nothing to total, so the tax and the total wait too
    const shownReady = totalReady && !subtotalMissing;

    return (
        <main className="mx-auto mt-6 w-full max-w-5xl sm:mt-8">
            <header className="glass-panel flex flex-wrap items-start justify-between gap-4 p-6">
                <div>
                    <h1 id="home" className="text-2xl font-semibold text-ink">Generate invoice</h1>
                    <p className="mt-2 text-base text-muted">
                        Pick the customer, the date of service and the line items. The tax follows the customer's state.
                    </p>
                </div>
                <Button variant="outlined" component={Link} to="/">Cancel</Button>
            </header>

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
                <div className="paper divide-y divide-line p-4 sm:p-8 lg:col-span-2">
                    <section aria-labelledby="customer-section" className="pb-8">
                        <h2 id="customer-section" className="mb-4 text-lg font-semibold text-ink">Customer</h2>
                        <Autocomplete
                            id="customers"
                            options={customers}
                            value={customers.find((customer) => customer._id === pickedId) ?? null}
                            onChange={(_, customer) => requestInfo(customer)}
                            getOptionLabel={(customer) => customer.companyName ?? ""}
                            isOptionEqualToValue={(option, value) => option._id === value._id}
                            noOptionsText="No customer matches"
                            getOptionKey={(customer) => customer._id}
                            renderInput={(params) => <TextField {...params} label="Company" />}
                        />
                        <CustomerInfo customer={tempCustomer} />
                        {tempCustomer._id && (
                            <div className="mt-2">
                                <Button variant="text" component={Link} to={`/edit/${tempCustomer._id}`}>Edit customer</Button>
                            </div>
                        )}
                    </section>

                    <section aria-labelledby="job-section" className="py-8">
                        <h2 id="job-section" className="mb-4 text-lg font-semibold text-ink">Job</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <LocalizationProvider dateAdapter={AdapterDayjs}>
                                <DatePicker
                                    label="Date of service"
                                    format="MM/DD/YYYY"
                                    value={dateOfService ? dayjs(dateOfService) : null}
                                    onChange={(v) => setDateOfService(v?.isValid() ? v.format("YYYY-MM-DD") : "")}
                                    slotProps={{
                                        textField: {
                                            id: "dateField",
                                            fullWidth: true,
                                            error: dateHasError,
                                            helperText: dateHasError ? (
                                                <>
                                                    <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" className="mr-1.5" />
                                                    Enter a real date as MM/DD/YYYY
                                                </>
                                            ) : undefined,
                                            onBlur: () => setDateTouched(true),
                                        },
                                    }}
                                />
                            </LocalizationProvider>
                            {/* The message line keeps two lines' height, so a wrapped warning or error moves nothing below on blur */}
                            <div className="[&_.MuiFormHelperText-root]:min-h-10">
                                <Field
                                    id="invoiceNum"
                                    label="Invoice number"
                                    value={invoiceNumber || ''}
                                    onChange={(e) => setInvoiceNumber(e.target.value)}
                                    onBlur={(e) => validateInvoiceNum(e.target.value)}
                                    error={invoiceNumState?.kind === "error" ? invoiceNumState.message : undefined}
                                    valid={invoiceNumState?.kind === "valid"}
                                    hint={invoiceNumState?.kind === "warning" ? (
                                        <span className="text-muted">
                                            <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" className="mr-1.5" />
                                            {invoiceNumState.message}
                                        </span>
                                    ) : "\u00A0"}
                                    slotProps={{ htmlInput: { "aria-describedby": [invoiceNumState && "invoiceNum-helper-text", showLastInvoice && "invoiceNum-last"].filter(Boolean).join(" ") || undefined } }}
                                />
                                {hasLastInvoice && <p id="invoiceNum-last" className={`mt-1 px-3.5 text-sm text-muted${showLastInvoice ? "" : " invisible"}`}>Last invoice #{newestInvoiceNum}</p>}
                            </div>
                        </div>
                    </section>

                    <section aria-labelledby="lines-section" className="pt-8">
                        <h2 id="lines-section" className="mb-4 text-lg font-semibold text-ink">Line items</h2>
                        <ToggleButtonGroup exclusive size="small" value={openTable ? "lines" : "description"} onChange={handleMode} aria-label="How to enter the job">
                            {[["lines", "Line items"], ["description", "One description"]].map(([value, label]) => (
                                <ToggleButton
                                    key={value}
                                    value={value}
                                    className="px-4"
                                >
                                    {(value === "lines") === openTable && <FontAwesomeIcon icon={faCheck} aria-hidden="true" className="mr-1.5" />}
                                    {label}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                        {/* The table stays mounted while hidden, so its rows survive a switch to one description and back */}
                        <div hidden={!openTable} className="mt-4">
                            <TableDescription
                                initialRows = {carriedRows}
                                dataCallBack = {setTableLines} />
                        </div>
                        {openTable && submitted && subtotalMissing && (
                            <p role="alert" className="mt-2 text-sm text-danger">
                                <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" className="mr-1.5" />
                                Add a line with an item, a quantity and a price
                            </p>
                        )}
                        {!openTable && (
                            <div className="mt-4 flex flex-col gap-4">
                                <TextField
                                    label="Job description"
                                    multiline
                                    minRows={3}
                                    fullWidth
                                    value={jobDescription || ''}
                                    onChange={(e) => setJobDescription(e.target.value)}
                                />
                                <Field
                                    id="subtotal"
                                    label="Amount"
                                    value={manualSubtotal}
                                    onChange={(e) => setManualSubtotal(e.target.value)}
                                    error={subtotalInvalid || (submitted && subtotalMissing) ? "Enter an amount like 19.99" : undefined}
                                    slotProps={{ htmlInput: { className: "text-right tabular-nums" } }}
                                />
                            </div>
                        )}
                    </section>
                </div>

                <aside aria-labelledby="totals-heading" className="paper p-6 lg:sticky lg:top-24">
                    <h2 id="totals-heading" className="mb-4 text-lg font-semibold text-ink">Totals</h2>
                    <dl className="flex flex-col gap-2 text-base">
                        <div className="flex justify-between gap-4">
                            <dt className="text-muted">Subtotal</dt>
                            <dd className="tabular-nums text-ink">{shownSubtotal}</dd>
                        </div>
                        <div className="flex justify-between gap-4">
                            <dt className="text-muted">{taxLabel}</dt>
                            <dd className="tabular-nums text-ink"><RollingFigure text={shownReady ? formatCents(taxCents) : "—"} /></dd>
                        </div>
                        <div className="mt-2 flex items-baseline justify-between gap-4 border-t-2 border-ink pt-4">
                            <dt className="text-lg font-semibold text-ink">Total</dt>
                            <dd className="text-3xl font-bold tabular-nums text-ink" aria-live="polite"><RollingFigure text={shownReady ? formatCents(finalPriceCents) : "—"} /></dd>
                        </div>
                    </dl>
                    <p className="mt-4 text-sm text-muted">
                        The tax and the total are worked out by the server from the customer's state.
                    </p>
                    <Button
                        id="pdfButton"
                        variant="contained"
                        fullWidth
                        className="mt-6 py-2 text-base"
                        component={Link}
                        to="/pdfPage"
                        onClick={checkValidity}
                        state={{customerInfo: tempCustomer, subtotalCents: subtotalCents, taxRate: correspondingTax, taxCents: taxCents, finalPriceCents: finalPriceCents, jobDescription: jobDescription, dateOfService: dateOfService, invoiceNumber: invoiceNumber?.trim(), lineItems: lineItems}}>
                        Generate PDF
                    </Button>
                </aside>
            </div>
        </main>
    );
}

export default InvoicePage;
