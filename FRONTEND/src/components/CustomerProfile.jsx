import axios from "axios";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import API_ENDPOINTS from "../config/apiConfig";
import { FadeIn } from "./ListState";
import { initialsOf } from "../utils/customers";
import { formatPhoneNumber } from "../utils/phone";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";

// One term of the details list: a label and its value, or a dash when the customer has none
const Detail = ({ label, children }) => (
    <div>
        <dt className="text-sm font-medium text-muted">{label}</dt>
        <dd className="mt-1 break-words text-base text-ink">{children || "—"}</dd>
    </div>
);

// Header and details while the customer loads; announced as one status
const ProfileSkeleton = () => (
    <div role="status" className="flex flex-col gap-8">
        <span className="sr-only">Loading customer details</span>
        <div aria-hidden="true" className="flex flex-col gap-8 motion-safe:animate-pulse">
            <div className="glass-panel flex items-center gap-4 p-6">
                <div className="h-14 w-14 rounded-full bg-line" />
                <div className="space-y-2">
                    <div className="h-6 w-64 rounded bg-line" />
                    <div className="h-3 w-32 rounded bg-line" />
                </div>
            </div>
            <div className="paper grid gap-x-8 gap-y-4 p-6 sm:grid-cols-2">
                {[0, 1, 2, 3].map((term) => (
                    <div key={term} className="space-y-2">
                        <div className="h-3 w-16 rounded bg-line" />
                        <div className="h-4 w-48 rounded bg-line" />
                    </div>
                ))}
            </div>
        </div>
    </div>
);

/**
 * A customer's header panel and details card. `customer` is null while it loads, which shows a skeleton.
 * The stored picture is not shown: the initials avatar stands in for it.
 */
const CustomerProfile = ({ customer }) => {
    const navigate = useNavigate()
    // Whether the delete confirmation is open
    const [confirming, setConfirming] = useState(false);

    if (!customer) return <ProfileSkeleton />;

    const deleteCustomer = async (id) => {
        setConfirming(false);
        try {
            await axios.delete(API_ENDPOINTS.CUSTOMERS.DELETE(id));
            toast.success("Customer deleted");
            navigate("/")
        } catch (error) {
            toast.error(error.response?.data?.message ?? error.message);
        }
    };

    const place = [customer.cityAddress, customer.stateAddress].filter(Boolean).join(", ");
    const cityLine = [place, customer.zipAddress].filter(Boolean).join(" ");

    return (
        <FadeIn className="flex flex-col gap-8">
            <header className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6">
                <div className="flex min-w-0 items-center gap-4">
                    <span
                        aria-hidden="true"
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line bg-primary-soft text-lg font-semibold text-primary-hover"
                    >
                        {initialsOf(customer.companyName)}
                    </span>
                    <div className="min-w-0">
                        <h1 className="break-words text-2xl font-semibold text-ink">{customer.companyName}</h1>
                        {place && <p className="mt-1 text-xs text-muted">{place}</p>}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <Button variant="outlined" component={Link} to={`/edit/${customer._id}`}>
                        Edit customer
                    </Button>
                    <Button variant="text" color="error" onClick={() => setConfirming(true)}>
                        Delete customer
                    </Button>
                </div>
            </header>

            <section aria-labelledby="customer-details-heading" className="paper p-6">
                <h2 id="customer-details-heading" className="text-lg font-semibold text-ink">Details</h2>
                <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                    <Detail label="Contact">{customer.contactName}</Detail>
                    <Detail label="Phone">{formatPhoneNumber(customer.phoneNumber)}</Detail>
                    <Detail label="Email">{customer.companyEmail}</Detail>
                    <Detail label="Address">
                        {(customer.streetAddress || cityLine) && (
                            <>
                                {customer.streetAddress}
                                {customer.streetAddress && cityLine && <br />}
                                {cityLine}
                            </>
                        )}
                    </Detail>
                </dl>
            </section>

            <ConfirmDeleteDialog
                open={confirming}
                title={`Delete ${customer.companyName}?`}
                body="Their invoices stay in the list under &quot;deleted customers&quot;. This can't be undone."
                confirmLabel="Delete customer"
                onConfirm={() => deleteCustomer(customer._id)}
                onClose={() => setConfirming(false)}
            />
        </FadeIn>
    )
}
export default CustomerProfile;
