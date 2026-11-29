# Food Ordering & Restaurant Management API

A RESTful backend API built with **Node.js**, **Express.js**, **MongoDB (Mongoose)**, and **JWT (JSON Web Tokens)** for food ordering, restaurant & menu management, and role-based order lifecycle tracking.

## Features

- **JWT Authentication & RBAC**: Secure registration/login with `bcryptjs` password hashing and role-based authorization (`customer`, `staff`, `restaurant_owner`, `admin`).
- **Restaurant Management**: Create, search/filter, update, and deactivate restaurants, assign restaurant staff, and view revenue/order analytics via MongoDB aggregation.
- **Menu Management**: Manage menu items per restaurant with category filtering (`appetizer`, `main_course`, `dessert`, `beverage`, `side`, `combo`), vegetarian flags, and item availability toggles.
- **Order Management & State Machine**:
  - Server-side price, tax, and delivery fee calculation from live `MenuItem` records.
  - Supports `delivery`, `pickup`, and `dine_in` orders.
  - Validated order status transitions (`pending` -> `confirmed` -> `preparing` -> `ready` -> `out_for_delivery` -> `delivered`, or `cancelled`) with full `statusHistory` audit trail.
  - Customer self-cancellation for `pending`/`confirmed` orders and automatic refund flag if already paid.
- **Security & Reliability**: `helmet`, `cors`, `express-rate-limit`, centralized Mongoose/JWT error handling, and automated integration tests with `mongodb-memory-server`.

## Project Structure

```text
├── src/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── menuController.js
│   │   ├── orderController.js
│   │   └── restaurantController.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── models/
│   │   ├── MenuItem.js
│   │   ├── Order.js
│   │   ├── Restaurant.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── menuRoutes.js
│   │   ├── orderRoutes.js
│   │   └── restaurantRoutes.js
│   ├── utils/
│   │   ├── AppError.js
│   │   ├── asyncHandler.js
│   │   ├── permissions.js
│   │   └── seed.js
│   ├── app.js
│   └── server.js
├── tests/
│   └── api.test.js
├── .env.example
├── .gitignore
└── package.json
```

## Setup & Running

1. Copy `.env.example` to `.env` and set your MongoDB URI and JWT secret:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. (Optional) Seed sample users, restaurant, and menu items:
   ```bash
   npm run seed
   ```
4. Start the server:
   ```bash
   npm run dev
   ```
5. Run automated integration tests:
   ```bash
   npm test
   ```

## API Endpoints

### Health
- `GET /health` — Server health check

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register as `customer` or `restaurant_owner`
- `POST /api/auth/login` — Login and receive a JWT Bearer token
- `GET /api/auth/me` — Get current user profile *(Auth)*
- `PATCH /api/auth/me` — Update current user profile *(Auth)*

### Restaurants (`/api/restaurants`)
- `GET /api/restaurants` — List/search active restaurants (`city`, `cuisine`, `isOpen`, `search`, `page`, `limit`)
- `GET /api/restaurants/:id` — Get restaurant details
- `POST /api/restaurants` — Create a restaurant *(Owner / Admin)*
- `PATCH /api/restaurants/:id` — Update restaurant details or open/close status *(Owner / Admin)*
- `DELETE /api/restaurants/:id` — Deactivate restaurant *(Owner / Admin)*
- `POST /api/restaurants/:id/staff` — Add staff account for the restaurant *(Owner / Admin)*
- `GET /api/restaurants/:id/analytics` — Order counts and revenue breakdown *(Owner / Admin)*

### Menu (`/api/restaurants/:restaurantId/menu` & `/api/menu`)
- `GET /api/restaurants/:restaurantId/menu` — List restaurant menu (`category`, `isVegetarian`, `isAvailable`, `search`)
- `POST /api/restaurants/:restaurantId/menu` — Add a menu item *(Owner / Staff / Admin)*
- `GET /api/menu/:id` — Get single menu item
- `PATCH /api/menu/:id` — Update menu item or toggle availability *(Owner / Staff / Admin)*
- `DELETE /api/menu/:id` — Delete menu item *(Owner / Admin)*

### Orders (`/api/orders`) — *(All require Auth)*
- `POST /api/orders` — Place a new order
- `GET /api/orders/my` — Get authenticated customer's order history
- `GET /api/orders/restaurant/:restaurantId` — List orders for a restaurant *(Owner / Staff / Admin)*
- `GET /api/orders/:id` — View order details *(Order customer or Restaurant Owner / Staff / Admin)*
- `PATCH /api/orders/:id/status` — Advance order status *(Owner / Staff / Admin)*
- `PATCH /api/orders/:id/payment` — Update payment status (`pending`, `paid`, `refunded`) *(Owner / Staff / Admin)*
- `PATCH /api/orders/:id/cancel` — Cancel order *(Customer for `pending`/`confirmed`, or Owner / Staff / Admin)*
