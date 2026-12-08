/**
 * useBusiness
 * The signed-in user's business profile, loaded once by BusinessProvider (#185). Returns:
 *   status:      "idle" (signed out), "loading", "ready" or "error" (the profile could not be read)
 *   profile:     the saved profile, or null when there is none
 *   showWelcome: true until the user saves a profile or skips the first-sign-in prompt
 *   save(values): saves the profile; resolves to { message, profile }, rejects with the request's error
 *   skip():      records the skip; rejects with the request's error
 * A save or a skip replaces the state from the API's answer, so every screen that reads it updates.
 */

import { createContext, useContext } from "react";

export const BusinessContext = createContext(null);

export const useBusiness = () => {
  const value = useContext(BusinessContext);
  if (!value) {
    throw new Error("useBusiness must be used inside BusinessProvider");
  }
  return value;
};
