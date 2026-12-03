# Team Meeting Log
## Campus Canteen Pre-Order Management System

---

### Meeting 1: Architecture & Scope Alignment

- **Date:** September 02, 2026
- **Duration:** 45 minutes
- **Attendees:** Members 1, 2, and 3
- **Agenda:** Finalize the technology stack and project scope. The team agreed not to implement a real payment gateway and to use Cash on Pickup.
- **Decisions / Outcomes:** Selected React + Vite for the client application, Node.js + Express for the backend API, and MongoDB for persistence. Confirmed Cash on Pickup as the payment workflow.

### Meeting 2: API Contract & Database Freezing

- **Date:** September 09, 2026
- **Duration:** 60 minutes
- **Attendees:** Member 1 (Frontend), Member 2 (Backend), Member 3 (Database)
- **Agenda:** Define REST API route names, request/response payloads, database entities, and module responsibilities.
- **Decisions / Outcomes:** Finalized the `/api/auth`, `/api/food`, `/api/orders`, and `/api/admin` contracts. Confirmed the User, FoodItem, and Order Mongoose schemas and the embedded OrderItem price-snapshot structure.

### Meeting 3: End-to-End Workflow Verification

- **Date:** September 22, 2026
- **Duration:** 50 minutes
- **Attendees:** Members 1, 2, and 3
- **Agenda:** Verify student ordering and the admin kitchen-status workflow end to end.
- **Decisions / Outcomes:** Verified the order lifecycle from `Placed` through `Completed`, confirmed live status tracking, and restricted student cancellation to orders with `Placed` status only.

---

### Meeting Summary

| Meeting | Key Deliverable | Status |
|---|---|---|
| Meeting 1 | Architecture and project scope confirmed | Completed |
| Meeting 2 | API contracts and database structure finalized | Completed |
| Meeting 3 | Student-to-kitchen workflow verified | Completed |
