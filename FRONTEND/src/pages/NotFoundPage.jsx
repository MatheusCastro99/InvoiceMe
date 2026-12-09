import { Link } from "react-router-dom";
import { Button } from "@mui/material";

const primaryButton = "w-full bg-primary! hover:bg-primary-hover! text-white! normal-case! text-base! font-medium! py-2!";

/**
 * The page for an address the app has no route for. Open to a signed-out visitor too: "Go to home"
 * lands on the home page, or on the sign-in page when no one is signed in.
 */
const NotFoundPage = () => (
  <main className="mx-auto mt-8 w-full max-w-md rounded-lg border-t-4 border-t-primary bg-white p-8 shadow-md sm:mt-16">
    <h1 className="text-2xl font-semibold text-ink">Page not found</h1>
    <p className="mt-2 text-base text-muted">There's no page at this address. Check the link, or go to your home page.</p>
    <div className="mt-8">
      <Button variant="contained" disableElevation component={Link} to="/" className={primaryButton}>
        Go to home
      </Button>
    </div>
  </main>
);

export default NotFoundPage;
