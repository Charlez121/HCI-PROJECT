// ---------- Navigation underline ----------
const navigation = document.querySelector(".nav");
const navigationLinks = document.querySelectorAll(".nav-link");

const navigationSections = Array.from(navigationLinks).map((link) => ({
  link,
  section: document.getElementById(link.hash.slice(1))
})).filter((entry) => entry.section);

function setActiveNavigationLink(activeLink) {
  navigationLinks.forEach((link) => {
    const isActive = link === activeLink;
    link.classList.toggle("active", isActive);

    if (isActive) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  const navigationBounds = navigation.getBoundingClientRect();
  const activeLinkBounds = activeLink.getBoundingClientRect();

  navigation.style.setProperty(
    "--active-nav-left",
    `${activeLinkBounds.left - navigationBounds.left}px`
  );
  navigation.style.setProperty("--active-nav-width", `${activeLinkBounds.width}px`);
}

function updateActiveNavigationLink() {
  if (!navigationSections.length) return;

  const header = document.querySelector(".header");
  const activeLine =
    window.scrollY + header.offsetHeight + Math.min(120, window.innerHeight * 0.25);
  let currentSection = navigationSections[0];

  navigationSections.forEach((entry) => {
    const sectionTop = entry.section.getBoundingClientRect().top + window.scrollY;
    if (sectionTop <= activeLine) currentSection = entry;
  });

  const isAtPageBottom =
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  if (isAtPageBottom) {
    currentSection = navigationSections[navigationSections.length - 1];
  }

  setActiveNavigationLink(currentSection.link);
}

navigationLinks.forEach((link) => {
  link.addEventListener("click", () => setActiveNavigationLink(link));
});

window.addEventListener("scroll", updateActiveNavigationLink, { passive: true });
window.addEventListener("resize", updateActiveNavigationLink);
window.addEventListener("load", updateActiveNavigationLink);
window.addEventListener("hashchange", updateActiveNavigationLink);
window.addEventListener("pageshow", updateActiveNavigationLink);
updateActiveNavigationLink();


// ---------- Hero slider ----------
// Plays by itself, pauses while the visitor hovers or focuses it, and can be
// paused for good with the pause button (or arrows / dots / swipe to move by hand).
const hero = document.getElementById("hero");
const heroSlides = document.querySelectorAll(".hero .slide");
const heroDots = document.querySelectorAll(".hero .dot");
const heroPauseButton = document.querySelector(".hero-pause");
const HERO_SLIDE_TIME = 6000; // milliseconds each slide stays on screen
let activeSlideIndex = 0;
let heroElapsed = 0;
let heroLastFrame = null;
let heroIsHovered = false;
let heroHasFocus = false;
let heroIsPausedByUser = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function showHeroSlide(nextSlideIndex) {
  const slideCount = heroSlides.length;
  nextSlideIndex = (nextSlideIndex + slideCount) % slideCount;

  heroSlides[activeSlideIndex].classList.remove("active");
  heroDots[activeSlideIndex].classList.remove("active");
  heroDots[activeSlideIndex].removeAttribute("aria-current");
  heroDots[activeSlideIndex].style.setProperty("--progress", "0");

  activeSlideIndex = nextSlideIndex;
  heroElapsed = 0;

  heroSlides[activeSlideIndex].classList.add("active");
  heroDots[activeSlideIndex].classList.add("active");
  heroDots[activeSlideIndex].setAttribute("aria-current", "true");
}

function drawHeroPauseButton() {
  hero.classList.toggle("is-paused", heroIsPausedByUser);
  heroPauseButton.setAttribute("aria-pressed", String(heroIsPausedByUser));
  heroPauseButton.setAttribute("aria-label", heroIsPausedByUser ? "Play slideshow" : "Pause slideshow");
}

function runHeroTimer(time) {
  const isPaused = heroIsPausedByUser || heroIsHovered || heroHasFocus;
  if (heroLastFrame !== null && !isPaused) {
    heroElapsed += Math.min(time - heroLastFrame, 100);
  }
  heroLastFrame = time;

  if (heroElapsed >= HERO_SLIDE_TIME) showHeroSlide(activeSlideIndex + 1);
  heroDots[activeSlideIndex].style.setProperty("--progress", String(heroElapsed / HERO_SLIDE_TIME));
  requestAnimationFrame(runHeroTimer);
}

if (hero && heroSlides.length) {
  heroDots.forEach((dot, index) => {
    dot.addEventListener("click", () => showHeroSlide(index));
  });
  hero.querySelector(".hero-prev").addEventListener("click", () => showHeroSlide(activeSlideIndex - 1));
  hero.querySelector(".hero-next").addEventListener("click", () => showHeroSlide(activeSlideIndex + 1));

  heroPauseButton.addEventListener("click", () => {
    heroIsPausedByUser = !heroIsPausedByUser;
    drawHeroPauseButton();
  });

  hero.addEventListener("mouseenter", () => { heroIsHovered = true; });
  hero.addEventListener("mouseleave", () => { heroIsHovered = false; });
  hero.addEventListener("focusin", (event) => {
    heroHasFocus = event.target.matches(":focus-visible");
  });
  hero.addEventListener("focusout", (event) => {
    if (!hero.contains(event.relatedTarget)) heroHasFocus = false;
  });

  hero.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") showHeroSlide(activeSlideIndex - 1);
    if (event.key === "ArrowRight") showHeroSlide(activeSlideIndex + 1);
  });

  // Swipe on phones and tablets
  let swipeStartX = null;
  hero.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse") swipeStartX = event.clientX;
  });
  hero.addEventListener("pointerup", (event) => {
    if (swipeStartX === null) return;
    const distance = event.clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(distance) > 50) showHeroSlide(activeSlideIndex + (distance < 0 ? 1 : -1));
  });

  drawHeroPauseButton();
  requestAnimationFrame(runHeroTimer);
}


