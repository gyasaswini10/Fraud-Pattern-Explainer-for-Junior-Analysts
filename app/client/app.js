// Calibo FraudReasoner Stunning Corporate Homepage Interactions
document.addEventListener("DOMContentLoaded", () => {
  console.log("Calibo FraudReasoner Corporate Homepage initialized.");

  // 1. Navigation Active Link & Translucent Compact Navbar Effect
  const header = document.querySelector("header");
  const sections = document.querySelectorAll("section, main > section");
  const navLi = document.querySelectorAll("nav ul li");

  window.addEventListener("scroll", () => {
    // Navbar Compact Effect on Scroll
    if (window.scrollY > 50) {
      if (header) {
        header.style.padding = "0.75rem 2rem";
        header.style.backgroundColor = "rgba(42, 20, 8, 0.96)";
        header.style.backdropFilter = "blur(10px)";
        header.style.boxShadow = "0 8px 30px rgba(42, 20, 8, 0.2)";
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

  // 4. Testimonials Slider Carousel Logic
  const slides = document.querySelectorAll(".testimonial-slide");
  const dots = document.querySelectorAll(".slider-dots .dot");
  const prevBtn = document.getElementById("slider-prev");
  const nextBtn = document.getElementById("slider-next");
  
  let currentSlideIndex = 0; // Starts at Daniel R. (Index 0 in slides list)
  const slideCount = slides.length;
  let autoplayTimer = null;

  // Initialize the carousel active positions
  function initializeCarousel() {
    // Show Daniel R. initially
    goToSlide(0);
    startAutoplay();
  }

  function goToSlide(index) {
    // Safety boundaries
    if (index < 0) index = slideCount - 1;
    if (index >= slideCount) index = 0;

    // Remove active classes
    slides.forEach(slide => slide.classList.remove("active"));
    dots.forEach(dot => dot.classList.remove("active"));

    // Set active states
    slides[index].classList.add("active");
    dots[index].classList.add("active");

    currentSlideIndex = index;
  }

  function nextSlide() {
    goToSlide(currentSlideIndex + 1);
  }

  function prevSlide() {
    goToSlide(currentSlideIndex - 1);
  }

  // Setup click listeners for arrows
  if (prevBtn && nextBtn) {
    prevBtn.addEventListener("click", () => {
      prevSlide();
      resetAutoplay();
    });

    nextBtn.addEventListener("click", () => {
      nextSlide();
      resetAutoplay();
    });
  }

  // Setup click listeners for pagination dots
  dots.forEach((dot, index) => {
    dot.addEventListener("click", () => {
      goToSlide(index);
      resetAutoplay();
    });
  });

  // Autoplay functionality (5 seconds interval)
  function startAutoplay() {
    autoplayTimer = setInterval(nextSlide, 5000);
  }

  function resetAutoplay() {
    clearInterval(autoplayTimer);
    startAutoplay();
  }

  // Fire up the slider
  if (slides.length > 0) {
    initializeCarousel();
  }
});
