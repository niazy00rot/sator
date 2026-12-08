<p align="center">
  <img src="./frontend/customer/web/public/logo.png" alt="Sator Logo" width="300">
</p>

# Sator

**Sator** is a food delivery platform that connects customers, restaurants, and delivery drivers through an integrated system.

The platform consists of four main applications, each designed for a specific type of user, supported by a centralized backend API.

Production links:
- Sator customer website: [https://satorgo.vercel.app](https://satorgo.vercel.app)
- Sator customer app: [https://satorgo.vercel.app/app](https://satorgo.vercel.app/app)
- Sator restaurant dashboard: [https://sator-restaurant.vercel.app](https://sator-restaurant.vercel.app)
- Sator delivery app: [https://satorgo.vercel.app/delivery-app](https://satorgo.vercel.app/delivery-app)
- Sator admin website: [https://sator-admin.vercel.app](https://sator-admin.vercel.app)

## Tech Stack

### Frontend

| Application | Technologies |
|---|---|
| Customer App | React Native |
| Customer Dashboard | Next.js, TypeScript, Tailwind CSS |
| Delivery App | React Native |
| Restaurant Dashboard | Next.js, TypeScript, Tailwind CSS |
| Admin Dashboard | Next.js, TypeScript, Tailwind CSS |

### Backend

- **Language:** Go
- **Framework:** Gin
- **Database:** PostgreSQL
- **Architecture:** RESTful API

## Project Structure

```text
Sator/
│
├── frontend/
│   ├── customer/
│   |   ├── mobile/     # Customer Mobile Application
│   |   └── web/        # Customer Dashboard
│   ├── delivery/       # Delivery Mobile Application
│   ├── restaurant/     # Restaurant Dashboard
│   └── admin/          # Admin Dashboard
│
├── backend/            # Go + Gin Backend API
│   ├── cmd/
│   │   └── api/
│   │       └── main.go
│   ├── internal/
│   │   ├── config/
│   │   │   └── database/
│   │   │       ├── database.go
│   │   │       └── migrate.go       # Database schema setup and seed data
│   │   ├── controller/ # HTTP request handlers
│   │   │   ├── auth.go
│   │   │   ├── menu.go
│   │   │   └── restaurant.go
│   │   ├── middleware/
│   │   │   ├── auth.go
│   │   │   ├── authorization.go
│   │   │   ├── auth_test.go
│   │   │   ├── cors.go
│   │   │   └── cors_test.go
│   │   ├── models/
│   │   │   ├── category.go
│   │   │   ├── product.go
│   │   │   ├── restaurant.go
│   │   │   └── user.go
│   │   ├── repository/ # Database access
│   │   │   ├── authorization.go
│   │   │   ├── menu.go
│   │   │   ├── refresh_token.go
│   │   │   ├── restaurant.go
│   │   │   ├── roles.go
│   │   │   └── user.go
│   │   ├── route/
│   │   │   ├── auth.go
│   │   │   ├── menu.go
│   │   │   └── restaurant.go
│   │   ├── service/    # Application/business logic
│   │   │   ├── auth.go
│   │   │   ├── authorization.go
│   │   │   ├── menu.go
│   │   │   └── restaurant.go
│   │   └── utils/
│   │       ├── jwt.go
│   │       └── refresh_token.go
│   ├── .gitignore
│   ├── go.mod
│   ├── go.sum
│   └── seed.go
│
├── docs/               # Project Documentation
│
├── .gitignore
└── README.md
```

## Applications

### 1. Customer Application
A mobile application that allows customers to:
- Browse available restaurants
- Explore menus and food items
- Add items to cart and place orders
- Track their orders

### 2. Delivery Application
A mobile application for delivery drivers to:
- View assigned orders
- Access restaurant and customer locations
- Manage delivery status
- Track delivery tasks

### 3. Restaurant Dashboard
A web dashboard that allows restaurants to:
- Manage restaurant information
- Add, update, and remove menu items
- Manage prices and food categories
- Receive and manage incoming orders

### 4. Admin Dashboard
A web dashboard for platform administration:
- Manage customers and restaurants
- Manage delivery drivers
- Monitor and manage orders
- Oversee platform operations

## Backend

The backend provides a centralized API that connects all four applications.

The customer web app sends authentication requests directly to the backend.
Set `NEXT_PUBLIC_API_URL` in the customer web deployment to the backend base
URL, for example `https://sator-x41h.onrender.com`, and include the exact
frontend origin in the backend's `CORS_ALLOWED_ORIGINS` setting. Authentication
requests include cookies; when frontend and backend are on different sites,
browser third-party-cookie restrictions may prevent the session cookies from
being stored or sent.

Main responsibilities include:
- Authentication and authorization
- User and role management
- Restaurant and menu management
- Order processing
- Delivery management
- Database operations

### Database setup and seed data

The database package's `internal/config/database/migrate.go` defines `Seed`,
which drops and recreates the application tables before inserting seed data.
It is **destructive** and will delete existing data. To run it, configure the
database connection in `backend/.env` (using `DATABASE_URL` or the supported
`DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` settings), then run the
seed command from the `backend` directory:

```powershell
cd backend
go run .\seed.go
```

There is currently no standalone, non-destructive migration command. Do not
run the seed command against a database whose existing data you need to keep.