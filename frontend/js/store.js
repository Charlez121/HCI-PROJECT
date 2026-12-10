// Shared shop helpers. Products, orders, accounts, addresses and reviews live in MySQL:
// api/bootstrap.js (loaded just before this file) puts them in window.URBN, and changes
// are sent to the Express server with api(). Cart, wishlist and recently viewed stay in this browser.
// Load this file BEFORE the other scripts on every page.

const URBN = window.URBN || {
  online: false, products: null, reviews: [], user: null, orders: [], addresses: [], designSubmissions: []
};
if (!URBN.online) console.warn("URBN: the server is not running, so nothing can be saved. Start it with \"npm start\" in the backend folder.");

// Starting products, used only when the server is not running (the server's list is in
// backend/catalog.js). Add and edit products on the admin page. "id" must match data-product-id in your HTML.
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

// The server's data for one product. (These helpers can't use getProducts(): it calls them
// while it builds the starting list when the server is off.)
function serverProduct(productId) {
  return URBN.products?.find((item) => item.id === productId);
}

function getProductDescription(productId) {
  return serverProduct(productId)?.description || productDescriptions[productId]
    || "New URBN streetwear, designed for everyday self-expression.";
}

const STOCK_BADGE_LIMIT = 5;

// The steps an order goes through, in order
const ORDER_STEPS = ["Pending", "Preparing", "Out for delivery", "Completed"];

// ---------- Photos and sizes ----------
const SITE_ROOT = window.location.pathname.includes("/pages/") ? "../" : "";

// Flat delivery fee in pesos, added at checkout. 0 means free delivery.
const DELIVERY_FEE = 0;

const productImageFiles = ["tshirts/t1", "tshirts/t2", "tshirts/t3", "tshirts/t4", "tshirts/t5",
  "pants/p1", "pants/p2", "pants/p3", "pants/p4", "pants/p5",
  "outerwear/o1", "outerwear/o2", "outerwear/o3", "outerwear/o4", "outerwear/o5"];

// Photos uploaded on the admin page come from the server; the starting products use these files.
function getProductImage(productId) {
  const uploaded = serverProduct(productId)?.image;
  if (uploaded) return uploaded;
  return productImageFiles[productId] ? `assets/images/products/${productImageFiles[productId]}.jpg` : "";
}

// Works for saved relative paths and for the full URLs older carts stored.
function imageUrl(path) {
  if (!path) return "";
  return /^(https?:|file:|data:)/.test(path) ? path : SITE_ROOT + path;
}

// Sizes a product comes in. Same rule as sizesFor() in backend/catalog.js.
function sizesForCategory(category) {
  return category === "outerwear" ? ["S", "M", "L", "XL"] : ["S", "M", "L", "XL", "XXL"];
}

function getProductSizes(productId) {
  const sizeStock = serverProduct(productId)?.sizeStock;
  if (sizeStock) return Object.keys(sizeStock);
  if (productId === 13) return ["L", "XL", "XXL", "3XL"]; // plus-size cut
  return sizesForCategory(getProductCategory(productId));
}

// Sends a request to the Express server and returns its JSON answer.
// Throws an Error whose message can be shown to the visitor.
async function api(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${SITE_ROOT}api/${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin"
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!data) throw new Error("The server is not running. Start it with “npm start” in the backend folder and open http://localhost:3000.");
  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong. Please try again.");
    error.data = data; // anything else the server sent with the error
    throw error;
  }
  return data;
}

// The signed-in customer's email, or null.
function currentEmail() {
  return URBN.user?.email || null;
}

