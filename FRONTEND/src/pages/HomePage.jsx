import axios from "axios";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@mui/material";
import Pagination from "@mui/material/Pagination";
import { toast } from "react-toastify";
import { faUsers } from "@fortawesome/free-solid-svg-icons";
import Customer from "../components/Customer";
import { EmptyState, FadeIn, FailedState } from "../components/ListState";
import TableInvoice from "../components/TableInvoice";
import API_ENDPOINTS from "../config/apiConfig";
import { fetchAllCustomers } from "../utils/customers";

// How many customer cards one page of the grid shows
const CARDS_PER_PAGE = 20;

//EVERYWHERE: NON-OPERATIONAL NUMBERS (PHONE NUMBERS, DATES, INVOICE NUMBERS) ARE TO BE TREATED AS STRINGS
//EVERYWHERE: OPERATIONAL NUMBERS (PRICES, TAXES) ARE TO BE TREATED AS INT/FLOATS
//EVERYWHERE: IMPLEMENT VERIFICATIONS/VALIDATIONS/DATA FORMATTING (DATES, PRICES, PHONE NUMBER, EMAILS, ETC) REGEX
//CREATE PAGE: IMPLEMENT VERIFICATION TO PREVENT CUSTOMERS DUPLICATES
      //Verification can be done on server side when new customer info is sent to customerController
      //Same logic will also serve as basis to refactor some validation on server side as well
//HOME PAGE: ADD A SEARCHBAR / AUTOCOMPLETE BY GENERATE INVOICE INTENDED TO FILTER CUSTOMERS
//INVOICE PAGE: ADD A SEARCHBAR / AUTOCOMPLETE BY GENERATE INVOICE INTENDED TO FILTER CUSTOMERS
//INVOICE PAGE: ADD A "TODAY" OPTION FOR DATE OF SERVICE THAT WILL AUTOMATICALLY IMPORT THE CURRENT DAY
      //Can be done through dayjs();
//TABLE DESCRIPTION / INVOICE PAGE: ADD A DISCOUNT OPTION (% OFF THE SUBTOTAL)

// A request failed: the page says so, with a way to try again; never an empty list
const FAILED_SENTENCE = "The server didn't answer. Check that it's running, then try again.";

// Skeleton cards that keep the shape of the grid, announced as one status
const CardsSkeleton = () => (
  <div role="status">
    <span className="sr-only">Loading customers</span>
    <div aria-hidden="true" className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4 motion-safe:animate-pulse">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((card) => (
        <div key={card} className="paper p-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-line" />
            <div className="h-4 w-32 rounded bg-line" />
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-full rounded bg-line" />
            <div className="h-3 w-3/4 rounded bg-line" />
            <div className="h-3 w-5/6 rounded bg-line" />
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <div className="ml-auto h-6 w-24 rounded bg-line" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const HomePage = () => {
  // Each list keeps its request's status: the first paint waits for the data, so "No customers yet" never shows before it arrives,
  // and a failed request is never shown as an empty list
  const [customersStatus, setCustomersStatus] = useState("loading");
  const [customers, setCustomers] = useState([]);
  const [invoicesStatus, setInvoicesStatus] = useState("loading");
  const [invoices, setInvoices] = useState([]);
  const [cardPage, setCardPage] = useState(1);

  // `quiet` refreshes a list after a delete without bringing the skeleton back
  const getCustomers = async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setCustomersStatus("loading");
      setCustomers(await fetchAllCustomers());
      setCustomersStatus("ready");
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
      setCustomersStatus("error");
    }
  };

  const getInvoices = async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setInvoicesStatus("loading");
      const response = await axios.get(API_ENDPOINTS.INVOICES.LIST);
      setInvoices(response.data.data || response.data);
      setInvoicesStatus("ready");
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
      setInvoicesStatus("error");
    }
  };

  // The page shown is clamped to the last page that exists, so a delete on the last page lands on the one before it
  const pageCount = Math.max(1, Math.ceil(customers.length / CARDS_PER_PAGE));
  const currentPage = Math.min(cardPage, pageCount);
  const pageCustomers = customers.slice((currentPage - 1) * CARDS_PER_PAGE, currentPage * CARDS_PER_PAGE);

  useEffect(() => {
    getCustomers();
    getInvoices();
  }, []);

  return (
    <main className="flex flex-col gap-8">
      <header className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Customers</h1>
          {customersStatus === "ready" && customers.length > 0 && (
            <p className="mt-1 text-base text-muted">
              {customers.length} {customers.length === 1 ? "customer" : "customers"}. Pick one to see their details and invoices.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="text" component="a" href="#invoices">See all invoices</Button>
          <Button variant="outlined" component={Link} to="/create">Create customer</Button>
          <Button variant="contained" component={Link} to="/invoice">Generate invoice</Button>
        </div>
      </header>

      <div>
        {customersStatus === "loading" && <CardsSkeleton />}
        {customersStatus === "error" && (
          <div className="paper">
            <FailedState title="Customers didn't load" onRetry={() => getCustomers()}>
              {FAILED_SENTENCE}
            </FailedState>
          </div>
        )}
        {customersStatus === "ready" && customers.length === 0 && (
          <FadeIn className="paper">
            <EmptyState
              icon={faUsers}
              title="No customers yet"
              action={<Button variant="outlined" component={Link} to="/create">Create customer</Button>}
            >
              Add your first customer to start writing invoices for them.
            </EmptyState>
          </FadeIn>
        )}
        {customersStatus === "ready" && customers.length > 0 && (
          <FadeIn>
            <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {pageCustomers.map((customer) => (
                <li key={customer._id}>
                  <Customer customer={customer} getCustomers={() => getCustomers({ quiet: true })} />
                </li>
              ))}
            </ul>
            {customers.length > CARDS_PER_PAGE && (
              <div className="mt-6 flex justify-center">
                <Pagination
                  count={pageCount}
                  page={currentPage}
                  onChange={(_event, value) => setCardPage(value)}
                  shape="rounded"
                  aria-label="Customer pages"
                />
              </div>
            )}
          </FadeIn>
        )}
      </div>

      <section id="invoices" aria-labelledby="invoices-heading" className="scroll-mt-24">
        <h2 id="invoices-heading" className="mb-4 text-lg font-semibold text-ink">All invoices</h2>
        <TableInvoice
          invoices={invoices}
          status={invoicesStatus}
          onRetry={() => getInvoices()}
          getInvoices={() => getInvoices({ quiet: true })}
          customers={customers}
          customersStatus={customersStatus}
          showCustomer
        />
      </section>
    </main>
  );
};

export default HomePage;
