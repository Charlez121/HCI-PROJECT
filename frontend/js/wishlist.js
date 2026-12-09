// The Wishlist page. Load it after store.js and cart.js.
const wishlistList = document.getElementById("wishlist-items");

function renderWishlist() {
  const items = getWishlist().map(withCurrentDetails);
  wishlistList.replaceChildren();

  if (items.length === 0) {
    const emptyMessage = createElement("p", "cart-empty", "Your wishlist is empty. Tap the heart on a product to save it here. ");
    const shopLink = createElement("a", "empty-cta", "Browse new arrivals →");
    shopLink.href = "../HCIPROJECT.html#newarrivals";
    emptyMessage.append(shopLink);
    wishlistList.append(emptyMessage);
    return;
  }

  items.forEach((item) => {
    const row = createElement("div", "cart-item");
    const imageContainer = createElement("div", "cart-image");
    if (item.image) {
      const image = document.createElement("img");
      image.src = imageUrl(item.image);
      image.alt = "";
      imageContainer.append(image);
    }

    const details = createElement("div", "cart-info");
    details.append(
      createElement("p", "cart-name", item.name),
      createElement("p", "cart-price", peso(item.price))
    );

    const addButton = createElement("button", "cart-remove", "Choose size");
    addButton.addEventListener("click", () => openProductModal(item.id));
    const removeButton = createElement("button", "cart-remove", "Remove");
    removeButton.addEventListener("click", () => removeFromWishlist(item.id));

    row.append(imageContainer, details, addButton, removeButton);
    wishlistList.append(row);
  });
}

function removeFromWishlist(productId) {
  saveWishlist(getWishlist().filter((item) => item.id !== productId));
  renderWishlist();
}

renderWishlist();
