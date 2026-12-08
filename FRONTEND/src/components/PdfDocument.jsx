import { Page, Text, View, Document, Image, Line, Svg } from '@react-pdf/renderer';
import {pageBox, headerBox, jobInfoBox, priceInfoBox, companyInfoBox, footerBox} from "../pdfStyle";
import Logo from "../assets/InvoiceMeLogo.PNG"
import { formatPhoneNumber } from "../utils/phone";
import { formatDateOfService } from "../utils/date";
import { formatCents } from "../utils/money";
import { PAYMENT_METHODS } from "../utils/business";

// The header's business lines, each left out when it has nothing to show: the address from the
// street, city and "state ZIP" that are filled in, and the phone and email as the contact
const businessLines = (business) => {
  const address = [
    business.streetAddress,
    business.cityAddress,
    [business.stateAddress, business.zipAddress].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
  const contact = [formatPhoneNumber(business.phoneNumber), business.email].filter(Boolean).join(" | ");
  return { address, contact };
};

const MyDocument = (info) => {
    const customerInfo = info.customerInfo;
    const {companyName} = info;
    const {companyEmail} = info;
    const {phoneNumber} = info;
    const {streetAddress} = info;
    const {cityAddress} = info;
    const {stateAddress} = info;
    const {zipAddress} = info;
    const {subtotalCents} = info;
    const {taxRate} = info;
    const {taxCents} = info;
    const {jobDescription} = info;
    const {finalPriceCents} = info;
    const {dateOfService} = info;
    const {invoiceNumber} = info;
    const handlaTableData = info.handleTableData;
    // The user's business profile, or null: with none, the business block and the payment lines are left out
    const business = info.business || null;
    const { address, contact } = business ? businessLines(business) : {};
    const paymentMethods = business ? PAYMENT_METHODS.filter((method) => business.paymentMethods?.includes(method)) : [];

    return (
            <Document title={`#${invoiceNumber} / ${customerInfo?.companyName||companyName}`}>
                <Page size="a4" style={pageBox.page}>
            <View style={headerBox.header}>
                <Image style={headerBox.logo} src= {Logo}/>
                {business && (
                    <View style={headerBox.titleAddressBox}>
                        <Text>{business.businessName}</Text>
                        {address !== "" && <Text style={headerBox.addressNumber}>{address}</Text>}
                        {contact !== "" && <Text style={headerBox.addressNumber}>{contact}</Text>}
                    </View>
                )}
                <View style={headerBox.dateInvoiceBox}>
                    <Text style={headerBox.dateInvoice}>{formatDateOfService(dateOfService)}</Text>
                    <Text style={headerBox.dateInvoice}>Invoice #{invoiceNumber}</Text>
                </View>
            </View>

            <Svg height="5">
                <Line 
                    x1="50"
                    y1="0"
                    x2="550"
                    y2="0"
                    strokeWidth={3}
                    stroke= "gray"/>
            </Svg>
            
            <View style={companyInfoBox.info}>
                <View style={companyInfoBox.textBox}>
                    <Text style={companyInfoBox.title}>Customer Info:</Text>
                    <Text style={companyInfoBox.text}>Name: {customerInfo?.companyName||companyName}</Text>
                    <View>
                        <Text style={companyInfoBox.text}>Address: {customerInfo?.streetAddress||streetAddress}</Text>
                        <Text style={companyInfoBox.spacingCityState}>{customerInfo?.cityAddress||cityAddress}</Text>
                        <Text style={companyInfoBox.spacingCityState}>{customerInfo?.stateAddress||stateAddress} - {customerInfo?.zipAddress||zipAddress}</Text>
                    </View>
                    <Text style={companyInfoBox.text}>Phone: {formatPhoneNumber(customerInfo?.phoneNumber||phoneNumber)}</Text>
                    <Text style={companyInfoBox.text}>Email: {customerInfo?.companyEmail||companyEmail}</Text>
                </View>
            </View>

            <View style={jobInfoBox.jobInfoFields}>
                <Text style={jobInfoBox.title}>Job Breakdown:</Text>
                <View>
                    {typeof jobDescription === "string" && jobDescription.trim() !== "" && (
                        <Text style={jobInfoBox.jobDescription}>{jobDescription}</Text>
                    )}
                    {handlaTableData}
                </View>
            </View>
            <View style={priceInfoBox.fields}>
                <Text style={priceInfoBox.title}>Price:</Text>
                <View>
                    <Text style={priceInfoBox.text}>Subtotal: {formatCents(subtotalCents)}</Text>
                    <Text style={priceInfoBox.text}>Tax Rate ({taxRate}%): {formatCents(taxCents)}</Text>
                    <Text style={priceInfoBox.text}>Total: {formatCents(finalPriceCents)}</Text>
                </View>
            </View>
            <View>
                {paymentMethods.length > 0 && (
                    <>
                        <Text style={footerBox.sentence}>Payment Methods Accepted:</Text>
                        <Text style={footerBox.kenTech}>{paymentMethods.join(", ")}</Text>
                    </>
                )}
                <Text style={footerBox.sentence}>THANK YOU FOR YOUR BUSINESS!</Text>
            </View>
        </Page>
        
    </Document>
    )
};

export default MyDocument

/* */