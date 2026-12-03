// The shop's "database" for now. Everything is saved in this browser (localStorage),
// so no MySQL and no Node server are needed.
// Load this file BEFORE the other scripts on every page.

// Starting products. CHANGE names, prices and stock here.
// "id" must match data-product-id in your HTML.
const defaultProducts = [
  { id: 0, name: "Nirvana Oversized Rock Tee", category: "tops", price: 1299, stock: 10, archived: false },
  { id: 1, name: "Black Graphic Streetwear Tee", category: "tops", price: 899, stock: 8, archived: false },
  { id: 2, name: "Korean Oversized Black Tee", category: "tops", price: 1099, stock: 5, archived: false },
  { id: 3, name: "Street Style Boxy Tee", category: "tops", price: 1499, stock: 12, archived: false },
  { id: 4, name: "Faded Black Logo Tee", category: "tops", price: 999, stock: 3, archived: false },
  { id: 5, name: "Utility Cargo Pants", category: "bottoms", price: 1799, stock: 10, archived: false },
  { id: 6, name: "Relaxed Fit Denim", category: "bottoms", price: 1899, stock: 8, archived: false },
  { id: 7, name: "Everyday Wide-Leg Trousers", category: "bottoms", price: 1599, stock: 5, archived: false },
  { id: 8, name: "City Track Pants", category: "bottoms", price: 1699, stock: 12, archived: false },
  { id: 9, name: "Essential Workwear Pants", category: "bottoms", price: 1799, stock: 3, archived: false },
  { id: 10, name: "Winter White Fleece Jacket", category: "outerwear", price: 2499, stock: 6, archived: false },
  { id: 11, name: "Minimal Cream Jacket", category: "outerwear", price: 2299, stock: 4, archived: false },
  { id: 12, name: "Heritage Navy Hunting Jacket", category: "outerwear", price: 2699, stock: 8, archived: false },
  { id: 13, name: "Plus Size Fleece Windbreaker", category: "outerwear", price: 2199, stock: 10, archived: false },
  { id: 14, name: "Cest Nous Leather Jacket", category: "outerwear", price: 2999, stock: 5, archived: false }
];

const productDescriptions = {
  0: "An oversized Nirvana-inspired rock tee with a vintage grunge graphic.",
  1: "A black graphic tee with a bold streetwear design and relaxed fit.",
  2: "A minimalist oversized black tee with a clean Korean streetwear silhouette.",
  3: "A boxy-cut tee with an easy shape for layering or wearing on its own.",
  4: "A faded black tee finished with a subtle logo.",
  5: "Cargo pants with utility pockets for an everyday street look.",
  6: "Relaxed-fit denim designed for comfortable everyday styling.",
  7: "Wide-leg trousers with an easy drape and a versatile silhouette.",
  8: "Track pants with a comfortable fit for laid-back city wear.",
  9: "Workwear-inspired pants made for durable everyday styling.",
  10: "A cozy white fleece jacket with soft lining and easy streetwear proportions.",
  11: "A minimal cream jacket with a clean silhouette for polished everyday styling.",
  12: "A heritage-inspired navy hunting jacket with practical outerwear details.",
  13: "A thick fleece windbreaker with a drawstring hood for warm everyday layering.",
  14: "A statement leather jacket with zip details and a rebellious streetwear finish."
};

function getProductDescription(productId) {
  return productDescriptions[productId] || "New URBN streetwear, designed for everyday self-expression.";
}

const STOCK_BADGE_LIMIT = 5;

// The steps an order goes through, in order
const ORDER_STEPS = ["Pending", "Preparing", "Out for delivery", "Completed"];

