// Side column: who, when and how to pay stay in a tinted column; the work and the money get the rest
import { Page, Text, View } from "@react-pdf/renderer";
import { formatDateOfService } from "../../utils/date";
import { C, s } from "../pdfStyles";
import { businessAddress, cutLines } from "../invoiceValues";
import { Contact, BillTo, Work, Totals, Payment, PageNumber } from "../parts";

const COLUMN = 180;
const heading = { fontSize: 14, fontFamily: "Helvetica-Bold", color: C.primary, lineHeight: 1.2 };
// 17 characters of the heading fit the column's width
const InvoiceHeading = ({ invoice: i }) => (
  <View>
    {(`Invoice #${i.invoiceNumber}`.length <= 17 ? [`Invoice #${i.invoiceNumber}`] : ["Invoice", ...cutLines(`#${i.invoiceNumber}`, 15)])
      .map((line, n) => <Text key={n} style={heading}>{line}</Text>)}
    <Text style={[s.quiet, { marginTop: 4 }]}>{formatDateOfService(i.dateOfService)}</Text>
  </View>
);

const SideColumn = ({ invoice: i, business: b }) => {
  const address = b && businessAddress(b);
  return (
    <Page size="LETTER" style={[s.page, { paddingTop: 48, paddingLeft: COLUMN + 22, paddingRight: 36, paddingBottom: 56 }]}>
      <View fixed style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: COLUMN, backgroundColor: C.canvas }} />
      <View style={{ position: "absolute", top: 48, left: 26, width: COLUMN - 36 }}>
        <InvoiceHeading invoice={i} />
        <View style={{ height: 26 }} />
        <BillTo invoice={i} emailMax={24} />
        <View style={{ height: 24 }} />
        <Payment business={b} />
      </View>
      {/* From page 2 on, the column repeats whose invoice this is */}
      <View fixed style={{ position: "absolute", top: 48, left: 26, width: COLUMN - 36 }}
        render={({ pageNumber }) => (pageNumber > 1 ? (
          <View>
            <InvoiceHeading invoice={i} />
            <Text style={[s.body, { marginTop: 12 }]}>{i.companyName}</Text>
          </View>
        ) : null)} />
      {b ? (
        <View style={{ marginBottom: 28 }}>
          <Text style={[s.name, { fontSize: 18, marginBottom: 5 }]}>{b.businessName}</Text>
          {address ? <Text style={s.quiet}>{address}</Text> : null}
          <Contact business={b} stacked />
        </View>
      ) : null}
      <Work invoice={i} widths={[46, 74, 82]} />
      <View wrap={false} style={{ alignItems: "flex-end", marginTop: 18 }}>
        <Totals invoice={i} width={212} />
        <Text style={[s.body, { marginTop: 22 }]}>Thank you for your business.</Text>
      </View>
      <PageNumber invoice={i} style={{ right: 36 }} />
    </Page>
  );
};

export default SideColumn;
