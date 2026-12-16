import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import { faUserSlash } from "@fortawesome/free-solid-svg-icons";
import CustomerForm from "../components/CustomerForm";
import { EmptyState, FadeIn, FailedState } from "../components/ListState";
import API_ENDPOINTS from "../config/apiConfig";
import { valuesFromCustomer } from "../utils/customers";

// The header and the form while the customer loads; announced as one status
const EditSkeleton = () => (
  <div role="status" className="mx-auto mt-6 w-full max-w-2xl sm:mt-8">
    <span className="sr-only">Loading customer details</span>
    <div aria-hidden="true" className="motion-safe:animate-pulse">
      <div className="glass-panel space-y-3 p-6">
        <div className="h-7 w-72 rounded bg-line" />
        <div className="h-4 w-96 max-w-full rounded bg-line" />
      </div>
      <div className="paper mt-6 space-y-6 p-4 sm:p-8">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-14 rounded bg-line" />
        ))}
      </div>
    </div>
  </div>
);

/**
 * `/edit/:id`: change a customer's details. It loads the customer (a skeleton while it does, "Customer not found" for
 * a missing or malformed id, "Try again" for any other failure) and saves the form's eight fields only: the stored
 * `image` is neither shown nor sent, so it is left as it is. Saving goes to Home. Invoices already made keep the
 * details they were made with (ADR-008).
 */
const EditPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState("loading");
  const [customer, setCustomer] = useState(null);
  const [busy, setBusy] = useState(false);

  const getCustomer = useCallback(async () => {
    setStatus("loading");
    try {
      const response = await axios.get(API_ENDPOINTS.CUSTOMERS.GET_BY_ID(id));
      setCustomer(response?.data?.data ?? response?.data ?? {});
      setStatus("ready");
    } catch (error) {
      setStatus([400, 404].includes(error.response?.status) ? "notFound" : "error");
    }
  }, [id]);

  useEffect(() => {
    getCustomer();
  }, [getCustomer]);

  const updateCustomer = async (values) => {
    setBusy(true);
    try {
      await axios.put(API_ENDPOINTS.CUSTOMERS.UPDATE(id), values);
      toast.success("Customer updated");
      navigate("/");
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
      setBusy(false);
    }
  };

  if (status === "loading") return <EditSkeleton />;

  if (status === "notFound") {
    return (
      <main className="paper">
        <EmptyState
          icon={faUserSlash}
          title="Customer not found"
          action={<Button variant="outlined" component={Link} to="/">Go to customers</Button>}
        >
          This customer may have been deleted. Go back to your customers.
        </EmptyState>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="paper">
        <FailedState title="Customer details didn't load" onRetry={getCustomer}>
          The server didn't answer. Check that it's running, then try again.
        </FailedState>
      </main>
    );
  }

  return (
    <FadeIn>
      <main className="mx-auto mt-6 w-full max-w-2xl sm:mt-8">
        <header className="glass-panel p-6">
          <h1 className="break-words text-2xl font-semibold text-ink">Edit {customer.companyName}</h1>
          <p className="mt-2 text-base text-muted">
            Change this customer's details. Invoices you already made keep the details they were made with.
          </p>
        </header>
        <CustomerForm
          initialValues={valuesFromCustomer(customer)}
          submitLabel="Save changes"
          busy={busy}
          onSubmit={updateCustomer}
        />
      </main>
    </FadeIn>
  );
};

export default EditPage;
