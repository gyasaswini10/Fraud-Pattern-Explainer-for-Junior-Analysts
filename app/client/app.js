// FraudReasoner Stunning Corporate Home Page Interactions
document.addEventListener("DOMContentLoaded", () => {
  console.log("FraudReasoner Stunning Corporate Homepage initialized.");

  // 1. Navigation Active Link & Translucent Compact Navbar Effect
  const header = document.querySelector("header");
  const sections = document.querySelectorAll("section, main > section");
  const navLi = document.querySelectorAll("nav ul li");

  window.addEventListener("scroll", () => {
    // Navbar Compact Effect on Scroll
    if (window.scrollY > 50) {
      if (header) {
        header.style.padding = "0.75rem 2rem";
        header.style.backgroundColor = "rgba(42, 20, 8, 0.95)";
        header.style.backdropFilter = "blur(8px)";
        header.style.boxShadow = "0 8px 30px rgba(42, 20, 8, 0.15)";
      }
    } else {
      if (header) {
        header.style.padding = "1.25rem 2rem";
        header.style.backgroundColor = "var(--navbar-footer)";
        header.style.backdropFilter = "none";
        header.style.boxShadow = "var(--shadow-sm)";
      }
    }

    // Scroll Spy active navigation item
    let current = "";
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.clientHeight;
      if (pageYOffset >= (sectionTop - 180)) {
        current = section.getAttribute("id") || "";
      }
    });

    navLi.forEach(li => {
      li.classList.remove("active");
      const a = li.querySelector("a");
      if (a && a.getAttribute("href").substring(1) === current) {
        li.classList.add("active");
      }
    });
  });

  // 2. Smooth Scrolling for Navigation Links
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const href = this.getAttribute('href');
      if (href === "#") return;
      
      e.preventDefault();
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    });
  });

  // 3. High-Fidelity Intersection Observer Progress Bar Animations
  const progressBars = document.querySelectorAll(".visual-progress-bar");
  const fillElements = [];

  // Reset progress bar widths to 0 initially for the animation trigger
  progressBars.forEach(bar => {
    const fill = bar.querySelector(".bar-fill");
    if (fill) {
      const targetWidth = fill.style.width || "0%";
      fillElements.push({ element: fill, target: targetWidth });
      fill.style.width = "0%";
    }
  });

  // Set up the intersection observer to trigger when the visual card is on-screen
  const visualObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        // Expand bars smoothly to their target widths
        fillElements.forEach(item => {
          setTimeout(() => {
            item.element.style.width = item.target;
          }, 200);
        });
        // Disconnect after animating once to conserve resources
        visualObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.25 });

  const visualCard = document.querySelector(".visual-card");
  if (visualCard) {
    visualObserver.observe(visualCard);
  }
});
