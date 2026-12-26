# Admin application scope and acceptance
All pages authenticated; membership/MFA enforced by backend. No admin self-registration. Dashboard metrics from authoritative orders/payments (gross collected less successful refunds; separately report unpaid COD); filters and date range. Product CRUD/archive/publish, media gallery, category, variant, SKU/price/stock management; publish only valid product with active variant and approved imagery. Inventory list, low-stock threshold, adjustment with reason, audit trail. Order search/filter/details, confirmation/processing/shipping/delivery/cancellation with allowed transitions. Manual tracking courier/AWB/dispatch/ETA/status, customer-facing note. Payment attempt/COD/refund view and reconciliation exception queue. Customer details/order history access limited to operational need. Coupon management, moderation, public settings/shipping rules and basic reports. Return requests: approve/reject, receive/inspect, refund/exchange, prevent excess quantity. Loading/error/empty states, responsive keyboard-accessible tables, destructive confirmation and real server feedback. Acceptance: admin creates/publishes product visible to cust; receives order; updates tracking visible only to correct customer; stock adjustments auditable; unauthorized users blocked even via direct API.


## Day 3 implemented routes
| Route | Workflow |
|---|---|
| /admin | Live aggregated store metrics |
| /admin/categories | Create, edit, enable/disable and delete unused categories |
| /admin/products | Search/filter paginated products |
| /admin/products/new | Create draft |
| /admin/products/:id | Edit, publish/unpublish, archive/restore/delete empty product; variants, pricing, image metadata/upload/removal |
| /admin/inventory | Paginated stock, per-SKU threshold and audited delta adjustment, movement history |

Day 3 shows all-time totals (no date range/chart); paid and refunded amounts are separate, not profit. Order management, returns, payment flows and checkout remain later scope. For local verification, run `node tests/catalog_validation.mjs`, `python tests/auth.py` and `python tests/catalog.py` with Python Playwright and Chromium. Both Python tests intercept all Supabase requests. No live seeded data or accounts. See [Day 3 report](DAY_3_REPORT.md).

## Day 8 — Orders
The protected Orders navigation provides server-computed metrics, search/filter/sort/pagination, snapshot details, payment history, manual shipment tracking, and a versioned fulfillment audit. All actions use checked RPCs under existing MFA membership, never direct order/payment writes. Missing backend is an explicit unavailable state. Source is locally verified; canonical hosted migration deployed and verified, positive staff acceptance and production frontend remain pending. [Day 8 report](DAY_8_REPORT.md).
