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

// Everything the admin sees comes from the server; these keys are refreshed after each change.
const ADMIN_DATA_KEYS = ["products", "orders", "designSubmissions", "customers", "reviews", "newsletter"];

// Loads every order, product, customer, review, design submission and newsletter sign-up from the server, then draws the dashboard.
async function openDashboard() {
  try {
    Object.assign(URBN, await api("admin/data"));
  } catch (error) {
    loginError.textContent = error.message;
    return;
  }
  loginSection.hidden = true;
  dashboard.hidden = false;
  renderDashboard();
}

// Runs an admin change on the server, puts what it sends back into the page and redraws.
async function adminChange(path, method, body) {
  try {
    const result = await api(path, { method, body });
    ADMIN_DATA_KEYS.forEach((key) => {
      if (result[key]) URBN[key] = result[key];
    });
    renderDashboard();
    return result;
  } catch (error) {
    showMessage(error.message);
    return null;
  }
}

// ---------- Sign in (the password is checked by backend/admin-auth.js on the server) ----------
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
  const data = await response.json().catch(() => ({ error: "The server is not running. Start it with “npm start” in the backend folder." }));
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
  ["orders", "designSubmissions", "customers", "newsletter"].forEach((key) => { URBN[key] = []; });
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
      await openDashboard();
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
const ADMIN_VIEWS = ["dashboard", "orders", "products", "archive", "customers", "reviews", "creators", "newsletter", "tools"];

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
  renderCustomers();
  renderReviews();
  renderNewsletter();
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleDateString();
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
  const reviews = URBN.reviews || [];
  document.getElementById("customer-count").textContent = (URBN.customers || []).length;
  document.getElementById("average-rating").textContent = reviews.length
    ? `${(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1)} ★`
    : "No reviews";
  document.getElementById("new-designs-count").textContent =
    getDesignSubmissions().filter((submission) => submission.status !== "Reviewed").length;
  document.getElementById("newsletter-count").textContent = (URBN.newsletter || []).length;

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
    tableBody.append(emptyRow("No products on sale.", 7));
    return;
  }

  // Every size used by any product, in order, so each size keeps its own column in every row.
  const allSizes = [];
  activeProducts.forEach((product) => getProductSizes(product.id).forEach((size) => {
    if (!allSizes.includes(size)) allSizes.push(size);
  }));

  activeProducts.forEach((product) => {
    const status = stockStatus(product.stock);
    const statusCell = createElement("td");
    statusCell.append(createElement("span", `status ${status.css}`, status.label));

    // One small box per size: the size on top, the count underneath.
    const inputs = getProductSizes(product.id).map((size) => {
      const input = createElement("input", "stock-input");
      input.type = "number";
      input.min = "0";
      input.step = "1";
      input.inputMode = "numeric";
      input.value = product.sizeStock[size] ?? 0;
      input.dataset.size = size;
      input.dataset.saved = input.value;
      input.setAttribute("aria-label", `Size ${size} stock for ${product.name}`);
      return input;
    });

    const sizeGrid = createElement("div", "size-stock-grid");
    sizeGrid.style.gridTemplateColumns = `repeat(${allSizes.length}, 52px)`;
    inputs.forEach((input) => {
      const cell = createElement("label", "size-stock");
      cell.style.gridColumn = allSizes.indexOf(input.dataset.size) + 1;
      cell.append(createElement("span", "size-stock-label", input.dataset.size), input);
      sizeGrid.append(cell);
    });
    const sizeCell = createElement("td");
    sizeCell.append(sizeGrid);

    const totalCell = createElement("td", "stock-total", product.stock);

    const saveButton = createElement("button", "admin-btn admin-btn-primary", "Save");
    saveButton.disabled = true;

    // Show the new total, mark sold-out sizes, and only allow Save once something changed.
    const refresh = () => {
      let total = 0;
      inputs.forEach((input) => {
        const count = Number(input.value);
        input.classList.toggle("is-empty", input.value !== "" && count === 0);
        input.classList.toggle("is-changed", input.value !== input.dataset.saved);
        if (Number.isFinite(count)) total += count;
      });
      totalCell.textContent = total;
      saveButton.disabled = inputs.every((input) => input.value === input.dataset.saved);
    };
    inputs.forEach((input) => {
      input.addEventListener("input", refresh);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !saveButton.disabled) saveButton.click();
      });
    });
    refresh();

    saveButton.addEventListener("click", () => updateStock(product.id,
      Object.fromEntries(inputs.map((input) =>
        [input.dataset.size, input.value === "" ? NaN : Number(input.value)]))));
    const archiveButton = createElement("button", "admin-btn admin-btn-danger", "Archive");
    archiveButton.addEventListener("click", () => archiveProduct(product));

    const actionsCell = createElement("td");
    const actions = createElement("div", "admin-actions");
    actions.append(saveButton, archiveButton);
    actionsCell.append(actions);

    const row = createElement("tr");
    row.append(
      productCell(product),
      createElement("td", "admin-category", product.category),
      createElement("td", "", peso(product.price)),
      sizeCell,
      totalCell,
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

function renderCustomers() {
  const tableBody = document.getElementById("customers-body");
  const customers = URBN.customers || [];
  tableBody.replaceChildren();
  if (customers.length === 0) {
    tableBody.append(emptyRow("No customer accounts yet.", 6));
    return;
  }

  customers.forEach((customer) => {
    const row = createElement("tr");
    row.append(
      createElement("td", "", formatDate(customer.joinedAt)),
      createElement("td", "", `${customer.firstName} ${customer.lastName}`),
      createElement("td", "", customer.email),
      createElement("td", "", customer.phone || "—"),
      createElement("td", "", customer.orderCount),
      createElement("td", "", peso(customer.totalSpent))
    );
    tableBody.append(row);
  });
}

function renderReviews() {
  const tableBody = document.getElementById("reviews-body");
  const reviews = URBN.reviews || [];
  tableBody.replaceChildren();
  if (reviews.length === 0) {
    tableBody.append(emptyRow("No reviews yet.", 6));
    return;
  }

  reviews.forEach((review) => {
    const productCellElement = createElement("td");
    productCellElement.append(productLabel(review.productId, review.productName));
    const ratingCell = createElement("td", "", `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}`);
    ratingCell.setAttribute("aria-label", `${review.rating} out of 5 stars`);
    const deleteButton = createElement("button", "admin-btn admin-btn-danger", "Delete");
    deleteButton.addEventListener("click", () => deleteReview(review));
    const actionCell = createElement("td");
    actionCell.append(deleteButton);

    const row = createElement("tr");
    row.append(
      createElement("td", "", formatDate(review.date)),
      productCellElement,
      createElement("td", "", review.name),
      ratingCell,
      createElement("td", "admin-wrap-cell", review.comment),
      actionCell
    );
    tableBody.append(row);
  });
}

function renderNewsletter() {
  const tableBody = document.getElementById("newsletter-body");
  const signups = URBN.newsletter || [];
  tableBody.replaceChildren();
  if (signups.length === 0) {
    tableBody.append(emptyRow("No newsletter sign-ups yet.", 3));
    return;
  }

  signups.forEach((signup) => {
    const removeButton = createElement("button", "admin-btn admin-btn-danger", "Remove");
    removeButton.addEventListener("click", () => removeNewsletterSignup(signup.email));
    const actionCell = createElement("td");
    actionCell.append(removeButton);
    const row = createElement("tr");
    row.append(
      createElement("td", "", formatDate(signup.joinedAt)),
      createElement("td", "", signup.email),
      actionCell
    );
    tableBody.append(row);
  });
}

async function deleteReview(review) {
  if (!confirm(`Delete ${review.name}'s review of "${review.productName}"? This cannot be undone.`)) return;
  if (await adminChange(`admin/reviews/${review.id}`, "DELETE")) showMessage("Review deleted.");
}

async function removeNewsletterSignup(emailAddress) {
  if (!confirm(`Remove ${emailAddress} from the newsletter list?`)) return;
  if (await adminChange(`admin/newsletter/${encodeURIComponent(emailAddress)}`, "DELETE")) {
    showMessage(`${emailAddress} was removed from the newsletter.`);
  }
}

async function markDesignSubmissionReviewed(submissionId) {
  const submission = getDesignSubmissions().find((item) => String(item.id) === String(submissionId));
  if (await adminChange(`admin/design-submissions/${submissionId}`, "PATCH")) {
    showMessage(`"${submission?.title || "Design"}" marked reviewed.`);
  }
}

async function updateStock(productId, sizeStock) {
  if (Object.values(sizeStock).some((count) => !Number.isInteger(count) || count < 0)) {
    showMessage("Stock must be a whole number greater than or equal to zero.");
    return;
  }

  const wasArchived = getProducts().find((product) => product.id === productId)?.archived;
  if (!(await adminChange(`admin/products/${productId}`, "PATCH", { sizeStock }))) return;
  const product = getProducts().find((item) => item.id === productId);
  showMessage(product?.archived && !wasArchived
    ? `${product.name} is now out of stock and was automatically removed from the shop.`
    : "Stock updated.");
}

async function archiveProduct(product) {
  if (!confirm(`Archive "${product.name}"? You can restore it later.`)) return;
  if (await adminChange(`admin/products/${product.id}`, "PATCH", { archived: true })) {
    showMessage(`${product.name} was archived.`);
  }
}

async function restoreProduct(productId) {
  const product = getProducts().find((item) => item.id === productId);
  if (await adminChange(`admin/products/${productId}`, "PATCH", { archived: false })) {
    showMessage(`${product?.name || "Product"} was restored.`);
  }
}

async function advanceOrder(orderId) {
  const result = await adminChange(`admin/orders/${orderId}`, "PATCH");
  if (result) showMessage(`Order #${orderId} is now ${result.status}.`);
}

async function loadDemoData() {
  if (await adminChange("admin/demo", "POST")) {
    showMessage("30 days of demo orders and example stock levels loaded. Existing orders were kept.");
  }
}

async function resetShopData() {
  const confirmed = confirm(
    "Reset shop data? This clears all orders, stock changes and saved addresses, plus this browser's wishlist and cart. Customer accounts and reviews will be kept."
  );
  if (!confirmed) return;

  if (await adminChange("admin/reset", "POST")) {
    ["wishlist", "cart"].forEach((key) => localStorage.removeItem(key));
    showMessage("Shop data reset. Customer accounts were kept.");
  }
}

document.getElementById("load-demo").addEventListener("click", loadDemoData);
document.getElementById("reset-shop").addEventListener("click", resetShopData);

// Stay signed in after a refresh, until the 2-hour session ends.
adminRequest("GET")
  .then((result) => { if (result.signedIn) openDashboard(); })
  .catch(() => {});
