// Read and save the cart in this browser.
// A cart line is one product + size. Lines saved with the old color option are combined.
function getCart() {
  const lines = [];
  (JSON.parse(localStorage.getItem("cart")) || []).map(withCurrentDetails).forEach(({ color, ...item }) => {
    item.size = item.size || "";
    const twin = lines.find((line) => line.id === item.id && line.size === item.size);
    if (twin) twin.qty += item.qty;
    else lines.push(item);
  });
  return lines;
}

function saveCart(cartItems) {
  localStorage.setItem("cart", JSON.stringify(cartItems));
  updateCartCount();
}

// How many of one size are in the cart, optionally ignoring one line.
function quantityInCart(cartItems, productId, size, skipIndex = -1) {
  return cartItems.reduce((total, item, index) =>
    total + (index !== skipIndex && item.id === productId && item.size === size ? item.qty : 0), 0);
}

function stockForSize(productId, size) {
  const product = getProducts().find((item) => item.id === productId);
  return product && !product.archived ? product.sizeStock[size] || 0 : 0;
}

// The one way anything gets into the cart. Same product and size share a line.
function addToCart({ id, size, qty }) {
  const product = getProducts().find((item) => item.id === id);
  if (!product || product.archived) return { ok: false, message: "This item is no longer available." };
  if (!getProductSizes(id).includes(size)) return { ok: false, message: "Please choose a size." };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, message: "Please choose a quantity." };

  const cartItems = getCart();
  const free = stockForSize(id, size) - quantityInCart(cartItems, id, size);
  if (qty > free) {
    return {
      ok: false,
      message: free > 0 ? `Only ${free} more available in size ${size}.` : `All available size ${size} stock is already in your cart.`
    };
  }

  const existing = cartItems.find((item) => item.id === id && item.size === size);
  if (existing) existing.qty += qty;
  else cartItems.push({ id, name: product.name, price: product.price, image: getProductImage(id), size, qty });
  saveCart(cartItems);
  return { ok: true };
}

// What is wrong with a line, or "" when it can be ordered.
function cartLineProblem(cartItems, index) {
  const item = cartItems[index];
  const product = getProducts().find((saved) => saved.id === item.id);
  if (!product || product.archived) return "No longer available. Please remove it.";
  if (!item.size) return "Choose a size.";
  const stock = stockForSize(item.id, item.size);
  if (stock === 0) return `Size ${item.size} is sold out. Choose another size.`;
  if (quantityInCart(cartItems, item.id, item.size) > stock) return `Only ${stock} left in size ${item.size}. Lower the quantity.`;
  return "";
}

function cartSubtotal(cartItems) {
  return cartItems.reduce((total, item) => total + item.price * item.qty, 0);
}


// ---------- Cart icon count ----------
const cartLink = document.querySelector(
  'a[href="cart.html"], a[href="pages/cart.html"]'
);
let cartCountBadge = null;

function updateCartCount() {
  if (!cartLink) return;

  if (!cartCountBadge) {
    cartCountBadge = document.createElement("span");
    cartCountBadge.className = "cart-count";
    cartLink.append(cartCountBadge);
  }

  const itemCount = getCart().reduce((total, item) => total + item.qty, 0);
  cartCountBadge.textContent = itemCount;
  cartCountBadge.style.display = itemCount > 0 ? "flex" : "none";
}

updateCartCount();


// ---------- Fly-to-cart animation ----------
// A small copy of the product photo flies into the cart icon, then the count bumps.
function bumpCartBadge() {
  if (!cartCountBadge) return;
  cartCountBadge.classList.remove("bump");
  void cartCountBadge.offsetWidth;
  cartCountBadge.classList.add("bump");
}

function flyToCart(sourceImage) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = sourceImage?.getBoundingClientRect();
  if (!cartLink || !start || !start.width || reduceMotion) {
    bumpCartBadge();
    return;
  }

  const end = cartLink.getBoundingClientRect();
  const size = Math.min(start.width, start.height, 140);
  const flyer = document.createElement("img");
  flyer.src = sourceImage.src;
  flyer.alt = "";
  flyer.className = "cart-flyer";
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;
  flyer.style.left = `${start.left + start.width / 2 - size / 2}px`;
  flyer.style.top = `${start.top + start.height / 2 - size / 2}px`;
  document.body.append(flyer);

  const moveX = end.left + end.width / 2 - (start.left + start.width / 2);
  const moveY = end.top + end.height / 2 - (start.top + start.height / 2);
  const flight = flyer.animate([
    { transform: "translate(0, 0) scale(1)", opacity: 1 },
    { transform: `translate(${moveX * 0.55}px, ${moveY * 0.55 - 60}px) scale(0.55)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${moveX}px, ${moveY}px) scale(0.1)`, opacity: 0.3 }
  ], { duration: 800, easing: "cubic-bezier(0.55, 0, 0.35, 1)" });

  flight.onfinish = () => {
    flyer.remove();
    bumpCartBadge();
  };
}


