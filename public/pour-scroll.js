// Lightweight scroll-linked liquid wash for the existing public homepage.
const POUR_SCROLL_CONFIG = Object.freeze({
  maxPixelRatio: 1.5,
  mobilePixelRatio: 1,
  levelSmoothingMs: 85,
  maxWaveAmplitude: 9,
  primaryWaveSpeed: 0.00075,
  secondaryWaveSpeed: 0.00048,
  routeFadeMs: 280,
  colors: {
    surface: "rgba(164, 225, 219, 0.18)",
    middle: "rgba(104, 190, 187, 0.20)",
    depth: "rgba(54, 145, 166, 0.24)",
    highlight: "rgba(255, 255, 255, 0.46)",
    reflection: "rgba(255, 255, 255, 0.10)"
  }
});

(() => {
  const home = document.getElementById("publicHome");
  const login = document.getElementById("login");
  if (!home || !login) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return;
  canvas.className = "pour-liquid-canvas";
  canvas.setAttribute("aria-hidden", "true");
  home.append(canvas);

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let targetLevel = 0;
  let level = 0;
  let frame = 0;
  let previousFrameTime = 0;
  let routeTimer = 0;
  let transitioningTo = null;
  let savedHomeScroll = Number(window.history.state?.homeScrollY) || 0;

  function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    const mobile = window.matchMedia("(max-width: 700px)").matches;
    pixelRatio = Math.min(window.devicePixelRatio || 1, mobile
      ? POUR_SCROLL_CONFIG.mobilePixelRatio
      : POUR_SCROLL_CONFIG.maxPixelRatio);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    requestDraw();
  }

  function readScrollProgress() {
    const scrollable = Math.max(0, document.documentElement.scrollHeight - height);
    targetLevel = scrollable ? Math.max(0, Math.min(1, window.scrollY / scrollable)) : 0;
  }

  function drawLiquid(time) {
    context.clearRect(0, 0, width, height);
    if (level <= 0.001) return;

    const fillHeight = level * height;
    const amplitude = reducedMotion.matches
      ? 0
      : Math.min(POUR_SCROLL_CONFIG.maxWaveAmplitude, fillHeight * 0.12);
    const surfaceY = height - fillHeight;
    const primaryPhase = time * POUR_SCROLL_CONFIG.primaryWaveSpeed;
    const secondaryPhase = time * POUR_SCROLL_CONFIG.secondaryWaveSpeed;
    const step = width < 700 ? 18 : 14;
    const points = [];

    for (let x = 0; x <= width + step; x += step) {
      const ratio = Math.min(1, x / Math.max(1, width));
      const wave = amplitude * (
        Math.sin(ratio * Math.PI * 2.15 + primaryPhase) * 0.72 +
        Math.sin(ratio * Math.PI * 4.3 - secondaryPhase) * 0.28
      );
      points.push({ x: Math.min(x, width), y: surfaceY + wave });
    }

    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      const middleX = (previous.x + current.x) / 2;
      const middleY = (previous.y + current.y) / 2;
      context.quadraticCurveTo(previous.x, previous.y, middleX, middleY);
    }
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.closePath();

    const gradient = context.createLinearGradient(0, surfaceY, 0, height);
    gradient.addColorStop(0, POUR_SCROLL_CONFIG.colors.surface);
    gradient.addColorStop(0.42, POUR_SCROLL_CONFIG.colors.middle);
    gradient.addColorStop(1, POUR_SCROLL_CONFIG.colors.depth);
    context.fillStyle = gradient;
    context.fill();

    // Clip the reflections to the liquid body so the page stays calm and clear.
    context.save();
    context.clip();
    context.strokeStyle = POUR_SCROLL_CONFIG.colors.reflection;
    context.lineWidth = 1;
    for (let index = 0; index < 2; index += 1) {
      const y = surfaceY + fillHeight * (0.35 + index * 0.26);
      const drift = Math.sin(primaryPhase + index * 1.4) * 14;
      context.beginPath();
      context.moveTo(width * 0.08 + drift, y);
      context.bezierCurveTo(width * 0.3, y - 12, width * 0.58, y + 13, width * 0.92 - drift, y - 2);
      context.stroke();
    }
    context.restore();

    // A narrow glint follows the wave crest without adding particles or DOM nodes.
    context.save();
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      context.quadraticCurveTo(previous.x, previous.y,
        (previous.x + current.x) / 2, (previous.y + current.y) / 2);
    }
    context.strokeStyle = POUR_SCROLL_CONFIG.colors.highlight;
    context.lineWidth = 1.1;
    context.shadowColor = "rgba(224, 255, 250, 0.45)";
    context.shadowBlur = 8;
    context.stroke();
    context.restore();
  }

  function renderFrame(time) {
    frame = 0;
    if (home.hidden || document.hidden) return;

    const elapsed = previousFrameTime ? Math.min(48, time - previousFrameTime) : 16;
    previousFrameTime = time;
    if (reducedMotion.matches) {
      level = targetLevel;
    } else {
      const smoothing = 1 - Math.exp(-elapsed / POUR_SCROLL_CONFIG.levelSmoothingMs);
      level += (targetLevel - level) * smoothing;
      if (Math.abs(targetLevel - level) < 0.001) level = targetLevel;
    }

    drawLiquid(time);
    const settling = Math.abs(targetLevel - level) > 0.001;
    if (settling || (level > 0.001 && !reducedMotion.matches)) {
      frame = window.requestAnimationFrame(renderFrame);
    } else {
      previousFrameTime = 0;
    }
  }

  function requestDraw() {
    if (home.hidden || document.hidden || frame) return;
    readScrollProgress();
    frame = window.requestAnimationFrame(renderFrame);
  }

  window.addEventListener("scroll", requestDraw, { passive: true });
  window.addEventListener("resize", resizeCanvas, { passive: true });
  document.addEventListener("visibilitychange", requestDraw);
  window.addEventListener("pagehide", () => {
    window.cancelAnimationFrame(frame);
    frame = 0;
    previousFrameTime = 0;
  }, { once: true });
  window.addEventListener("pageshow", requestDraw);
  new MutationObserver(() => {
    if (home.hidden) {
      window.cancelAnimationFrame(frame);
      frame = 0;
      context.clearRect(0, 0, width, height);
      return;
    }
    requestDraw();
  }).observe(home, { attributes: true, attributeFilter: ["hidden"] });
  resizeCanvas();
  readScrollProgress();

  function configureLogin(signup) {
    if (typeof selectRole === "function") selectRole("student");
    if (signup) {
      document.getElementById("showStudentSignup")?.click();
      return;
    }
    const signupForm = document.getElementById("studentSignupForm");
    const loginForm = document.getElementById("loginForm");
    if (signupForm) signupForm.hidden = true;
    if (loginForm) loginForm.hidden = false;
    const heading = document.getElementById("authHeading");
    const description = document.getElementById("roleDescription");
    if (heading) heading.textContent = "Student Sign In";
    if (description) description.textContent = "Discover events, book your place and keep your tickets together.";
  }

  function clearRouteClasses() {
    home.classList.remove("pour-route-out", "pour-route-in", "is-visible");
    login.classList.remove("pour-route-out", "pour-route-in", "is-visible");
  }

  function showLogin(signup = false, { addHistory = true, animate = true } = {}) {
    if (transitioningTo === "login") return;
    transitioningTo = "login";
    if (!home.hidden) savedHomeScroll = window.scrollY;
    configureLogin(signup);
    if (addHistory && window.location.hash !== "#login") {
      window.history.pushState({ ...window.history.state, pourLogin: true, homeScrollY: savedHomeScroll }, "",
        `${window.location.pathname}${window.location.search}#login`);
    }

    window.clearTimeout(routeTimer);
    login.hidden = false;
    clearRouteClasses();
    if (!animate || reducedMotion.matches) {
      home.hidden = true;
      window.scrollTo(0, 0);
      transitioningTo = null;
      requestAnimationFrame(() => document.getElementById("loginWelcome")?.focus({ preventScroll: true }));
      return;
    }

    home.classList.add("pour-route-out");
    login.classList.add("pour-route-in");
    requestAnimationFrame(() => login.classList.add("is-visible"));
    routeTimer = window.setTimeout(() => {
      home.hidden = true;
      window.scrollTo(0, 0);
      clearRouteClasses();
      transitioningTo = null;
      document.getElementById("loginWelcome")?.focus({ preventScroll: true });
    }, POUR_SCROLL_CONFIG.routeFadeMs);
  }

  function showHome({ animate = true } = {}) {
    if (transitioningTo === "home" || (!home.hidden && login.hidden)) return;
    transitioningTo = "home";
    window.clearTimeout(routeTimer);
    login.hidden = false;
    home.hidden = false;
    const anchor = window.location.hash.slice(1);
    if (anchor === "landingEvents" || anchor === "landingAbout") {
      document.getElementById(anchor)?.scrollIntoView({ block: "start" });
    } else {
      window.scrollTo(0, savedHomeScroll);
    }
    clearRouteClasses();
    if (!animate || reducedMotion.matches) {
      login.hidden = true;
      transitioningTo = null;
      requestAnimationFrame(() => document.getElementById("publicHomeHeading")?.focus({ preventScroll: true }));
      return;
    }

    home.classList.add("pour-route-in");
    login.classList.add("pour-route-out");
    requestAnimationFrame(() => home.classList.add("is-visible"));
    routeTimer = window.setTimeout(() => {
      login.hidden = true;
      clearRouteClasses();
      transitioningTo = null;
      document.getElementById("publicHomeHeading")?.focus({ preventScroll: true });
    }, POUR_SCROLL_CONFIG.routeFadeMs);
  }

  // Keep the existing sign-in and student join actions, replacing only their transition.
  window.showPublicLogin = (signup) => showLogin(Boolean(signup));
  home.addEventListener("click", (event) => {
    const action = event.target.closest?.("[data-public-action]");
    if (!action) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showLogin(action.dataset.publicAction === "signup");
  }, true);
  document.querySelectorAll("[data-public-back]").forEach((button) => {
    button.onclick = () => {
      if (window.location.hash === "#login" && window.history.state?.pourLogin) {
        window.history.back();
      } else {
        window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
        showHome();
      }
    };
  });

  // Once authentication succeeds, leave the transient homepage route behind so
  // browser Back does not reveal the public page over the signed-in workspace.
  if (typeof window.init === "function") {
    const initializeWorkspace = window.init;
    window.init = async function (...args) {
      const result = await initializeWorkspace.apply(this, args);
      const app = document.getElementById("app");
      if (app && !app.hidden && window.location.hash === "#login") {
        window.history.replaceState({ ...window.history.state, pourLogin: false }, "",
          `${window.location.pathname}${window.location.search}`);
      }
      return result;
    };
  }

  window.addEventListener("popstate", () => {
    if (window.location.hash === "#login") showLogin(false, { addHistory: false });
    else showHome();
  });
  window.addEventListener("hashchange", () => {
    if (window.location.hash === "#login") showLogin(false, { addHistory: false });
    else if (!login.hidden) showHome();
  });

  if (window.location.hash === "#login") showLogin(false, { addHistory: false, animate: false });
})();
