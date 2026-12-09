 <p align="center">
  <img src="./frontend/customer/web/public/logo.png" alt="Sator Logo" width="250">
</p>

# Sator

**Sator** is a food delivery platform connecting customers, restaurants, and delivery drivers through an integrated ordering and delivery system.

The platform consists of five frontend applications supported by a centralized backend API.

## Production Links

| Application | Link |
|---|---|
| Customer Website | [satorgo.vercel.app](https://satorgo.vercel.app) |
| Customer Mobile App | [satorgo.vercel.app/app](https://satorgo.vercel.app/app) |
| Restaurant Dashboard | [sator-restaurant.vercel.app](https://sator-restaurant.vercel.app) |
| Delivery App | [satorgo.vercel.app/delivery-app](https://satorgo.vercel.app/delivery-app) |
| Admin Dashboard | [sator-admin.vercel.app](https://sator-admin.vercel.app) |

## Tech Stack

### Frontend

| Application | Technologies |
|---|---|
| Customer Website | Next.js, TypeScript, Tailwind CSS |
| Customer Mobile App | React Native, Expo |
| Delivery App | React Native, Expo |
| Restaurant Dashboard | Next.js, TypeScript, Tailwind CSS |
| Admin Dashboard | Next.js, TypeScript, Tailwind CSS |

### Backend

- **Language:** Go
- **Framework:** Gin
- **Database:** PostgreSQL
- **Architecture:** RESTful API

### Development Tools

- **Package Manager:** npm
- **Process Management:** concurrently
- **Mobile Development:** Expo

## Project Structure

```text
Sator/
│
├── frontend/
│   ├── customer/
│   │   ├── mobile/             # Customer React Native App
│   │   └── web/                # Customer Website
│   │
│   ├── delivery/               # Delivery React Native App
│   │
│   ├── restaurant/             # Restaurant Dashboard
│   │
│   └── admin/                  # Admin Dashboard
│
├── backend/
│   ├── cmd/
│   │   ├── api/
│   │   |   └── main.go         # API Entry Point
│   │   ├── dp-reset/           # Database Reset Command
│   │   └── wipe-db/            # Database Wipe Command
│   │
│   ├── internal/
│   │   ├── config/             # Application Configuration
│   │   ├── controller/         # HTTP Request Handlers
│   │   ├── dto/                # Data Transfer Objects
│   │   ├── middleware/         # HTTP Middleware
│   │   ├── models/             # Database Models
│   │   ├── repository/         # Database Operations
│   │   ├── route/              # API Routes
│   │   ├── service/            # Business Logic
│   │   └── utils/              # Helper Functions
│   │
│   ├── .env
│   ├── go.mod
│   └── go.sum
│
├── docs/                       # Project Documentation
│
├── package.json                # Root Scripts & concurrently
├── package-lock.json
├── .easignore
├── .gitignore
├── LICENSE
└── README.md
```

## Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/)
- [Go](https://go.dev/dl/)
- [PostgreSQL](https://www.postgresql.org/)
- npm (included with Node.js)

### 1. Clone the Repository

```bash
git clone https://github.com/niazy00rot/sator.git
cd sator
```

### 2. Install Dependencies

Install the root development dependency:

```bash
npm install
```

Install dependencies for each frontend application:

```bash
cd frontend/customer/web && npm install
cd ../mobile && npm install
cd ../../delivery && npm install
cd ../restaurant && npm install
cd ../admin && npm install
```

### 3. Configure Environment Variables

Configure the backend environment variables in `backend/.env`, including your PostgreSQL database connection and other required application settings.

For the customer website, configure:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080
```

Use the actual backend address and port configured in your environment.

### 4. Run the Project

Start all applications simultaneously from the repository root:

```bash
npm run dev:all
```

This command uses `concurrently` to launch all six development processes:

| Process | Application | Port |
|---|---|---|
| CUSTOMER | Customer Website | 3000 |
| RESTAURANT | Restaurant Dashboard | 3001 |
| ADMIN | Admin Dashboard | 3002 |
| CUSTOMER-MOBILE | Customer Mobile App | 8081 |
| DELIVERY-MOBILE | Delivery App | 8082 |
| BACKEND | Go Backend API | 8080 |


## Applications

### 1. Customer Application

Allows customers to:
- Browse available restaurants.
- Explore menus and food items.
- Add items to their cart and place orders.
- Track their orders.

### 2. Delivery Application

Allows delivery drivers to:
- View assigned orders.
- Access restaurant and customer locations.
- Manage delivery statuses.
- Track delivery tasks.

### 3. Restaurant Dashboard

Allows restaurants to:
- Manage restaurant information.
- Add, update, and remove menu items.
- Manage prices and food categories.
- Receive and manage incoming orders.

### 4. Admin Dashboard

Provides platform administrators with the ability to:
- Manage customers and restaurants.
- Manage delivery drivers.
- Monitor and manage orders.
- Oversee platform operations.

## Backend

The backend provides a centralized API connecting all frontend applications.

Its main responsibilities include:

- Authentication and authorization.
- User and role management.
- Restaurant and menu management.
- Order processing.
- Delivery management.
- Database operations.

The customer website communicates directly with the backend API. Authentication uses cookies, so production deployments must account for CORS configuration and browser third-party cookie restrictions when the frontend and backend are hosted on different sites.