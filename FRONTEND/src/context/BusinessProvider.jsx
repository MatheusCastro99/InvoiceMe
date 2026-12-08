import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import API_ENDPOINTS from "../config/apiConfig";
import { useAuth } from "../utils/useAuth";
import { BusinessContext } from "./useBusiness";

const IDLE = { status: "idle", profile: null, showWelcome: false };

/**
 * Holds the signed-in user's business profile for the whole app (see useBusiness). It reads the profile
 * once when the user is signed in, and forgets it when they sign out.
 */
const BusinessProvider = ({ children }) => {
  const { status: authStatus } = useAuth();
  const signedIn = authStatus === "signedIn";
  const [state, setState] = useState(IDLE);

  useEffect(() => {
    if (!signedIn) {
      setState(IDLE);
      return undefined;
    }
    let cancelled = false;
    setState({ ...IDLE, status: "loading" });
    axios
      .get(API_ENDPOINTS.BUSINESS)
      .then((res) => {
        if (!cancelled) {
          setState({ status: "ready", profile: res.data.data.profile, showWelcome: res.data.data.showWelcome });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ ...IDLE, status: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const apply = useCallback(({ profile, showWelcome }) => {
    setState({ status: "ready", profile, showWelcome });
  }, []);

  const save = useCallback(
    async (values) => {
      const res = await axios.put(API_ENDPOINTS.BUSINESS, values);
      apply(res.data.data);
      return { message: res.data.message, profile: res.data.data.profile };
    },
    [apply]
  );

  const skip = useCallback(async () => {
    const res = await axios.post(API_ENDPOINTS.BUSINESS_SKIP);
    apply(res.data.data);
  }, [apply]);

  const value = useMemo(() => ({ ...state, save, skip }), [state, save, skip]);

  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
};

export default BusinessProvider;
