import { money, tenderName } from "./checkout";
import type { BillRecord } from "@/types/smartclean";

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const zigzag = (flip: boolean) =>
  `<svg viewBox="0 0 280 8" preserveAspectRatio="none" style="display:block;width:100%;height:8px${flip ? ";transform:scaleY(-1)" : ""}"><polyline fill="none" stroke="#000" points="${Array.from({ length: 29 }, (_, i) => `${i * 10},${i % 2 ? 1 : 7}`).join(" ")}"/></svg>`;

const barcode = () => {
  let x = 0;
  const bars = [2, 1, 3, 1, 1, 2, 3, 2, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1].map((width) => {
    const bar = `<rect x="${x}" width="${width}" height="30"/>`;
    x += width + 2;
    return bar;
  });
  return `<svg viewBox="0 0 ${x} 30" preserveAspectRatio="none" style="display:block;width:180px;height:30px;margin:8px auto">${bars.join("")}</svg>`;
};

/** The receipt as a printable page, laid out like the on-screen table receipt (the web till prints the same way).
 * Every value is escaped: names are typed by people. */
export function receiptHtml(bill: BillRecord, copy: boolean): string {
  const doc = bill.document;
  const amount = (n: number) => money(n, doc.currency);
  const t = doc.totals;
  const head = [
    copy ? "COPY" : null,
    `${doc.kind === "tax_invoice" ? "Tax invoice" : "Receipt"} ${doc.number}`,
    doc.issuer.vatNumber ? `VAT number ${doc.issuer.vatNumber}` : null,
    doc.issuer.address,
    `${doc.tableName ?? ""} ${new Date(doc.paidAt).toLocaleString()}`,
  ]
    .filter((v): v is string => !!v)
    .map((v) => `<p style="text-align:center;margin:0">${escape(v)}</p>`)
    .join("");
  const lines = doc.lines
    .map(
      (l) =>
        `<div style="display:flex;justify-content:space-between;gap:12px;margin-top:4px"><span><b>${l.qty}&times;</b> ${escape(l.name)}</span><span style="white-space:nowrap">${escape(amount(l.lineTotalMinor))}</span></div>`,
    )
    .join("");
  const leader = (left: string, right: string) =>
    `<div style="display:flex;align-items:baseline;gap:6px"><span>${escape(left)}</span><i style="flex:1;border-bottom:1px dotted #000"></i><span>${escape(right)}</span></div>`;
  const totals = [
    leader("Subtotal", amount(t.subtotal)),
    t.discount ? leader("Discount", `-${amount(t.discount)}`) : "",
    t.service ? leader("Service", amount(t.service)) : "",
    leader("VAT", amount(t.vat)),
    t.tip ? leader("Tip", amount(t.tip)) : "",
    ...(doc.payments ?? []).map((p) => leader(tenderName(p.method), amount(p.amountMinor + p.tipMinor))),
  ].join("");
  const rule = `<hr style="border:0;border-top:2px dashed #000;margin:12px 0">`;
  return `<html><body style="font:14px/1.45 monospace;color:#000">${zigzag(false)}<h2 style="text-align:center;text-transform:uppercase;letter-spacing:.16em;margin:8px 0">${escape(doc.issuer.legalName ?? doc.issuer.siteName ?? "Receipt")}</h2>${head}${rule}<div style="display:flex;justify-content:space-between;text-transform:uppercase;letter-spacing:.14em;font-size:11px"><span>Qty &middot; Item</span><span>Amount</span></div>${lines}${rule}${totals}<div style="display:flex;justify-content:space-between;border-top:3px double #000;margin-top:8px;padding-top:8px;font-weight:bold;font-size:18px;text-transform:uppercase"><span>Total</span><span>${escape(amount(t.total))}</span></div>${rule}<p style="text-align:center;text-transform:uppercase;letter-spacing:.3em">Thank you</p>${barcode()}${zigzag(true)}</body></html>`;
}
