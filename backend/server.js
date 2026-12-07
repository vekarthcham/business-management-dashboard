
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./config/db.js";

dotenv.config();

const app = express();

app.set("etag", false);
app.use((req, res, next) => {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

// ======================================================
// HEALTH CHECK
// ======================================================

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      status: "ok",
      message: "API and MySQL are connected"
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// DASHBOARD SUMMARY
// ======================================================

app.get("/api/dashboard/summary", async (_req, res) => {
  try {
    const [[sales]] = await pool.query(`
      SELECT
        COALESCE(SUM(total_amount), 0) AS totalSales,
        COUNT(*) AS totalOrders,
        COALESCE(AVG(total_amount), 0) AS averageOrderValue
      FROM orders
      WHERE order_status <> 'Cancelled'
    `);

    const [[customers]] = await pool.query(
      "SELECT COUNT(*) AS totalCustomers FROM customers"
    );

    const [[products]] = await pool.query(
      "SELECT COUNT(*) AS totalProducts FROM products"
    );

    const [[pending]] = await pool.query(
      "SELECT COUNT(*) AS pendingOrders FROM orders WHERE order_status = 'Pending'"
    );

    res.json({
      ...sales,
      ...customers,
      ...products,
      ...pending
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// SALES BY STATUS
// ======================================================

app.get("/api/dashboard/sales-by-status", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        order_status AS status,
        COUNT(*) AS totalOrders,
        COALESCE(SUM(total_amount), 0) AS revenue
      FROM orders
      GROUP BY order_status
      ORDER BY totalOrders DESC
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// CATEGORY REVENUE
// ======================================================

app.get("/api/dashboard/category-revenue", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        c.category_name AS category,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
      FROM categories c
      JOIN products p ON p.category_id = c.category_id
      JOIN order_items oi ON oi.product_id = p.product_id
      JOIN orders o ON o.order_id = oi.order_id
      WHERE o.order_status <> 'Cancelled'
      GROUP BY c.category_id, c.category_name
      ORDER BY revenue DESC
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// TOP PRODUCTS
// ======================================================

app.get("/api/dashboard/top-products", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        p.product_name AS product,
        SUM(oi.quantity) AS unitsSold,
        SUM(oi.quantity * oi.unit_price) AS revenue
      FROM products p
      JOIN order_items oi ON oi.product_id = p.product_id
      JOIN orders o ON o.order_id = oi.order_id
      WHERE o.order_status <> 'Cancelled'
      GROUP BY p.product_id, p.product_name
      ORDER BY revenue DESC
      LIMIT 5
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// GET ALL ORDERS
// ======================================================

app.get("/api/orders", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        o.order_id AS orderId,
        c.customer_id AS customerId,
        c.customer_name AS customer,
        e.employee_name AS employee,
        o.order_date AS orderDate,
        o.total_amount AS totalAmount,
        o.order_status AS status
      FROM orders o
      JOIN customers c ON c.customer_id = o.customer_id
      LEFT JOIN employees e ON e.employee_id = o.employee_id
      ORDER BY o.order_date DESC, o.order_id DESC
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// GET ORDER DETAILS
// ======================================================

app.get("/api/orders/:id", async (req, res) => {
  const orderId = Number(req.params.id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  try {
    const [[order]] = await pool.query(`
      SELECT
        o.order_id AS orderId,
        o.order_date AS orderDate,
        o.total_amount AS totalAmount,
        o.order_status AS status,
        c.customer_id AS customerId,
        c.customer_name AS customer,
        c.email AS customerEmail,
        c.phone AS customerPhone,
        e.employee_name AS employee
      FROM orders o
      JOIN customers c ON c.customer_id = o.customer_id
      LEFT JOIN employees e ON e.employee_id = o.employee_id
      WHERE o.order_id = ?
    `, [orderId]);

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const [items] = await pool.query(`
      SELECT
        oi.product_id AS productId,
        p.product_name AS productName,
        oi.quantity,
        oi.unit_price AS unitPrice,
        (oi.quantity * oi.unit_price) AS lineTotal
      FROM order_items oi
      JOIN products p ON p.product_id = oi.product_id
      WHERE oi.order_id = ?
      ORDER BY oi.order_item_id
    `, [orderId]);

    const [payments] = await pool.query(`
      SELECT
        payment_id AS paymentId,
        payment_date AS paymentDate,
        amount,
        payment_method AS paymentMethod,
        payment_status AS paymentStatus
      FROM payments
      WHERE order_id = ?
      ORDER BY payment_id DESC
    `, [orderId]);

    res.json({ ...order, items, payments });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// UPDATE ORDER STATUS / CANCEL ORDER
// ======================================================

app.patch("/api/orders/:id/status", async (req, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body;

  const allowedStatuses = [
    "Pending",
    "Processing",
    "Completed",
    "Cancelled"
  ];

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid order status" });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [[order]] = await connection.query(
      `SELECT order_id, order_status
       FROM orders
       WHERE order_id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (!order) {
      await connection.rollback();
      return res.status(404).json({ message: "Order not found" });
    }

    if (order.order_status === "Cancelled") {
      await connection.rollback();
      return res.status(400).json({
        message: "Cancelled orders cannot be changed"
      });
    }

    if (
      order.order_status === "Completed" &&
      status !== "Completed"
    ) {
      await connection.rollback();
      return res.status(400).json({
        message: "Completed orders cannot be changed"
      });
    }

    if (order.order_status === status) {
      await connection.rollback();
      return res.json({
        message: `Order is already ${status}`,
        orderId,
        status
      });
    }

    // Restore stock only when cancelling an active order
    if (status === "Cancelled") {
      const [items] = await connection.query(
        `SELECT product_id, quantity
         FROM order_items
         WHERE order_id = ?`,
        [orderId]
      );

      for (const item of items) {
        await connection.query(
          `UPDATE products
           SET stock_quantity = stock_quantity + ?
           WHERE product_id = ?`,
          [item.quantity, item.product_id]
        );
      }

      // Cancel pending payment
      await connection.query(
        `UPDATE payments
         SET payment_status = 'Cancelled'
         WHERE order_id = ?
         AND payment_status = 'Pending'`,
        [orderId]
      );
    }

    await connection.query(
      "UPDATE orders SET order_status = ? WHERE order_id = ?",
      [status, orderId]
    );

    await connection.commit();

    res.json({
      message: status === "Cancelled"
        ? "Order cancelled and stock restored successfully"
        : `Order status updated to ${status}`,
      orderId,
      status,
      stockRestored: status === "Cancelled"
    });

  } catch (error) {
    await connection.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    connection.release();
  }
});

// ======================================================
// SALES ANALYTICS: MONTHLY REVENUE
// ======================================================

app.get("/api/analytics/sales-trend", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        DATE_FORMAT(order_date, '%Y-%m') AS monthKey,
        DATE_FORMAT(order_date, '%b %Y') AS month,
        COALESCE(SUM(total_amount), 0) AS revenue,
        COUNT(*) AS orders
      FROM orders
      WHERE order_status <> 'Cancelled'
        AND order_date >= DATE_SUB(CURDATE(), INTERVAL 11 MONTH)
      GROUP BY
        DATE_FORMAT(order_date, '%Y-%m'),
        DATE_FORMAT(order_date, '%b %Y')
      ORDER BY monthKey
    `);

    res.json(rows.map(row => ({
      ...row,
      revenue: Number(row.revenue),
      orders: Number(row.orders)
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// PRODUCT PERFORMANCE
// ======================================================

app.get("/api/analytics/product-performance", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        p.product_id AS productId,
        p.product_name AS product,
        COALESCE(SUM(
          CASE
            WHEN o.order_status <> 'Cancelled'
            THEN oi.quantity
            ELSE 0
          END
        ), 0) AS unitsSold,
        COALESCE(SUM(
          CASE
            WHEN o.order_status <> 'Cancelled'
            THEN oi.quantity * oi.unit_price
            ELSE 0
          END
        ), 0) AS revenue
      FROM products p
      LEFT JOIN order_items oi ON oi.product_id = p.product_id
      LEFT JOIN orders o ON o.order_id = oi.order_id
      GROUP BY p.product_id, p.product_name
      ORDER BY revenue DESC, unitsSold DESC
      LIMIT 10
    `);

    res.json(rows.map(row => ({
      ...row,
      unitsSold: Number(row.unitsSold),
      revenue: Number(row.revenue)
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// INVENTORY INTELLIGENCE
// ======================================================

app.get("/api/inventory/insights", async (_req, res) => {
  try {
    const [[summary]] = await pool.query(`
      SELECT
        COUNT(*) AS totalProducts,
        COALESCE(SUM(stock_quantity), 0) AS totalUnits,
        COALESCE(SUM(stock_quantity * price), 0) AS stockValue,
        SUM(
          CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END
        ) AS outOfStock,
        SUM(
          CASE WHEN stock_quantity BETWEEN 1 AND 5 THEN 1 ELSE 0 END
        ) AS lowStock
      FROM products
    `);

    const [riskProducts] = await pool.query(`
      SELECT
        p.product_id AS productId,
        p.product_name AS product,
        c.category_name AS category,
        p.stock_quantity AS stockQuantity,
        p.price,
        (p.stock_quantity * p.price) AS stockValue
      FROM products p
      LEFT JOIN categories c ON c.category_id = p.category_id
      WHERE p.stock_quantity <= 5
      ORDER BY p.stock_quantity ASC, p.product_name
    `);

    res.json({
      summary: {
        totalProducts: Number(summary.totalProducts || 0),
        totalUnits: Number(summary.totalUnits || 0),
        stockValue: Number(summary.stockValue || 0),
        outOfStock: Number(summary.outOfStock || 0),
        lowStock: Number(summary.lowStock || 0)
      },
      riskProducts
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// CUSTOMERS
// ======================================================

app.get("/api/customers", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        customer_id AS customerId,
        customer_name AS customerName,
        email,
        phone,
        address,
        created_at AS createdAt
      FROM customers
      ORDER BY customer_id DESC
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// CUSTOMER INTELLIGENCE
// ======================================================

app.get("/api/customers/intelligence", async (_req, res) => {
  try {
    const [customers] = await pool.query(`
      SELECT
        c.customer_id AS customerId,
        c.customer_name AS customerName,
        c.email,
        c.phone,

        COUNT(DISTINCT CASE
          WHEN o.order_status <> 'Cancelled'
          THEN o.order_id
        END) AS totalOrders,

        COALESCE(SUM(
          CASE
            WHEN o.order_status <> 'Cancelled'
            THEN o.total_amount
            ELSE 0
          END
        ), 0) AS totalSpent,

        MIN(CASE
          WHEN o.order_status <> 'Cancelled'
          THEN o.order_date
        END) AS firstPurchase,

        MAX(CASE
          WHEN o.order_status <> 'Cancelled'
          THEN o.order_date
        END) AS latestPurchase

      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.customer_id

      GROUP BY
        c.customer_id,
        c.customer_name,
        c.email,
        c.phone

      ORDER BY totalSpent DESC, totalOrders DESC
    `);

    const result = customers.map(customer => ({
      ...customer,
      totalOrders: Number(customer.totalOrders),
      totalSpent: Number(customer.totalSpent),
      customerType:
        Number(customer.totalOrders) > 1
          ? "Repeat"
          : Number(customer.totalOrders) === 1
            ? "New"
            : "No purchases"
    }));

    const summary = {
      totalCustomers: result.length,
      repeatCustomers: result.filter(
        c => c.customerType === "Repeat"
      ).length,
      newCustomers: result.filter(
        c => c.customerType === "New"
      ).length,
      totalRevenue: result.reduce(
        (sum, c) => sum + c.totalSpent,
        0
      )
    };

    res.json({
      summary,
      customers: result,
      topCustomers: result
        .filter(c => c.totalSpent > 0)
        .slice(0, 5)
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// CREATE CUSTOMER
// ======================================================

app.post("/api/customers", async (req, res) => {
  const { customerName, email, phone, address } = req.body;

  if (!customerName?.trim()) {
    return res.status(400).json({
      message: "Customer name is required"
    });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO customers
       (customer_name, email, phone, address)
       VALUES (?, ?, ?, ?)`,
      [
        customerName.trim(),
        email || null,
        phone || null,
        address || null
      ]
    );

    res.status(201).json({
      customerId: result.insertId,
      message: "Customer created"
    });

  } catch (error) {
    res.status(500).json({
      message: error.code === "ER_DUP_ENTRY"
        ? "Email already exists"
        : error.message
    });
  }
});

// ======================================================
// PRODUCTS
// ======================================================

app.get("/api/products", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        p.product_id AS productId,
        p.product_name AS productName,
        c.category_name AS category,
        p.price,
        p.stock_quantity AS stockQuantity
      FROM products p
      LEFT JOIN categories c ON c.category_id = p.category_id
      ORDER BY p.product_id DESC
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// EMPLOYEES
// ======================================================

app.get("/api/employees", async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        employee_id AS employeeId,
        employee_name AS employeeName,
        email,
        job_title AS jobTitle,
        salary,
        hire_date AS hireDate
      FROM employees
      ORDER BY employee_id
    `);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ======================================================
// CREATE ORDER
// ======================================================

app.post("/api/orders", async (req, res) => {
  const { customerId, employeeId, items, paymentMethod } = req.body;

  if (!Number.isInteger(Number(customerId)) || Number(customerId) <= 0) {
    return res.status(400).json({
      message: "Valid customer is required"
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "Add at least one product"
    });
  }

  if (
    employeeId !== undefined &&
    employeeId !== null &&
    employeeId !== "" &&
    (!Number.isInteger(Number(employeeId)) || Number(employeeId) <= 0)
  ) {
    return res.status(400).json({ message: "Invalid employee" });
  }

  const quantities = new Map();

  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);

    if (
      !Number.isInteger(productId) || productId <= 0 ||
      !Number.isInteger(quantity) || quantity <= 0
    ) {
      return res.status(400).json({
        message: "Each product must have a valid ID and positive quantity"
      });
    }

    quantities.set(
      productId,
      (quantities.get(productId) || 0) + quantity
    );
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [customers] = await connection.query(
      "SELECT customer_id FROM customers WHERE customer_id = ?",
      [Number(customerId)]
    );

    if (customers.length === 0) {
      throw new Error("Customer not found");
    }

    if (employeeId) {
      const [employees] = await connection.query(
        "SELECT employee_id FROM employees WHERE employee_id = ?",
        [Number(employeeId)]
      );

      if (employees.length === 0) {
        throw new Error("Employee not found");
      }
    }

    const productIds = [...quantities.keys()];

    const [products] = await connection.query(
      `SELECT product_id, product_name, price, stock_quantity
       FROM products
       WHERE product_id IN (?)
       FOR UPDATE`,
      [productIds]
    );

    if (products.length !== productIds.length) {
      throw new Error("One or more products were not found");
    }

    let totalAmount = 0;
    const orderItems = [];

    for (const product of products) {
      const quantity = quantities.get(product.product_id);
      const stock = Number(product.stock_quantity ?? 0);
      const price = Number(product.price);

      if (stock < quantity) {
        throw new Error(
          `Insufficient stock for ${product.product_name}. Available: ${stock}`
        );
      }

      totalAmount += price * quantity;

      orderItems.push({
        productId: product.product_id,
        quantity,
        unitPrice: price
      });
    }

    totalAmount = Number(totalAmount.toFixed(2));

    const [orderResult] = await connection.query(
      `INSERT INTO orders
       (customer_id, employee_id, total_amount, order_status)
       VALUES (?, ?, ?, 'Pending')`,
      [
        Number(customerId),
        employeeId ? Number(employeeId) : null,
        totalAmount
      ]
    );

    const orderId = orderResult.insertId;

    for (const item of orderItems) {
      await connection.query(
        `INSERT INTO order_items
         (order_id, product_id, quantity, unit_price)
         VALUES (?, ?, ?, ?)`,
        [
          orderId,
          item.productId,
          item.quantity,
          item.unitPrice
        ]
      );

      const [stockResult] = await connection.query(
        `UPDATE products
         SET stock_quantity = stock_quantity - ?
         WHERE product_id = ? AND stock_quantity >= ?`,
        [
          item.quantity,
          item.productId,
          item.quantity
        ]
      );

      if (stockResult.affectedRows !== 1) {
        throw new Error("Stock update failed. Please try again.");
      }
    }

    await connection.query(
      `INSERT INTO payments
       (order_id, amount, payment_method, payment_status)
       VALUES (?, ?, ?, 'Pending')`,
      [
        orderId,
        totalAmount,
        paymentMethod || null
      ]
    );

    await connection.commit();

    res.status(201).json({
      message: "Order created successfully",
      orderId,
      totalAmount,
      status: "Pending",
      paymentStatus: "Pending"
    });

  } catch (error) {
    await connection.rollback();

    const clientErrors = [
      "Customer not found",
      "Employee not found",
      "One or more products were not found"
    ];

    const isClientError =
      clientErrors.includes(error.message) ||
      error.message.startsWith("Insufficient stock");

    res.status(isClientError ? 400 : 500).json({
      message: error.message
    });

  } finally {
    connection.release();
  }
});

// ======================================================
// START SERVER
// ======================================================

const port = process.env.PORT || 5000;

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});