// ---------- "Added to cart" message ----------
const toast = document.createElement("div");
toast.className = "toast";
document.body.append(toast);

toast.setAttribute("role", "status");
toast.setAttribute("aria-live", "polite");

let toastTimer;

// action (optional): { label, href } for a link, { label, onClick } for a button
// (like "Undo"), or null for no action. Leave it out to get "View cart".
function showToast(message, action) {
  if (action === undefined) {
    action = {
      label: "View cart",
      href: SITE_ROOT ? "cart.html" : "pages/cart.html"
    };
  }

  const parts = [message];
  if (action && action.href) {
    const link = document.createElement("a");
    link.href = action.href;
    link.textContent = action.label;
    parts.push(link);
  } else if (action && action.onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      toast.classList.remove("show");
      action.onClick();
    });
    parts.push(button);
  }

  toast.replaceChildren(...parts);
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), action && action.onClick ? 5000 : 2500);
}


// ---------- Cart page ----------
const cartList = document.getElementById("cart-items");
const cartTotal = document.getElementById("cart-total");
const cartMessage = document.getElementById("cart-message");

function createElement(tagName, className = "", text = "") {
  const element = document.createElement(tagName);

  if (className) element.className = className;
  if (text !== "") element.textContent = text;

  return element;
}

// A typed quantity: digits only, so no decimals, minus signs or letters (typed or pasted).
function makeIntegerInput(input) {
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.maxLength = 3;
  input.addEventListener("beforeinput", (event) => {
    const text = event.data ?? event.dataTransfer?.getData("text/plain");
    if (text && !/^[0-9]+$/.test(text)) event.preventDefault();
  });
  input.addEventListener("focus", () => input.select());
}

function createSelect(labelText, values, selected, isDisabled, describe) {
  const label = createElement("label", "line-field");
  const select = document.createElement("select");
  if (!values.includes(selected)) select.add(new Option("Choose", "", true, true));
  values.forEach((value) => {
    const option = new Option(describe ? describe(value) : value, value, false, value === selected);
    option.disabled = isDisabled ? isDisabled(value) : false;
    select.add(option);
  });
  label.append(createElement("span", "", labelText), select);
  return label;
}

