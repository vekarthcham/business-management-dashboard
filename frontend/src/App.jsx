import { useEffect, useState } from "react";
import axios from "axios";
import {
  LayoutDashboard, ShoppingCart, Users, Package, UserRound,
  RefreshCw, TrendingUp, IndianRupee, ClipboardList,
  BarChart3, Boxes, AlertTriangle, Activity,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid, PieChart, Pie, Cell, LineChart, Line
} from "recharts";

const API = "http://localhost:5000/api";

const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
}).format(Number(value || 0));

function StatCard({ icon: Icon, label, value, note }) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon"><Icon size={19} /></span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function App() {
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [salesTrend, setSalesTrend] = useState([]);
  const [productPerformance, setProductPerformance] = useState([]);
  const [inventoryInsights, setInventoryInsights] = useState({
    summary: { totalProducts: 0, totalUnits: 0, stockValue: 0, outOfStock: 0, lowStock: 0 },
    riskProducts: []
  });
  const [customerIntelligence, setCustomerIntelligence] = useState({
    summary: null, customers: [], topCustomers: []
  });
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerProfile, setCustomerProfile] = useState(null);
  const [customerProfileOrders, setCustomerProfileOrders] = useState([]);
  const [customerProfileLoading, setCustomerProfileLoading] = useState(false);
  const [customerProfileError, setCustomerProfileError] = useState("");

  const [active, setActive] = useState("Overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showOrderForm, setShowOrderForm] = useState(false);
  const [orderItems, setOrderItems] = useState([
    { productId: "", quantity: 1 }
  ]);

  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState("");

  // Order details and status management
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderActionMessage, setOrderActionMessage] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Load dashboard data
  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [s, o, c, p, cu, e, ci, st, pp, inv] = await Promise.all([
        axios.get(`${API}/dashboard/summary`),
        axios.get(`${API}/orders`),
        axios.get(`${API}/dashboard/category-revenue`),
        axios.get(`${API}/products`),
        axios.get(`${API}/customers`),
        axios.get(`${API}/employees`),
        axios.get(`${API}/customers/intelligence`),
        axios.get(`${API}/analytics/sales-trend`),
        axios.get(`${API}/analytics/product-performance`),
        axios.get(`${API}/inventory/insights`)
      ]);

      setSummary(s.data);
      setOrders(o.data);
      setCategories(c.data);
      setProducts(p.data);
      setCustomers(cu.data);
      setEmployees(e.data);
      setCustomerIntelligence(ci.data);
      setSalesTrend(st.data);
      setProductPerformance(pp.data);
      setInventoryInsights(inv.data);

    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Cannot connect to the API. Start the backend and check your MySQL settings."
      );
    } finally {
      setLoading(false);
    }
  };

  // Add another product row
  const addOrderItem = () => {
    setOrderItems(current => [
      ...current,
      { productId: "", quantity: 1 }
    ]);
  };

  // Update product or quantity
  const updateOrderItem = (index, field, value) => {
    setOrderItems(current =>
      current.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  // Remove a product row
  const removeOrderItem = (index) => {
    setOrderItems(current => {
      const updated = current.filter((_, i) => i !== index);

      return updated.length
        ? updated
        : [{ productId: "", quantity: 1 }];
    });
  };

  // Calculate order total
  const orderTotal = orderItems.reduce((total, item) => {
    const product = products.find(
      p => p.productId === Number(item.productId)
    );

    return total + (
      product
        ? Number(product.price) * Number(item.quantity || 0)
        : 0
    );
  }, 0);

  // Create a new order
  const createOrder = async (event) => {
    event.preventDefault();
    setOrderMessage("");

    if (!selectedCustomer || orderItems.length === 0) {
      setOrderMessage(
        "Please select a customer and add at least one product."
      );
      return;
    }

    const invalidItem = orderItems.find(item => {
      const product = products.find(
        p => p.productId === Number(item.productId)
      );

      const quantity = Number(item.quantity);

      return (
        !product ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > Number(product.stockQuantity)
      );
    });

    if (invalidItem) {
      setOrderMessage(
        "Check each product and quantity. Quantity must be a whole number and cannot exceed available stock."
      );
      return;
    }

    try {
      setSubmittingOrder(true);

      const response = await axios.post(`${API}/orders`, {
        customerId: Number(selectedCustomer),
        paymentMethod,
        items: orderItems.map(item => ({
          productId: Number(item.productId),
          quantity: Number(item.quantity)
        }))
      });

      setOrderMessage(
        `Order #${response.data.orderId} created successfully! Total: ${money(response.data.totalAmount)}`
      );

      setShowOrderForm(false);
      setSelectedCustomer("");
      setOrderItems([{ productId: "", quantity: 1 }]);

      await loadData();
      setActive("Orders");

    } catch (err) {
      setOrderMessage(
        err.response?.data?.message ||
        "Unable to create order. Please try again."
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Open a customer profile and load the full purchase history
  const viewCustomerProfile = async (customer) => {
    setCustomerProfile(customer);
    setCustomerProfileOrders([]);
    setCustomerProfileError("");
    setCustomerProfileLoading(true);

    try {
      // The orders list endpoint may not include customerId in every setup.
      // Prefer the ID when available; otherwise fall back to the customer name.
      const matchingOrders = orders.filter(order => {
        if (order.customerId !== undefined && order.customerId !== null) {
          return Number(order.customerId) === Number(customer.customerId);
        }
        return order.customer === customer.customerName;
      });

      const details = await Promise.all(
        matchingOrders.map(order =>
          axios.get(`${API}/orders/${order.orderId}`).then(response => response.data)
        )
      );

      setCustomerProfileOrders(
        details.sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate))
      );
    } catch (err) {
      setCustomerProfileError(
        err.response?.data?.message ||
        "Unable to load this customer's purchase history."
      );
    } finally {
      setCustomerProfileLoading(false);
    }
  };

  // Fetch full details of a selected order
  const viewOrder = async (orderId) => {
    try {
      setOrderActionMessage("");

      const response = await axios.get(
        `${API}/orders/${orderId}`
      );

      setSelectedOrder(response.data);

    } catch (err) {
      setOrderActionMessage(
        err.response?.data?.message ||
        "Unable to load order details."
      );
    }
  };

  // Update order status
  const updateOrderStatus = async (status) => {
    if (!selectedOrder || updatingStatus) return;

    const orderId = selectedOrder.orderId;

    if (
      status === "Cancelled" &&
      !window.confirm(
        `Cancel Order #${orderId}? The ordered product quantities will be restored to inventory.`
      )
    ) {
      return;
    }

    try {
      setUpdatingStatus(true);
      setOrderActionMessage("");

      await axios.patch(
        `${API}/orders/${orderId}/status`,
        { status }
      );

      // Refresh dashboard, orders and inventory
      await loadData();

      // Reload selected order details
      const response = await axios.get(
        `${API}/orders/${orderId}`
      );

      setSelectedOrder(response.data);

      setOrderActionMessage(
        `Order status updated to ${status}.`
      );

    } catch (err) {
      setOrderActionMessage(
        err.response?.data?.message ||
        "Unable to update order status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const nav = [
    ["Overview", LayoutDashboard],
    ["Orders", ShoppingCart],
    ["Customers", Users],
    ["Sales Analytics", BarChart3],
    ["Inventory", Boxes],
    ["Action Center", Activity],
    ["Products", Package],
    ["Employees", UserRound]
  ];

  const statusData = [
    "Completed",
    "Pending",
    "Processing"
  ].map(status => ({
    name: status,
    count: orders.filter(o => o.status === status).length
  }));

  // Reusable table component
  const table = (headers, rows, render) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length ? (
            rows.map((row, i) => (
              <tr key={i}>
                {render(row)}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={headers.length}
                className="empty"
              >
                No records found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  // Dashboard overview
  const overview = (
    <div className="content">

      <div className="page-heading">
        <div>
          <p className="eyebrow">BUSINESS OVERVIEW</p>
          <h2>Dashboard</h2>
          <p className="muted">
            A snapshot of your business performance.
          </p>
        </div>

        <button
          className="refresh"
          onClick={loadData}
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {summary && (
        <div className="stats-grid">
          <StatCard
            icon={IndianRupee}
            label="Total sales"
            value={money(summary.totalSales)}
            note="Across all orders"
          />

          <StatCard
            icon={ClipboardList}
            label="Total orders"
            value={summary.totalOrders}
            note={`${summary.pendingOrders} pending orders`}
          />

          <StatCard
            icon={Users}
            label="Customers"
            value={summary.totalCustomers}
            note="Registered customers"
          />

          <StatCard
            icon={Package}
            label="Products"
            value={summary.totalProducts}
            note="Products in catalogue"
          />
        </div>
      )}

      <div className="charts-grid">

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Revenue by category</h3>
              <p>Sales calculated from order items</p>
            </div>
            <TrendingUp size={19} />
          </div>

          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categories}
                margin={{
                  top: 10,
                  right: 10,
                  left: 5,
                  bottom: 5
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11 }}
                />

                <YAxis tick={{ fontSize: 11 }} />

                <Tooltip
                  formatter={(v) => money(v)}
                />

                <Bar
                  dataKey="revenue"
                  fill="#4567d7"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Order status</h3>
              <p>Number of orders by status</p>
            </div>
            <ShoppingCart size={19} />
          </div>

          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {statusData.map((_, i) => (
                    <Cell
                      key={i}
                      fill={[
                        "#16a37a",
                        "#e5a23b",
                        "#5978df"
                      ][i]}
                    />
                  ))}
                </Pie>

                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Recent orders</h3>
            <p>Latest orders in your database</p>
          </div>

          <button
            className="text-button"
            onClick={() => setActive("Orders")}
          >
            View all
          </button>
        </div>

        {table(
          [
            "Order ID",
            "Customer",
            "Employee",
            "Amount",
            "Status"
          ],
          orders.slice(0, 6),
          r => (
            <>
              <td>#{r.orderId}</td>
              <td>{r.customer}</td>
              <td>{r.employee || "—"}</td>
              <td>{money(r.totalAmount)}</td>
              <td>
                <span className={`status ${String(r.status).toLowerCase()}`}>
                  {r.status}
                </span>
              </td>
            </>
          )
        )}
      </section>

    </div>
  );

  // Main page sections
  const renderSection = () => {

    if (active === "Overview") {
      return overview;
    }

    // ORDERS SECTION
    if (active === "Orders") {
      return (
        <section className="panel standalone">

          <div className="page-heading">
            <div>
              <h3>Orders</h3>
              <p className="muted">
                Manage customer orders and create new sales.
              </p>
            </div>

            <button
              className="refresh"
              onClick={() => {
                setShowOrderForm(!showOrderForm);
                setOrderMessage("");
              }}
            >
              {showOrderForm ? "Close" : "+ Create Order"}
            </button>
          </div>

          {orderMessage && (
            <p className="muted">{orderMessage}</p>
          )}

          {/* CREATE ORDER FORM */}
          {showOrderForm && (
            <form
              onSubmit={createOrder}
              className="order-form"
            >
              <label>Customer</label>

              <select
                value={selectedCustomer}
                onChange={e => setSelectedCustomer(e.target.value)}
                required
              >
                <option value="">Select customer</option>

                {customers.map(c => (
                  <option
                    key={c.customerId}
                    value={c.customerId}
                  >
                    {c.customerName}
                  </option>
                ))}
              </select>

              <h4>Products</h4>

              {orderItems.map((item, index) => (
                <div
                  key={index}
                  className="order-item-row"
                >
                  <select
                    value={item.productId}
                    onChange={e =>
                      updateOrderItem(
                        index,
                        "productId",
                        e.target.value
                      )
                    }
                    required
                  >
                    <option value="">Select product</option>

                    {products.map(p => (
                      <option
                        key={p.productId}
                        value={p.productId}
                        disabled={
                          p.stockQuantity <= 0 ||
                          orderItems.some(
                            (other, i) =>
                              i !== index &&
                              Number(other.productId) === p.productId
                          )
                        }
                      >
                        {p.productName} — {money(p.price)}
                        {" "}(Stock: {p.stockQuantity})
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    max={
                      products.find(
                        p => p.productId === Number(item.productId)
                      )?.stockQuantity || undefined
                    }
                    value={item.quantity}
                    onChange={e =>
                      updateOrderItem(
                        index,
                        "quantity",
                        e.target.value
                      )
                    }
                    required
                  />

                  <button
                    type="button"
                    onClick={() => removeOrderItem(index)}
                  >
                    Remove
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addOrderItem}
              >
                + Add another product
              </button>

              <label>Payment method</label>

              <select
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value)}
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </select>

              <h3>Order total: {money(orderTotal)}</h3>

              <button
                type="submit"
                disabled={submittingOrder || loading}
              >
                {submittingOrder ? "Creating..." : "Create Order"}
              </button>
            </form>
          )}

          {/* ORDERS TABLE */}
          {table(
            [
              "Order ID",
              "Customer",
              "Employee",
              "Order date",
              "Amount",
              "Status",
              "Action"
            ],
            orders,
            r => (
              <>
                <td>#{r.orderId}</td>
                <td>{r.customer}</td>
                <td>{r.employee || "—"}</td>
                <td>
                  {new Date(r.orderDate).toLocaleDateString("en-IN")}
                </td>
                <td>{money(r.totalAmount)}</td>
                <td>
                  <span className={`status ${String(r.status).toLowerCase()}`}>
                    {r.status}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => viewOrder(r.orderId)}
                  >
                    View Details
                  </button>
                </td>
              </>
            )
          )}

          {/* SELECTED ORDER DETAILS */}
          {selectedOrder && (
            <section
              className="panel"
              style={{ marginTop: 24 }}
            >
              <div className="panel-heading">
                <div>
                  <h3>
                    Order #{selectedOrder.orderId} Details
                  </h3>

                  <p className="muted">
                    Placed on{" "}
                    {new Date(selectedOrder.orderDate).toLocaleString("en-IN")}
                  </p>
                </div>

                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setSelectedOrder(null);
                    setOrderActionMessage("");
                  }}
                >
                  Close
                </button>
              </div>

              {/* CUSTOMER AND ORDER SUMMARY */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 16,
                  marginBottom: 20
                }}
              >
                <div>
                  <small className="muted">Customer</small>
                  <p><b>{selectedOrder.customer}</b></p>
                  <small>
                    {selectedOrder.customerEmail || "No email available"}
                  </small>
                  <br />
                  <small>
                    {selectedOrder.customerPhone || "No phone available"}
                  </small>
                </div>

                <div>
                  <small className="muted">Order total</small>
                  <h3>{money(selectedOrder.totalAmount)}</h3>
                </div>

                <div>
                  <small className="muted">Current status</small>
                  <p>
                    <span
                      className={`status ${String(selectedOrder.status).toLowerCase()}`}
                    >
                      {selectedOrder.status}
                    </span>
                  </p>
                </div>
              </div>

              {/* ORDERED PRODUCTS */}
              <h4>Ordered Products</h4>

              {table(
                [
                  "Product",
                  "Quantity",
                  "Unit Price",
                  "Line Total"
                ],
                selectedOrder.items || [],
                item => (
                  <>
                    <td>{item.productName}</td>
                    <td>{item.quantity}</td>
                    <td>{money(item.unitPrice)}</td>
                    <td>{money(item.lineTotal)}</td>
                  </>
                )
              )}

              {/* PAYMENT DETAILS */}
              <h4 style={{ marginTop: 24 }}>
                Payment Information
              </h4>

              {table(
                [
                  "Payment ID",
                  "Method",
                  "Amount",
                  "Payment Status"
                ],
                selectedOrder.payments || [],
                payment => (
                  <>
                    <td>#{payment.paymentId}</td>
                    <td>{payment.paymentMethod}</td>
                    <td>{money(payment.amount)}</td>
                    <td>{payment.paymentStatus}</td>
                  </>
                )
              )}

              {/* STATUS MANAGEMENT */}
              <div style={{ marginTop: 24 }}>
                <h4>Update Order Status</h4>

                {selectedOrder.status === "Cancelled" ||
                  selectedOrder.status === "Completed" ? (
                  <p className="muted">
                    This order is {selectedOrder.status.toLowerCase()}
                    {" "}and cannot be changed.
                  </p>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      flexWrap: "wrap",
                      alignItems: "center"
                    }}
                  >
                    <button
                      type="button"
                      disabled={
                        updatingStatus ||
                        selectedOrder.status === "Processing"
                      }
                      onClick={() =>
                        updateOrderStatus("Processing")
                      }
                    >
                      Mark Processing
                    </button>

                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() =>
                        updateOrderStatus("Completed")
                      }
                    >
                      Mark Completed
                    </button>

                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() =>
                        updateOrderStatus("Cancelled")
                      }
                    >
                      {updatingStatus
                        ? "Updating..."
                        : "Cancel Order"}
                    </button>
                  </div>
                )}

                {orderActionMessage && (
                  <p
                    className="muted"
                    style={{ marginTop: 12 }}
                  >
                    {orderActionMessage}
                  </p>
                )}
              </div>

            </section>
          )}

        </section>
      );
    }

    // CUSTOMER INTELLIGENCE SECTION
    if (active === "Customers") {
      const intelligence = customerIntelligence.summary || {};
      const customerRows = (customerIntelligence.customers || []).filter(customer => {
        const term = customerSearch.trim().toLowerCase();
        return !term ||
          String(customer.customerName || "").toLowerCase().includes(term) ||
          String(customer.email || "").toLowerCase().includes(term) ||
          String(customer.phone || "").toLowerCase().includes(term);
      });

      const formatDate = value => value
        ? new Date(value).toLocaleDateString("en-IN")
        : "—";

      return (
        <div className="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">CUSTOMER ANALYTICS</p>
              <h2>Customer Intelligence</h2>
              <p className="muted">
                Understand customer value, purchase frequency and loyalty.
              </p>
            </div>
            <button className="refresh" onClick={loadData}>
              <RefreshCw size={16} /> Refresh
            </button>
          </div>

          <div className="stats-grid">
            <StatCard
              icon={Users}
              label="Total customers"
              value={intelligence.totalCustomers ?? 0}
              note="Registered customers"
            />
            <StatCard
              icon={TrendingUp}
              label="Repeat customers"
              value={intelligence.repeatCustomers ?? 0}
              note="More than one order"
            />
            <StatCard
              icon={UserRound}
              label="New customers"
              value={intelligence.newCustomers ?? 0}
              note="One recorded order"
            />
            <StatCard
              icon={IndianRupee}
              label="Customer revenue"
              value={money(intelligence.totalRevenue)}
              note="Excludes cancelled-order revenue"
            />
          </div>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>Top 5 customers by revenue</h3>
                <p>Customers ranked by total purchase value</p>
              </div>
              <TrendingUp size={19} />
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={customerIntelligence.topCustomers || []}
                  layout="vertical"
                  margin={{ top: 5, right: 24, left: 18, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11 }}
                    tickFormatter={value => `₹${Number(value).toLocaleString("en-IN")}`}
                  />
                  <YAxis
                    type="category"
                    dataKey="customerName"
                    width={105}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip formatter={value => money(value)} />
                  <Bar
                    dataKey="totalSpent"
                    name="Total spent"
                    fill="#4567d7"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {customerProfile && (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">CUSTOMER PROFILE</p>
                  <h3>{customerProfile.customerName}</h3>
                  <p className="muted">
                    {customerProfile.email || "No email"} · {customerProfile.phone || "No phone"}
                  </p>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setCustomerProfile(null);
                    setCustomerProfileOrders([]);
                    setCustomerProfileError("");
                  }}
                >
                  Close profile
                </button>
              </div>

              <div className="stats-grid">
                <StatCard
                  icon={ClipboardList}
                  label="Total orders"
                  value={customerProfile.totalOrders}
                  note="Recorded purchases"
                />
                <StatCard
                  icon={IndianRupee}
                  label="Lifetime spending"
                  value={money(customerProfile.totalSpent)}
                  note="Excludes cancelled orders"
                />
                <StatCard
                  icon={TrendingUp}
                  label="Customer type"
                  value={customerProfile.customerType}
                  note="Based on order frequency"
                />
              </div>

              {customerProfileLoading ? (
                <p className="muted">Loading purchase history…</p>
              ) : customerProfileError ? (
                <p className="error-box">{customerProfileError}</p>
              ) : customerProfileOrders.length === 0 ? (
                <p className="muted">No purchase history found for this customer.</p>
              ) : (
                <>
                  <h4 style={{ marginTop: 24 }}>Purchase history</h4>
                  {customerProfileOrders.map(order => (
                    <div
                      key={order.orderId}
                      style={{
                        border: "1px solid #e7ebf2",
                        borderRadius: 10,
                        padding: 16,
                        marginTop: 12
                      }}
                    >
                      <div className="panel-heading">
                        <div>
                          <b>Order #{order.orderId}</b>
                          <p className="muted">
                            {new Date(order.orderDate).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <b>{money(order.totalAmount)}</b>
                          <p>
                            <span className={`status ${String(order.status).toLowerCase()}`}>
                              {order.status}
                            </span>
                          </p>
                        </div>
                      </div>

                      {table(
                        ["Product", "Quantity", "Unit price", "Line total"],
                        order.items || [],
                        item => (
                          <>
                            <td>{item.productName}</td>
                            <td>{item.quantity}</td>
                            <td>{money(item.unitPrice)}</td>
                            <td>{money(item.lineTotal)}</td>
                          </>
                        )
                      )}

                      <h4 style={{ marginTop: 16 }}>Payments</h4>
                      {table(
                        ["Payment ID", "Method", "Amount", "Payment status"],
                        order.payments || [],
                        payment => (
                          <>
                            <td>#{payment.paymentId}</td>
                            <td>{payment.paymentMethod}</td>
                            <td>{money(payment.amount)}</td>
                            <td>{payment.paymentStatus}</td>
                          </>
                        )
                      )}
                    </div>
                  ))}
                </>
              )}
            </section>
          )}

          <section className="panel">
            <div className="page-heading" style={{ marginBottom: 12 }}>
              <div>
                <h3>Customer performance</h3>
                <p className="muted">
                  {customerRows.length} of {(customerIntelligence.customers || []).length} customers
                </p>
              </div>
              <input
                type="search"
                value={customerSearch}
                onChange={event => setCustomerSearch(event.target.value)}
                placeholder="Search name, email or phone"
                style={{
                  width: 260,
                  maxWidth: "100%",
                  padding: "10px 12px",
                  border: "1px solid #dfe5ef",
                  borderRadius: 8,
                  outline: "none",
                  fontSize: 12
                }}
              />
            </div>

            {table(
              [
                "Customer",
                "Email",
                "Phone",
                "Total orders",
                "Total spent",
                "Customer type",
                "First purchase",
                "Latest purchase"
              ],
              customerRows,
              customer => (
                <>
                  <td>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => viewCustomerProfile(customer)}
                      style={{ padding: 0, fontWeight: 700 }}
                    >
                      {customer.customerName}
                    </button>
                  </td>
                  <td>{customer.email || "—"}</td>
                  <td>{customer.phone || "—"}</td>
                  <td>{customer.totalOrders}</td>
                  <td>{money(customer.totalSpent)}</td>
                  <td>
                    <span className={`status ${customer.customerType === "Repeat" ? "processing" : ""
                      }`}>
                      {customer.customerType}
                    </span>
                  </td>
                  <td>{formatDate(customer.firstPurchase)}</td>
                  <td>{formatDate(customer.latestPurchase)}</td>
                </>
              )
            )}
          </section>
        </div>
      );
    }

    // SALES ANALYTICS SECTION
    if (active === "Sales Analytics") {
      const totalTrendRevenue = salesTrend.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
      const totalTrendOrders = salesTrend.reduce((sum, row) => sum + Number(row.orders || 0), 0);
      const bestProduct = productPerformance[0];
      return (
        <div className="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">REVENUE & PRODUCT PERFORMANCE</p>
              <h2>Sales Analytics</h2>
              <p className="muted">Sales trends and product performance from recorded orders.</p>
            </div>
            <button className="refresh" onClick={loadData}><RefreshCw size={16} /> Refresh</button>
          </div>
          <div className="stats-grid">
            <StatCard icon={IndianRupee} label="Revenue in period" value={money(totalTrendRevenue)} note="Last 12 months with recorded sales" />
            <StatCard icon={ClipboardList} label="Orders in period" value={totalTrendOrders} note="Excludes cancelled orders" />
            <StatCard icon={TrendingUp} label="Average order value" value={money(totalTrendOrders ? totalTrendRevenue / totalTrendOrders : 0)} note="Revenue divided by orders" />
            <StatCard icon={Package} label="Top product" value={bestProduct?.product || "—"} note={bestProduct ? `${bestProduct.unitsSold} units sold` : "No sales recorded"} />
          </div>
          <section className="panel">
            <div className="panel-heading"><div><h3>Monthly revenue trend</h3><p>Revenue from non-cancelled orders</p></div><TrendingUp size={19} /></div>
            <div className="chart chart-tall">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={salesTrend} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₹${Number(v).toLocaleString("en-IN")}`} />
                  <Tooltip formatter={v => money(v)} />
                  <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#4567d7" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <div className="panel-heading"><div><h3>Top products</h3><p>Ranked by revenue across recorded orders</p></div><Package size={19} /></div>
            {table(["Product", "Units sold", "Revenue"], productPerformance, row => <><td>{row.product}</td><td>{row.unitsSold}</td><td>{money(row.revenue)}</td></>)}
          </section>
        </div>
      );
    }

    // INVENTORY INTELLIGENCE SECTION
    if (active === "Inventory") {
      const inv = inventoryInsights.summary || {};
      return (
        <div className="content">
          <div className="page-heading">
            <div><p className="eyebrow">STOCK CONTROL</p><h2>Inventory Intelligence</h2><p className="muted">Stock levels, inventory value and replenishment risks.</p></div>
            <button className="refresh" onClick={loadData}><RefreshCw size={16} /> Refresh</button>
          </div>
          <div className="stats-grid">
            <StatCard icon={Package} label="Products tracked" value={inv.totalProducts || 0} note="Active product catalogue" />
            <StatCard icon={Boxes} label="Units in stock" value={inv.totalUnits || 0} note="Current available quantity" />
            <StatCard icon={IndianRupee} label="Stock value" value={money(inv.stockValue)} note="Retail price × stock quantity" />
            <StatCard icon={AlertTriangle} label="Reorder risks" value={(inv.lowStock || 0) + (inv.outOfStock || 0)} note={`${inv.outOfStock || 0} out of stock · ${inv.lowStock || 0} low stock`} />
          </div>
          <section className="panel">
            <div className="panel-heading"><div><h3>Products needing attention</h3><p>Low stock means 1–5 units; out of stock means 0 units.</p></div><AlertTriangle size={19} /></div>
            {table(["Product", "Category", "Available stock", "Unit price", "Stock value", "Alert"], inventoryInsights.riskProducts || [], row => <><td>{row.product}</td><td>{row.category || "—"}</td><td>{row.stockQuantity}</td><td>{money(row.price)}</td><td>{money(row.stockValue)}</td><td><span className={`status ${Number(row.stockQuantity) === 0 ? "pending" : "processing"}`}>{Number(row.stockQuantity) === 0 ? "Out of stock" : "Low stock"}</span></td></>)}
          </section>
          <section className="panel">
            <div className="panel-heading"><div><h3>Full stock position</h3><p>Current quantities for every product</p></div><Boxes size={19} /></div>
            {table(["Product", "Category", "Price", "Available stock", "Stock value"], products, row => <><td>{row.productName}</td><td>{row.category || "—"}</td><td>{money(row.price)}</td><td>{row.stockQuantity}</td><td>{money(Number(row.price) * Number(row.stockQuantity))}</td></>)}
          </section>
        </div>
      );
    }

    // BUSINESS ACTION CENTER
    if (active === "Action Center") {
      const lowStockItems = inventoryInsights.riskProducts || [];
      const pendingOrders = orders.filter(order => order.status === "Pending");
      const outOfStockItems = lowStockItems.filter(item => Number(item.stockQuantity) === 0);
      const lowStockOnly = lowStockItems.filter(item => Number(item.stockQuantity) > 0);
      return (
        <div className="content">
          <div className="page-heading"><div><p className="eyebrow">OPERATIONAL PRIORITIES</p><h2>Business Action Center</h2><p className="muted">A live checklist generated from your current orders and inventory.</p></div><button className="refresh" onClick={loadData}><RefreshCw size={16} /> Refresh</button></div>
          <div className="stats-grid">
            <StatCard icon={AlertTriangle} label="Out of stock" value={outOfStockItems.length} note="Products unavailable to sell" />
            <StatCard icon={Boxes} label="Low stock" value={lowStockOnly.length} note="Five or fewer units remaining" />
            <StatCard icon={ClipboardList} label="Pending orders" value={pendingOrders.length} note="Orders awaiting processing" />
            <StatCard icon={Activity} label="Total action items" value={outOfStockItems.length + lowStockOnly.length + pendingOrders.length} note="Based on current database status" />
          </div>
          <section className="panel">
            <div className="panel-heading"><div><h3>Recommended actions</h3><p>Priorities based on current operational data</p></div><Activity size={19} /></div>
            {outOfStockItems.length === 0 && lowStockOnly.length === 0 && pendingOrders.length === 0 ? <p className="muted">No urgent actions detected. Your current orders and stock have no flagged issues.</p> : <div className="action-list">
              {outOfStockItems.map(item => <div className="action-row" key={`out-${item.productId}`}><AlertTriangle size={18} /><div><b>Restock {item.product}</b><p>Currently out of stock. Review replenishment before accepting new orders.</p></div><span className="status pending">Urgent</span></div>)}
              {lowStockOnly.map(item => <div className="action-row" key={`low-${item.productId}`}><Boxes size={18} /><div><b>Review stock for {item.product}</b><p>Only {item.stockQuantity} units remain. Consider a reorder.</p></div><span className="status processing">Review</span></div>)}
              {pendingOrders.slice(0, 10).map(order => <div className="action-row" key={`order-${order.orderId}`}><ClipboardList size={18} /><div><b>Process Order #{order.orderId}</b><p>{order.customer} · {money(order.totalAmount)} · {new Date(order.orderDate).toLocaleDateString("en-IN")}</p></div><button className="text-button" onClick={() => { setActive("Orders"); viewOrder(order.orderId); }}>View order</button></div>)}
            </div>}
          </section>
        </div>
      );
    }

    // PRODUCTS SECTION
    if (active === "Products") {
      return (
        <section className="panel standalone">
          <h3>Products</h3>
          <p className="muted">
            Product catalogue and stock.
          </p>

          {table(
            ["Product", "Category", "Price", "Stock"],
            products,
            r => (
              <>
                <td>{r.productName}</td>
                <td>{r.category || "—"}</td>
                <td>{money(r.price)}</td>
                <td>{r.stockQuantity}</td>
              </>
            )
          )}
        </section>
      );
    }

    // EMPLOYEES SECTION
    return (
      <section className="panel standalone">
        <h3>Employees</h3>
        <p className="muted">Employee directory.</p>

        {table(
          ["Name", "Job title", "Email", "Salary", "Hire date"],
          employees,
          r => (
            <>
              <td>{r.employeeName}</td>
              <td>{r.jobTitle || "—"}</td>
              <td>{r.email || "—"}</td>
              <td>{money(r.salary)}</td>
              <td>
                {r.hireDate
                  ? new Date(r.hireDate).toLocaleDateString("en-IN")
                  : "—"}
              </td>
            </>
          )
        )}
      </section>
    );
  };

  return (
    <div className="app-shell">

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">K</div>
          <div>
            <b>KarMart</b>
            <small>BUSINESS INTELLIGENCE</small>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={
                active === label
                  ? "nav-item active"
                  : "nav-item"
              }
              onClick={() => setActive(label)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <span className="online-dot"></span>
          MySQL database workspace
        </div>
      </aside>

      <main className="main-area">

        <header className="topbar">
          <span>
            KarMart <span className="slash">/</span> {active}
          </span>
          <div className="user-chip">K</div>
        </header>

        {loading ? (
          <div className="loading">
            Loading dashboard data…
          </div>
        ) : error ? (
          <div className="error-box">
            <b>Connection problem</b>
            <p>{error}</p>
            <button
              className="refresh"
              onClick={loadData}
            >
              Try again
            </button>
          </div>
        ) : (
          renderSection()
        )}

        <footer>
          KarMart – Business Intelligence &amp; Operations
          <span>React · Express · MySQL</span>
        </footer>

      </main>
    </div>
  );
}

export default App;