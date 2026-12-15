import { Link } from "react-router-dom";
import { Button } from "@mui/material";

const buttonSize = "w-full py-2 text-base";

/**
 * The page for an address the app has no route for. Open to a signed-out visitor too: "Go to home"
 * lands on the home page, or on the sign-in page when no one is signed in.
 */
const NotFoundPage = () => (
  <main className="paper mx-auto mt-8 w-full max-w-md p-8 sm:mt-16">
    <h1 className="text-2xl font-semibold text-ink">Page not found</h1>
    <p className="mt-2 text-base text-muted">There's no page at this address. Check the link, or go to your home page.</p>
    <div className="mt-8">
      <Button variant="contained" component={Link} to="/" className={buttonSize}>
        Go to home
      </Button>
    </div>
  </main>
);

export default NotFoundPage;
