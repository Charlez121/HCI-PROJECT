// The product pop-up: pick size and quantity before anything is added to the cart.
// Used by every page that lists products. Load after store.js, cart.js and reviews.js.
(() => {
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.id = "product-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="modal-backdrop" data-close-modal></div>
    <section class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-name">
      <button type="button" class="modal-close" aria-label="Close product details">&times;</button>
      <div class="modal-image"><img id="modal-image" alt=""></div>
      <div class="modal-info">
        <p class="modal-label">URBN SELECT</p>
        <h2 id="modal-name"></h2>
        <p class="modal-price" id="modal-price"></p>
        <p class="modal-note" id="modal-note"></p>

        <fieldset class="modal-options">
          <legend>Size</legend>
          <div class="modal-sizes" id="modal-sizes"></div>
          <p class="modal-hint" id="modal-stock" role="status"></p>
        </fieldset>

        <details class="size-guide" id="size-guide">
          <summary>Size guide</summary>
          <table>
            <thead><tr><th scope="col">Size</th><th scope="col" id="size-guide-col-1"></th><th scope="col" id="size-guide-col-2"></th></tr></thead>
            <tbody id="size-guide-rows"></tbody>
          </table>
          <p class="size-guide-note">Approximate body measurements in centimeters.</p>
        </details>

        <div class="modal-quantity">
          <span>Quantity</span>
          <div class="modal-quantity-control">
            <button type="button" id="modal-quantity-down" aria-label="Decrease quantity">−</button>
            <input id="modal-quantity" class="qty-input" aria-label="Quantity" value="1">
            <button type="button" id="modal-quantity-up" aria-label="Increase quantity">+</button>
          </div>
        </div>

        <p class="form-error" id="modal-error" role="alert"></p>
        <button type="button" class="account-btn" id="modal-add">Add to cart</button>
      </div>
      <div class="modal-reviews" id="modal-reviews"></div>
    </section>`;
  document.body.append(modal);

  const $ = (id) => document.getElementById(id);
  const closeButton = modal.querySelector(".modal-close");
  let current = null; // { id, name, size, qty }
  let opener = null;

  // Units of the chosen size that are not already in the cart
  function freeStock(size) {
    return Math.max(0, stockForSize(current.id, size) - quantityInCart(getCart(), current.id, size));
  }

  function draw() {
    $("modal-sizes").querySelectorAll("button").forEach((button) => {
      const isSelected = button.dataset.value === current.size;
      button.classList.toggle("is-selected", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    });

    const free = current.size ? freeStock(current.size) : 0;
    $("modal-stock").textContent = !current.size
      ? "Select a size to continue."
      : free ? `${free} available in size ${current.size}.` : `All size ${current.size} stock is already in your cart.`;
    $("modal-quantity").value = current.qty;
    $("modal-quantity-down").disabled = current.qty <= 1;
    $("modal-quantity-up").disabled = !current.size || current.qty >= free;
    highlightSizeGuideRow(current.size);
  }

  function choiceButton(value, className, onPick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.value = value;
    button.addEventListener("click", () => {
      onPick();
      $("modal-error").textContent = "";
      draw();
    });
    return button;
  }

  window.openProductModal = (productId, shownName) => {
    const product = getProducts().find((item) => item.id === productId);
    if (!product || product.archived) {
      showToast("Sorry, this item is no longer available", null);
      return;
    }

    if (modal.hidden) opener = document.activeElement;
    current = { id: productId, name: shownName || product.name, size: "", qty: 1 };

    $("modal-image").src = imageUrl(getProductImage(productId));
    $("modal-image").alt = current.name;
    $("modal-name").textContent = current.name;
    $("modal-price").textContent = peso(product.price);
    $("modal-note").textContent = getProductDescription(productId);
    $("modal-error").textContent = "";

    $("modal-sizes").replaceChildren(...getProductSizes(productId).map((size) => {
      const button = choiceButton(size, "modal-size", () => {
        current.size = size;
        current.qty = Math.max(1, Math.min(current.qty, freeStock(size)));
      });
      button.textContent = size;
      button.disabled = !product.sizeStock[size];
      if (button.disabled) {
        button.title = "Sold out";
        button.setAttribute("aria-label", `${size}, sold out`);
      }
      return button;
    }));

    $("modal-add").disabled = product.stock === 0;
    $("modal-add").textContent = product.stock === 0 ? "Sold out" : "Add to cart";

    fillSizeGuide(productId, "");
    rememberViewedProduct(productId, current.name);
    renderReviews($("modal-reviews"), productId);
    draw();

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".modal-box").scrollTop = 0;
    closeButton.focus();
  };

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    document.dispatchEvent(new Event("productmodal:close"));
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  const quantityInput = $("modal-quantity");
  makeIntegerInput(quantityInput);
  // While typing, remember the number; tidy it up when the visitor leaves the box.
  quantityInput.addEventListener("input", () => {
    current.qty = Math.max(1, Number(quantityInput.value) || 1);
    $("modal-error").textContent = "";
  });
  quantityInput.addEventListener("change", () => {
    const free = current.size ? freeStock(current.size) : 0;
    if (free && current.qty > free) {
      $("modal-error").textContent = `Only ${free} available in size ${current.size}.`;
      current.qty = free;
    }
    draw();
  });

  $("modal-quantity-down").addEventListener("click", () => {
    current.qty = Math.max(1, current.qty - 1);
    draw();
  });
  $("modal-quantity-up").addEventListener("click", () => {
    current.qty += 1;
    draw();
  });

  $("modal-add").addEventListener("click", () => {
    const result = addToCart(current);
    if (!result.ok) {
      $("modal-error").textContent = result.message;
      if (!current.size) $("modal-sizes").querySelector("button:not(:disabled)")?.focus();
      return;
    }
    flyToCart($("modal-image"));
    showToast(`Added ${current.qty} × ${current.name} (${current.size})`);
    closeModal();
  });

  closeButton.addEventListener("click", closeModal);
  modal.querySelector("[data-close-modal]").addEventListener("click", closeModal);

  document.addEventListener("keydown", (event) => {
    if (modal.hidden) return;
    if (event.key === "Escape") closeModal();
    if (event.key !== "Tab") return;
    // Keep keyboard focus inside the pop-up
    const focusable = Array.from(modal.querySelectorAll("button, input, textarea, summary"))
      .filter((element) => !element.disabled && element.offsetParent);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // A product card, or its cart button, opens the pop-up.
  // Listening on the grid also covers cards that category.js adds later.
  function openFromCard(card) {
    openProductModal(Number(card.dataset.productId), card.querySelector(".product-name").textContent);
  }

  document.querySelectorAll(".products").forEach((list) => {
    list.addEventListener("click", (event) => {
      const card = event.target.closest(".product");
      const button = event.target.closest("button");
      if (card && (!button || button.classList.contains("add-cart"))) openFromCard(card);
    });
    list.addEventListener("keydown", (event) => {
      if (!event.target.classList.contains("product") || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      openFromCard(event.target);
    });
  });
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".product").forEach((card) => { card.tabIndex = 0; });
  });
})();
