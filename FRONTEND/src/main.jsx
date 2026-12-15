import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { BrowserRouter } from "react-router-dom";
import { StyledEngineProvider, ThemeProvider } from "@mui/material/styles";
import GlobalStyles from "@mui/material/GlobalStyles";
import theme from "./theme";
import { MsalProvider } from "@azure/msal-react";
import { msalInstance } from "./config/authConfig";
import { installAuthInterceptors } from "./utils/authInterceptors";
import { markSignInFailed } from "./utils/authSession";

installAuthInterceptors();

const root = ReactDOM.createRoot(document.getElementById('root'));

const render = () => {
  const app = msalInstance ? (
    <MsalProvider instance={msalInstance}>
      <App/>
    </MsalProvider>
  ) : (
    <App/>
  );

  root.render(
    <React.StrictMode>
      <BrowserRouter>
        <StyledEngineProvider enableCssLayer>
          {/* MUI inserts its styles at the top of <head>, ahead of index.css, so the layer order is declared here too */}
          <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
          <ThemeProvider theme={theme}>
            {app}
          </ThemeProvider>
        </StyledEngineProvider>
      </BrowserRouter>
    </React.StrictMode>,
  );
};

if (msalInstance) {
  // Finish a sign-in that just came back from Microsoft before the first render, so the pages
  // never flash a signed-out state. A failed return is remembered for the sign-in page.
  // navigateToLoginRequestUrl is off so the sign-in finishes at "/" and RequireAuth opens the remembered
  // path; MSAL's own return would go back to /signin, which sends a signed-in user to "/" and loses it.
  // msal-react's own handleRedirectPromise call reuses this call's result, so nothing is processed twice.
  msalInstance
    .initialize()
    .then(() => msalInstance.handleRedirectPromise({ navigateToLoginRequestUrl: false }))
    .then((result) => {
      if (result?.account) {
        msalInstance.setActiveAccount(result.account);
      }
    })
    .catch(() => markSignInFailed())
    .finally(render);
} else {
  render();
}