// ---------- Products (stock + archive) ----------
function getProducts() {
  const savedProducts = JSON.parse(localStorage.getItem("products"));
  if (savedProducts) {
    const refreshedProducts = savedProducts.map((savedProduct) => {
      const defaultProduct = defaultProducts.find((product) => product.id === savedProduct.id);
      return defaultProduct
        ? {
            ...savedProduct,
            name: defaultProduct.name,
            category: defaultProduct.category,
            price: defaultProduct.price
          }
        : savedProduct;
    });
    const newProducts = defaultProducts.filter(
      (product) => !refreshedProducts.some((savedProduct) => savedProduct.id === product.id)
    );
    const migratedProducts = [...refreshedProducts, ...JSON.parse(JSON.stringify(newProducts))];
    saveProducts(migratedProducts);
    return migratedProducts;
  }

  const startingProducts = JSON.parse(JSON.stringify(defaultProducts));
  localStorage.setItem("products", JSON.stringify(startingProducts));
  return startingProducts;
}

function saveProducts(products) {
  localStorage.setItem("products", JSON.stringify(products));
}

// ---------- Orders ----------
function getOrders() {
  return JSON.parse(localStorage.getItem("orders")) || [];
}

function saveOrders(orders) {
  localStorage.setItem("orders", JSON.stringify(orders));
}

// ---------- Creator design submissions ----------
function getDesignSubmissions() {
  return JSON.parse(localStorage.getItem("designSubmissions")) || [];
}

function saveDesignSubmissions(submissions) {
  localStorage.setItem("designSubmissions", JSON.stringify(submissions));
}

// ---------- Wishlist ----------
function getWishlist() {
  return JSON.parse(localStorage.getItem("wishlist")) || [];
}

function saveWishlist(wishlist) {
  localStorage.setItem("wishlist", JSON.stringify(wishlist));
  updateWishlistCount();
}

function updateWishlistCount() {
  const wishlistLink = document.querySelector('a[href$="wishlist.html"]');
  if (!wishlistLink) return;

  let badge = wishlistLink.querySelector(".cart-count");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "cart-count";
    wishlistLink.append(badge);
  }

  const count = getWishlist().length;
  badge.textContent = count;
  badge.style.display = count > 0 ? "flex" : "none";
}

function drawHeart(button, isSaved) {
  button.textContent = isSaved ? "♥" : "♡";
  button.classList.toggle("is-saved", isSaved);
  button.setAttribute("aria-pressed", String(isSaved));
  button.setAttribute("aria-label", isSaved ? "Remove from wishlist" : "Save to wishlist");
}

function toggleWishlist(card, heartButton) {
  const productId = Number(card.dataset.productId);
  let wishlist = getWishlist();

  if (wishlist.some((item) => item.id === productId)) {
    wishlist = wishlist.filter((item) => item.id !== productId);
  } else {
    const image = card.querySelector(".product-image img");
    wishlist.push({
      id: productId,
      name: card.querySelector(".product-name").textContent,
      price: Number(card.querySelector(".product-price").textContent.replace(/[^0-9.]/g, "")),
      image: image ? image.src : ""
    });
  }

  saveWishlist(wishlist);
  const isSaved = wishlist.some((item) => item.id === productId);
  drawHeart(heartButton, isSaved);

  // Small "pop" and a message so the visitor sees that the save worked
  if (isSaved) {
    heartButton.classList.remove("pop");
    void heartButton.offsetWidth;
    heartButton.classList.add("pop");
  }
  if (typeof showToast === "function") {
    const wishlistUrl = window.location.pathname.includes("/pages/") ? "wishlist.html" : "pages/wishlist.html";
    showToast(isSaved ? "Saved to wishlist" : "Removed from wishlist", {
      label: "View wishlist",
      href: wishlistUrl
    });
  }
}

// ---------- Size guide (product pop-up) ----------
// Approximate body measurements in centimeters for each category.
const SIZE_GUIDES = {
  tops: { columns: ["Chest", "Length"], sizes: { S: [96, 68], M: [102, 71], L: [108, 74], XL: [114, 77] } },
  bottoms: { columns: ["Waist", "Inseam"], sizes: { S: [71, 76], M: [76, 78], L: [81, 80], XL: [86, 81] } },
  outerwear: { columns: ["Chest", "Sleeve"], sizes: { S: [104, 60], M: [110, 62], L: [116, 64], XL: [122, 66] } }
};

