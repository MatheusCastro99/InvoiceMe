import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import { faUserSlash } from "@fortawesome/free-solid-svg-icons";
import axios from "axios";
import TableInvoice from "../components/TableInvoice";
import CustomerProfile from "../components/CustomerProfile";
import { EmptyState, FailedState } from "../components/ListState";
import API_ENDPOINTS from "../config/apiConfig";

const ProfilePage = () => {
    const { id } = useParams();

    // Each request keeps its own status. The customer's is also "notFound" for a 404 or 400, which the page words differently from a failure.
    const [customerStatus, setCustomerStatus] = useState("loading");
    const [customer, setCustomer] = useState(null);
    const [invoicesStatus, setInvoicesStatus] = useState("loading");
    const [invoices, setInvoices] = useState([]);

    // `quiet` refreshes the invoices after a delete without bringing the skeleton back
    const getInvoices = async ({ quiet = false } = {}) => {
        try {
            if (!quiet) setInvoicesStatus("loading");
            const response = await axios.get(API_ENDPOINTS.INVOICES.BY_CUSTOMER(id));
            setInvoices(response.data.data || response.data);
            setInvoicesStatus("ready");
        } catch (error) {
            // A 404 or 400 means the customer is missing or the id is malformed: the page already says "Customer not found"
            if (![400, 404].includes(error.response?.status)) toast.error(error.response?.data?.message ?? error.message);
            setInvoicesStatus("error");
        }
    };

    const getCustomer = async () => {
        try {
            setCustomerStatus("loading");
            const response = await axios.get(API_ENDPOINTS.CUSTOMERS.GET_BY_ID(id));
            setCustomer(response?.data?.data ?? response?.data ?? {});
            setCustomerStatus("ready");
        } catch (error) {
            if ([400, 404].includes(error.response?.status)) {
                setCustomerStatus("notFound");
            } else {
                toast.error(error.response?.data?.message ?? error.message);
                setCustomerStatus("error");
            }
        }
    };

    useEffect(() => {
        getCustomer();
        getInvoices();
      // Load once on mount; the fetch helpers are recreated every render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);

    if (customerStatus === "notFound") {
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

    if (customerStatus === "error") {
        return (
            <main className="paper">
                <FailedState title="Customer details didn't load" onRetry={getCustomer}>
                    The server didn't answer. Check that it's running, then try again.
                </FailedState>
            </main>
        );
    }

    return (
        <main className="flex flex-col gap-8">
            <CustomerProfile customer={customerStatus === "ready" ? customer : null} />
            <section aria-labelledby="profile-invoices-heading">
                <h2 id="profile-invoices-heading" className="mb-4 text-lg font-semibold text-ink">Invoices</h2>
                <TableInvoice
                    invoices={invoices}
                    status={invoicesStatus}
                    onRetry={() => getInvoices()}
                    getInvoices={() => getInvoices({ quiet: true })}
                    showCustomer={false}
                />
            </section>
        </main>
    );
};

export default ProfilePage;
