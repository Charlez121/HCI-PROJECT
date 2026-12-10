// Extras shared by every customer page: skip link, footer with newsletter sign-up,
// the Terms of Agreement window, back-to-top button with scroll progress, and the "/" shortcut to search.
// Load it last on the page.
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
      <p>&copy; ${new Date().getFullYear()} URBN. Student HCI project prototype.
        <button type="button" class="footer-terms" data-open-terms>Terms of Agreement</button></p>
      <p>Orders and accounts are saved on the URBN server.</p>
    </div>
  `;
  document.body.append(footer);

  const newsForm = footer.querySelector("#footer-news");
  const newsInput = footer.querySelector("#footer-news-email");
  const newsMessage = footer.querySelector("#footer-news-message");

  newsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = newsInput.value.trim().toLowerCase();

    if (!newsInput.checkValidity() || !email) {
      newsMessage.textContent = "Please enter a valid email address, like you@email.com.";
      newsMessage.classList.add("is-error");
      newsInput.setAttribute("aria-invalid", "true");
      newsInput.focus();
      return;
    }

    newsInput.removeAttribute("aria-invalid");
    newsMessage.classList.remove("is-error");

    try {
      const result = await api("newsletter", { method: "POST", body: { email } });
      newsForm.reset();
      newsMessage.textContent = result.alreadyJoined
        ? "You're already on the list. See you at the next drop!"
        : "You're on the list! We'll email you about the next drop.";
    } catch (error) {
      newsMessage.textContent = error.message;
      newsMessage.classList.add("is-error");
    }
  });

  newsInput.addEventListener("input", () => {
    if (newsInput.getAttribute("aria-invalid") === "true" && newsInput.checkValidity()) {
      newsInput.removeAttribute("aria-invalid");
      newsMessage.textContent = "";
      newsMessage.classList.remove("is-error");
    }
  });

  // ---------- Terms of Agreement (opened from the footer and the sign-up form) ----------
  const termsDialog = document.createElement("dialog");
  termsDialog.className = "terms-dialog";
  termsDialog.setAttribute("aria-labelledby", "terms-title");
  termsDialog.innerHTML = `
    <p class="terms-updated">Last updated December 10, 2026</p>
    <h2 id="terms-title" tabindex="-1">Terms of Agreement</h2>
    <p>By creating an account or placing an order on URBN, you agree to these terms.
      URBN is a student HCI project prototype.</p>
    <ol class="terms-list">
      <li><strong>Your account.</strong> Use your real name, contact number and address so your
        orders reach you, and keep your password to yourself.</li>
      <li><strong>Orders and payment.</strong> Prices are in Philippine pesos. You can pay by Cash on
        Delivery or GCash. We deliver within Quezon City only.</li>
      <li><strong>Cancelling.</strong> You can cancel an order from your account while it is still
        Pending. Once we start preparing it, it can no longer be cancelled.</li>
      <li><strong>Reviews and designs.</strong> Reviews show the name you give, so keep them honest and
        respectful. We may remove reviews that are not. Only submit designs you made yourself.</li>
      <li><strong>Your information.</strong> We use your details only to run the shop, such as
        delivering your orders and sending drop alerts if you join. We never sell them, and passwords
        are stored scrambled so no one can read them. We respect your privacy under the Data Privacy
        Act of 2012 (RA 10173).</li>
      <li><strong>Changes.</strong> If these terms change, we will update them here.</li>
    </ol>
    <div class="terms-actions">
      <button type="button" class="account-btn" data-close-terms>Close</button>
    </div>`;
  document.body.append(termsDialog);

  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-open-terms]")) return;
    termsDialog.showModal();
    // Start reading at the title, not at the Close button at the bottom.
    termsDialog.querySelector("#terms-title").focus();
  });
  termsDialog.querySelector("[data-close-terms]").addEventListener("click", () => termsDialog.close());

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
      const modalIsOpen = document.querySelector(".modal:not([hidden]), dialog[open]");
      if (event.key !== "/" || typingTarget || modalIsOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      searchBox.focus();
    });
  }
})();
