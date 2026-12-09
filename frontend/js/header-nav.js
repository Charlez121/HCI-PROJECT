const headerNavigation = document.querySelector(".nav");
const headerNavigationLinks = headerNavigation
  ? Array.from(headerNavigation.querySelectorAll(".nav-link"))
  : [];

if (headerNavigation && headerNavigationLinks.length) {
  function setMovingUnderline(link) {
    const navigationBounds = headerNavigation.getBoundingClientRect();
    const linkBounds = link.getBoundingClientRect();

    headerNavigation.style.setProperty(
      "--active-nav-left",
      `${linkBounds.left - navigationBounds.left}px`
    );
    headerNavigation.style.setProperty("--active-nav-width", `${linkBounds.width}px`);
  }

  function restoreActiveUnderline() {
    const activeLink =
      headerNavigationLinks.find((link) => link.classList.contains("active")) ||
      headerNavigationLinks.find((link) => link.getAttribute("aria-current") === "location");

    if (activeLink) {
      setMovingUnderline(activeLink);
    } else {
      headerNavigation.style.setProperty("--active-nav-left", "0px");
      headerNavigation.style.setProperty("--active-nav-width", "0px");
    }
  }

  headerNavigationLinks.forEach((link) => {
    link.addEventListener("mouseenter", () => setMovingUnderline(link));
    link.addEventListener("focus", () => setMovingUnderline(link));
  });

  headerNavigation.addEventListener("mouseleave", restoreActiveUnderline);
  headerNavigation.addEventListener("focusout", (event) => {
    if (!headerNavigation.contains(event.relatedTarget)) restoreActiveUnderline();
  });

  window.addEventListener("resize", restoreActiveUnderline);
  restoreActiveUnderline();
}
