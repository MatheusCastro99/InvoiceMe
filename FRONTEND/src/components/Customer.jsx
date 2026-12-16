import axios from "axios";
import { Link } from "react-router-dom";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import API_ENDPOINTS from "../config/apiConfig";
import { initialsOf } from "../utils/customers";
import { formatPhoneNumber } from "../utils/phone";

// One line of the card's definition list: a label and a value that is cut with an ellipsis when it is long
const Detail = ({ label, value }) => (
  <div className="flex gap-2">
    <dt className="w-14 shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 truncate text-ink" title={value || undefined}>{value || "—"}</dd>
  </div>
);

const Customer = ({ customer, getCustomers }) => {
  const deleteCustomer = async (id) => {
    const result = await Swal.fire({
      title: `Delete ${customer.companyName}?`,
      text: "Their invoices stay in the list under \"deleted customers\". This can't be undone.",
      showCancelButton: true,
      cancelButtonText: "Cancel",
      confirmButtonText: "Delete customer",
      reverseButtons: true,
      focusCancel: true,
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(API_ENDPOINTS.CUSTOMERS.DELETE(id));
        toast.success("Customer deleted");
        getCustomers();
      } catch (error) {
        toast.error(error.response?.data?.message ?? error.message);
      }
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
              className="block line-clamp-2 break-words rounded py-0.5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
          onClick={() => deleteCustomer(customer._id)}
          aria-label={`Delete ${customer.companyName}`}
        >
          Delete
        </Button>
      </div>
    </article>
  );
};

export default Customer;
