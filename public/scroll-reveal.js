// Lightweight, reusable reveal motion for page sections as they enter the viewport.
(function installScrollReveals() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;

  const selector = [
    "#publicHome main > section", ".public-footer",
    "#app main > header", "#app main > .daily", "#app main > #technieksSection",
    "#stats > *", "#content > *", "#content .panel", "#content .card",
    "#content .stat", "#content .faq-category", "#content .approval-work-item",
    "#content .specialist-workspace", "#content .activity-row"
  ].join(",");
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("scroll-reveal--visible");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.08, rootMargin: "0px 0px -7% 0px" });

  function visit(root, action) {
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    if (root.matches(selector)) action(root);
    root.querySelectorAll(selector).forEach(action);
  }

  function observe(element) {
    if (element.classList.contains("scroll-reveal")) return;
    element.classList.add("scroll-reveal");
    observer.observe(element);
  }

  visit(document.documentElement, observe);
  const changes = new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => visit(node, observe));
      record.removedNodes.forEach(node => visit(node, element => observer.unobserve(element)));
    }
  });
  changes.observe(document.body, { childList: true, subtree: true });
})();
