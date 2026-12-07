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

// Accounts are stored in this browser.
function getSavedUsers() {
  return JSON.parse(localStorage.getItem("users")) || [];
}

function getCurrentUser() {
  const email = localStorage.getItem("currentUser");
  return getSavedUsers().find((user) => user.email === email);
}

async function hashPassword(password) {
  const passwordBytes = new TextEncoder().encode(password);
  const passwordHash = await crypto.subtle.digest("SHA-256", passwordBytes);

  return Array.from(new Uint8Array(passwordHash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function logInUser(email) {
  localStorage.setItem("currentUser", email);

  const nextPage = new URLSearchParams(window.location.search).get("next");
  // Only follow a plain page name, never an outside or script URL.
  window.location.href = /^[a-z]+\.html$/.test(nextPage || "") ? nextPage : "../HCIPROJECT.html";
}

function showWelcomePanel() {
  const email = localStorage.getItem("currentUser");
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
    orderDate.textContent = new Date(order.date).toLocaleDateString(undefined, {
      year: "numeric", month: "long", day: "numeric"
    });
    const itemSummary = document.createElement("p");
    itemSummary.textContent = (Array.isArray(order.items) ? order.items : [])
      .map(describeOrderItem).join(", ");
    const paymentLine = document.createElement("p");
    paymentLine.textContent = order.payment ? `Payment: ${order.payment.method}` : "";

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

    const orderTotal = document.createElement("strong");
    orderTotal.className = "order-total";
    orderTotal.textContent = peso(order.total || 0);

    orderInfo.append(orderHeading, orderDate, itemSummary, paymentLine, tracker);
    row.append(orderInfo, orderTotal);
    orderList.append(row);
  });
}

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

profileForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const email = localStorage.getItem("currentUser");
  const savedUsers = getSavedUsers();
  const userIndex = savedUsers.findIndex((user) => user.email === email);

  if (userIndex === -1) {
    profileMessage.textContent = "We couldn't find your account details. Please log in again.";
    return;
  }

  savedUsers[userIndex] = {
    ...savedUsers[userIndex],
    firstName: document.getElementById("profile-first").value.trim(),
    lastName: document.getElementById("profile-last").value.trim(),
    phone: document.getElementById("profile-phone-input").value.trim()
  };
  localStorage.setItem("users", JSON.stringify(savedUsers));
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

// Create a new browser-stored account.
signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  signupError.textContent = "";

  const email = document.getElementById("signup-email").value.trim().toLowerCase();
  const firstName = document.getElementById("signup-first").value.trim();
  const lastName = document.getElementById("signup-last").value.trim();
  const savedUsers = getSavedUsers();

  if (!firstName || !lastName) {
    signupError.textContent = "Please enter your first and last name.";
    return;
  }
  if (savedUsers.some((user) => user.email === email)) {
    signupError.textContent = "This email already has an account. Please log in.";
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
    savedUsers.push({
      firstName,
      lastName,
      email,
      phone: document.getElementById("signup-phone").value.trim(),
      password: await hashPassword(signupPassword.value)
    });
    localStorage.setItem("users", JSON.stringify(savedUsers));
    logInUser(email);
  } catch (error) {
    console.error("Could not create the account.", error);
    signupError.textContent = "We couldn't create your account. Please try again.";
    setBusy(signupForm, "");
  }
});

// Check the saved account details and log in. Older, shorter passwords still work.
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  setBusy(loginForm, "Logging in…");

  try {
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const password = await hashPassword(document.getElementById("login-password").value);
    if (getSavedUsers().some((user) => user.email === email && user.password === password)) {
      logInUser(email);
      return;
    }
    loginError.textContent = "Wrong email or password.";
  } catch (error) {
    console.error("Could not log in.", error);
    loginError.textContent = "We couldn't log you in. Please try again.";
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
  const email = localStorage.getItem("currentUser");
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

attachAddressSuggestions(editorFields, () => getAddresses(localStorage.getItem("currentUser")));
document.getElementById("add-address").addEventListener("click", () => openAddressEditor(null));
addressEditor.querySelector("[data-cancel]").addEventListener("click", () => { addressEditor.hidden = true; });
addressEditor.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validateAddressFields(editorFields)) return;
  saveAddress(
    localStorage.getItem("currentUser"),
    Object.fromEntries(Object.entries(editorFields).map(([key, input]) => [key, input.value.trim()])),
    editingAddressId
  );
  renderAccountAddresses();
  showToast("Address saved", null);
});

// Log out and return to the login form.
document.getElementById("logout").addEventListener("click", () => {
  localStorage.removeItem("currentUser");
  welcomePanel.hidden = true;
  loginForm.hidden = false;
});

if (localStorage.getItem("currentUser")) {
  showWelcomePanel();
}