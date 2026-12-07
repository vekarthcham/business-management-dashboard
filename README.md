# KarMart – Business Intelligence & Operations

A full-stack business intelligence and operations dashboard built using React, Node.js, Express.js, and MySQL.

KarMart helps businesses monitor performance, manage daily operations, analyze sales, understand customers, and track inventory through a centralized dashboard.

## Key Features

### Business Overview
- Total sales, orders, customers, and products
- Average order value
- Revenue by category
- Order status distribution
- Recent order activity

### Order Management
- View and manage orders
- Create orders with multiple products
- Update order statuses
- View order details
- Cancel orders

### Customer Intelligence
- Customer directory
- Customer profiles and purchase history
- Customer insights

### Product Management
- Product information and listings
- Product performance analysis

### Sales Analytics
- Monthly sales trends
- Revenue analysis
- Top-performing products
- Order and average-order-value metrics

### Inventory Intelligence
- Stock monitoring
- Inventory valuation
- Low-stock and out-of-stock alerts

### Business Action Center
- Pending-order monitoring
- Inventory alerts
- Operational action items

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, JavaScript, HTML, CSS |
| Build Tool | Vite |
| Backend | Node.js, Express.js |
| Database | MySQL |
| Database Driver | mysql2 |
| Charts | Recharts |
| Icons | Lucide React |
| API Communication | REST APIs, Axios |
| Configuration | dotenv |

## Project Structure

```text
business-management-dashboard/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

## Getting Started

### 1. Requirements

- Node.js and npm
- MySQL Server
- MySQL Workbench (optional)

### 2. Database Setup

The database should be named `business_management_db` and contain these seven tables:

`customers`, `employees`, `categories`, `products`, `orders`, `order_items`, `payments`.

In MySQL Workbench, run:

```sql
USE business_management_db;
SHOW TABLES;
```

Make sure all seven tables exist before starting the application.

**Note:** The database schema and demo-data SQL scripts need to be available separately when setting up the project on a new machine.

### 3. Backend Setup

Open a terminal inside the `backend` directory:

```bash
npm install
```

Copy `.env.example` to `.env` and configure your local MySQL credentials:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=business_management_db
```

Start the backend:

```bash
npm run dev
```

Test the API:

`http://localhost:5000/api/health`

### 4. Frontend Setup

Open another terminal inside the `frontend` directory:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually:

`http://localhost:5173`

## API Overview

| Endpoint | Description |
|---|---|
| `/api/health` | API and database health check |
| `/api/dashboard/summary` | Dashboard summary |
| `/api/dashboard/sales-by-status` | Order status summary |
| `/api/dashboard/category-revenue` | Revenue by category |
| `/api/dashboard/top-products` | Top-performing products |
| `/api/orders` | Order management |
| `/api/customers` | Customer information |
| `/api/customers/intelligence` | Customer insights |
| `/api/products` | Product information |
| `/api/employees` | Employee information |
| `/api/analytics/sales-trend` | Sales trend analysis |
| `/api/analytics/product-performance` | Product performance |
| `/api/inventory/insights` | Inventory insights |

## Demo Dataset

The application uses synthetic demonstration data to showcase business operations and analytics.

Current dataset:
- 98 customers
- 15 employees
- 40 products
- 500 orders
- 996 order items
- 500 payment records

No real customer or payment information is intended to be included in the demonstration dataset.

## Data Validation Note

The dashboard calculates sales using `orders.total_amount`.

During validation, two original sample orders (Order ID 3 and Order ID 5) were found to have differences between their stored order totals and their order-item totals. These original records have been preserved.

## Future Enhancements

- User authentication and role-based access
- Exportable business reports
- Advanced sales forecasting
- Automated inventory notifications
- Enhanced customer segmentation
- Cloud deployment

## Author

**Venkata Karthik**

GitHub: [vekarthcham](https://github.com/vekarthcham)