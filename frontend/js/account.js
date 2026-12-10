const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const welcomePanel = document.getElementById("welcome");
const profileForm = document.getElementById("profile-form");
const profileDetails = document.getElementById("profile-details");
const profileMessage = document.getElementById("profile-message");

// Switch between the login and signup forms.
document.getElementById("show-signup").addEventListener("click", (event) => {
  event.preventDefault();
  loginForm.hidden = true;
  signupForm.hidden = false;
});

document.getElementById("show-login").addEventListener("click", (event) => {
  event.preventDefault();
  signupForm.hidden = true;
  loginForm.hidden = false;
});

// Accounts are stored in MySQL; the server checks passwords and keeps you signed in with a cookie.
function getCurrentUser() {
  return URBN.user;
}

function logInUser() {
  const nextPage = new URLSearchParams(window.location.search).get("next");
  // Only follow a plain page name, never an outside or script URL.
  window.location.href = /^[a-z]+\.html$/.test(nextPage || "") ? nextPage : "../HCIPROJECT.html";
}

function showWelcomePanel() {
  const email = currentEmail();
  const savedUser = getCurrentUser();
  const welcomeName = document.getElementById("welcome-name");
  const firstName = savedUser?.firstName || "";
  const fullName = [firstName, savedUser?.lastName].filter(Boolean).join(" ");

  loginForm.hidden = true;
  signupForm.hidden = true;
  welcomePanel.hidden = false;
  document.getElementById("welcome-title").textContent = firstName
    ? `WELCOME, ${firstName.toUpperCase()}`
    : "WELCOME";
  welcomeName.textContent = "Manage your profile and keep track of your orders.";
  document.getElementById("profile-name").textContent = fullName || "URBN customer";
  document.getElementById("profile-email").textContent = email;
  document.getElementById("profile-phone").textContent = savedUser?.phone || "No phone number added";
  document.getElementById("profile-first").value = savedUser?.firstName || "";
  document.getElementById("profile-last").value = savedUser?.lastName || "";
  document.getElementById("profile-phone-input").value = savedUser?.phone || "";
  document.getElementById("edit-profile").disabled = !savedUser;
  renderOrderHistory(email);
  renderAccountAddresses();
}

function longDate(value) {
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function renderOrderHistory(email) {
  const orderList = document.getElementById("order-list");
  const orderCount = document.getElementById("order-count");
  const orders = getOrders()
    .filter((order) => order.email === email)
    .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());

  orderCount.textContent = `${orders.length} ${orders.length === 1 ? "order" : "orders"}`;
  orderList.replaceChildren();

  if (orders.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "order-empty";
    emptyMessage.textContent = "No orders yet. Your next favorite is waiting.";
    orderList.append(emptyMessage);
    return;
  }

  orders.forEach((order) => {
    const row = document.createElement("article");
    row.className = "order-row";

    const orderInfo = document.createElement("div");
    orderInfo.className = "order-info";
    const orderHeading = document.createElement("h3");
    orderHeading.textContent = `Order #${order.id}`;
    const orderDate = document.createElement("p");
    orderDate.textContent = longDate(order.date);
    const itemSummary = document.createElement("p");
    itemSummary.textContent = (Array.isArray(order.items) ? order.items : [])
      .map(describeOrderItem).join(", ");
    const paymentLine = document.createElement("p");
    paymentLine.textContent = order.payment ? `Payment: ${order.payment.method}` : "";

    const orderTotal = document.createElement("strong");
    orderTotal.className = "order-total";
    orderTotal.textContent = peso(order.total || 0);
    orderInfo.append(orderHeading, orderDate, itemSummary, paymentLine);
    row.append(orderInfo, orderTotal);
    orderList.append(row);

    // A cancelled order shows when and why instead of the progress steps.
    if (order.status === "Cancelled") {
      row.classList.add("is-cancelled");
      const cancelledLine = document.createElement("p");
      cancelledLine.className = "order-cancelled";
      cancelledLine.textContent = order.cancelledAt ? `Cancelled on ${longDate(order.cancelledAt)}` : "Cancelled";
      const reasonLine = document.createElement("p");
      reasonLine.textContent = `Reason: ${order.cancelReason || "Not given"}`;
      orderInfo.append(cancelledLine, reasonLine);
      return;
    }

    const tracker = document.createElement("ol");
    const status = ORDER_STEPS.includes(order.status) ? order.status : ORDER_STEPS[0];
    tracker.className = "order-tracker";
    tracker.setAttribute("aria-label", `Order status: ${status}`);
    const currentStep = ORDER_STEPS.indexOf(status);
    ORDER_STEPS.forEach((step, index) => {
      const stepItem = document.createElement("li");
      stepItem.textContent = step;
      if (index < currentStep) stepItem.className = "is-done";
      if (index === currentStep) {
        stepItem.className = "is-current";
        stepItem.setAttribute("aria-current", "step");
      }
      tracker.append(stepItem);
    });
    orderInfo.append(tracker);

    // Only a Pending order can be cancelled; after that the seller is already preparing it.
    if (status === "Pending") {
      const cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.className = "account-outline-btn order-cancel-btn";
      cancelButton.textContent = "Cancel order";
      cancelButton.setAttribute("aria-label", `Cancel order #${order.id}`);
      cancelButton.addEventListener("click", () => openCancelDialog(order));
      orderInfo.append(cancelButton);
    }
  });
}

