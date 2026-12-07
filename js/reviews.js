// Product ratings and written reviews, saved in this browser.
function getReviews() {
  return JSON.parse(localStorage.getItem("reviews")) || [];
}

// Draws the summary, the list and the form into "container".
// With a productId it covers that product; without one it covers the whole shop.
function renderReviews(container, productId) {
  const wholeShop = productId === undefined;
  const products = getProducts().filter((product) => !product.archived);
  const prefix = wholeShop ? "store" : "item";
  const account = getCurrentAccount();

  container.innerHTML = `
    <div class="reviews">
      <form class="review-form" novalidate>
        <h3>Write a review</h3>
        <label class="review-product-field" for="${prefix}-review-product">Product</label>
        <select id="${prefix}-review-product" class="review-product-field" name="product"></select>
        <fieldset class="star-input">
          <legend>Your rating</legend>
          <div></div>
        </fieldset>
        <label for="${prefix}-review-name">Your name</label>
        <input id="${prefix}-review-name" name="author" maxlength="60" autocomplete="name">
        <label for="${prefix}-review-comment">Your feedback</label>
        <textarea id="${prefix}-review-comment" name="comment" rows="3" maxlength="600"></textarea>
        <p class="form-error" role="alert"></p>
        <button type="submit" class="account-btn">Submit review</button>
      </form>
      <div class="review-results">
        <h3>${wholeShop ? "Latest reviews" : "Reviews for this item"}</h3>
        <p class="review-summary"></p>
        <ul class="review-list"></ul>
      </div>
    </div>`;

  const form = container.querySelector("form");
  const productSelect = form.querySelector("select");
  if (wholeShop) {
    productSelect.add(new Option("Choose a product", ""));
    products.forEach((product) => productSelect.add(new Option(product.name, product.id)));
  } else {
    form.querySelectorAll(".review-product-field").forEach((element) => element.remove());
  }

  // Radios are listed 1 to 5 so arrow keys move naturally.
  const starBox = form.querySelector(".star-input div");
  for (let value = 1; value <= 5; value++) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "rating";
    radio.value = value;
    radio.setAttribute("aria-label", `${value} ${value === 1 ? "star" : "stars"}`);
    const star = document.createElement("span");
    star.textContent = "★";
    star.setAttribute("aria-hidden", "true");
    label.append(radio, star);
    starBox.append(label);
  }
  starBox.addEventListener("change", (event) => {
    starBox.querySelectorAll("label").forEach((label, index) => {
      label.classList.toggle("is-on", index < Number(event.target.value));
    });
  });

  form.elements.author.value = [account?.firstName, account?.lastName].filter(Boolean).join(" ");

  const summary = container.querySelector(".review-summary");
  const list = container.querySelector(".review-list");
  const reviews = getReviews().filter((review) => wholeShop || review.productId === productId);
  const average = reviews.reduce((sum, review) => sum + review.rating, 0) / (reviews.length || 1);
  summary.textContent = reviews.length
    ? `${average.toFixed(1)} out of 5 · ${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`
    : "No reviews yet. Be the first to share your feedback.";

  reviews.slice(0, wholeShop ? 6 : 20).forEach((review) => {
    const item = document.createElement("li");
    const heading = document.createElement("p");
    const name = document.createElement("strong");
    name.textContent = review.name;
    const stars = document.createElement("span");
    stars.className = "review-stars";
    stars.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
    stars.setAttribute("role", "img");
    stars.setAttribute("aria-label", `${review.rating} out of 5 stars`);
    const date = document.createElement("time");
    date.dateTime = review.date;
    date.textContent = new Date(review.date).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    heading.append(name, stars, date);

    item.append(heading);
    if (wholeShop) {
      const product = document.createElement("p");
      product.className = "review-product";
      product.textContent = review.productName;
      item.append(product);
    }
    const comment = document.createElement("p");
    comment.textContent = review.comment;
    item.append(comment);
    list.append(item);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = form.querySelector(".form-error");
    const id = wholeShop ? (productSelect.value === "" ? null : Number(productSelect.value)) : productId;
    const rating = Number(form.querySelector('input[name="rating"]:checked')?.value);
    const name = form.elements.author.value.trim();
    const comment = form.elements.comment.value.trim();

    error.textContent = id === null ? "Please choose a product."
      : !rating ? "Please choose a star rating."
      : !name ? "Please enter your name."
      : comment.length < 5 ? "Please write a short comment (at least 5 characters)."
      : "";
    if (error.textContent) return;

    try {
      localStorage.setItem("reviews", JSON.stringify([{
        productId: id,
        productName: products.find((item) => item.id === id)?.name || "",
        name,
        rating,
        comment,
        email: localStorage.getItem("currentUser") || "",
        date: new Date().toISOString()
      }, ...getReviews()]));
    } catch (saveError) {
      console.error("Could not save the review.", saveError);
      error.textContent = "We couldn't save your review in this browser. Please try again.";
      return;
    }

    renderReviews(container, productId);
    const storeBox = document.getElementById("store-reviews");
    if (storeBox && storeBox !== container) renderReviews(storeBox);
    showToast("Thanks! Your review was posted", null);
  });
}

if (document.getElementById("store-reviews")) {
  renderReviews(document.getElementById("store-reviews"));
}