function getProductCategory(productId) {
  const product = defaultProducts.find((item) => item.id === productId);
  return product ? product.category : "tops";
}

function highlightSizeGuideRow(size) {
  document.querySelectorAll("#size-guide-rows tr").forEach((row) => {
    row.classList.toggle("is-selected", row.dataset.size === size);
  });
}

function fillSizeGuide(productId, selectedSize) {
  const rows = document.getElementById("size-guide-rows");
  if (!rows) return;

  const guide = SIZE_GUIDES[getProductCategory(productId)] || SIZE_GUIDES.tops;
  document.getElementById("size-guide-col-1").textContent = guide.columns[0];
  document.getElementById("size-guide-col-2").textContent = guide.columns[1];
  document.getElementById("size-guide").open = false;

  rows.replaceChildren(...Object.entries(guide.sizes).map(([size, [first, second]]) => {
    const row = document.createElement("tr");
    row.dataset.size = size;
    [size, `${first} cm`, `${second} cm`].forEach((value, index) => {
      const cell = document.createElement(index === 0 ? "th" : "td");
      if (index === 0) cell.scope = "row";
      cell.textContent = value;
      row.append(cell);
    });
    return row;
  }));

  highlightSizeGuideRow(selectedSize);
}

// Keep the highlighted row in step with the size buttons.
document.querySelector(".modal-sizes")?.addEventListener("click", (event) => {
  const sizeButton = event.target.closest(".modal-size");
  if (sizeButton) highlightSizeGuideRow(sizeButton.textContent.trim());
});

// ---------- Recently viewed products ----------
const RECENTLY_VIEWED_LIMIT = 6;

function getRecentlyViewed() {
  return JSON.parse(localStorage.getItem("recentlyViewed")) || [];
}

function saveRecentlyViewed(items) {
  localStorage.setItem("recentlyViewed", JSON.stringify(items));
}

function rememberViewedProduct(card) {
  const productId = Number(card.dataset.productId);
  const image = card.querySelector(".product-image img");
  const viewedProduct = {
    id: productId,
    name: card.querySelector(".product-name").textContent,
    price: card.querySelector(".product-price").textContent,
    image: image ? image.getAttribute("src") : "",
    category: getProductCategory(productId)
  };

  const others = getRecentlyViewed().filter((item) => item.id !== productId);
  saveRecentlyViewed([viewedProduct, ...others].slice(0, RECENTLY_VIEWED_LIMIT));
}

function addStockBadge(imageBox, text, cssClass) {
  const badge = document.createElement("span");
  badge.className = `stock-badge ${cssClass}`;
  badge.textContent = text;
  imageBox.append(badge);
}

function setupProductCards() {
  const products = getProducts();
  const wishlist = getWishlist();

  document.querySelectorAll(".product").forEach((card) => {
    const productId = Number(card.dataset.productId);
    const imageBox = card.querySelector(".product-image");
    const product = products.find((savedProduct) => savedProduct.id === productId);

    imageBox.querySelectorAll(".stock-badge, .wish-btn").forEach((element) => element.remove());

    const heartButton = document.createElement("button");
    heartButton.type = "button";
    heartButton.className = "wish-btn";
    drawHeart(heartButton, wishlist.some((item) => item.id === productId));
    heartButton.addEventListener("click", () => toggleWishlist(card, heartButton));
    imageBox.append(heartButton);

    if (!product) return;
    card.classList.toggle("is-sold-out", product.stock === 0);

    if (product.stock === 0) {
      addStockBadge(imageBox, "Sold out", "stock-badge-out");
    } else if (product.stock <= STOCK_BADGE_LIMIT) {
      addStockBadge(imageBox, `Only ${product.stock} left`, "stock-badge-low");
    }
  });
}

// ---------- Hide archived products on the home page ----------
getProducts()
  .filter((product) => product.archived)
  .forEach((product) => {
    const card = document.querySelector(`.product[data-product-id="${product.id}"]`);
    if (card) card.remove();
  });

setupProductCards();
updateWishlistCount();
