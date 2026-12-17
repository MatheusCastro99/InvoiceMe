// Emerald band: the business's name in white on a full-width band
import { Page, Text, View } from "@react-pdf/renderer";
import { formatDateOfService } from "../../utils/date";
import { C, s } from "../pdfStyles";
import { businessAddress } from "../invoiceValues";
import { Contact, BillTo, Work, Closing, PageNumber } from "../parts";

const EmeraldBand = ({ invoice: i, business: b }) => {
  const address = b && businessAddress(b);
  const onBand = { fontSize: 10, color: C.white, lineHeight: 1.45 };
  return (
    <Page size="LETTER" style={[s.page, { paddingTop: 48, paddingHorizontal: 50, paddingBottom: 56 }]}>
      <View style={{ marginTop: -48, marginHorizontal: -50, paddingHorizontal: 50, paddingTop: 36, paddingBottom: 26, backgroundColor: C.primary, flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ flex: 1, paddingRight: 24 }}>
          {b ? <Text style={[s.name, { fontSize: 20, marginBottom: 5, color: C.white }]}>{b.businessName}</Text> : null}
          {address ? <Text style={onBand}>{address}</Text> : null}
          {b ? <Contact business={b} style={onBand} /> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 14, fontFamily: "Helvetica-Bold", color: C.white, marginTop: 5, marginBottom: 6 }}>Invoice #{i.invoiceNumber}</Text>
          <Text style={onBand}>{formatDateOfService(i.dateOfService)}</Text>
        </View>
      </View>
      <View style={{ marginTop: 24, marginBottom: 24 }}><BillTo invoice={i} /></View>
      <Work invoice={i} />
      <Closing invoice={i} business={b} />
      <PageNumber invoice={i} style={{ right: 50 }} />
    </Page>
  );
};

export default EmeraldBand;