// ---------- Cancelling an order: choose a reason, then confirm ----------
const cancelDialog = document.getElementById("cancel-dialog");
const cancelReasonStep = document.getElementById("cancel-step-reason");
const cancelConfirmStep = document.getElementById("cancel-step-confirm");
const cancelOtherBox = document.getElementById("cancel-other-box");
const cancelOtherInput = document.getElementById("cancel-other");
const cancelReasonError = document.getElementById("cancel-reason-error");
const cancelError = document.getElementById("cancel-error");
const cancelConfirmButton = document.getElementById("cancel-confirm");
const cancelChangeButton = document.getElementById("cancel-back");
let orderToCancel = null;

function chosenCancelChoice() {
  return cancelDialog.querySelector('input[name="cancel-reason"]:checked');
}

function chosenCancelReason() {
  const choice = chosenCancelChoice();
  if (!choice) return "";
  return choice.value === "Other" ? cancelOtherInput.value.trim() : choice.value;
}

function showCancelStep(step) {
  cancelReasonStep.hidden = step !== "reason";
  cancelConfirmStep.hidden = step !== "confirm";
  document.getElementById(step === "reason" ? "cancel-reason-title" : "cancel-confirm-title").focus();
}

function openCancelDialog(order) {
  orderToCancel = order;
  cancelDialog.querySelectorAll('input[name="cancel-reason"]').forEach((input) => { input.checked = false; });
  cancelOtherInput.value = "";
  cancelOtherBox.hidden = true;
  cancelReasonError.textContent = "";
  cancelError.textContent = "";
  cancelConfirmButton.hidden = false;
  cancelChangeButton.hidden = false;
  cancelDialog.querySelectorAll("[data-order-number]").forEach((element) => {
    element.textContent = `#${order.id}`;
  });
  cancelDialog.showModal();
  showCancelStep("reason");
}

cancelDialog.addEventListener("change", (event) => {
  if (event.target.name !== "cancel-reason") return;
  cancelReasonError.textContent = "";
  cancelOtherBox.hidden = event.target.value !== "Other";
  if (!cancelOtherBox.hidden) cancelOtherInput.focus();
});

cancelOtherInput.addEventListener("input", () => { cancelReasonError.textContent = ""; });

