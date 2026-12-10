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

// A small photo beside the product name, with an optional grey line under the name
function productLabel(productId, text, detail = "") {
  const label = createElement("div", "admin-product");
  const path = getProductImage(Number(productId));
  if (path) {
    const image = createElement("img", "admin-thumb");
    image.src = imageUrl(path);
    image.alt = "";
    label.append(image);
  }
  if (detail) {
    const lines = createElement("div", "admin-product-lines");
    lines.append(createElement("div", "", text), createElement("div", "admin-sub admin-category", detail));
    label.append(lines);
  } else {
    label.append(createElement("span", "", text));
  }
  return label;
}

function productCell(product, detail = "") {
  const cell = createElement("td");
  cell.append(productLabel(product.id, product.name, detail));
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
// Problems are shown at the top of the page, or with showError (the product form shows its own).
async function adminChange(path, method, body, showError = showMessage) {
  try {
    const result = await api(path, { method, body });
    ADMIN_DATA_KEYS.forEach((key) => {
      if (result[key]) URBN[key] = result[key];
    });
    renderDashboard();
    return result;
  } catch (error) {
    showError(error.message);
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
  // Cancelled orders are listed under Orders but are not counted as sales.
  const sales = orders.filter((order) => order.status !== "Cancelled");
  const products = getProducts();
  renderSummary(sales, products);
  renderSalesChart(sales);
  renderBestSellers(sales);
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
    getDesignSubmissions().filter((submission) => submission.status === "New").length;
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
    const cancelled = order.status === "Cancelled";
    const status = cancelled || ORDER_STEPS.includes(order.status) ? order.status : ORDER_STEPS[0];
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
    if (!cancelled && statusIndex < ORDER_STEPS.length - 1) {
      const nextStatus = ORDER_STEPS[statusIndex + 1];
      const advanceButton = createElement("button", "admin-btn", `Mark ${nextStatus}`);
      advanceButton.addEventListener("click", () => advanceOrder(order.id));
      actionCell.append(advanceButton);
    } else {
      actionCell.textContent = "—";
    }

    const statusCell = createElement("td");
    const statusClass = cancelled ? "status-out"
      : status === "Pending" || status === "Completed" ? "" : "status-progress";
    statusCell.append(createElement("span", `status ${statusClass}`.trim(), status));
    // Who cancelled, when, and the reason the customer gave
    if (cancelled) {
      statusCell.className = "admin-wrap-cell";
      statusCell.append(
        createElement("div", "admin-sub",
          `By the customer${order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ""}`),
        createElement("div", "admin-sub", `Reason: ${order.cancelReason || "Not given"}`)
      );
    }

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
    tableBody.append(emptyRow("No products on sale.", 5));
    return;
  }

  activeProducts.forEach((product) => {
    const status = stockStatus(product.stock);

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

    // The product's own sizes, starting from the left (the plus-size cut starts at L).
    const sizeGrid = createElement("div", "size-stock-grid");
    inputs.forEach((input) => {
      const cell = createElement("label", "size-stock");
      cell.append(createElement("span", "size-stock-label", input.dataset.size), input);
      sizeGrid.append(cell);
    });
    const sizeCell = createElement("td");
    sizeCell.append(sizeGrid);

    // The total pieces, with the stock status under it
    const totalNumber = createElement("span", "stock-total", product.stock);
    const totalStack = createElement("div", "stock-summary");
    totalStack.append(totalNumber, createElement("span", `status ${status.css}`, status.label));
    const totalCell = createElement("td");
    totalCell.append(totalStack);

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
      totalNumber.textContent = total;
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
    const editButton = createElement("button", "admin-btn", "Edit");
    editButton.setAttribute("aria-label", `Edit ${product.name}`);
    editButton.addEventListener("click", () => openProductForm(product));
    const archiveButton = createElement("button", "admin-btn admin-btn-danger", "Archive");
    archiveButton.addEventListener("click", () => archiveProduct(product));

    const actionsCell = createElement("td");
    const actions = createElement("div", "admin-actions");
    actions.append(saveButton, editButton, archiveButton);
    actionsCell.append(actions);

    const row = createElement("tr");
    row.append(
      productCell(product, product.category),
      createElement("td", "", peso(product.price)),
      sizeCell,
      totalCell,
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

const DESIGN_STATUS_STYLES = {
  New: "status-low",
  Reviewed: "status-progress",
  Accepted: "status-ok",
  Declined: "status-out"
};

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
    const status = DESIGN_STATUS_STYLES[submission.status] ? submission.status : "New";
    const statusCell = createElement("td");
    statusCell.append(createElement("span", `status ${DESIGN_STATUS_STYLES[status]}`, status));
    const actionCell = createElement("td");
    // Designs still waiting for the seller's decision ("Reviewed" is from before Accept and Decline existed)
    if (status === "New" || status === "Reviewed") {
      const acceptButton = createElement("button", "admin-btn admin-btn-primary", "Accept");
      acceptButton.addEventListener("click", () => decideDesign(submission, "Accepted"));
      const declineButton = createElement("button", "admin-btn admin-btn-danger", "Decline");
      declineButton.addEventListener("click", () => decideDesign(submission, "Declined"));
      const actions = createElement("div", "admin-actions");
      actions.append(acceptButton, declineButton);
      actionCell.append(actions);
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

// Accepted: URBN will buy the design and produce it. Declined: it will not.
async function decideDesign(submission, status) {
  const accepting = status === "Accepted";
  const question = accepting
    ? `Accept "${submission.title}" by ${submission.name}? This means URBN will buy and produce this design.`
    : `Decline "${submission.title}" by ${submission.name}?`;
  if (!confirm(question)) return;
  if (await adminChange(`admin/design-submissions/${submission.id}`, "PATCH", { status })) {
    showMessage(accepting
      ? `"${submission.title}" was accepted. Email ${submission.email} to arrange buying the design.`
      : `"${submission.title}" was declined.`);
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
    "Reset shop data? This clears all orders and saved addresses, puts the 15 starting products back as they were, and empties this browser's wishlist and cart. Customer accounts, reviews and products you added will be kept."
  );
  if (!confirmed) return;

  if (await adminChange("admin/reset", "POST")) {
    ["wishlist", "cart"].forEach((key) => localStorage.removeItem(key));
    showMessage("Shop data reset. Customer accounts were kept.");
  }
}

// ---------- Add or edit a product ----------
const productDialog = document.getElementById("product-dialog");
const productForm = document.getElementById("product-form");
const productFormError = document.getElementById("product-form-error");
const productSaveButton = document.getElementById("product-save");
const productFields = {
  name: document.getElementById("product-name"),
  category: document.getElementById("product-category"),
  price: document.getElementById("product-price"),
  description: document.getElementById("product-description")
};
const photoInput = document.getElementById("product-photo");
const photoPreview = document.getElementById("product-photo-preview");
let editingProduct = null; // the product being edited, or null while adding one
let chosenPhoto = null;    // the photo picked in the form, made small, as a JPEG data URL

const showProductFormError = (text) => { productFormError.textContent = text; };

function showPhotoPreview(source, description) {
  photoPreview.hidden = !source;
  if (source) photoPreview.src = source;
  else photoPreview.removeAttribute("src");
  photoPreview.alt = source ? description : "";
}

// The photo the form starts with: the product's current one, or none for a new product.
function showCurrentPhoto() {
  const current = editingProduct ? getProductImage(editingProduct.id) : "";
  showPhotoPreview(current ? imageUrl(current) : "", "Current photo");
}

// Makes a photo at most 1000 pixels on its longest side and saves it as a JPEG,
// so it uploads quickly and stays small in the database.
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const address = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(address);
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff"; // see-through parts of a PNG become white
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    image.onerror = () => {
      URL.revokeObjectURL(address);
      reject(new Error("That file could not be opened as a photo. Please choose a JPG, PNG or WebP image."));
    };
    image.src = address;
  });
}

// One box per size for a new product; numbers already typed stay when the category changes.
function drawStockInputs(category) {
  const grid = document.getElementById("product-stock");
  const typed = Object.fromEntries([...grid.querySelectorAll("input")].map((input) => [input.dataset.size, input.value]));
  const sizes = sizesForCategory(category);
  grid.replaceChildren(...sizes.map((size) => {
    const input = createElement("input", "stock-input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.inputMode = "numeric";
    input.value = typed[size] ?? "0";
    input.dataset.size = size;
    input.setAttribute("aria-label", `Size ${size} stock`);
    const cell = createElement("label", "size-stock");
    cell.append(createElement("span", "size-stock-label", size), input);
    return cell;
  }));
}

function openProductForm(product = null) {
  editingProduct = product;
  chosenPhoto = null;
  productForm.reset();
  productFormError.textContent = "";
  document.getElementById("product-dialog-title").textContent = product ? "Edit product" : "Add product";
  productSaveButton.textContent = product ? "Save changes" : "Add product";
  document.getElementById("product-photo-note").textContent = product
    ? "Choose a new photo only if you want to replace this one."
    : "JPG, PNG or WebP. Big photos are made smaller before they are saved.";

  // An existing product's stock is changed in the table, so only a new product asks for it here.
  document.getElementById("product-stock-field").hidden = Boolean(product);
  document.getElementById("product-stock").replaceChildren();
  if (product) {
    productFields.name.value = product.name;
    productFields.category.value = product.category;
    productFields.price.value = product.price;
    productFields.description.value = getProductDescription(product.id);
  } else {
    drawStockInputs(productFields.category.value);
  }
  showCurrentPhoto();
  productDialog.showModal();
  productFields.name.focus();
}

photoInput.addEventListener("change", async () => {
  productFormError.textContent = "";
  chosenPhoto = null;
  const file = photoInput.files[0];
  if (!file) {
    showCurrentPhoto();
    return;
  }
  productSaveButton.disabled = true;
  try {
    chosenPhoto = await shrinkPhoto(file);
    showPhotoPreview(chosenPhoto, "New photo");
  } catch (error) {
    photoInput.value = "";
    showCurrentPhoto();
    productFormError.textContent = error.message;
  }
  productSaveButton.disabled = false;
});

productFields.category.addEventListener("change", () => {
  if (!editingProduct) drawStockInputs(productFields.category.value);
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  productFormError.textContent = "";
  const body = {
    name: productFields.name.value.trim(),
    category: productFields.category.value,
    price: Number(productFields.price.value),
    description: productFields.description.value.trim()
  };

  // The server checks all of this too; checking here first shows mistakes before anything is sent.
  let problem = "";
  if (!body.name) problem = "Please fill in the product name.";
  else if (productFields.price.value === "" || !(body.price >= 1 && body.price <= 1000000)) {
    problem = "Enter a price from ₱1 to ₱1,000,000.";
  } else if (!body.description) problem = "Please fill in the description.";
  else if (!editingProduct && !chosenPhoto) problem = "Please choose a photo.";
  else if (!editingProduct) {
    body.sizeStock = Object.fromEntries([...document.querySelectorAll("#product-stock input")]
      .map((input) => [input.dataset.size, input.value === "" ? NaN : Number(input.value)]));
    const counts = Object.values(body.sizeStock);
    if (counts.some((count) => !Number.isInteger(count) || count < 0)) {
      problem = "Stock must be a whole number greater than or equal to zero.";
    } else if (counts.every((count) => count === 0)) {
      problem = "Add at least one piece of stock so the product can go on sale.";
    }
  }
  if (problem) {
    productFormError.textContent = problem;
    return;
  }
  if (chosenPhoto) body.photo = chosenPhoto;

  const editing = editingProduct;
  productSaveButton.disabled = true;
  productSaveButton.textContent = "Saving…";
  const result = editing
    ? await adminChange(`admin/products/${editing.id}`, "PATCH", body, showProductFormError)
    : await adminChange("admin/products", "POST", body, showProductFormError);
  productSaveButton.disabled = false;
  productSaveButton.textContent = editing ? "Save changes" : "Add product";
  if (!result) return;
  productDialog.close();
  showMessage(editing ? `${body.name} was updated.` : `${body.name} was added to the shop.`);
});

document.getElementById("product-cancel").addEventListener("click", () => productDialog.close());
document.getElementById("add-product").addEventListener("click", () => openProductForm());
document.getElementById("load-demo").addEventListener("click", loadDemoData);
document.getElementById("reset-shop").addEventListener("click", resetShopData);

// Stay signed in after a refresh, until the 2-hour session ends.
adminRequest("GET")
  .then((result) => { if (result.signedIn) openDashboard(); })
  .catch(() => {});
