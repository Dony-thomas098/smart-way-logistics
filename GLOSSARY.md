# Domain Glossary — Smart Way Logistics

This glossary defines the core domain concepts, payment modes, and financial accounting terms for the Smart Way Logistics platform. All developers and AI agents must adhere to the vocabulary and definitions established here.

---

## Terms & Definitions

### Waybill
The primary shipment tracking document and consignment record in Smart Way Logistics. Each waybill is identified by an atomic sequential consignment number (e.g., `SWL501`). It records the consignor (sender), consignee (receiver), route (`from_location` to `to_location`), goods packages, base freight, handling charges, GST taxes, total amount (`grand_total`), payment mode, and lifecycle status (`booked` ➔ `loaded` ➔ `in_transit` ➔ `arrived` ➔ `out_for_delivery` ➔ `delivered` / `returned`).

---

### Topay (To-Pay)
A payment mode (`payment_mode: 'topay'`) where freight delivery charges are collected directly from the retail consignee (receiver) by the delivery driver upon destination delivery.
- **Ledger Invariant:** `topay` waybills **never** appear in corporate account company ledgers and **never** create a receivable from a company account.
- **Remittance:** Driver collections for `topay` shipments are remitted exclusively through the **Daily Collection Register** (`cash_collection` + `upi_collection`).

---

### Credit
A payment mode (`payment_mode: 'credit'`) used for corporate account companies (`billed_company_id`, `is_account: true`) with monthly billing agreements.
- **Ledger Invariant:** Freight is not collected per delivery. A **Debit** row is posted to the company's passbook ledger at `booking_date`. A **Credit** row is posted **only** when payment is actually received (`payment.status === 'paid'`) on its `paid_date`.
- **Due Date:** Calculated as the last day of the booking month + `CREDIT_GRACE_DAYS` (15 days).

---

### Paid
A payment mode (`payment_mode: 'paid'`) indicating freight charges were settled upfront at booking (e.g. walk-in consignor) or directly pre-settled.
- **Ledger Invariant:** Requires a `payment_method` (Cash, UPI, Cheque, Net Banking) and records `payment.paid_date` as the exact date money arrived.

---

### Daily Collection Register
The driver shift reconciliation log (`DailyCollection`) that balances operational inflows against shift expenses for a given route/trip.
- **Inflow:** $\text{total\_collection} = \text{cash\_collection} + \text{upi\_collection}$.
- **Expenses:** Fuel (cash), driver/helper wages, vehicle rent, advances, and other shift expenses.
- **Net Remittance Balance:** $\text{balance} = \text{total\_collection} - \text{total\_expense}$, representing the net cash fund remitted to the hub office.
- **Note:** Informational memo field `credit_collection` is excluded from all cash/balance remittance calculations.

---

### CREDIT_GRACE_DAYS
The standard grace period duration (default **15 days**) used in credit due-date and aging calculations.
- **Calculation Rule:** Rather than `booking_date + 15 days`, the due date for a credit waybill is calculated relative to the end of the booking month:
  $$\text{Due Date} = \text{Last Day of Booking Month} + \text{CREDIT\_GRACE\_DAYS (15)}$$
- Unsettled credit waybills past this due date are categorized in the **Overdue Credit** aging analysis (0–30 days, 31–60 days, 60+ days past due).
