import axios from "axios";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import API_ENDPOINTS from "../config/apiConfig";
import { initialsOf } from "../utils/customers";
import { formatPhoneNumber } from "../utils/phone";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";

// One line of the card's definition list: a label and a value that is cut with an ellipsis when it is long
const Detail = ({ label, value }) => (
  <div className="flex gap-2">
    <dt className="w-14 shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 truncate text-ink" title={value || undefined}>{value || "—"}</dd>
  </div>
);

const Customer = ({ customer, getCustomers }) => {
  // Whether the delete confirmation is open
  const [confirming, setConfirming] = useState(false);

  const deleteCustomer = async (id) => {
    setConfirming(false);
    try {
      await axios.delete(API_ENDPOINTS.CUSTOMERS.DELETE(id));
      toast.success("Customer deleted");
      getCustomers();
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
    }
  };

  return (
    <article className="paper flex h-full flex-col p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-primary-soft text-sm font-semibold text-primary-hover"
        >
          {initialsOf(customer.companyName)}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">
            <Link
              to={`/profilePage/${customer._id}`}
              title={customer.companyName}
              className="line-clamp-2 break-words rounded py-0.5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {customer.companyName}
            </Link>
          </h2>
          {customer.stateAddress && <p className="text-xs text-muted">{customer.stateAddress}</p>}
        </div>
      </div>

      <dl className="my-4 space-y-1 text-sm">
        <Detail label="Contact" value={customer.contactName} />
        <Detail label="Phone" value={formatPhoneNumber(customer.phoneNumber)} />
        <Detail label="Email" value={customer.companyEmail} />
      </dl>

      <div className="mt-auto flex justify-end gap-1 border-t border-line pt-3">
        <Button
          variant="text"
          size="small"
          component={Link}
          to={`/edit/${customer._id}`}
          aria-label={`Edit ${customer.companyName}`}
        >
          Edit
        </Button>
        <Button
          variant="text"
          color="error"
          size="small"
          onClick={() => setConfirming(true)}
          aria-label={`Delete ${customer.companyName}`}
        >
          Delete
        </Button>
      </div>

      <ConfirmDeleteDialog
        open={confirming}
        title={`Delete ${customer.companyName}?`}
        body="Their invoices stay in the list under &quot;deleted customers&quot;. This can't be undone."
        confirmLabel="Delete customer"
        onConfirm={() => deleteCustomer(customer._id)}
        onClose={() => setConfirming(false)}
      />
    </article>
  );
};

export default Customer;
