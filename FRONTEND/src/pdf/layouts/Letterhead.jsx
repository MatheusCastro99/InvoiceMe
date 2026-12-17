// Letterhead: the business's name leads, with one emerald rule under it
import { Page, Text, View } from "@react-pdf/renderer";
import { formatDateOfService } from "../../utils/date";
import { C, s } from "../pdfStyles";
import { businessAddress } from "../invoiceValues";
import { Contact, BillTo, Work, Closing, PageNumber } from "../parts";

const Letterhead = ({ invoice: i, business: b }) => {
  const address = b && businessAddress(b);
  return (
    <Page size="LETTER" style={[s.page, { paddingTop: 48, paddingHorizontal: 50, paddingBottom: 56 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingBottom: 14, borderBottomWidth: 2, borderBottomColor: C.primary }}>
        <View style={{ flex: 1, paddingRight: 24 }}>
          {b ? <Text style={[s.name, { fontSize: 20, marginBottom: 5 }]}>{b.businessName}</Text> : null}
          {address ? <Text style={s.quiet}>{address}</Text> : null}
          {b ? <Contact business={b} style={s.quiet} /> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 14, fontFamily: "Helvetica-Bold", color: C.primary, marginTop: 5, marginBottom: 6 }}>Invoice #{i.invoiceNumber}</Text>
          <Text style={s.quiet}>{formatDateOfService(i.dateOfService)}</Text>
        </View>
      </View>
      <View style={{ marginTop: 20, marginBottom: 24 }}><BillTo invoice={i} /></View>
      <Work invoice={i} />
      <Closing invoice={i} business={b} />
      <PageNumber invoice={i} style={{ right: 50 }} />
    </Page>
  );
};

export default Letterhead;