document.getElementById("cancel-next").addEventListener("click", () => {
  const choice = chosenCancelChoice();
  if (!choice) {
    cancelReasonError.textContent = "Please choose a reason for cancelling.";
    return;
  }
  if (choice.value === "Other" && !cancelOtherInput.value.trim()) {
    cancelReasonError.textContent = "Please tell us your reason for cancelling.";
    cancelOtherInput.focus();
    return;
  }
  document.getElementById("cancel-chosen-reason").textContent = chosenCancelReason();
  cancelError.textContent = "";
  showCancelStep("confirm");
});

cancelChangeButton.addEventListener("click", () => showCancelStep("reason"));
cancelDialog.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => cancelDialog.close());
});

cancelConfirmButton.addEventListener("click", async () => {
  const order = orderToCancel;
  if (!order) return;
  cancelConfirmButton.disabled = true;
  cancelConfirmButton.textContent = "Cancelling…";
  cancelError.textContent = "";
  try {
    const result = await api(`orders/${encodeURIComponent(order.id)}/cancel`, {
      method: "POST",
      body: { reason: chosenCancelReason() }
    });
    URBN.orders = result.orders;
    if (result.products) URBN.products = result.products;
    cancelDialog.close();
    renderOrderHistory(currentEmail());
    showToast(`Order #${order.id} was cancelled`, null);
  } catch (error) {
    cancelError.textContent = error.message;
    // The order changed meanwhile (for example, the shop started preparing it), so it can no
    // longer be cancelled. Show its real status in the list and leave only the way out.
    if (Array.isArray(error.data?.orders)) {
      URBN.orders = error.data.orders;
      renderOrderHistory(currentEmail());
      cancelConfirmButton.hidden = true;
      cancelChangeButton.hidden = true;
      cancelConfirmStep.querySelector("[data-close-dialog]").focus();
    }
  } finally {
    cancelConfirmButton.disabled = false;
    cancelConfirmButton.textContent = "Yes, cancel order";
  }
});

document.getElementById("edit-profile").addEventListener("click", () => {
  profileMessage.textContent = "";
  profileDetails.hidden = true;
  profileForm.hidden = false;
});

document.getElementById("cancel-profile").addEventListener("click", () => {
  profileForm.hidden = true;
  profileDetails.hidden = false;
  profileMessage.textContent = "";
  showWelcomePanel();
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  profileMessage.textContent = "";

  const saveButton = profileForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  try {
    const result = await api("me", {
      method: "PUT",
      body: {
        firstName: document.getElementById("profile-first").value.trim(),
        lastName: document.getElementById("profile-last").value.trim(),
        phone: document.getElementById("profile-phone-input").value.trim()
      }
    });
    URBN.user = result.user;
  } catch (error) {
    profileMessage.textContent = error.message;
    return;
  } finally {
    saveButton.disabled = false;
  }
  profileForm.hidden = true;
  profileDetails.hidden = false;
  showWelcomePanel();
  profileMessage.textContent = "Your profile has been updated.";
});

// ---------- Passwords ----------
const PASSWORD_RULES = {
  length: (value) => value.length >= 8,
  upper: (value) => /[A-Z]/.test(value),
  lower: (value) => /[a-z]/.test(value),
  number: (value) => /[0-9]/.test(value)
};

const signupPassword = document.getElementById("signup-password");
const signupError = document.getElementById("signup-error");
const loginError = document.getElementById("login-error");

function missingPasswordRules(value) {
  return Object.keys(PASSWORD_RULES).filter((rule) => !PASSWORD_RULES[rule](value));
}

signupPassword.addEventListener("input", () => {
  const missing = missingPasswordRules(signupPassword.value);
  document.querySelectorAll("#password-rules li").forEach((item) => {
    item.classList.toggle("is-met", !missing.includes(item.dataset.rule));
  });
  if (!missing.length) {
    signupError.textContent = "";
    signupPassword.removeAttribute("aria-invalid");
  }
});

// Show / hide button inside each password box
["login-password", "signup-password"].forEach((id) => {
  const input = document.getElementById(id);
  const wrap = document.createElement("div");
  wrap.className = "password-wrap";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "password-toggle";
  button.textContent = "Show";
  button.setAttribute("aria-label", "Show password");
  input.before(wrap);
  wrap.append(input, button);
  button.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
});