function peso(amount) {
  return `₱ ${Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getCurrentAccount() {
  return URBN.user || undefined;
}

function describeOrderItem(item) {
  return `${item.name}${item.size ? ` (${item.size})` : ""} × ${item.qty}`;
}

// ---------- Stock per size ----------
// Shares a product's total stock across its sizes (used only when the server is offline).
function withSizeStock(product) {
  const sizes = getProductSizes(product.id);
  const total = sizes.reduce((sum, size) => sum + (Number(product.sizeStock?.[size]) || 0), 0);
  if (product.sizeStock && total === product.stock) return product;

  const sizeStock = Object.fromEntries(sizes.map((size) => [size, 0]));
  const order = ["M", "L", "S", "XL", "XXL", "3XL"].filter((size) => sizes.includes(size));
  for (let unit = 0; unit < product.stock; unit++) sizeStock[order[unit % order.length]]++;
  return { ...product, sizeStock };
}

// ---------- Products (stock + archive) ----------
// When the server is not running, the starting products are shown so the pages still open.
function getProducts() {
  if (!URBN.products) URBN.products = JSON.parse(JSON.stringify(defaultProducts)).map(withSizeStock);
  return URBN.products;
}

// ---------- Orders (yours, or every order on the admin page) ----------
function getOrders() {
  return URBN.orders;
}

// ---------- Creator design submissions (admin page only) ----------
function getDesignSubmissions() {
  return URBN.designSubmissions;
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
  tops: { columns: ["Chest", "Length"], sizes: { S: [96, 68], M: [102, 71], L: [108, 74], XL: [114, 77], XXL: [120, 79] } },
  bottoms: { columns: ["Waist", "Inseam"], sizes: { S: [71, 76], M: [76, 78], L: [81, 80], XL: [86, 81], XXL: [91, 82] } },
  outerwear: { columns: ["Chest", "Sleeve"], sizes: { S: [104, 60], M: [110, 62], L: [116, 64], XL: [122, 66], XXL: [128, 67], "3XL": [134, 68] } }
};

function getProductCategory(productId) {
  const product = serverProduct(productId) || defaultProducts.find((item) => item.id === productId);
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

  const offered = getProductSizes(productId);
  rows.replaceChildren(...Object.entries(guide.sizes).filter(([size]) => offered.includes(size)).map(([size, [first, second]]) => {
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

// ---------- Saved items show the product as it is now ----------
// Cart lines, wishlist items and recently viewed products are saved in this browser with
// the name, price and photo the product had then. This swaps in its current ones from the
// database, so a product renamed on the admin page shows its new name everywhere.
function withCurrentDetails(item) {
  const product = getProducts().find((saved) => saved.id === item.id);
  return product ? { ...item, name: product.name, price: product.price, image: getProductImage(item.id) } : item;
}

// ---------- Recently viewed products ----------
const RECENTLY_VIEWED_LIMIT = 6;

function getRecentlyViewed() {
  return JSON.parse(localStorage.getItem("recentlyViewed")) || [];
}

function saveRecentlyViewed(items) {
  localStorage.setItem("recentlyViewed", JSON.stringify(items));
}

function rememberViewedProduct(productId) {
  const product = getProducts().find((item) => item.id === productId);
  if (!product) return;
  const viewedProduct = {
    id: productId,
    name: product.name,
    price: product.price,
    image: getProductImage(productId),
    category: product.category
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

// Card prices: "₱ 1,299", or "₱ 1,299.50" when there are centavos.
function cardPrice(price) {
  const decimals = Number.isInteger(price) ? 0 : 2;
  return `₱ ${price.toLocaleString("en-PH", { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;
}

// A product card like the ones written in the home page's HTML.
function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product";
  card.dataset.productId = String(product.id);
  card.dataset.category = product.category;

  const imageBox = document.createElement("div");
  imageBox.className = "product-image";
  const image = document.createElement("img");
  image.src = imageUrl(getProductImage(product.id));
  image.alt = product.name;
  imageBox.append(image);

  const details = document.createElement("div");
  const name = document.createElement("p");
  name.className = "product-name";
  name.textContent = product.name;
  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = cardPrice(product.price);
  details.append(name, price);

  const addButton = document.createElement("button");
  addButton.className = "add-cart";
  addButton.setAttribute("aria-label", `Add ${product.name} to cart`);
  const cartIcon = document.createElement("img");
  cartIcon.src = `${SITE_ROOT}assets/icons/cart.svg`;
  cartIcon.alt = "";
  addButton.append(cartIcon);

  const info = document.createElement("div");
  info.className = "product-info";
  info.append(details, addButton);
  card.append(imageBox, info);
  return card;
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
    // Cards written in the HTML show the name, price and photo saved on the admin page.
    const nameText = card.querySelector(".product-name");
    const priceText = card.querySelector(".product-price");
    const photo = imageBox.querySelector("img");
    const photoPath = imageUrl(getProductImage(productId));
    if (nameText) nameText.textContent = product.name;
    if (priceText) priceText.textContent = cardPrice(product.price);
    if (photo && photoPath && photo.getAttribute("src") !== photoPath) photo.src = photoPath;
    if (photo) photo.alt = product.name;
    card.querySelector(".add-cart")?.setAttribute("aria-label", `Add ${product.name} to cart`);

    card.classList.toggle("is-sold-out", product.stock === 0);

    if (product.stock === 0) {
      addStockBadge(imageBox, "Sold out", "stock-badge-out");
    } else if (product.stock <= STOCK_BADGE_LIMIT) {
      addStockBadge(imageBox, `Only ${product.stock} left`, "stock-badge-low");
    }
  });
}

// ---------- Products added on the admin page ----------
// The home page's cards are written in its HTML, so products added later go at the
// front of New Arrivals, newest first.
const newArrivalsGrid = document.querySelector(".new-arrivals .products");
if (newArrivalsGrid) {
  const addedProducts = getProducts()
    .filter((product) => !product.archived && !defaultProducts.some((item) => item.id === product.id))
    .sort((left, right) => right.id - left.id);
  newArrivalsGrid.prepend(...addedProducts.map(createProductCard));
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
