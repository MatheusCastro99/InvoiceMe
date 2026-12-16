import { formatPhoneNumber } from "../utils/phone";

/**
 * The invoice form's bill-to summary: the picked customer's company, contact, phone, email and full address,
 * as a definition list. It shows nothing until a customer is picked, and reads only the fields it is given.
 */
const Row = ({ label, children }) => (
  <div className="grid gap-x-4 sm:grid-cols-[7rem_1fr]">
    <dt className="text-sm font-medium text-muted">{label}</dt>
    <dd className="break-words text-base text-ink">{children}</dd>
  </div>
);

const CustomerInfo = ({ customer }) => {
  if (!customer?._id) return null;

  const cityLine = [customer.cityAddress, [customer.stateAddress, customer.zipAddress].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

  return (
    <dl aria-label="Bill to" className="mt-4 flex flex-col gap-2 rounded-lg border border-line bg-canvas p-4">
      <Row label="Company">
        <span className="font-semibold">{customer.companyName}</span>
      </Row>
      {customer.contactName && <Row label="Contact">{customer.contactName}</Row>}
      {customer.phoneNumber && <Row label="Phone">{formatPhoneNumber(customer.phoneNumber)}</Row>}
      {customer.companyEmail && <Row label="Email">{customer.companyEmail}</Row>}
      {(customer.streetAddress || cityLine) && (
        <Row label="Address">
          {customer.streetAddress && <span className="block">{customer.streetAddress}</span>}
          {cityLine && <span className="block">{cityLine}</span>}
        </Row>
      )}
    </dl>
  );
};

export default CustomerInfo;
