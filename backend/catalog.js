// Starting products, put into MySQL the first time the server runs and again on "Reset shop data".
// The ids must match data-product-id in the HTML. Products added on the admin page get the next free id.
const defaultProducts = [
  { id: 0, name: "Nirvana Oversized Rock Tee", category: "tops", price: 1299, stock: 10,
    description: "An oversized Nirvana-inspired rock tee with a vintage grunge graphic." },
  { id: 1, name: "Black Graphic Streetwear Tee", category: "tops", price: 899, stock: 8,
    description: "A black graphic tee with a bold streetwear design and relaxed fit." },
  { id: 2, name: "Korean Oversized Black Tee", category: "tops", price: 1099, stock: 5,
    description: "A minimalist oversized black tee with a clean Korean streetwear silhouette." },
  { id: 3, name: "Street Style Boxy Tee", category: "tops", price: 1499, stock: 12,
    description: "A boxy-cut tee with an easy shape for layering or wearing on its own." },
  { id: 4, name: "Faded Black Logo Tee", category: "tops", price: 999, stock: 3,
    description: "A faded black tee finished with a subtle logo." },
  { id: 5, name: "Utility Cargo Pants", category: "bottoms", price: 1799, stock: 10,
    description: "Cargo pants with utility pockets for an everyday street look." },
  { id: 6, name: "Relaxed Fit Denim", category: "bottoms", price: 1899, stock: 8,
    description: "Relaxed-fit denim designed for comfortable everyday styling." },
  { id: 7, name: "Everyday Wide-Leg Trousers", category: "bottoms", price: 1599, stock: 5,
    description: "Wide-leg trousers with an easy drape and a versatile silhouette." },
  { id: 8, name: "City Track Pants", category: "bottoms", price: 1699, stock: 12,
    description: "Track pants with a comfortable fit for laid-back city wear." },
  { id: 9, name: "Essential Workwear Pants", category: "bottoms", price: 1799, stock: 3,
    description: "Workwear-inspired pants made for durable everyday styling." },
  { id: 10, name: "Winter White Fleece Jacket", category: "outerwear", price: 2499, stock: 6,
    description: "A cozy white fleece jacket with soft lining and easy streetwear proportions." },
  { id: 11, name: "Minimal Cream Jacket", category: "outerwear", price: 2299, stock: 4,
    description: "A minimal cream jacket with a clean silhouette for polished everyday styling." },
  { id: 12, name: "Heritage Navy Hunting Jacket", category: "outerwear", price: 2699, stock: 8,
    description: "A heritage-inspired navy hunting jacket with practical outerwear details." },
  { id: 13, name: "Plus Size Fleece Windbreaker", category: "outerwear", price: 2199, stock: 10,
    description: "A thick fleece windbreaker with a drawstring hood for warm everyday layering." },
  { id: 14, name: "Cest Nous Leather Jacket", category: "outerwear", price: 2999, stock: 5,
    description: "A statement leather jacket with zip details and a rebellious streetwear finish." }
];

// Same rule as getProductSizes() in js/store.js.
function sizesFor(product) {
  if (product.id === 13) return ["L", "XL", "XXL", "3XL"];
  return product.category === "outerwear" ? ["S", "M", "L", "XL"] : ["S", "M", "L", "XL", "XXL"];
}

// Shares a total across the sizes, middle sizes first.
function spreadStock(sizes, total) {
  const sizeStock = Object.fromEntries(sizes.map((size) => [size, 0]));
  const order = ["M", "L", "S", "XL", "XXL", "3XL"].filter((size) => sizes.includes(size));
  for (let unit = 0; unit < total; unit++) sizeStock[order[unit % order.length]]++;
  return sizeStock;
}

module.exports = { defaultProducts, sizesFor, spreadStock };
