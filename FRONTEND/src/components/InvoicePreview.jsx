import { useEffect, useState } from "react";
import { pdf } from "@react-pdf/renderer";
import InvoiceDocument from "../pdf/InvoiceDocument";
import { FadeIn, FailedState } from "./ListState";

// A skeleton of one page, in `line`, that keeps the shape of the PDF: a heading, the customer, rows and the totals
const PreviewSkeleton = () => (
  <div role="status" className="h-220 w-full p-6 sm:p-8">
    <span className="sr-only">Loading the invoice preview</span>
    <div aria-hidden="true" className="mx-auto flex h-full max-w-xl flex-col gap-6 rounded border border-line p-8 motion-safe:animate-pulse">
      <div className="flex justify-between">
        <div className="space-y-2">
          <div className="h-5 w-48 rounded bg-line" />
          <div className="h-3 w-36 rounded bg-line" />
        </div>
        <div className="h-4 w-20 rounded bg-line" />
      </div>
      <div className="h-1 rounded bg-line" />
      <div className="space-y-2">
        <div className="h-3 w-14 rounded bg-line" />
        <div className="h-3 w-40 rounded bg-line" />
        <div className="h-3 w-32 rounded bg-line" />
      </div>
      <div className="space-y-4">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex gap-6">
            <div className="h-3 flex-1 rounded bg-line" />
            <div className="h-3 w-16 rounded bg-line" />
          </div>
        ))}
      </div>
      <div className="ml-auto mt-4 w-40 space-y-2">
        <div className="h-3 rounded bg-line" />
        <div className="h-3 rounded bg-line" />
        <div className="h-5 rounded bg-line" />
      </div>
    </div>
  </div>
);

/**
 * The PDF as the browser shows it, in an iframe of its own. The document is made once for an `invoice` and
 * `business` (the ones `InvoiceDocument` takes), so a parent that renders again, such as the preview page
 * after a save, doesn't make the PDF again. It is made with `pdf()`, as a download is, and not with the
 * library's `usePDF`, which makes its PDF again whenever any other one is made, a download included. While
 * it is made there is a skeleton, and a PDF that can't be made shows the failed state: "Try again" is the
 * caller's, which mounts this afresh.
 */
const InvoicePreview = ({ invoice, business, number, onRetry }) => {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    let objectUrl = null;

    const makePdf = async () => {
      try {
        const blob = await pdf(<InvoiceDocument invoice={invoice} business={business} />).toBlob();
        if (!current) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch (error) {
        if (!current) return;
        console.error(error);
        setFailed(true);
      }
    };
    makePdf();

    return () => {
      current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [invoice, business]);

  if (failed) {
    return (
      <FailedState title="The preview didn't load" onRetry={onRetry}>
        The PDF couldn't be made from this invoice. Try again, or edit the invoice.
      </FailedState>
    );
  }

  if (!url) return <PreviewSkeleton />;

  return (
    <FadeIn>
      <iframe src={`${url}#toolbar=1`} title={`Preview of invoice #${number}`} className="block h-220 w-full border-0" />
    </FadeIn>
  );
};

export default InvoicePreview;
