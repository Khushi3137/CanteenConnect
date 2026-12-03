# Campus Canteen Pre-Order Management System

**README updated: 3 December 2026**

A full-stack campus canteen ordering application built with the MERN stack (MongoDB, Express.js, React, and Node.js) and Tailwind CSS. Students can browse the menu, manage a cart, place immediate or scheduled pickup orders, and follow order progress. Canteen staff can manage menu items, process orders, and record cash payments.

## Project overview

The system helps students avoid long canteen queues by placing an order before pickup. Staff can manage stock availability and move orders through the kitchen workflow. The application uses Cash on Pickup and does not collect card or bank details.

### Key Highlights
- **Role-Based Workflows:** Dedicated portals for **Students** and **Canteen Administrators**.
- **Cash on Pickup:** Practical, college-tailored workflow without third-party payment gateway dependencies.
- **Live Order Tracker:** Visual 5-stage progress pipeline (`Placed` → `Accepted` → `Preparing` → `Ready for Pickup` → `Completed`).
- **Strict Order Governance:** Order cancellation permitted strictly while in `Placed` status.
- **Admin Kitchen Control:** Real-time analytics, instant dish availability toggles, and price management.
- **Zero Fluff / Viva Ready:** Clean architecture without over-engineering; straightforward to demonstrate and defend in viva exams.

---

## 🚀 Tech Stack

### Frontend

- React 18 with Vite
- Tailwind CSS 3
- React Router DOM 6
- Lucide React icons
- Axios API client with JWT authorization

### Backend and database

- Node.js and Express.js
- MongoDB with Mongoose
- JSON Web Tokens and bcryptjs
- Dotenv and CORS configuration

## Project structure

```text
campus-canteen/
├── client/                     # React and Vite frontend
│   ├── public/                 # Static assets and icons
│   └── src/
│       ├── components/         # Shared UI, analytics, badges, and dialogs
│       ├── context/            # Authentication and persistent cart state
│       ├── layouts/            # Student and admin layouts
│       ├── pages/              # Student, admin, login, and registration pages
│       ├── services/           # Axios API services
│       └── utils/              # Client validation and order status helpers
├── server/                     # Express REST API
│   ├── config/                 # Database and environment configuration
│   ├── controllers/             # Authentication, menu, order, and admin logic
│   ├── middleware/              # Authentication, role checks, and errors
│   ├── models/                  # User, food, and order schemas
│   ├── routes/                  # API route definitions
│   ├── seed/                    # Demo database seed script
│   ├── tests/                   # Backend unit tests
│   ├── utils/                   # Validation, pickup slots, and status rules
│   ├── .env.example             # Safe server configuration template
│   └── server.js                # API entry point
├── docs/                        # Requirements, design, tests, and team records
├── sample_data/                 # Demo account and seed instructions
├── test-e2e.js                  # API end-to-end test script
├── .gitignore
└── README.md
```

## Requirements

- Node.js 18 or later (development has also been run with Node.js 23)
- npm 9 or later
- MongoDB running locally on port `27017`, or a MongoDB Atlas connection URI

## Installation and setup

### 1. Get the project

```powershell
cd campus-canteen
```

### 2. Configure the backend

From the project root, copy the safe template and edit the local configuration:

```powershell
cd server
Copy-Item .env.example .env
```

Set `MONGO_URI` to your local database or Atlas connection string and set a private `JWT_SECRET` in `server/.env`. Do not commit or share `server/.env`.

Install server dependencies:

```powershell
npm.cmd install
```

### 3. Initialize the demo database

From the `server` folder:

```powershell
npm.cmd run seed
```

**Warning:** The seed script deletes existing users, menu items, and orders in the database selected by `MONGO_URI`, then creates demo data. Use a development database and back up anything you need first.

The script creates a demo admin, a demo student, 11 menu items, and 3 sample orders. Demo login details are in [sample_data/demo_accounts.txt](sample_data/demo_accounts.txt).

### 4. Install client dependencies

Open a second terminal at the project root:

```powershell
cd client
npm.cmd install
```

### 5. Run the application

In the first terminal, from `server/`:

```powershell
npm.cmd run dev
```

In the second terminal, from `client/`:

```powershell
npm.cmd run dev
```

