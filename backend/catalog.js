// Starting products, put into MySQL the first time the server runs and again on "Reset shop data".
// The ids must match data-product-id in the HTML.
const defaultProducts = [
  { id: 0, name: "Nirvana Oversized Rock Tee", category: "tops", price: 1299, stock: 10 },
  { id: 1, name: "Black Graphic Streetwear Tee", category: "tops", price: 899, stock: 8 },
  { id: 2, name: "Korean Oversized Black Tee", category: "tops", price: 1099, stock: 5 },
  { id: 3, name: "Street Style Boxy Tee", category: "tops", price: 1499, stock: 12 },
  { id: 4, name: "Faded Black Logo Tee", category: "tops", price: 999, stock: 3 },
  { id: 5, name: "Utility Cargo Pants", category: "bottoms", price: 1799, stock: 10 },
  { id: 6, name: "Relaxed Fit Denim", category: "bottoms", price: 1899, stock: 8 },
  { id: 7, name: "Everyday Wide-Leg Trousers", category: "bottoms", price: 1599, stock: 5 },
  { id: 8, name: "City Track Pants", category: "bottoms", price: 1699, stock: 12 },
  { id: 9, name: "Essential Workwear Pants", category: "bottoms", price: 1799, stock: 3 },
  { id: 10, name: "Winter White Fleece Jacket", category: "outerwear", price: 2499, stock: 6 },
  { id: 11, name: "Minimal Cream Jacket", category: "outerwear", price: 2299, stock: 4 },
  { id: 12, name: "Heritage Navy Hunting Jacket", category: "outerwear", price: 2699, stock: 8 },
  { id: 13, name: "Plus Size Fleece Windbreaker", category: "outerwear", price: 2199, stock: 10 },
  { id: 14, name: "Cest Nous Leather Jacket", category: "outerwear", price: 2999, stock: 5 }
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
