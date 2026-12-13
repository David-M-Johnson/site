export type ColorMode = "day" | "night";

export const COLOR_MODE_STORAGE_KEY = "colorMode";
export const DAY_ICON = "/daytime.png";
export const NIGHT_ICON = "/nighttime.png";

export const COLOR_MODE_BOOTSTRAP_SCRIPT = `
  (function () {
    var storageKey = ${JSON.stringify(COLOR_MODE_STORAGE_KEY)};
    var dayIcon = ${JSON.stringify(DAY_ICON)};
    var nightIcon = ${JSON.stringify(NIGHT_ICON)};
    var mode = "day";

    try {
      var stored = window.localStorage.getItem(storageKey);
      if (stored === "night") {
        mode = "night";
      }
    } catch (e) {}

    var isNight = mode === "night";
    var root = document.documentElement;
    var body = document.body;

    root.classList.toggle("night", isNight);
    root.dataset.colorMode = mode;

    if (body) {
      body.classList.toggle("night", isNight);
      body.dataset.colorMode = mode;
    }

    var href = isNight ? nightIcon : dayIcon;
    var selectors = ["link[rel='icon']", "link[rel='shortcut icon']", "link[rel='apple-touch-icon']"];
    var updated = false;

    selectors.forEach(function (selector) {
      document.querySelectorAll(selector).forEach(function (link) {
        link.href = href;
        updated = true;
      });
    });

    if (!updated && document.head) {
      var link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/png";
      link.href = href;
      document.head.appendChild(link);
    }
  })();
`;
