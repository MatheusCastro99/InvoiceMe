import axios from "axios";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import CustomerForm from "../components/CustomerForm";
import API_ENDPOINTS from "../config/apiConfig";
import { EMPTY_CUSTOMER_VALUES } from "../utils/customers";

/**
 * `/create`: a new customer. The header is the page's glass panel; the form and its checks are CustomerForm's.
 * A saved customer sends the user to Home; a refusal (a duplicate phone, say) shows the server's message
 * as a toast and keeps the values.
 */
const CreatePage = () => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const createCustomer = async (values) => {
    setBusy(true);
    try {
      await axios.post(API_ENDPOINTS.CUSTOMERS.CREATE, values);
      toast.success("Customer created");
      navigate("/");
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto mt-6 w-full max-w-2xl sm:mt-8">
      <header className="glass-panel p-6">
        <h1 className="text-2xl font-semibold text-ink">New customer</h1>
        <p className="mt-2 text-base text-muted">Add a customer's details. Only the company name and phone are required.</p>
      </header>
      <CustomerForm initialValues={EMPTY_CUSTOMER_VALUES} submitLabel="Create customer" busy={busy} onSubmit={createCustomer} />
    </main>
  );
};

export default CreatePage;
