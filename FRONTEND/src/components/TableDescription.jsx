import { useState } from "react";
import { Button, TextField } from "@mui/material";
import { parseDollarsToCents, parseQuantity, lineTotalCents, formatCents } from "../utils/money";

const emptyRow = (id) => ({
    id,
    description: "",
    quantity: "",
    price: "",
});

// A row with nothing typed in it is skipped, not flagged
const isBlank = (row) => row.description.trim() === "" && row.quantity.trim() === "" && row.price.trim() === "";

// What one row holds once parsed with the server's rules (ADR-003); a field that fails is null.
// The row total is for display only: the server computes the stored one (ADR-004).
const parseRow = (row) => {
    const description = row.description.trim() === "" ? null : row.description.trim();
    const quantity = parseQuantity(row.quantity);
    const unitPriceCents = parseDollarsToCents(row.price);
    const total = quantity !== null && unitPriceCents !== null ? lineTotalCents(quantity, unitPriceCents) : null;
    return { description, quantity, unitPriceCents, lineTotalCents: total };
};

// The valid rows as line items, and whether every row that is not blank is valid
const summarize = (rows) => {
    const lineItems = [];
    let valid = true;
    rows.forEach((row) => {
        if (isBlank(row)) return;
        const parsed = parseRow(row);
        if (parsed.description === null || parsed.lineTotalCents === null) {
            valid = false;
            return;
        }
        lineItems.push(parsed);
    });
    return { lineItems, valid };
};

const TableDescription = (props) => {
    // Rows carried back from the PDF page seed the table; otherwise start with one empty row so it is usable immediately.
    const initialRows = props.initialRows?.length ? props.initialRows.map((row, index) => ({ ...row, id: index + 1 })) : null;
    const [rows, setRows] = useState(() => initialRows ?? [emptyRow(1)]);
    const [rowNum, setRowNum] = useState(() => (initialRows ? initialRows.length : 1) + 1);
    const dataCallBack = props.dataCallBack;

    // Tells the page the valid lines and whether every filled row is valid; the page holds the total while one is not
    const report = (updatedRows) => dataCallBack(summarize(updatedRows));

    const addItemRow = () => {
        setRows(prevRows => [...prevRows, emptyRow(rowNum)]);
        setRowNum(rowNum + 1);
    };

    const subItemRow = () => {
        if (rows.length === 1) return;

        const updatedRows = rows.slice(0, -1);
        setRows(updatedRows);
        setRowNum(rowNum > 1 ? rowNum-1 : 1);

        report(updatedRows);
    }

    const handleChange = (rowIndex, field, value) => {
        const updatedRows = rows.map((row, i) => (i === rowIndex ? { ...row, [field]: value } : row));
        setRows(updatedRows);
        report(updatedRows);
    }

    // A money or quantity cell is right-aligned in tabular figures
    const cell = (row, rowIndex, field, label, invalid, message, numeric) => (
        <TextField
            size="small"
            fullWidth
            value={row[field]}
            onChange={(e) => handleChange(rowIndex, field, e.target.value)}
            error={invalid}
            helperText={invalid ? message : undefined}
            slotProps={{ htmlInput: { "aria-label": `${label}, row ${rowIndex + 1}`, className: numeric ? "text-right tabular-nums" : undefined } }}
        />
    );

    return (
        <div>
            <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[34rem] table-fixed border-collapse">
                    <thead>
                        <tr className="bg-canvas text-sm font-medium text-muted">
                            <th scope="col" className="px-2 py-2 text-left">Item</th>
                            <th scope="col" className="w-28 px-2 py-2 text-right">Qty / hrs</th>
                            <th scope="col" className="w-32 px-2 py-2 text-right">Each</th>
                            <th scope="col" className="w-32 px-2 py-2 text-right">Line total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, rowIndex) => {
                            const filled = !isBlank(row);
                            const parsed = parseRow(row);
                            return (
                                <tr key={row.id} className="border-t border-line">
                                    <td className="px-2 py-2 align-top">
                                        {cell(row, rowIndex, "description", "Item", filled && parsed.description === null, "Enter a description")}
                                    </td>
                                    <td className="px-2 py-2 align-top">
                                        {cell(row, rowIndex, "quantity", "Quantity", filled && parsed.quantity === null, "More than 0, up to 2 decimals", true)}
                                    </td>
                                    <td className="px-2 py-2 align-top">
                                        {cell(row, rowIndex, "price", "Each price", filled && parsed.unitPriceCents === null, "An amount like 19.99", true)}
                                    </td>
                                    <td className="px-2 pb-2 pt-4 text-right align-top text-base tabular-nums text-ink" aria-live="polite">
                                        {filled ? formatCents(parsed.lineTotalCents ?? undefined) : ""}
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outlined" onClick={addItemRow}>Add a line</Button>
                <Button variant="text" onClick={subItemRow} disabled={rows.length === 1}>Remove last line</Button>
            </div>
        </div> )
}

export default TableDescription
