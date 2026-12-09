import axios from "axios";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import Customer from "../components/Customer";
import Divider from '@mui/material/Divider';
import Pagination from '@mui/material/Pagination';
import CollapsibleImport from 'react-collapsible';
const Collapsible = CollapsibleImport && (CollapsibleImport.default || CollapsibleImport);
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

const HomePage = () => {
  // The first paint waits for the customers, so "There is no customer" never shows before they arrive
  const [customersLoading, setCustomersLoading] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [cardPage, setCardPage] = useState(1);

  const getCustomers = async () => {
    try {
      setCustomersLoading(true);
      setCustomers(await fetchAllCustomers());
      setCustomersLoading(false);
    } catch (error) {
      toast.error(error.response?.data?.message ?? error.message);
      setCustomersLoading(false);
    }
  };

  const getInvoices = async() => {
      try {
          const response = await axios.get(API_ENDPOINTS.INVOICES.LIST);
              setInvoices(response.data.data || response.data);
        } catch (error) {
          toast.error(error.response?.data?.message ?? error.message);
        }
  }

  // The page shown is clamped to the last page that exists, so a delete on the last page lands on the one before it
  const pageCount = Math.max(1, Math.ceil(customers.length / CARDS_PER_PAGE));
  const currentPage = Math.min(cardPage, pageCount);
  const pageCustomers = customers.slice((currentPage - 1) * CARDS_PER_PAGE, currentPage * CARDS_PER_PAGE);

  useEffect(() => {
    getCustomers();
    getInvoices();
  }, []);

  return (
    <div className="">
      <div className="flex justify-between">
        <div className="inline-block">
        <Link
          to="/create"
          className="inline-block mt-4 shadow-md bg-blue-700 text-white rounded-xs px-4 py-2 font-bold transition ease-in-out duration-300 hover:bg-blue-600 hover:cursor-pointer hover:scale-110"
        >
          Create Customer
        </Link>
        <Link
          to="/invoice"
          className="inline-block mt-4 ml-5 shadow-md bg-gray-400 text-white rounded-xs px-4 py-2 font-bold transition ease-in-out duration-300 hover:bg-gray-300 hover:cursor-pointer hover:scale-110"
        >
          Generate Invoice
        </Link>
        </div>
        <div className="seeTable">
          <a
            href="#companyTable"
            className="inline-flex mt-4 ml-5 mb-4 shadow-md bg-gray-400 text-white rounded-sm px-4 py-2 font-bold transition ease-in-out duration-300 hover:bg-gray-300 hover:cursor-pointer hover:scale-110">
              See All Invoices
          </a>
        </div>
      </div>
      <Divider 
        sx={{fontSize:20, fontWeight:"bold", color:"white", "&::before, &::after": {borderColor: "gray", borderBottomWidth: 3,},}}>
        Company Cards
      </Divider>
      <div className="companyCard">
        <div className="grid grid-cols-2 lg:grid-cols-4 flex gap-4 mt-5">
          {customersLoading ? (
            "Loading"
          ) : (
            <>
              {customers.length > 0 ? (
                <>
                  {pageCustomers.map((customer) => {
                    return (
                      <Customer
                        key={customer._id}
                        customer={customer}
                        getCustomers={getCustomers}
                      />
                    );
                  })}
                </>
              ) : (
                <div className="mt-4 bg-gray-600 text-white text-center font-serif p-4">
                  There is no customer
                </div>  
              )}
            </>
          )}
        </div>
        {!customersLoading && customers.length > CARDS_PER_PAGE && (
          <div className="flex justify-center mt-5">
            <Pagination
              count={pageCount}
              page={currentPage}
              onChange={(_event, value) => setCardPage(value)}
              shape="rounded"
              aria-label="Company cards pages"
              sx={{
                "& .MuiPaginationItem-root": { color: "#0f172a", fontWeight: "bold", minWidth: 32, height: 32 },
                "& .MuiPaginationItem-root.Mui-selected": { backgroundColor: "#1d4ed8", color: "#ffffff", border: "2px solid #0f172a" },
                "& .MuiPaginationItem-root.Mui-selected:hover": { backgroundColor: "#2563eb" },
                "& .MuiPaginationItem-root.Mui-selected.Mui-focusVisible": { backgroundColor: "#1d4ed8", color: "#ffffff" },
                "& .MuiPaginationItem-root.Mui-focusVisible": { outline: "2px solid #0f172a", outlineOffset: 2 },
              }}
            />
          </div>
        )}
      </div>
      <div id="companyTable" className="companyTable">
        <Collapsible 
          trigger={
            <Divider 
                sx={{fontSize:20, fontWeight:"bold", color:"white", "&::before, &::after": {borderColor: "gray", borderBottomWidth: 3,},}}>
                All Invoices ⤵
            </Divider>
          }>
          <TableInvoice 
            invoices={[...invoices].reverse()}
            getInvoices={getInvoices}
            customers={customers}
          />
        </Collapsible>
      </div>
    </div>
  );
};

export default HomePage;