// Editable cart lines, used by both the cart page and the checkout summary.
function renderCartLines(container, onChange) {
  const cartItems = getCart();
  container.replaceChildren();

  const commit = (items, focusKey) => {
    saveCart(items);
    renderCartLines(container, onChange);
    if (focusKey) container.querySelector(`[data-focus="${focusKey}"]`)?.focus();
    onChange?.();
  };

  cartItems.forEach((item, index) => {
    const row = createElement("div", "cart-item");
    const imageContainer = createElement("div", "cart-image");
    if (item.image) {
      const image = document.createElement("img");
      image.src = imageUrl(item.image);
      image.alt = "";
      imageContainer.append(image);
    }

    // Changing the size to match another line merges the two lines.
    const changeSize = (value) => {
      const items = getCart();
      const line = { ...items[index], size: value };
      const free = stockForSize(line.id, line.size) - quantityInCart(items, line.id, line.size, index);
      if (line.size && free < 1) {
        showToast(`No more size ${line.size} available`, null);
        renderCartLines(container, onChange);
        return;
      }
      if (line.size && line.qty > free) {
        line.qty = free;
        showToast(`Quantity lowered to ${free} (available stock)`, null);
      }
      items[index] = line;
      const twin = items.findIndex((other, otherIndex) => otherIndex !== index &&
        other.id === line.id && other.size === line.size);
      let position = index;
      if (twin !== -1) {
        items[twin].qty += line.qty;
        items.splice(index, 1);
        position = twin > index ? twin - 1 : twin;
        showToast("Combined with the same item already in your cart", null);
      }
      commit(items, `size-${position}`);
    };

    const sizeField = createSelect("Size", getProductSizes(item.id), item.size,
      (size) => size !== item.size && stockForSize(item.id, size) - quantityInCart(cartItems, item.id, size, index) < 1,
      (size) => (stockForSize(item.id, size) ? size : `${size} (sold out)`));
    const select = sizeField.querySelector("select");
    select.dataset.focus = `size-${index}`;
    select.setAttribute("aria-label", `Size for ${item.name}`);
    select.addEventListener("change", () => changeSize(select.value));
    const options = createElement("div", "line-options");
    options.append(sizeField);

    const details = createElement("div", "cart-info");
    details.append(
      createElement("p", "cart-name", item.name),
      createElement("p", "cart-price", `${peso(item.price)} each`),
      options
    );
    const problem = cartLineProblem(cartItems, index);
    if (problem) details.append(createElement("p", "line-problem", problem));

    const quantityControls = createElement("div", "cart-qty");
    const decrease = createElement("button", "", "−");
    const increase = createElement("button", "", "+");
    decrease.type = increase.type = "button";
    decrease.dataset.focus = `down-${index}`;
    increase.dataset.focus = `up-${index}`;
    decrease.setAttribute("aria-label", `One less ${item.name}`);
    increase.setAttribute("aria-label", `One more ${item.name}`);
    decrease.disabled = item.qty <= 1;
    increase.disabled = !item.size ||
      quantityInCart(cartItems, item.id, item.size) >= stockForSize(item.id, item.size);
    const step = (change, focusKey) => {
      const items = getCart();
      items[index].qty += change;
      commit(items, focusKey);
    };
    decrease.addEventListener("click", () => step(-1, `down-${index}`));
    increase.addEventListener("click", () => step(1, `up-${index}`));
    const quantity = createElement("input", "qty-input");
    makeIntegerInput(quantity);
    quantity.value = item.qty;
    quantity.dataset.focus = `qty-${index}`;
    quantity.setAttribute("aria-label", `Quantity of ${item.name}`);
    const applyQuantity = () => {
      const items = getCart();
      const line = items[index];
      const max = line.size ? stockForSize(line.id, line.size) - quantityInCart(items, line.id, line.size, index) : 0;
      let wanted = Math.max(1, Number(quantity.value) || line.qty);
      if (max > 0 && wanted > max) {
        wanted = max;
        showToast(`Only ${max} available in size ${line.size}`, null);
      } else if (max <= 0) {
        wanted = line.qty;
      }
      quantity.value = wanted;
      if (wanted === line.qty) return;
      line.qty = wanted;
      // Redraw after focus has moved on, then put it back where the visitor went.
      setTimeout(() => commit(items, document.activeElement?.dataset.focus));
    };
    quantity.addEventListener("change", applyQuantity);
    quantity.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      applyQuantity();
    });
    quantityControls.append(decrease, quantity, increase);

    const removeButton = createElement("button", "cart-remove", "Remove");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Remove ${item.name} from cart`);
    removeButton.addEventListener("click", () => {
      const items = getCart();
      const [removed] = items.splice(index, 1);
      commit(items);
      showToast(`Removed ${removed.name}`, {
        label: "Undo",
        onClick: () => {
          const current = getCart();
          current.splice(Math.min(index, current.length), 0, removed);
          commit(current);
          showToast("Item restored", null);
        }
      });
    });

    const actions = createElement("div", "line-actions");
    actions.append(quantityControls, createElement("strong", "line-total", peso(item.price * item.qty)), removeButton);
    row.append(imageContainer, details, actions);
    container.append(row);
  });
}

function renderCart() {
  renderCartLines(cartList, renderCart);
  const cartItems = getCart();
  cartMessage.textContent = "";
  cartTotal.textContent = peso(cartSubtotal(cartItems));
  if (cartItems.length) return;

  const emptyMessage = createElement("p", "cart-empty", "Your cart is empty. ");
  const shopLink = createElement("a", "empty-cta", "Browse new arrivals →");
  shopLink.href = "../HCIPROJECT.html#newarrivals";
  emptyMessage.append(shopLink);
  cartList.replaceChildren(emptyMessage);
}

if (cartList) {
  renderCart();

  // Continue to checkout after checking the lines and requiring the visitor to log in.
  document.getElementById("checkout").addEventListener("click", () => {
    const cartItems = getCart();
    if (cartItems.length === 0) {
      cartMessage.textContent = "Your cart is empty.";
      return;
    }
    if (cartItems.some((item, index) => cartLineProblem(cartItems, index))) {
      cartMessage.textContent = "Please fix the highlighted items before checking out.";
      return;
    }

    window.location.href = currentEmail() ? "checkout.html" : "account.html?next=checkout.html";
  });
}
