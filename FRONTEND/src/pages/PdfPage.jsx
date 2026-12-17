import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { PDFViewer } from '@react-pdf/renderer';
import InvoiceDocument from "../pdf/InvoiceDocument";
import { downloadInvoicePdf } from "../pdf/downloadInvoicePdf";
import axios from "axios";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import API_ENDPOINTS from "../config/apiConfig";
import { useBusiness } from "../context/useBusiness";

const PdfPage = () => {
    const location = useLocation();
    const { profile: business, status: businessStatus } = useBusiness();
    const businessFailed = businessStatus === "error";
    const [newCustomer, setNewCustomer] = useState();
    const rawState = location.state || {};
    const customerInfo = rawState.customerInfo;
    // Amounts are integer cents (ADR-012); an invoice stored before cents has none and shows dashes
    const { subtotalCents, finalPriceCents, dateOfService, invoiceNumber, jobDescription, lineItems } = rawState;

    const isNew = (customerInfo) => {
      if (customerInfo==undefined) {
        setNewCustomer(false)
      }
      else setNewCustomer(true)
    }

    const saveInvoice = async(e) => { 
      e.preventDefault()
      if(!customerInfo?._id || customerInfo.companyName === undefined || dateOfService === undefined || finalPriceCents === undefined){
        toast.error('Please fill out all input completely');
        return;
      }
      try {
        await axios.post(API_ENDPOINTS.INVOICES.CREATE, 
            {
                customerId:customerInfo._id,
                companyName:customerInfo.companyName,
                phoneNumber:customerInfo.phoneNumber,
                companyEmail:customerInfo.companyEmail,
                streetAddress:customerInfo.streetAddress,
                cityAddress:customerInfo.cityAddress,
                stateAddress:customerInfo.stateAddress,
                zipAddress:customerInfo.zipAddress,
                subtotalCents:subtotalCents,
                jobDescription:jobDescription,
                dateOfService:dateOfService,
                invoiceNumber:invoiceNumber,
                lineItems:(lineItems ?? []).map(({ description, quantity, unitPriceCents }) => ({ description, quantity, unitPriceCents })),
            });

        toast.success(`Saved ${customerInfo.companyName}'s Job Successfully`);
        setNewCustomer(false);

      } catch (error) {
        toast.error(error.response?.data?.message ?? error.message);
      }
    }

    const saveFile = async () => {
      // A PDF made while the profile read failed would print without the business details
      if (businessFailed) {
        toast.error("Your business details couldn't be loaded. Reload the page and try again.");
        return;
      }

      try {
        await downloadInvoicePdf({ invoice: rawState, business });
      } catch {
        toast.error("The PDF couldn't be made. Try again.");
      }
    }

    useEffect(() => {
      isNew(customerInfo);
    // Run once on mount with the invoice passed in via router state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div >
            <div className="flex justify-between">
                <div className="inline-block">
                  <button id="saveButton" onClick={saveInvoice} disabled={!newCustomer} className="mt-3 mb-4 shadow-md bg-blue-700 text-white rounded-xl px-6 py-2 font-bold inline-block transition ease-in-out duration-300 hover:bg-blue-600 hover:cursor-pointer enabled:hover:scale-110 disabled:bg-gray-500 disabled:hover:cursor-not-allowed">Save Invoice</button>
                  <Link
                    to="/invoice"
                    state={rawState}
                    className="inline-block mt-3 mb-4 ml-5 shadow-md bg-gray-400 text-white rounded-xl px-6 py-2 font-bold transition ease-in-out duration-300 hover:bg-gray-300 hover:cursor-pointer hover:scale-110"
                  >
                    Edit Invoice
                  </Link>
                </div>
                <button onClick={saveFile} className="mt-3 mb-4 ml-5 shadow-md bg-blue-700 text-white rounded-xl px-6 py-2 font-bold inline-flex transition ease-in-out duration-300 hover:bg-blue-600 hover:cursor-pointer hover:scale-110">Download</button>
            </div>
            {businessFailed ? (
                <p role="alert" className="mt-2 rounded-lg border border-danger bg-white p-4 text-base text-danger">
                    Your business details couldn't be loaded. Reload the page and try again.
                </p>
            ) : (
                <PDFViewer style={{ width: "100%", height: "880px" }}>
                    <InvoiceDocument invoice={rawState} business={business} />
                </PDFViewer>
            )}
        </div>
    );
}
export default PdfPage

/**/