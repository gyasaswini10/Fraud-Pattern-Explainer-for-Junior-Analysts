// FraudReasoner Static Homepage Interactions
document.addEventListener("DOMContentLoaded", () => {
  console.log("FraudReasoner Corporate Home Page initialized successfully.");

  // 1. Navigation Active State Scroll Observer
  const sections = document.querySelectorAll("section, header");
  const navLi = document.querySelectorAll("nav ul li");

  window.addEventListener("scroll", () => {
    let current = "";
    
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.clientHeight;
      if (pageYOffset >= (sectionTop - 150)) {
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

  // 2. Smooth scrolling for internal anchor links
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
});
