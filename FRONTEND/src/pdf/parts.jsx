// What every layout shares: the contact lines, the customer block, the line-item table, the totals and the footer
import { Text, View } from "@react-pdf/renderer";
import { formatPhoneNumber } from "../utils/phone";
import { formatCents } from "../utils/money";
import { C, s } from "./pdfStyles";
import { addressLines, cutLines, methods, taxLabel } from "./invoiceValues";

// The business's phone and email: on one line, or one under the other when asked or when the email is long
export const Contact = ({ business: b, style = s.quiet, stacked = false }) => {
  const phone = formatPhoneNumber(b.phoneNumber);
  const email = b.email ? cutLines(b.email, 42) : [];
  const lines = stacked || email.join("").length > 40 ? [phone, ...email] : [[phone, ...email].filter(Boolean).join("  |  ")];
  return <View>{lines.filter(Boolean).map((line, n) => <Text key={n} style={style}>{line}</Text>)}</View>;
};

// The customer's lines; a line whose field is empty is left out, and a customer with none leaves the block out
export const BillTo = ({ invoice: i, emailMax = 90 }) => {
  const address = addressLines(i.streetAddress, i.cityAddress, i.stateAddress, i.zipAddress);
  if (!i.companyName && !address.length && !i.phoneNumber && !i.companyEmail) return null;
  return (
    <View>
      <Text style={s.label}>Bill to</Text>
      {i.companyName ? <Text style={s.body}>{i.companyName}</Text> : null}
      {address.map((line) => <Text key={line} style={s.quiet}>{line}</Text>)}
      {i.phoneNumber ? <Text style={s.quiet}>{formatPhoneNumber(i.phoneNumber)}</Text> : null}
      {i.companyEmail ? cutLines(i.companyEmail, emailMax).map((line, n) => <Text key={n} style={s.quiet}>{line}</Text>) : null}
    </View>
  );
};

// A row stays whole on one page, unless its description is so long that it could outgrow a page and be cut off
const LONG_ROW = 800;

export const Work = ({ invoice: i, widths = [58, 82, 92] }) => (
  <View>
    {i.jobDescription.trim() ? (
      <View style={{ marginBottom: i.lineItems.length ? 14 : 0 }}>
        <Text style={s.label}>Job description</Text>
        <Text style={[s.body, { maxWidth: 420 }]}>{i.jobDescription}</Text>
      </View>
    ) : null}
    {i.lineItems.length > 0 ? (
      <View>
        <View style={s.head} fixed>
          <Text style={[s.headText, s.item]}>Description</Text>
          {["Quantity", "Price", "Item total"].map((t, n) => <Text key={t} style={[s.headText, s.num, { width: widths[n] }]}>{t}</Text>)}
        </View>
        {i.lineItems.map((r, n) => (
          <View key={n} style={s.row} wrap={r.description.length > LONG_ROW}>
            <Text style={[s.cell, s.item]}>{r.description}</Text>
            <Text style={[s.cell, s.num, { width: widths[0] }]}>{r.quantity}</Text>
            <Text style={[s.cell, s.num, { width: widths[1] }]}>{formatCents(r.unitPriceCents)}</Text>
            <Text style={[s.cell, s.num, { width: widths[2] }]}>{formatCents(r.lineTotalCents)}</Text>
          </View>
        ))}
      </View>
    ) : null}
  </View>
);

const TotalRow = ({ label, value }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
    <Text style={s.quiet}>{label}</Text><Text style={s.body}>{value}</Text>
  </View>
);

export const Totals = ({ invoice: i, width = 232 }) => (
  <View style={{ width }}>
    <TotalRow label="Subtotal" value={formatCents(i.subtotalCents)} />
    <TotalRow label={taxLabel(i.taxRate)} value={formatCents(i.taxCents)} />
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 2, borderTopColor: C.primary, marginTop: 4, paddingTop: 8 }}>
      <Text style={{ fontSize: 12, fontFamily: "Helvetica-Bold", color: C.ink }}>Total</Text>
      <Text style={{ fontSize: 16, fontFamily: "Helvetica-Bold", color: C.primary }}>{formatCents(i.finalPriceCents)}</Text>
    </View>
  </View>
);

export const Payment = ({ business }) => methods(business).length ? (
  <View>
    <Text style={s.label}>Payment methods accepted</Text>
    <Text style={s.quiet}>{methods(business).join(", ")}</Text>
  </View>
) : null;

// Payment methods and thanks on the left, the totals on the right; never split across pages
export const Closing = ({ invoice, business }) => (
  <View wrap={false} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 18 }}>
    <View style={{ flex: 1, paddingRight: 24, paddingTop: 3 }}>
      <Payment business={business} />
      <Text style={[s.body, { marginTop: methods(business).length ? 10 : 0 }]}>Thank you for your business.</Text>
    </View>
    <Totals invoice={invoice} />
  </View>
);

// Only on an invoice of two pages or more: which page this is
export const PageNumber = ({ invoice: i, style }) => (
  <Text fixed style={[{ position: "absolute", bottom: 26, fontSize: 9, color: C.muted }, style]}
    render={({ pageNumber, totalPages }) => (totalPages > 1 ? `Invoice #${i.invoiceNumber}, page ${pageNumber} of ${totalPages}` : "")} />
);
