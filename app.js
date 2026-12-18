(() => {
  "use strict";

  const FAVORITES_KEY = "color-studio-favorites-v1";
  const palette = [
    { hex: "#E6A27A", locked: false },
    { hex: "#D9D88B", locked: false },
    { hex: "#8DBA9A", locked: false },
    { hex: "#789BC1", locked: false },
    { hex: "#B891C6", locked: false }
  ];

  const paletteGrid = document.getElementById("palette-grid");
  const harmonySelect = document.getElementById("harmony-select");
  const favoriteList = document.getElementById("favorites-list");
  const emptyFavorites = document.getElementById("empty-favorites");
  const favoriteCount = document.getElementById("favorite-count");
  const toast = document.getElementById("toast");
  const gradientPreview = document.getElementById("gradient-preview");
  const gradientAngle = document.getElementById("gradient-angle");
  const angleValue = document.getElementById("angle-value");
  const cssCode = document.getElementById("css-code");
  const stopSwatches = document.getElementById("stop-swatches");
  const gradientTypeButtons = Array.from(document.querySelectorAll("[data-gradient-type]"));
  let gradientType = "linear";
  let toastTimer;

  function normalizeHex(hex) {
    return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : null;
  }

  function hexToRgb(hex) {
    const normalized = normalizeHex(hex);
    if (!normalized) return { r: 0, g: 0, b: 0 };
    return {
      r: parseInt(normalized.slice(1, 3), 16),
      g: parseInt(normalized.slice(3, 5), 16),
      b: parseInt(normalized.slice(5, 7), 16)
    };
  }

  function rgbToHex(r, g, b) {
    return `#${[r, g, b].map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (delta !== 0) {
      s = delta / (1 - Math.abs(2 * l - 1));
      switch (max) {
        case r: h = ((g - b) / delta) % 6; break;
        case g: h = (b - r) / delta + 2; break;
        default: h = (r - g) / delta + 4;
      }
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s, l };
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const section = h / 60;
    const second = chroma * (1 - Math.abs(section % 2 - 1));
    let r = 0;
    let g = 0;
    let b = 0;
    if (section < 1) [r, g] = [chroma, second];
    else if (section < 2) [r, g] = [second, chroma];
    else if (section < 3) [g, b] = [chroma, second];
    else if (section < 4) [g, b] = [second, chroma];
    else if (section < 5) [r, b] = [second, chroma];
    else [r, b] = [chroma, second];
    const match = l - chroma / 2;
    return rgbToHex((r + match) * 255, (g + match) * 255, (b + match) * 255);
  }

  function luminance({ r, g, b }) {
    const channels = [r, g, b].map(value => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }

  function contrastRatio(first, second) {
    const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }

  function renderPalette() {
    paletteGrid.innerHTML = palette.map((color, index) => {
      const rgb = hexToRgb(color.hex);
      const whiteContrast = contrastRatio(rgb, { r: 255, g: 255, b: 255 });
      const blackContrast = contrastRatio(rgb, { r: 0, g: 0, b: 0 });
      const useWhite = whiteContrast >= blackContrast;
      const bestRatio = Math.max(whiteContrast, blackContrast);
      const level = bestRatio >= 7 ? "AAA" : bestRatio >= 4.5 ? "AA" : "LOW";
      const readableLabel = useWhite ? "Teks putih" : "Teks hitam";
      const lockIcon = color.locked
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 7.8-1"></path></svg>';

      return `
        <article class="color-card">
          <div class="color-swatch" style="background-color: ${color.hex}">
            <span class="color-index">${String(index + 1).padStart(2, "0")}</span>
            <button class="lock-button${color.locked ? " is-locked" : ""}" type="button" data-lock-index="${index}" aria-label="${color.locked ? "Buka kunci" : "Kunci"} warna ${index + 1}" aria-pressed="${color.locked}">${lockIcon}</button>
          </div>
          <div class="color-details">
            <button class="hex-button" type="button" data-copy="${color.hex}" aria-label="Salin kode HEX ${color.hex}">${color.hex}</button>
            <button class="rgb-button" type="button" data-copy="rgb(${rgb.r}, ${rgb.g}, ${rgb.b})" aria-label="Salin kode RGB">${rgb.r}, ${rgb.g}, ${rgb.b}</button>
            <div class="contrast-line" title="Kontras terbaik ${bestRatio.toFixed(2)}:1 berdasarkan WCAG">
              <span class="contrast-copy"><span class="contrast-sample" style="color:${useWhite ? "#fff" : "#000"};background:${useWhite ? "#292d28" : "#e4e6df"}">Aa</span>${readableLabel}</span>
              <span class="contrast-rating${level === "AA" || level === "AAA" ? " is-aa" : " is-low"}">${level} · ${bestRatio.toFixed(1)}:1</span>
            </div>
          </div>
        </article>`;
    }).join("");
    updateGradient();
  }

  function randomHex() {
    return rgbToHex(Math.floor(Math.random() * 256), Math.floor(Math.random() * 256), Math.floor(Math.random() * 256));
  }

  function generatePalette() {
    const harmony = harmonySelect.value;
    const lockedBase = palette.find(color => color.locked);
    const lockedRgb = lockedBase ? hexToRgb(lockedBase.hex) : null;
    const base = lockedRgb ? rgbToHsl(lockedRgb.r, lockedRgb.g, lockedRgb.b) : {
      h: Math.random() * 360,
      s: 0.56 + Math.random() * 0.22,
      l: 0.48 + Math.random() * 0.12
    };
    const offsets = {
      monochromatic: [0, 0, 0, 0, 0],
      analogous: [-40, -20, 0, 20, 40],
      complementary: [-12, 0, 12, 168, 192],
      triadic: [-8, 8, 112, 128, 232]
    };
    const lightness = [0.35, 0.43, 0.51, 0.59, 0.67];

    palette.forEach((color, index) => {
      if (color.locked) return;
      if (harmony === "random") {
        color.hex = randomHex();
      } else if (harmony === "monochromatic") {
        const baseLightness = base.l;
        const shift = (index - 2) * 0.13;
        color.hex = hslToHex(base.h, Math.max(0.35, base.s), Math.max(0.24, Math.min(0.78, baseLightness + shift)));
      } else {
        const saturation = Math.max(0.4, Math.min(0.82, base.s + ((index % 2) ? -0.08 : 0.04)));
        color.hex = hslToHex(base.h + offsets[harmony][index], saturation, lightness[index]);
      }
    });
    renderPalette();
  }

  function updateGradient() {
    const colors = palette.map(color => color.hex);
    const angle = Number(gradientAngle.value);
    const stops = colors.join(", ");
    const css = gradientType === "linear"
      ? `background: linear-gradient(${angle}deg, ${stops});`
      : `background: radial-gradient(circle, ${stops});`;

    gradientPreview.style.background = gradientType === "linear"
      ? `linear-gradient(${angle}deg, ${stops})`
      : `radial-gradient(circle, ${stops})`;
    cssCode.textContent = css;
    angleValue.textContent = `${angle}°`;
    gradientAngle.disabled = gradientType === "radial";
    document.getElementById("preview-type").textContent = `${gradientType.toUpperCase()} GRADIENT`;
    document.getElementById("stop-count").textContent = String(colors.length).padStart(2, "0");
    stopSwatches.innerHTML = colors.map(color => `<span class="stop-swatch" style="background-color:${color}" title="${color}"></span>`).join("");
  }

  function readFavorites() {
    try {
      const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
      if (!Array.isArray(stored)) return [];
      return stored.filter(item =>
        item && typeof item.id === "string" && Array.isArray(item.colors) &&
        item.colors.length === 5 && item.colors.every(color => normalizeHex(color))
      );
    } catch {
      return [];
    }
  }

  function saveFavorites(favorites) {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
      return true;
    } catch {
      showToast("Tidak dapat menyimpan di perangkat ini.");
      return false;
    }
  }

  function renderFavorites() {
    const favorites = readFavorites();
    favoriteCount.textContent = String(favorites.length).padStart(2, "0");
    emptyFavorites.hidden = favorites.length > 0;
    favoriteList.innerHTML = favorites.map((favorite, index) => {
      const savedDate = new Date(favorite.createdAt);
      const dateLabel = Number.isNaN(savedDate.getTime())
        ? "Palet favorit"
        : savedDate.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
      return `
        <article class="favorite-item">
          <div class="favorite-swatches" aria-label="Warna dalam palet">
            ${favorite.colors.map(color => `<span style="background-color:${color}" title="${color}"></span>`).join("")}
          </div>
          <span class="favorite-name">PALET ${String(index + 1).padStart(2, "0")}</span>
          <span class="favorite-date">${dateLabel}</span>
          <div class="favorite-actions">
            <button class="small-button" type="button" data-load-favorite="${favorite.id}">Muat</button>
            <button class="small-button delete-button" type="button" data-delete-favorite="${favorite.id}" aria-label="Hapus palet ${index + 1}">Hapus</button>
          </div>
        </article>`;
    }).join("");
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = text;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.style.position = "fixed";
        temporaryInput.style.opacity = "0";
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        const copied = document.execCommand("copy");
        temporaryInput.remove();
        if (!copied) throw new Error("Clipboard copy was not available.");
      }
      showToast("Disalin!");
    } catch {
      showToast("Gagal menyalin.");
    }
  }

  document.getElementById("generate-palette").addEventListener("click", generatePalette);
  document.getElementById("save-palette").addEventListener("click", () => {
    const favorites = readFavorites();
    favorites.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      colors: palette.map(color => color.hex),
      createdAt: new Date().toISOString()
    });
    if (saveFavorites(favorites)) {
      renderFavorites();
      showToast("Palet tersimpan!");
    }
  });

  paletteGrid.addEventListener("click", event => {
    const copyButton = event.target.closest("[data-copy]");
    if (copyButton) {
      copyText(copyButton.dataset.copy);
      return;
    }
    const lockButton = event.target.closest("[data-lock-index]");
    if (lockButton) {
      const index = Number(lockButton.dataset.lockIndex);
      palette[index].locked = !palette[index].locked;
      renderPalette();
    }
  });

  favoriteList.addEventListener("click", event => {
    const loadButton = event.target.closest("[data-load-favorite]");
    const deleteButton = event.target.closest("[data-delete-favorite]");
    if (loadButton) {
      const favorite = readFavorites().find(item => item.id === loadButton.dataset.loadFavorite);
      if (favorite) {
        favorite.colors.forEach((hex, index) => {
          palette[index].hex = hex;
          palette[index].locked = false;
        });
        renderPalette();
        showToast("Palet dimuat!");
      }
    } else if (deleteButton) {
      const favorites = readFavorites().filter(item => item.id !== deleteButton.dataset.deleteFavorite);
      if (saveFavorites(favorites)) renderFavorites();
    }
  });

  document.querySelectorAll(".tab-button").forEach(button => {
    button.addEventListener("click", () => {
      const showPalette = button.dataset.view === "palette";
      document.getElementById("palette-view").hidden = !showPalette;
      document.getElementById("gradient-view").hidden = showPalette;
      document.querySelectorAll(".tab-button").forEach(tab => {
        const active = tab === button;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
    });
  });

  gradientTypeButtons.forEach(button => {
    button.addEventListener("click", () => {
      gradientType = button.dataset.gradientType;
      gradientTypeButtons.forEach(option => {
        const active = option === button;
        option.classList.toggle("is-active", active);
        option.setAttribute("aria-pressed", String(active));
      });
      updateGradient();
    });
  });
  gradientAngle.addEventListener("input", updateGradient);
  document.getElementById("copy-css").addEventListener("click", () => copyText(cssCode.textContent));

  document.addEventListener("keydown", event => {
    const target = event.target;
    const isTyping = target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName));
    if (event.code === "Space" && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !isTyping) {
      event.preventDefault();
      generatePalette();
    }
  });

  renderPalette();
  renderFavorites();
})();
