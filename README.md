# Business Management Dashboard

Full-stack dashboard using React, Node.js, Express, and MySQL.

## 1. Requirements
- Node.js and npm
- MySQL Server
- MySQL Workbench (optional)

## 2. Database
Your existing database should be named `business_management_db` and contain:
`customers`, `employees`, `categories`, `products`, `orders`, `order_items`, `payments`.

In MySQL Workbench, select the database and run:
```sql
USE business_management_db;
SHOW TABLES;
```

Make sure the seven tables exist before starting the application.

## 3. Backend setup
Open a terminal in `backend`:
```bash
npm install
```
Copy `.env.example` to `.env` and enter your MySQL username/password:
```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=business_management_db
```
Start the API:
```bash
npm run dev
```
Test `http://localhost:5000/api/health`.

## 4. Frontend setup
Open a second terminal in `frontend`:
```bash
npm install
npm run dev
```
Open the local URL Vite prints, usually `http://localhost:5173`.

## 5. Important data note
The dashboard totals use `orders.total_amount`, as in your SQL analysis. Your `order_items` values should reconcile with each order's `total_amount`. Review order 3 and order 5 from your sample data before presenting the project.

## 6. GitHub
From the project root:
```bash
git init
git add .
git commit -m "Build business management dashboard"
```
Create an empty GitHub repository, then follow GitHub's instructions to add its remote and push the `main` branch.

Never upload your real `.env` file. It is excluded by `.gitignore`.