Open [http://localhost:5173](http://localhost:5173). The backend health endpoint is [http://localhost:5000/api/health](http://localhost:5000/api/health). Vite forwards `/api` requests to the backend on port 5000.

On Windows PowerShell, use `npm.cmd` if the `npm` command is blocked by the script execution policy.

## Demo accounts

The seed script creates these development-only accounts:

| Role | Email | Password |
|---|---|---|
| Canteen admin | `admin@example.com` | `Admin@123` |
| Student | `student@example.com` | `Student@123` |

Do not reuse these credentials for real accounts or production systems.

## End-to-end demonstration walkthrough

1. Sign in as the student and browse the menu. Try a category filter and search for `Burger`.
2. Add items such as Crispy Veg Burger and Chilled Cold Coffee to the cart.
3. At checkout, choose immediate preparation or select a scheduled pickup slot. Add an optional cooking note and place the order.
4. Sign in as admin in another browser session and open **Admin Orders**.
5. Accept or reject the new order. For accepted orders, move it to `Preparing`, then `Ready for Pickup`.
6. Check the student's current-order page for the updated status.
7. At the counter, mark the order `Completed`, then record cash payment separately as `Paid`.
8. Review the admin dashboard's order and confirmed-revenue summaries.

New order IDs follow the `ORD-YYYYMMDD-XXXX` pattern. The exact date and suffix are generated by the server.

## REST API reference

Authenticated routes require a valid JWT. Admin routes require an admin account.

### Authentication (`/api/auth`)

- `POST /api/auth/register` - Register a student account
- `POST /api/auth/login` - Sign in and receive a JWT
- `GET /api/auth/me` - Get the signed-in user's profile

### Menu (`/api/food`)

- `GET /api/food` - Browse menu; supports `search`, `category`, and `available` filters
- `GET /api/food/:id` - Get one menu item
- `POST /api/food` - Add a menu item (admin)
- `PUT /api/food/:id` - Edit an item or its availability (admin)
- `DELETE /api/food/:id` - Remove a menu item (admin)

### Orders (`/api/orders`)

- `GET /api/orders/pickup-slots` - Get available scheduled slots (signed-in user)
- `POST /api/orders` - Place an immediate or scheduled order (student)
- `GET /api/orders/my-orders` - List the student's orders
- `GET /api/orders/:id` - Get order details (owner or admin)
- `PUT /api/orders/:id/cancel` - Cancel an order while it is `Placed` (student)

### Admin (`/api/admin`)

- `GET /api/admin/dashboard` - Get dashboard analytics and date-range summaries
- `GET /api/admin/orders` - List and filter orders
- `PUT /api/admin/orders/:id/status` - Update a valid order status
- `PUT /api/admin/orders/:id/payment` - Record cash payment separately

## Tests and production build

Run backend unit tests from `server/`:

```powershell
npm.cmd test
```

Run the client production build from `client/`:

```powershell
npm.cmd run build
```

The API end-to-end script targets `http://localhost:5000/api` by default and requires the backend and database to be available. Run it from the project root against a development/test database because it creates and updates records:

```powershell
node test-e2e.js
```

See [docs/TEST_CASES.md](docs/TEST_CASES.md) for test cases and recorded results.

## Screenshots

Add current screenshots of the final running version before using this README for a public project presentation. Useful views include:

| Screen | What to show |
|---|---|
| Student dashboard | Welcome view and active order summary |
| Menu | Search, category filters, and sold-out items |
| Checkout | Immediate and scheduled pickup choices |
| Order tracker | Preparation progress and pickup status |
| Admin dashboard | Date-range analytics and confirmed revenue |
| Admin orders and menu | Order actions, payment action, and stock controls |

## 🔮 Future Enhancements
- **SMS / Push Notifications:** Notify students via WebPush API when food is ready.
- **Counter QR Code Scanner:** Student presents a digital QR on pickup for instant validation.
- **Kitchen Display System (KDS):** Large-screen kitchen view with auto-sound alerts on new incoming orders.
- **Daily Specials & Combos:** Time-based menus (e.g. Breakfast available only before 11:00 AM).

---

## 📜 Academic Integrity & License
This project was developed strictly for academic purposes as a Software Engineering & Project Management capstone project. Open source under the MIT License.
