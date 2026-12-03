// Read and save the cart in this browser.
function getCart() {
  return JSON.parse(localStorage.getItem("cart")) || [];
}

function saveCart(cartItems) {
  localStorage.setItem("cart", JSON.stringify(cartItems));
  updateCartCount();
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


// ---------- Add products to the cart ----------
const productCards = Array.from(document.querySelectorAll(".product"));

document.querySelectorAll(".add-cart").forEach((button) => {
  button.addEventListener("click", () => {
    const productCard = button.closest(".product");
    const productImage = productCard.querySelector(".product-image img");
    const product = {
      id: Number(productCard.dataset.productId ?? productCards.indexOf(productCard)),
      name: productCard.querySelector(".product-name").textContent,
      price: Number(
        productCard.querySelector(".product-price").textContent.replace(/[^0-9.]/g, "")
      ),
      image: productImage ? productImage.src : "",
      size: button.dataset.size || "",
      qty: Number(button.dataset.quantity) || 1
    };

    const savedProduct = getProducts().find((item) => item.id === product.id);
    const alreadyInCart = getCart()
      .filter((item) => item.id === product.id)
      .reduce((total, item) => total + item.qty, 0);
    if (savedProduct && alreadyInCart + product.qty > savedProduct.stock) {
      showToast(savedProduct.stock === 0 ? "Sorry, this item is sold out" : `Only ${savedProduct.stock} left`);
      return;
    }

    const cartItems = getCart();
    const existingItem = cartItems.find(
      (item) => item.id === product.id && (item.size || "") === product.size
    );

    if (existingItem) {
      existingItem.qty += product.qty;
    } else {
      cartItems.push(product);
    }

    saveCart(cartItems);
    showToast("Added to cart");
    flyToCart(productImage);
  });
});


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
      href: window.location.pathname.includes("/pages/") ? "cart.html" : "pages/cart.html"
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

function getCartImageUrl(imagePath) {
  return new URL(imagePath, new URL("../", document.baseURI)).href;
}

function createCartButton(label, rowIndex, quantityChange) {
  const button = createElement("button", "", label);
  button.dataset.index = rowIndex;

  if (quantityChange) {
    button.dataset.change = quantityChange;
  }

  return button;
}

function renderCart() {
  const cartItems = getCart();
  cartList.replaceChildren();

  if (cartItems.length === 0) {
    const emptyMessage = createElement("p", "cart-empty", "Your cart is empty. ");
    const shopLink = createElement("a", "empty-cta", "Browse new arrivals →");
    shopLink.href = "../HCIPROJECT.html#newarrivals";
    emptyMessage.append(shopLink);
    cartList.append(emptyMessage);
    cartTotal.textContent = "₱ 0.00";
    return;
  }

  cartItems.forEach((item, rowIndex) => {
    const row = createElement("div", "cart-item");
    const imageContainer = createElement("div", "cart-image");

    if (item.image) {
      const image = document.createElement("img");
      image.src = getCartImageUrl(item.image);
      image.alt = "";
      imageContainer.append(image);
    }

    const productDetails = createElement("div", "cart-info");
    productDetails.append(
      createElement("p", "cart-name", item.name),
      createElement("p", "cart-price", `₱ ${item.price.toFixed(2)}`)
    );
    if (item.size) {
      productDetails.append(createElement("p", "cart-size", `Size: ${item.size}`));
    }

    const quantityControls = createElement("div", "cart-qty");
    const decreaseButton = createCartButton("−", rowIndex, -1);
    const increaseButton = createCartButton("+", rowIndex, 1);
    decreaseButton.setAttribute("aria-label", `One less ${item.name}`);
    increaseButton.setAttribute("aria-label", `One more ${item.name}`);
    quantityControls.append(
      decreaseButton,
      createElement("span", "", item.qty),
      increaseButton
    );

    const removeButton = createCartButton("Remove", rowIndex);
    removeButton.className = "cart-remove";
    removeButton.setAttribute("aria-label", `Remove ${item.name} from cart`);

    row.append(imageContainer, productDetails, quantityControls, removeButton);
    cartList.append(row);
  });

  const totalPrice = cartItems.reduce(
    (total, item) => total + item.price * item.qty,
    0
  );
  cartTotal.textContent = `₱ ${totalPrice.toFixed(2)}`;
}

if (cartList) {
  renderCart();

  // Handle quantity changes and remove buttons from the same click listener.
  cartList.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    // Each button knows its row, so two sizes of the same item stay separate.
    const rowIndex = Number(button.dataset.index);
    const cartItems = getCart();
    const item = cartItems[rowIndex];
    if (!item) return;

    if (button.dataset.change) {
      const product = getProducts().find((saved) => saved.id === item.id);
      const inCart = cartItems
        .filter((cartItem) => cartItem.id === item.id)
        .reduce((total, cartItem) => total + cartItem.qty, 0);
      if (Number(button.dataset.change) > 0 && product && inCart >= product.stock) {
        showToast(`Only ${product.stock} left`, null);
        return;
      }
      item.qty += Number(button.dataset.change);
    }

    cartMessage.textContent = "";

    if (!button.dataset.change || item.qty <= 0) {
      // Removing a row can be undone for a few seconds
      cartItems.splice(rowIndex, 1);
      saveCart(cartItems);
      renderCart();
      item.qty = Math.max(item.qty, 1);
      showToast(`Removed ${item.name}`, {
        label: "Undo",
        onClick: () => {
          const currentItems = getCart();
          currentItems.splice(Math.min(rowIndex, currentItems.length), 0, item);
          saveCart(currentItems);
          renderCart();
          showToast("Item restored", null);
        }
      });
      return;
    }

    saveCart(cartItems);
    renderCart();
  });

  // Continue to checkout after requiring the visitor to log in.
  const checkoutButton = document.getElementById("checkout");
  checkoutButton.addEventListener("click", () => {
    if (getCart().length === 0) {
      cartMessage.textContent = "Your cart is empty.";
      return;
    }

    if (!localStorage.getItem("currentUser")) {
      window.location.href = "account.html?next=checkout.html";
      return;
    }

    window.location.href = "checkout.html";
  });
}