function setBusy(form, label) {
  const button = form.querySelector(".account-btn");
  button.dataset.label ||= button.textContent;
  button.disabled = Boolean(label);
  button.textContent = label || button.dataset.label;
}

// Create a new account on the server.
signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  signupError.textContent = "";

  const email = document.getElementById("signup-email").value.trim().toLowerCase();
  const firstName = document.getElementById("signup-first").value.trim();
  const lastName = document.getElementById("signup-last").value.trim();

  if (!firstName || !lastName) {
    signupError.textContent = "Please enter your first and last name.";
    return;
  }
  const missing = missingPasswordRules(signupPassword.value);
  if (missing.length) {
    const wording = { length: "8 or more characters", upper: "an uppercase letter", lower: "a lowercase letter", number: "a number" };
    signupError.textContent = `Your password still needs ${missing.map((rule) => wording[rule]).join(", ")}.`;
    signupPassword.setAttribute("aria-invalid", "true");
    signupPassword.focus();
    return;
  }

  setBusy(signupForm, "Creating account…");
  try {
    await api("register", {
      method: "POST",
      body: {
        firstName,
        lastName,
        email,
        phone: document.getElementById("signup-phone").value.trim(),
        password: signupPassword.value
      }
    });
    logInUser();
  } catch (error) {
    signupError.textContent = error.message;
    setBusy(signupForm, "");
  }
});

// The server checks the email and password and sets the login cookie.
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  setBusy(loginForm, "Logging in…");

  try {
    await api("login", {
      method: "POST",
      body: {
        email: document.getElementById("login-email").value.trim().toLowerCase(),
        password: document.getElementById("login-password").value
      }
    });
    logInUser();
    return;
  } catch (error) {
    loginError.textContent = error.message;
  }
  setBusy(loginForm, "");
});

// ---------- Saved addresses ----------
const addressList = document.getElementById("address-list");
const addressEditor = document.getElementById("address-editor");
const editorFields = buildAddressEditor(addressEditor);
let editingAddressId = null;

function openAddressEditor(address) {
  editingAddressId = address?.id || null;
  Object.entries(editorFields).forEach(([key, input]) => {
    input.value = address?.[key] || "";
    input.setCustomValidity("");
  });
  addressEditor.hidden = false;
  editorFields.fullName.focus();
}

function renderAccountAddresses() {
  const email = currentEmail();
  addressEditor.hidden = true;
  renderAddressList(addressList, getAddresses(email), {
    onEdit: openAddressEditor,
    onDelete: (address) => {
      deleteAddress(email, address.id);
      renderAccountAddresses();
      showToast("Address deleted", null);
    }
  });
  if (!getAddresses(email).length) {
    const empty = document.createElement("p");
    empty.className = "order-empty";
    empty.textContent = "No saved addresses yet. Add one here or save it at checkout.";
    addressList.append(empty);
  }
}

attachAddressSuggestions(editorFields, () => getAddresses(currentEmail()));
document.getElementById("add-address").addEventListener("click", () => openAddressEditor(null));
addressEditor.querySelector("[data-cancel]").addEventListener("click", () => { addressEditor.hidden = true; });
addressEditor.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validateAddressFields(editorFields)) return;
  saveAddress(
    currentEmail(),
    Object.fromEntries(Object.entries(editorFields).map(([key, input]) => [key, input.value.trim()])),
    editingAddressId
  );
  renderAccountAddresses();
  showToast("Address saved", null);
});

// Log out and return to the login form.
document.getElementById("logout").addEventListener("click", async () => {
  try {
    await api("logout", { method: "POST" });
  } catch (error) {
    showToast(error.message, null);
    return;
  }
  URBN.user = null;
  URBN.orders = [];
  URBN.addresses = [];
  welcomePanel.hidden = true;
  loginForm.hidden = false;
});

if (currentEmail()) {
  showWelcomePanel();
}