const checkoutEmail = localStorage.getItem("currentUser");

if (!checkoutEmail) {
  window.location.replace("account.html?next=checkout.html");
}

const checkoutLayout = document.getElementById("checkout-layout");
const checkoutEmpty = document.getElementById("checkout-empty");
const checkoutSuccess = document.getElementById("checkout-success");
const checkoutForm = document.getElementById("checkout-form");
const checkoutMessage = document.getElementById("checkout-message");
const summaryItems = document.getElementById("summary-items");
const summaryTotal = document.getElementById("summary-total");
const gcashBox = document.getElementById("gcash-box");
const gcashInput = document.getElementById("gcash-reference");

const fields = {
  fullName: document.getElementById("ship-name"),
  phone: document.getElementById("ship-phone"),
  address: document.getElementById("ship-address"),
  barangay: document.getElementById("ship-barangay"),
  city: document.getElementById("ship-city"),
  province: document.getElementById("ship-province"),
  postalCode: document.getElementById("ship-postal"),
  notes: document.getElementById("ship-notes")
};

function getSavedAddress() {
  const allAddresses = JSON.parse(localStorage.getItem("addresses")) || {};
  return allAddresses[checkoutEmail] || null;
}

function saveAddress(address) {
  const allAddresses = JSON.parse(localStorage.getItem("addresses")) || {};
  allAddresses[checkoutEmail] = address;
  localStorage.setItem("addresses", JSON.stringify(allAddresses));
}

function prefillForm() {
  const savedAddress = getSavedAddress() || {};
  const account = (JSON.parse(localStorage.getItem("users")) || [])
    .find((user) => user.email === checkoutEmail);
  const accountName = [account?.firstName, account?.lastName].filter(Boolean).join(" ");

  fields.fullName.value = savedAddress.fullName || accountName;
  fields.phone.value = savedAddress.phone || account?.phone || "";
  fields.address.value = savedAddress.address || "";
  fields.barangay.value = savedAddress.barangay || "";
  fields.city.value = savedAddress.city || "";
  fields.province.value = savedAddress.province || "";
  fields.postalCode.value = savedAddress.postalCode || "";
  fields.notes.value = savedAddress.notes || "";
}

function renderSummary() {
  const cartItems = getCart();
  summaryItems.replaceChildren();

  cartItems.forEach((item) => {
    const sizeText = item.size ? ` (${item.size})` : "";
    const row = createElement("div", "summary-item");
    row.append(
      createElement("span", "", `${item.name}${sizeText} × ${item.qty}`),
      createElement("span", "", `₱ ${(item.price * item.qty).toFixed(2)}`)
    );
    summaryItems.append(row);
  });

  const total = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  summaryTotal.textContent = `₱ ${total.toFixed(2)}`;
}

const paymentRadios = document.querySelectorAll('input[name="payment"]');

function getSelectedPayment() {
  return document.querySelector('input[name="payment"]:checked').value;
}

function updatePaymentOption() {
  const isGcash = getSelectedPayment() === "GCash";
  gcashBox.hidden = !isGcash;
  gcashInput.required = isGcash;

  document.querySelectorAll(".pay-option").forEach((option) => {
    option.classList.toggle("is-selected", option.querySelector("input").checked);
  });
}

paymentRadios.forEach((radio) => radio.addEventListener("change", updatePaymentOption));

checkoutForm.addEventListener("submit", (event) => {
  event.preventDefault();
  checkoutMessage.textContent = "";

  const cartItems = getCart();
  if (cartItems.length === 0) {
    checkoutMessage.textContent = "Your cart is empty.";
    return;
  }

  const products = getProducts();
  for (const item of cartItems) {
    const product = products.find((savedProduct) => savedProduct.id === item.id);
    if (product && item.qty > product.stock) {
      checkoutMessage.textContent = `Sorry, only ${product.stock} left of ${product.name}. Please edit your cart.`;
      return;
    }
  }

  const shipping = {
    fullName: fields.fullName.value.trim(),
    phone: fields.phone.value.trim(),
    address: fields.address.value.trim(),
    barangay: fields.barangay.value.trim(),
    city: fields.city.value.trim(),
    province: fields.province.value.trim(),
    postalCode: fields.postalCode.value.trim(),
    notes: fields.notes.value.trim()
  };
  const paymentMethod = getSelectedPayment();
  const existingOrderIds = new Set(getOrders().map((savedOrder) => String(savedOrder.id)));
  let orderId;
  do {
    orderId = String(Math.floor(100000 + Math.random() * 900000));
  } while (existingOrderIds.has(orderId));

  const order = {
    id: orderId,
    date: new Date().toISOString(),
    customerName: shipping.fullName,
    email: checkoutEmail,
    phone: shipping.phone,
    shipping,
    payment: {
      method: paymentMethod,
      reference: paymentMethod === "GCash" ? gcashInput.value.trim() : ""
    },
    items: cartItems.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      qty: item.qty,
      size: item.size
    })),
    total: cartItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    status: "Pending"
  };

  saveOrders([...getOrders(), order]);

  cartItems.forEach((item) => {
    const product = products.find((savedProduct) => savedProduct.id === item.id);
    if (product) product.stock = Math.max(0, product.stock - item.qty);
  });
  saveProducts(products);

  saveAddress(shipping);
  saveCart([]);

  showReceipt(order);
});

function addDetail(title, text) {
  const block = createElement("div", "success-detail");
  block.append(createElement("p", "success-label", title), createElement("p", "", text));
  checkoutSuccess.append(block);
}

function showReceipt(order) {
  const shipping = order.shipping;
  const addressText = `${shipping.fullName}, ${shipping.phone}\n` +
    `${shipping.address}, Brgy. ${shipping.barangay}, ${shipping.city}, ${shipping.province} ${shipping.postalCode}`;

  const paymentText = order.payment.method === "GCash"
    ? `GCash (reference no. ${order.payment.reference}). We will confirm your payment.`
    : `Cash on Delivery. Please prepare ₱ ${order.total.toFixed(2)} when your order arrives.`;

  const itemsText = order.items
    .map((item) => `${item.name}${item.size ? " (" + item.size + ")" : ""} × ${item.qty}`)
    .join("\n");

  checkoutLayout.hidden = true;
  checkoutSuccess.hidden = false;
  checkoutSuccess.replaceChildren(
    createElement("h2", "", "Thank you for your order!"),
    createElement("p", "success-lead", `Order #${order.id} has been placed.`)
  );

  addDetail("Deliver to", addressText);
  addDetail("Payment", paymentText);
  addDetail("Items", itemsText);
  addDetail("Total", `₱ ${order.total.toFixed(2)}`);

  const shopLink = createElement("a", "checkout-link checkout-link-main", "Continue shopping");
  shopLink.href = "../HCIPROJECT.html#newarrivals";

  const ordersLink = createElement("a", "checkout-link", "View my orders");
  ordersLink.href = "account.html";

  const printButton = createElement("button", "checkout-link", "Print receipt");
  printButton.type = "button";
  printButton.addEventListener("click", () => window.print());

  const actions = createElement("div", "checkout-actions");
  actions.append(shopLink, ordersLink, printButton);
  checkoutSuccess.append(actions);

  window.scrollTo({ top: 0, behavior: "smooth" });
}

if (getCart().length === 0) {
  checkoutLayout.hidden = true;
  checkoutEmpty.hidden = false;
} else {
  prefillForm();
  renderSummary();
  updatePaymentOption();
}
