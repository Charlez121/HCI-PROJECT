const LOW_STOCK_LIMIT = 5;

const loginSection = document.getElementById("admin-login");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const dashboard = document.getElementById("admin-dashboard");
const message = document.getElementById("admin-message");

let salesChart = null;
let bestChart = null;

function createElement(tagName, className = "", text = "") {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

// A small photo beside the product name
function productLabel(productId, text) {
  const label = createElement("div", "admin-product");
  const path = getProductImage(Number(productId));
  if (path) {
    const image = createElement("img", "admin-thumb");
    image.src = imageUrl(path);
    image.alt = "";
    label.append(image);
  }
  label.append(createElement("span", "", text));
  return label;
}

function productCell(product) {
  const cell = createElement("td");
  cell.append(productLabel(product.id, product.name));
  return cell;
}

function showMessage(text) {
  message.textContent = text;
  setTimeout(() => {
    if (message.textContent === text) message.textContent = "";
  }, 4000);
}

function openDashboard() {
  loginSection.hidden = true;
  dashboard.hidden = false;
  renderDashboard();
}

// ---------- Sign in (the password is checked by api/admin.js on the server) ----------
const passwordInput = document.getElementById("admin-key");
const passwordToggle = document.getElementById("admin-key-toggle");
const loginButton = loginForm.querySelector(".account-btn");

async function adminRequest(method, body) {
  const response = await fetch("../api/admin", {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  // A plain file server has no /api, so it answers with something other than JSON.
  const data = await response.json().catch(() => ({ error: "Admin sign-in only works on the deployed site." }));
  return { ok: response.ok, ...data };
}

function showPassword(show) {
  passwordInput.type = show ? "text" : "password";
  passwordToggle.textContent = show ? "Hide" : "Show";
  passwordToggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
}

passwordToggle.addEventListener("click", () => showPassword(passwordInput.type === "password"));

async function logOut() {
  try {
    await adminRequest("DELETE");
  } catch {
    showMessage("Could not log out. Check your connection and try again.");
    return;
  }
  dashboard.hidden = true;
  loginSection.hidden = false;
  loginForm.reset();
  showPassword(false);
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  loginButton.disabled = true;
  loginButton.textContent = "Checking…";

  try {
    const result = await adminRequest("POST", { password: passwordInput.value });
    if (result.signedIn) {
      loginForm.reset();
      showPassword(false);
      openDashboard();
    } else {
      loginError.textContent = result.error || "Could not sign in.";
      passwordInput.select();
    }
  } catch {
    loginError.textContent = "Could not reach the server. Check your connection and try again.";
  }

  loginButton.disabled = false;
  loginButton.textContent = "Log in";
});

document.getElementById("admin-logout").addEventListener("click", logOut);

// ---------- Sidebar navigation: show one section at a time ----------
const ADMIN_VIEWS = ["dashboard", "orders", "products", "archive", "creators", "tools"];

function showView() {
  const hashView = location.hash.slice(1);
  const view = ADMIN_VIEWS.includes(hashView) ? hashView : "dashboard";

  document.querySelectorAll("[data-view]").forEach((section) => {
    section.hidden = section.dataset.view !== view;
  });

  document.querySelectorAll("[data-view-link]").forEach((link) => {
    const active = link.dataset.viewLink === view;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", showView);
showView();

function getOrderItems(order) {
  return Array.isArray(order.items) ? order.items : [];
}

function getOrderDateKey(order) {
  return typeof order.date === "string" ? order.date.slice(0, 10) : "";
}

function getRecentDays(count) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (count - index - 1));
    return date.toISOString().slice(0, 10);
  });
}

function renderDashboard() {
  const orders = getOrders();
  const products = getProducts();
  renderSummary(orders, products);
  renderSalesChart(orders);
  renderBestSellers(orders);
  renderOrders(orders);
  renderStockTable(products);
  renderArchiveTable(products);
  renderDesignSubmissions();
}

function renderSummary(orders, products) {
  document.getElementById("total-sales").textContent = peso(
    orders.reduce((sum, order) => sum + Number(order.total || 0), 0)
  );
  document.getElementById("total-orders").textContent = orders.length;
  document.getElementById("items-sold").textContent = orders.reduce(
    (sum, order) => sum + getOrderItems(order).reduce((itemSum, item) => itemSum + Number(item.qty || 0), 0),
    0
  );

  const lowProducts = products.filter(
    (product) => !product.archived && product.stock <= LOW_STOCK_LIMIT
  );
  document.getElementById("low-stock-count").textContent = lowProducts.length;
  const alertBox = document.getElementById("low-stock-alert");
  alertBox.hidden = lowProducts.length === 0;
  alertBox.textContent = lowProducts.length
    ? `Restock soon: ${lowProducts.map((product) => `${product.name} (${product.stock} left)`).join(", ")}`
    : "";
}

function renderSalesChart(orders) {
  const days = getRecentDays(30);
  const salesByDay = new Map(days.map((day) => [day, 0]));
  orders.forEach((order) => {
    const day = getOrderDateKey(order);
    if (salesByDay.has(day)) {
      salesByDay.set(day, salesByDay.get(day) + Number(order.total || 0));
    }
  });

  if (salesChart) salesChart.destroy();
  salesChart = new Chart(document.getElementById("sales-chart"), {
    type: "line",
    data: {
      labels: days.map((day) => day.slice(5)),
      datasets: [{
        label: "Sales (₱)",
        data: days.map((day) => salesByDay.get(day)),
        borderColor: "#111111",
        backgroundColor: "rgba(17, 17, 17, 0.08)",
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function renderBestSellers(orders) {
  const salesByProduct = new Map();
  orders.forEach((order) => {
    getOrderItems(order).forEach((item) => {
      const key = String(item.id);
      const existing = salesByProduct.get(key) || { name: item.name, sold: 0 };
      existing.sold += Number(item.qty || 0);
      salesByProduct.set(key, existing);
    });
  });

  const products = Array.from(salesByProduct.values()).sort((left, right) => right.sold - left.sold);
  document.getElementById("best-seller-name").textContent =
    products.length ? products[0].name : "No sales yet";
  document.getElementById("best-empty").hidden = products.length > 0;

  if (bestChart) bestChart.destroy();
  bestChart = new Chart(document.getElementById("best-chart"), {
    type: "bar",
    data: {
      labels: products.map((product) => product.name),
      datasets: [{
        label: "Units sold",
        data: products.map((product) => product.sold),
        backgroundColor: "#111111"
      }]
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  });
}

function emptyRow(text, columns) {
  const row = createElement("tr");
  const cell = createElement("td", "", text);
  cell.colSpan = columns;
  row.append(cell);
  return row;
}

function renderOrders(orders) {
  const tableBody = document.getElementById("orders-body");
  tableBody.replaceChildren();

  const newestFirst = [...orders].sort((left, right) => {
    const leftDate = new Date(left.date).getTime();
    const rightDate = new Date(right.date).getTime();
    const leftHasDate = Number.isFinite(leftDate);
    const rightHasDate = Number.isFinite(rightDate);

    if (leftHasDate !== rightHasDate) return leftHasDate ? -1 : 1;
    if (!leftHasDate) return 0;
    return rightDate - leftDate;
  });
  if (newestFirst.length === 0) {
    tableBody.append(emptyRow("No orders yet.", 8));
    return;
  }

  newestFirst.forEach((order) => {
    const items = getOrderItems(order);
    const shipping = order.shipping;
    const status = ORDER_STEPS.includes(order.status) ? order.status : ORDER_STEPS[0];
    const customerCell = createElement("td", "admin-wrap-cell");
    customerCell.append(
      createElement("div", "", order.customerName || "Customer"),
      createElement("div", "admin-sub", `${order.email || ""}${order.phone ? `, ${order.phone}` : ""}`)
    );
    if (shipping) {
      customerCell.append(createElement(
        "div",
        "admin-sub",
        `${shipping.address}, Brgy. ${shipping.barangay}, ${shipping.city}, ${shipping.province} ${shipping.postalCode}`
      ));
      if (shipping.notes) {
        customerCell.append(createElement("div", "admin-sub", `Note: ${shipping.notes}`));
      }
    }

    const paymentCell = createElement("td", "admin-wrap-cell");
    if (order.payment) {
      paymentCell.append(createElement("div", "", order.payment.method || "-"));
      if (order.payment.reference) {
        paymentCell.append(createElement("div", "admin-sub", `Ref: ${order.payment.reference}`));
      }
    } else {
      paymentCell.textContent = "-";
    }

    const itemsCell = createElement("td", "admin-wrap-cell");
    itemsCell.append(...items.map((item) => productLabel(item.id, describeOrderItem(item))));
    const date = new Date(order.date);
    const dateText = Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleDateString();
    const actionCell = createElement("td");
    const statusIndex = ORDER_STEPS.indexOf(status);
    if (statusIndex < ORDER_STEPS.length - 1) {
      const nextStatus = ORDER_STEPS[statusIndex + 1];
      const advanceButton = createElement("button", "admin-btn", `Mark ${nextStatus}`);
      advanceButton.addEventListener("click", () => advanceOrder(order.id));
      actionCell.append(advanceButton);
    } else {
      actionCell.textContent = "—";
    }

    const statusCell = createElement("td");
    const statusClass = status === "Pending" || status === "Completed"
      ? ""
      : "status-progress";
    statusCell.append(createElement("span", `status ${statusClass}`.trim(), status));

    const row = createElement("tr");
    row.append(
      createElement("td", "", `#${order.id}`),
      createElement("td", "", dateText),
      customerCell,
      itemsCell,
      createElement("td", "", peso(order.total)),
      paymentCell,
      statusCell,
      actionCell
    );
    tableBody.append(row);
  });
}

function stockStatus(stock) {
  if (stock === 0) return { label: "Out of stock", css: "status-out" };
  if (stock <= LOW_STOCK_LIMIT) return { label: "Low stock", css: "status-low" };
  return { label: "In stock", css: "status-ok" };
}

function renderStockTable(products) {
  const activeProducts = products.filter((product) => !product.archived);
  const tableBody = document.getElementById("stock-body");
  tableBody.replaceChildren();

  if (activeProducts.length === 0) {
    tableBody.append(emptyRow("No products on sale.", 6));
    return;
  }

  activeProducts.forEach((product) => {
    const status = stockStatus(product.stock);
    const statusCell = createElement("td");
    statusCell.append(createElement("span", `status ${status.css}`, status.label));

    const sizeInputs = getProductSizes(product.id).map((size) => {
      const label = createElement("label", "size-stock", size);
      const input = createElement("input", "stock-input");
      input.type = "number";
      input.min = "0";
      input.step = "1";
      input.value = product.sizeStock[size];
      input.dataset.size = size;
      input.setAttribute("aria-label", `Size ${size} stock for ${product.name}`);
      label.append(input);
      return label;
    });

    const saveButton = createElement("button", "admin-btn", "Save");
    saveButton.addEventListener("click", () => updateStock(product.id,
      Object.fromEntries(sizeInputs.map((label) => {
        const input = label.querySelector("input");
        return [input.dataset.size, input.value === "" ? NaN : Number(input.value)];
      }))));
    const archiveButton = createElement("button", "admin-btn admin-btn-danger", "Archive");
    archiveButton.addEventListener("click", () => archiveProduct(product));

    const actionsCell = createElement("td", "admin-actions");
    actionsCell.append(...sizeInputs, saveButton, archiveButton);
    const row = createElement("tr");
    row.append(
      productCell(product),
      createElement("td", "", product.category),
      createElement("td", "", peso(product.price)),
      createElement("td", "", product.stock),
      statusCell,
      actionsCell
    );
    tableBody.append(row);
  });
}

function renderArchiveTable(products) {
  const archivedProducts = products.filter((product) => product.archived);
  const tableBody = document.getElementById("archive-body");
  tableBody.replaceChildren();

  if (archivedProducts.length === 0) {
    tableBody.append(emptyRow("Nothing archived yet.", 5));
    return;
  }

  archivedProducts.forEach((product) => {
    const restoreButton = createElement("button", "admin-btn", "Restore");
    restoreButton.addEventListener("click", () => restoreProduct(product.id));
    const actionsCell = createElement("td", "admin-actions");
    actionsCell.append(restoreButton);
    const archivedDate = product.archivedAt ? new Date(product.archivedAt).toLocaleDateString() : "—";
    const row = createElement("tr");
    row.append(
      productCell(product),
      createElement("td", "", product.category),
      createElement("td", "", peso(product.price)),
      createElement("td", "", archivedDate),
      actionsCell
    );
    tableBody.append(row);
  });
}

function renderDesignSubmissions() {
  const tableBody = document.getElementById("design-submissions-body");
  const submissions = getDesignSubmissions();
  tableBody.replaceChildren();

  if (submissions.length === 0) {
    tableBody.append(emptyRow("No creator design submissions yet.", 6));
    return;
  }

  submissions.forEach((submission) => {
    const designerCell = createElement("td", "admin-wrap-cell");
    designerCell.append(
      createElement("div", "", submission.name),
      createElement("div", "admin-sub", submission.email)
    );

    const conceptCell = createElement("td", "admin-wrap-cell");
    conceptCell.append(
      createElement("strong", "", submission.title),
      createElement("div", "admin-sub", submission.description)
    );

    const linkCell = createElement("td");
    if (submission.designUrl) {
      try {
        const designUrl = new URL(submission.designUrl);
        if (designUrl.protocol === "https:" || designUrl.protocol === "http:") {
          const link = createElement("a", "", "Open design");
          link.href = designUrl.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          linkCell.append(link);
        } else {
          linkCell.textContent = "Invalid link";
        }
      } catch {
        linkCell.textContent = "Invalid link";
      }
    } else {
      linkCell.textContent = "—";
    }

    const submittedDate = new Date(submission.submittedAt);
    const dateText = Number.isNaN(submittedDate.getTime())
      ? "Unknown"
      : submittedDate.toLocaleDateString();
    const status = submission.status === "Reviewed" ? "Reviewed" : "New";
    const statusCell = createElement("td");
    statusCell.append(createElement(
      "span",
      status === "New" ? "status status-low" : "status status-ok",
      status
    ));
    const actionCell = createElement("td");
    if (status === "New") {
      const reviewButton = createElement("button", "admin-btn", "Mark reviewed");
      reviewButton.addEventListener("click", () => markDesignSubmissionReviewed(submission.id));
      actionCell.append(reviewButton);
    } else {
      actionCell.textContent = "—";
    }

    const row = createElement("tr");
    row.append(
      createElement("td", "", dateText),
      designerCell,
      conceptCell,
      linkCell,
      statusCell,
      actionCell
    );
    tableBody.append(row);
  });
}

function markDesignSubmissionReviewed(submissionId) {
  const submissions = getDesignSubmissions();
  const submission = submissions.find((item) => String(item.id) === String(submissionId));
  if (!submission) {
    showMessage("That design submission could not be found.");
    return;
  }

  submission.status = "Reviewed";
  saveDesignSubmissions(submissions);
  renderDesignSubmissions();
  showMessage(`"${submission.title}" marked reviewed.`);
}

function updateStock(productId, sizeStock) {
  if (Object.values(sizeStock).some((count) => !Number.isInteger(count) || count < 0)) {
    showMessage("Stock must be a whole number greater than or equal to zero.");
    return;
  }

  const products = getProducts();
  const product = products.find((savedProduct) => savedProduct.id === productId);
  if (!product) {
    showMessage("That product could not be found.");
    return;
  }
  const stock = Object.values(sizeStock).reduce((sum, count) => sum + count, 0);
  product.sizeStock = sizeStock;
  product.stock = stock;

  if (stock === 0) {
    product.archived = true;
    product.archivedAt = new Date().toISOString();
    saveProducts(products);
    renderDashboard();
    showMessage(`${product.name} is now out of stock and was automatically removed from the shop.`);
    return;
  }

  saveProducts(products);
  renderDashboard();
  showMessage("Stock updated.");
}

function archiveProduct(product) {
  if (!confirm(`Archive "${product.name}"? You can restore it later.`)) return;

  const products = getProducts();
  const savedProduct = products.find((item) => item.id === product.id);
  if (!savedProduct) {
    showMessage("That product could not be found.");
    return;
  }
  savedProduct.archived = true;
  savedProduct.archivedAt = new Date().toISOString();
  saveProducts(products);
  renderDashboard();
  showMessage(`${product.name} was archived.`);
}

function restoreProduct(productId) {
  const products = getProducts();
  const product = products.find((savedProduct) => savedProduct.id === productId);
  if (!product) {
    showMessage("That product could not be found.");
    return;
  }
  product.archived = false;
  delete product.archivedAt;
  saveProducts(products);
  renderDashboard();
  showMessage(`${product.name} was restored.`);
}

function advanceOrder(orderId) {
  const orders = getOrders();
  const order = orders.find((savedOrder) => String(savedOrder.id) === String(orderId));
  if (!order) {
    showMessage("That order could not be found.");
    return;
  }

  const currentIndex = ORDER_STEPS.indexOf(order.status);
  const nextIndex = currentIndex < 0 ? 1 : currentIndex + 1;
  if (nextIndex >= ORDER_STEPS.length) {
    showMessage("That order is already completed.");
    return;
  }

  order.status = ORDER_STEPS[nextIndex];
  saveOrders(orders);
  renderDashboard();
  showMessage(`Order #${order.id} is now ${order.status}.`);
}

function createDemoOrder(product, date, index, existingOrderIds) {
  let orderId;
  do {
    orderId = String(Math.floor(100000 + Math.random() * 900000));
  } while (existingOrderIds.has(orderId));
  existingOrderIds.add(orderId);

  const qty = (index % 3) + 1;
  const paymentMethod = index % 2 === 0 ? "Cash on Delivery" : "GCash";
  return {
    id: orderId,
    date: date.toISOString(),
    customerName: `Demo Customer ${index + 1}`,
    email: "demo-customer@example.test",
    phone: "09123456789",
    shipping: {
      fullName: `Demo Customer ${index + 1}`,
      phone: "09123456789",
      address: "123 Demo Street",
      barangay: "Sample",
      city: "Quezon City",
      province: "Metro Manila",
      postalCode: "1100",
      notes: ""
    },
    payment: {
      method: paymentMethod,
      reference: paymentMethod === "GCash" ? `DEMO${String(index + 1).padStart(6, "0")}` : ""
    },
    items: [{ id: product.id, name: product.name, price: product.price, qty, size: "" }],
    total: product.price * qty,
    status: ORDER_STEPS[index % ORDER_STEPS.length]
  };
}

function loadDemoData() {
  const products = getProducts();
  if (products.length === 0) {
    showMessage("Demo data could not be loaded because there are no products.");
    return;
  }

  const existingOrderIds = new Set(getOrders().map((order) => String(order.id)));
  const now = new Date();
  const demoOrders = Array.from({ length: 30 }, (_, index) => {
    const orderDate = new Date(now);
    orderDate.setDate(now.getDate() - (29 - index));
    orderDate.setHours(12, 0, 0, 0);
    return createDemoOrder(products[index % products.length], orderDate, index, existingOrderIds);
  });

  const exampleStockLevels = [12, 7, 3, 0, 2];
  products.forEach((product, index) => {
    product.stock = exampleStockLevels[index % exampleStockLevels.length];
  });

  saveProducts(products);
  saveOrders([...getOrders(), ...demoOrders]);
  renderDashboard();
  showMessage("30 days of demo orders and example stock levels loaded. Existing orders were kept.");
}

function resetShopData() {
  const confirmed = confirm(
    "Reset shop data? This clears orders, stock changes, wishlists, saved addresses and carts. Customer accounts will be kept."
  );
  if (!confirmed) return;

  saveProducts(JSON.parse(JSON.stringify(defaultProducts)));
  saveOrders([]);
  ["wishlist", "addresses", "cart"].forEach((key) => localStorage.removeItem(key));
  renderDashboard();
  showMessage("Shop data reset. Customer accounts were kept.");
}

document.getElementById("load-demo").addEventListener("click", loadDemoData);
document.getElementById("reset-shop").addEventListener("click", resetShopData);

// Stay signed in after a refresh, until the 2-hour session ends.
adminRequest("GET")
  .then((result) => { if (result.signedIn) openDashboard(); })
  .catch(() => {});
