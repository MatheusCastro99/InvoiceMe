import { Routes, Route, Link, NavLink } from "react-router-dom";
import HomePage from "./pages/HomePage";
import CreatePage from "./pages/CreatePage";
import EditPage from "./pages/EditPage";
import InvoicePage from "./pages/InvoicePage";
import PdfPage from "./pages/PdfPage";
import ProfilePage from "./pages/ProfilePage";
import SignInPage from "./pages/SignInPage";
import NotFoundPage from "./pages/NotFoundPage";
import BusinessPage from "./pages/BusinessPage";
import BusinessProvider from "./context/BusinessProvider";
import PageBackdrop from "./components/PageBackdrop";
import { useBusiness } from "./context/useBusiness";
import RequireAuth from "./components/RequireAuth";
import { useAuth } from "./utils/useAuth";
import { Button } from "@mui/material";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import companyLogo from "./assets/InvoiceMeIcon.ico";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome"
import { faBuilding } from "@fortawesome/free-solid-svg-icons"

// A navigation item on dark glass: white text, a white focus ring, and an underline on the current page
const navItemClass = ({ isActive }) =>
  `inline-flex items-center gap-2 whitespace-nowrap rounded px-2 py-1.5 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${isActive ? "underline underline-offset-4" : ""}`;

// The link to the business screen: the saved business name, cut at about 12rem (the full name is its
// tooltip and accessible name), or "Add your business" with none. Below the sm width only the icon shows.
const BusinessNavLink = () => {
  const { profile } = useBusiness();
  const label = profile?.businessName || "Add your business";

  return (
    <NavLink
      to="/business"
      title={label}
      aria-label={label}
      className={navItemClass}
    >
      <FontAwesomeIcon icon={faBuilding} />
      <span className="hidden max-w-48 truncate sm:inline">{label}</span>
    </NavLink>
  );
};

const App = () => {
  const { status, name, signOut } = useAuth();

  return (
    <BusinessProvider>
      <div className="main relative isolate min-h-screen">
        <PageBackdrop />
        <nav className="glass-nav sticky top-0 z-40">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                to="/"
                aria-label="InvoiceMe, home"
                className="inline-flex shrink-0 items-center gap-3 whitespace-nowrap rounded text-xl font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <img src={companyLogo} alt="" className="h-10 w-10 rounded-full" />
                <span>InvoiceMe</span>
              </Link>
              {status === "signedIn" && (
                <>
                  <NavLink to="/" end className={navItemClass}>Customers</NavLink>
                  <NavLink to="/invoice" className={navItemClass}>New invoice</NavLink>
                </>
              )}
            </div>
            {status === "signedIn" && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <BusinessNavLink />
                <span className="hidden max-w-40 truncate text-sm font-medium text-white sm:inline" title={name}>{name}</span>
                <Button variant="outlined" size="small" className="border-white! bg-transparent! text-white! hover:bg-white/10! whitespace-nowrap" onClick={signOut}>Sign out</Button>
              </div>
            )}
          </div>
        </nav>
        <div className="mx-auto max-w-7xl px-6 py-6">
        <Routes>
          <Route path="signin" element={<SignInPage/>} />
          <Route path="*" element={<NotFoundPage/>} />
          <Route element={<RequireAuth/>}>
            <Route index element={<HomePage />} />
            <Route path="create" element={<CreatePage/>} />
            <Route path="edit/:id" element={<EditPage/>} />
            <Route path="invoice" element={<InvoicePage/>} />
            <Route path="pdfPage" element={<PdfPage/>} />
            <Route path="profilePage/:id" element={<ProfilePage/>} />
            <Route path="business" element={<BusinessPage/>} />
          </Route>
        </Routes>
        </div>
        <ToastContainer />
      </div>
    </BusinessProvider>
  );
}

export default App;
