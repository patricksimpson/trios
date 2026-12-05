(function () {
  var el = document.querySelector("[data-promo-rotator]");
  if (!el) return;

  var base = el.getAttribute("data-logo-base") || "logos/";
  var items = [
    {
      name: "Gram Tracker",
      tagline: "Fast, AI-assisted food & weight tracking",
      href: "https://gramtracker.app",
      logo: base + "gramtracker.svg"
    },
    {
      name: "pointer.bet",
      tagline: "Fast planning poker for agile teams",
      href: "https://pointer.bet",
      logo: base + "pointer.svg"
    },
    {
      name: "izerop.com",
      tagline: "Fast file hosting, short links & Markdown",
      href: "https://izerop.com",
      logo: base + "izerop.svg"
    }
  ];

  var idx = Math.floor(Math.random() * items.length);
  var timer = null;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  el.innerHTML =
    '<a class="promo-link" target="_blank" rel="noopener">' +
      '<img class="promo-logo" width="28" height="28" alt="">' +
      '<span class="promo-copy"><strong class="promo-name"></strong><span class="promo-sep" aria-hidden="true">&middot;</span><span class="promo-tag"></span></span>' +
      '<span class="promo-arrow" aria-hidden="true">&#8599;</span>' +
    '</a>' +
    '<div class="promo-dots" role="tablist" aria-label="Featured projects">' +
      items.map(function (item, i) {
        return '<button type="button" class="promo-dot" data-i="' + i + '" aria-label="Show ' + item.name + '"></button>';
      }).join("") +
    '</div>';

  var link = el.querySelector(".promo-link");
  var logo = el.querySelector(".promo-logo");
  var name = el.querySelector(".promo-name");
  var tag = el.querySelector(".promo-tag");
  var dots = el.querySelectorAll(".promo-dot");

  function show(nextIdx, animate) {
    idx = (nextIdx + items.length) % items.length;
    var item = items[idx];
    function apply() {
      link.href = item.href;
      logo.src = item.logo;
      name.textContent = item.name;
      tag.textContent = item.tagline;
      dots.forEach(function (d, i) {
        d.classList.toggle("is-active", i === idx);
        d.setAttribute("aria-selected", i === idx ? "true" : "false");
      });
    }
    if (animate && !reduced) {
      link.classList.add("is-fading");
      setTimeout(function () {
        apply();
        link.classList.remove("is-fading");
      }, 180);
    } else {
      apply();
    }
  }

  function start() {
    if (reduced) return;
    stop();
    timer = setInterval(function () {
      show(idx + 1, true);
    }, 6500);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  el.addEventListener("mouseenter", stop);
  el.addEventListener("mouseleave", start);
  el.addEventListener("focusin", stop);
  el.addEventListener("focusout", start);

  dots.forEach(function (dot) {
    dot.addEventListener("click", function () {
      show(Number(dot.getAttribute("data-i")), true);
      start();
    });
  });

  show(idx, false);
  start();
})();
