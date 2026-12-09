// Search box with suggestions. Enter or the search button opens the results page.
// Load after store.js (and product-modal.js where suggestions should open the pop-up).
const SEARCH_WORDS = {
  tops: "top tee tees shirt shirts t-shirt tshirt",
  bottoms: "bottom pants pant trousers jeans",
  outerwear: "jacket jackets coat outer"
};
// Names used on the home page cards, so searching them also works.
const SEARCH_ALIASES = { 0: "stay gold", 1: "urban graffiti crop", 2: "acid wash graphic top" };

// Every word typed must appear somewhere in the product's name or type.
function searchCatalog(query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];

  return getProducts().filter((product) => {
    if (product.archived) return false;
    const text = [
      product.name, product.category, SEARCH_WORDS[product.category], SEARCH_ALIASES[product.id]
    ].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

(() => {
  const form = document.querySelector(".search");
  const input = form?.querySelector(".search-input");
  if (!input) return;

  let list = form.querySelector(".suggestions");
  if (!list) {
    list = document.createElement("ul");
    list.className = "suggestions";
    form.append(list);
  }
  list.hidden = true;
  list.id = "search-suggestions";
  list.setAttribute("role", "listbox");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("autocomplete", "off");

  let activeIndex = -1;
  const resultsUrl = (query) => `${SITE_ROOT}category.html?q=${encodeURIComponent(query)}`;

  function close() {
    list.hidden = true;
    activeIndex = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function choose(product) {
    close();
    input.value = product.name;
    if (typeof openProductModal === "function") openProductModal(product.id);
    else window.location.href = resultsUrl(product.name);
  }

  function render() {
    const query = input.value.trim();
    close();
    if (!query) return;

    const matches = searchCatalog(query).slice(0, 6);
    list.replaceChildren(...matches.map((product, index) => {
      const item = document.createElement("li");
      item.setAttribute("role", "presentation");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "suggestion-item";
      button.id = `search-option-${index}`;
      button.setAttribute("role", "option");
      button.tabIndex = -1;

      const image = document.createElement("img");
      image.src = imageUrl(getProductImage(product.id));
      image.alt = "";
      const details = document.createElement("span");
      details.className = "suggestion-details";
      const name = document.createElement("span");
      name.className = "suggestion-name";
      name.textContent = product.name;
      const price = document.createElement("span");
      price.className = "suggestion-price";
      price.textContent = peso(product.price);
      details.append(name, price);
      button.append(image, details);
      button.addEventListener("click", () => choose(product));
      item.append(button);
      return item;
    }));

    if (!matches.length) {
      const empty = document.createElement("li");
      empty.className = "suggestion-empty";
      empty.textContent = `No products match "${query}".`;
      list.append(empty);
    }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  input.addEventListener("input", render);

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) render();
      const options = list.querySelectorAll(".suggestion-item");
      if (!options.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      activeIndex = activeIndex === -1 && step === -1
        ? options.length - 1
        : (activeIndex + step + options.length) % options.length;
      options.forEach((option, index) => option.setAttribute("aria-selected", String(index === activeIndex)));
      input.setAttribute("aria-activedescendant", options[activeIndex].id);
      options[activeIndex].scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter" && activeIndex >= 0 && !list.hidden) {
      event.preventDefault();
      list.querySelectorAll(".suggestion-item")[activeIndex].click();
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) {
      input.focus();
      if (typeof showToast === "function") showToast("Type something to search for", null);
      return;
    }
    window.location.href = resultsUrl(query);
  });

  document.addEventListener("click", (event) => {
    if (!form.contains(event.target)) close();
  });

  // Old "?q=" links to the home page go to the results page.
  const oldQuery = new URLSearchParams(window.location.search).get("q");
  if (oldQuery && document.body.id === "home") window.location.replace(resultsUrl(oldQuery));
})();
