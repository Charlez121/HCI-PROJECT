// Extras shared by every customer page: skip link, footer with newsletter sign-up,
// back-to-top button with scroll progress, and the "/" shortcut to search.
// Load it last on the page. Everything is saved in this browser only, like the rest of the prototype.
(() => {
  const root = window.location.pathname.includes("/pages/") ? "../" : "";
  const pages = root ? "" : "pages/";
  const isHome = document.body.id === "home";
  const homeUrl = isHome ? "" : `${root}HCIPROJECT.html`;

  // ---------- Skip link (keyboard users jump past the header) ----------
  const mainContent = document.querySelector("main");
  if (mainContent) {
    if (!mainContent.id) mainContent.id = "main-content";
    mainContent.tabIndex = -1;
    const skipLink = document.createElement("a");
    skipLink.className = "skip-link";
    skipLink.href = `#${mainContent.id}`;
    skipLink.textContent = "Skip to main content";
    document.body.prepend(skipLink);
  }

  // ---------- Footer ----------
  const footer = document.createElement("footer");
  footer.className = "site-footer";
  footer.innerHTML = `
    <div class="footer-top">
      <div class="footer-brand">
        <a href="${homeUrl}#home" class="footer-logo">URBN</a>
        <p>Original streetwear made with young creators from Quezon City.</p>
        <ul class="footer-pay" aria-label="Payment options">
          <li>Cash on delivery</li>
          <li>GCash</li>
        </ul>
      </div>

      <nav class="footer-links" aria-label="Shop">
        <h2>Shop</h2>
        <a href="${homeUrl}#newarrivals">New arrivals</a>
        <a href="${root}category.html?category=tops">Tops</a>
        <a href="${root}category.html?category=bottoms">Bottoms</a>
        <a href="${root}category.html?category=outerwear">Outerwear</a>
      </nav>

      <nav class="footer-links" aria-label="Your account">
        <h2>Your URBN</h2>
        <a href="${pages}account.html">Account &amp; orders</a>
        <a href="${pages}wishlist.html">Wishlist</a>
        <a href="${pages}cart.html">Cart</a>
      </nav>

      <nav class="footer-links" aria-label="Community">
        <h2>Community</h2>
        <a href="${homeUrl}#about">Our story</a>
        <a href="${homeUrl}#creators">Submit a design</a>
      </nav>

      <form class="footer-news" id="footer-news" novalidate>
        <h2 id="footer-news-title">Get drop alerts</h2>
        <p>Be first to know when new pieces land.</p>
        <div class="footer-news-row">
          <label class="visually-hidden" for="footer-news-email">Email address</label>
          <input id="footer-news-email" type="email" name="email" placeholder="you@email.com"
            autocomplete="email" maxlength="120" required aria-describedby="footer-news-message">
          <button type="submit">Join</button>
        </div>
        <p class="footer-news-message" id="footer-news-message" role="status" aria-live="polite"></p>
      </form>
    </div>

    <div class="footer-bottom">
      <p>&copy; ${new Date().getFullYear()} URBN. Student HCI project prototype.</p>
      <p>Demo data is saved in this browser only.</p>
    </div>
  `;
  document.body.append(footer);

  const newsForm = footer.querySelector("#footer-news");
  const newsInput = footer.querySelector("#footer-news-email");
  const newsMessage = footer.querySelector("#footer-news-message");

  newsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = newsInput.value.trim().toLowerCase();

    if (!newsInput.checkValidity() || !email) {
      newsMessage.textContent = "Please enter a valid email address, like you@email.com.";
      newsMessage.classList.add("is-error");
      newsInput.setAttribute("aria-invalid", "true");
      newsInput.focus();
      return;
    }

    const signups = JSON.parse(localStorage.getItem("newsletterSignups")) || [];
    newsInput.removeAttribute("aria-invalid");
    newsMessage.classList.remove("is-error");

    if (signups.some((signup) => signup.email === email)) {
      newsMessage.textContent = "You're already on the list. See you at the next drop!";
      return;
    }

    signups.push({ email, joinedAt: new Date().toISOString() });
    localStorage.setItem("newsletterSignups", JSON.stringify(signups));
    newsForm.reset();
    newsMessage.textContent = "You're on the list! (Saved in this browser for the demo.)";
  });

  newsInput.addEventListener("input", () => {
    if (newsInput.getAttribute("aria-invalid") === "true" && newsInput.checkValidity()) {
      newsInput.removeAttribute("aria-invalid");
      newsMessage.textContent = "";
      newsMessage.classList.remove("is-error");
    }
  });

  // ---------- Back to top, with a ring that fills as you scroll ----------
  const backToTop = document.createElement("button");
  backToTop.type = "button";
  backToTop.className = "back-to-top";
  backToTop.setAttribute("aria-label", "Back to top");
  backToTop.innerHTML = `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle class="back-to-top-track" cx="24" cy="24" r="21"></circle>
      <circle class="back-to-top-ring" cx="24" cy="24" r="21" pathLength="100"></circle>
      <path class="back-to-top-arrow" d="M24 31V17M17.5 23.5 24 17l6.5 6.5"></path>
    </svg>`;
  document.body.append(backToTop);

  function updateBackToTop() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? window.scrollY / scrollable : 0;
    backToTop.style.setProperty("--scroll-progress", String(Math.min(progress, 1)));
    backToTop.classList.toggle("is-visible", window.scrollY > 600);
  }

  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0 });
    document.querySelector(".logo")?.focus({ preventScroll: true });
  });

  window.addEventListener("scroll", updateBackToTop, { passive: true });
  window.addEventListener("resize", updateBackToTop);
  updateBackToTop();

  // ---------- Press "/" to jump to the search box ----------
  const searchBox = document.querySelector(".search-input");
  if (searchBox) {
    searchBox.setAttribute("aria-keyshortcuts", "/");
    const shortcutHint = document.createElement("kbd");
    shortcutHint.className = "search-kbd";
    shortcutHint.title = "Press / to search";
    shortcutHint.textContent = "/";
    searchBox.after(shortcutHint);

    document.addEventListener("keydown", (event) => {
      const typingTarget = event.target.closest?.("input, textarea, select, [contenteditable]");
      const modalIsOpen = document.querySelector(".modal:not([hidden])");
      if (event.key !== "/" || typingTarget || modalIsOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      searchBox.focus();
    });
  }
})();
