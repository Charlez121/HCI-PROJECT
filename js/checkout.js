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

const savedBox = document.getElementById("saved-addresses");
const savedList = document.getElementById("saved-address-list");
const saveAddressBox = document.getElementById("save-address");
const updateAddressButton = document.getElementById("update-address");
const placeOrderButton = document.getElementById("place-order");
let selectedAddressId = null;

function readShipping() {
  return Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value.trim()]));
}

// Fill the form from a saved address, or from the account for a new one.
function fillForm(address) {
  const account = getCurrentAccount();
  const values = address || {
    fullName: [account?.firstName, account?.lastName].filter(Boolean).join(" "),
    phone: account?.phone || ""
  };
  Object.entries(fields).forEach(([key, input]) => {
    input.value = values[key] || "";
    input.setCustomValidity("");
  });
  selectedAddressId = address?.id || null;
  updateAddressButton.hidden = !address;
}

function renderSavedAddresses() {
  const addresses = getAddresses(checkoutEmail);
  savedBox.hidden = addresses.length === 0;
  renderAddressList(savedList, addresses, {
    selectedId: selectedAddressId,
    onSelect: (address) => {
      fillForm(address);
      renderSavedAddresses();
    },
    onEdit: (address) => {
      fillForm(address);
      renderSavedAddresses();
      fields.fullName.focus();
      showToast("Edit the fields, then press “Update saved address”", null);
    },
    onDelete: (address) => {
      deleteAddress(checkoutEmail, address.id);
      if (selectedAddressId === address.id) {
        selectedAddressId = null;
        updateAddressButton.hidden = true;
      }
      renderSavedAddresses();
      showToast("Address deleted", null);
    }
  });
}

document.getElementById("new-address").addEventListener("click", () => {
  fillForm(null);
  renderSavedAddresses();
  fields.fullName.focus();
});

updateAddressButton.addEventListener("click", () => {
  if (!validateAddressFields(fields)) return;
  saveAddress(checkoutEmail, readShipping(), selectedAddressId);
  renderSavedAddresses();
  showToast("Saved address updated", null);
});

function renderTotals() {
  const cartItems = getCart();
  const subtotal = cartSubtotal(cartItems);
  checkoutLayout.hidden = cartItems.length === 0;
  checkoutEmpty.hidden = cartItems.length > 0;
  document.getElementById("summary-subtotal").textContent = peso(subtotal);
  document.getElementById("summary-fee").textContent = DELIVERY_FEE ? peso(DELIVERY_FEE) : "Free";
  summaryTotal.textContent = peso(subtotal + DELIVERY_FEE);
}

function renderSummary() {
  renderCartLines(summaryItems, () => {
    checkoutMessage.textContent = "";
    renderTotals();
  });
  renderTotals();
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

  if (!validateAddressFields(fields)) return;

  const problemIndex = cartItems.findIndex((item, index) => cartLineProblem(cartItems, index));
  if (problemIndex !== -1) {
    renderSummary();
    checkoutMessage.textContent = `${cartItems[problemIndex].name}: ${cartLineProblem(cartItems, problemIndex)}`;
    return;
  }

  placeOrderButton.disabled = true;
  placeOrderButton.textContent = "Placing order…";
  const products = getProducts();
  const shipping = readShipping();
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
    subtotal: cartSubtotal(cartItems),
    deliveryFee: DELIVERY_FEE,
    total: cartSubtotal(cartItems) + DELIVERY_FEE,
    status: "Pending"
  };

  try {
    saveOrders([...getOrders(), order]);
  } catch (error) {
    console.error("Could not save the order.", error);
    checkoutMessage.textContent = "We couldn't save your order in this browser. Please try again.";
    placeOrderButton.disabled = false;
    placeOrderButton.textContent = "Place order";
    return;
  }

  cartItems.forEach((item) => {
    const product = products.find((savedProduct) => savedProduct.id === item.id);
    if (!product) return;
    product.sizeStock[item.size] -= item.qty;
    product.stock -= item.qty;
  });
  saveProducts(products);

  if (saveAddressBox.checked) saveAddress(checkoutEmail, shipping);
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
    : `Cash on Delivery. Please prepare ${peso(order.total)} when your order arrives.`;

  const itemsText = order.items
    .map((item) => `${describeOrderItem(item)} — ${peso(item.price * item.qty)}`)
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
  addDetail("Subtotal", peso(order.subtotal));
  addDetail("Delivery fee", order.deliveryFee ? peso(order.deliveryFee) : "Free");
  addDetail("Total", peso(order.total));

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

attachAddressSuggestions(fields, () => getAddresses(checkoutEmail));

if (getCart().length === 0) {
  checkoutLayout.hidden = true;
  checkoutEmpty.hidden = false;
} else {
  // The most recently used address is filled in first.
  fillForm(getAddresses(checkoutEmail)[0] || null);
  renderSavedAddresses();
  renderSummary();
  updatePaymentOption();
}
