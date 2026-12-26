# Ten-day development plan (proposed)
| Day | Scope | Gate |
|---|---|---|
| 1 | Scaffold both apps, baseline migration, RLS and documentation | Review local tests and identify hosted project |
| 2 | Validate hosted schema, Auth, storage, CI and generated types | Fresh migrations, role isolation, generated types |
| 3 | Admin categories/products/variants/images/inventory | Publish-to-catalog round trip; stock audit |
| 4 | Customer homepage/catalog/details/search and filters | Responsive genuine data, no draft exposure |
| 5 | Accounts/guest sessions, addresses, cart/wishlist | Cross-user isolation, session and merge tests |
| 6 | Checkout quote/COD/orders/reservations | Server prices, concurrency and idempotency tests |
| 7 | Online test payment/webhooks/reconciliation | Signature, retry, capture and timeout scenarios |
| 8 | Admin order/delivery/refund/return workflows and customer tracking | End-to-end transitions and stock/refund checks |
| 9 | Coupons, reviews, analytics, policy pages, UX/performance | Core business acceptance; accessibility and security checks |
| 10 | Full E2E, restore/monitoring, deploy verification, owner handoff | Production release only after real approval; unresolved blockers documented |
Ten days is ambitious. Security and transactional correctness take priority; defer optional reviews/advanced analytics if necessary. Launch is gated by operational/payment policies, approved brand assets and tests, not calendar alone.
