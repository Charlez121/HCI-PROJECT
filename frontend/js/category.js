const pageParams = new URLSearchParams(window.location.search);
const searchQuery = (pageParams.get("q") || "").trim();
const requestedCategory = pageParams.get("category");
const categoryTitles = { tops: "TOPS", bottoms: "BOTTOMS", outerwear: "OUTERWEAR" };

let category = null;
if (searchQuery) {
  category = { title: "SEARCH RESULTS", products: searchCatalog(searchQuery) };
} else if (Object.prototype.hasOwnProperty.call(categoryTitles, requestedCategory)) {
  category = {
    title: categoryTitles[requestedCategory],
    products: getProducts().filter((product) => product.category === requestedCategory)
  };
}

const categoryTitle = document.getElementById("category-title");
const categoryProducts = document.getElementById("category-products");
const emptyProductsMessage = document.getElementById("empty-products");
const categoryScrollLabel = document.getElementById("category-scroll-label");
const navigationLinks = document.querySelectorAll(".category-page .nav-link");
navigationLinks.forEach((link) => {
  link.addEventListener("click", () => {
    navigationLinks.forEach((navigationLink) => {
      const isActive = navigationLink === link;
      navigationLink.classList.toggle("active", isActive);
      if (isActive) {
        navigationLink.setAttribute("aria-current", "location");
      } else {
        navigationLink.removeAttribute("aria-current");
      }
    });
  });
});

const productsOnSale = category ? category.products.filter((product) => {
  const saved = getProducts().find((savedProduct) => savedProduct.id === product.id);
  return !saved || !saved.archived;
}) : [];

if (category) {
  document.title = `URBN | ${category.title}`;
  categoryTitle.textContent = category.title;
  categoryScrollLabel.textContent = category.title;
  categoryProducts.replaceChildren(...productsOnSale.map(createProductCard));
  setupProductCards();
  if (searchQuery) document.querySelector(".search-input").value = searchQuery;
  if (searchQuery && productsOnSale.length) {
    const count = document.createElement("p");
    count.className = "search-status search-count";
    count.setAttribute("role", "status");
    count.textContent = `${productsOnSale.length} ${productsOnSale.length === 1 ? "product" : "products"} found for "${searchQuery}".`;
    categoryTitle.after(count);
  }
  emptyProductsMessage.hidden = productsOnSale.length > 0;
  if (!productsOnSale.length) {
    emptyProductsMessage.textContent = searchQuery
      ? `No products match "${searchQuery}". Check the spelling, try a shorter word like "tee" or "jacket", or browse a category: `
      : "No products are available in this category yet.";
    if (searchQuery) {
      Object.entries(categoryTitles).forEach(([key, title]) => {
        const link = document.createElement("a");
        link.className = "empty-cta";
        link.href = `category.html?category=${key}`;
        link.textContent = title.charAt(0) + title.slice(1).toLowerCase();
        emptyProductsMessage.append(link, " ");
      });
    }
  }
} else {
  document.title = "URBN | Clothing";
  categoryTitle.textContent = "CATEGORY NOT FOUND";
  categoryScrollLabel.textContent = "CATEGORY NOT FOUND";
  emptyProductsMessage.textContent = "This clothing category is unavailable.";
  emptyProductsMessage.hidden = false;
}

function updateCategoryScrollLabel() {
  const headingHasScrolledPastHeader =
    categoryTitle.getBoundingClientRect().bottom <= document.querySelector(".header").offsetHeight;
  categoryScrollLabel.hidden = !headingHasScrolledPastHeader;
}

window.addEventListener("scroll", updateCategoryScrollLabel, { passive: true });
window.addEventListener("resize", updateCategoryScrollLabel);
updateCategoryScrollLabel();