// ---------- Scroll reveal ----------
const revealElements = document.querySelectorAll(
  ".product, .cards .card, .story-panel"
);
const sectionTitles = document.querySelectorAll(".section-title");

revealElements.forEach((element) => element.classList.add("reveal"));

const revealObserver = new IntersectionObserver((entries) => {
  let visibleElementIndex = 0;

  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;

    entry.target.style.setProperty("--delay", `${visibleElementIndex * 0.1}s`);
    entry.target.classList.add("is-visible");
    revealObserver.unobserve(entry.target);
    visibleElementIndex++;
  });
}, {
  threshold: 0.15,
  rootMargin: "0px 0px -60px 0px"
});

revealElements.forEach((element) => revealObserver.observe(element));
sectionTitles.forEach((title) => revealObserver.observe(title));

// Replay a section title's reveal animation after its navigation link is clicked.
document.querySelectorAll('.nav-link:not([href="#home"])').forEach((link) => {
  link.addEventListener("click", () => {
    const sectionTitle = document.querySelector(`${link.hash} .section-title`);
    sectionTitle.classList.remove("is-visible");
    revealObserver.observe(sectionTitle);
  });
});

// ---------- Recently viewed row ----------
const recentlyViewedSection = document.getElementById("recently-viewed");
const recentlyViewedList = document.getElementById("recent-list");

function renderRecentlyViewed() {
  if (!recentlyViewedSection) return;

  const items = getRecentlyViewed().map(withCurrentDetails);
  recentlyViewedSection.hidden = items.length === 0;

  recentlyViewedList.replaceChildren(...items.map((item) => {
    const listItem = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recent-item";
    button.addEventListener("click", () => openProductModal(item.id));

    const image = document.createElement("img");
    image.src = imageUrl(item.image);
    image.alt = "";
    const name = document.createElement("span");
    name.className = "recent-name";
    name.textContent = item.name;
    const price = document.createElement("span");
    price.className = "recent-price";
    // Older saves kept the price as text such as "₱ 1,299".
    price.textContent = typeof item.price === "number" ? cardPrice(item.price) : item.price;

    button.append(image, name, price);
    listItem.append(button);
    return listItem;
  }));
}

document.getElementById("recent-clear")?.addEventListener("click", () => {
  saveRecentlyViewed([]);
  renderRecentlyViewed();
});

document.addEventListener("productmodal:close", renderRecentlyViewed);
renderRecentlyViewed();
