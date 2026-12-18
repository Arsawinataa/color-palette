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
  const saturationRange = document.getElementById("saturation-range");
  const brightnessRange = document.getElementById("brightness-range");
  const history = [];
  let historyIndex = -1;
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

  function snapshotPalette() {
    return palette.map(color => ({ hex: color.hex, locked: color.locked }));
  }

  function pushHistory() {
    const snapshot = snapshotPalette();
    if (historyIndex >= 0 && JSON.stringify(history[historyIndex]) === JSON.stringify(snapshot)) return;
    history.splice(historyIndex + 1);
    history.push(snapshot);
    if (history.length > 50) history.shift();
    historyIndex = history.length - 1;
    updateHistoryButtons();
  }

  function restoreHistory(index) {
    if (index < 0 || index >= history.length) return;
    historyIndex = index;
    history[index].forEach((color, colorIndex) => {
      palette[colorIndex].hex = color.hex;
      palette[colorIndex].locked = color.locked;
    });
    updateHistoryButtons();
    renderPalette();
  }

  function updateHistoryButtons() {
    document.getElementById("undo-palette").disabled = historyIndex <= 0;
    document.getElementById("redo-palette").disabled = historyIndex < 0 || historyIndex >= history.length - 1;
  }

  function updateContrastChecker() {
    const foregroundSelect = document.getElementById("contrast-foreground");
    const backgroundSelect = document.getElementById("contrast-background");
    const currentForeground = foregroundSelect.value || "0";
    const currentBackground = backgroundSelect.value || "1";
    const options = palette.map((color, index) =>
      `<option value="${index}">${String(index + 1).padStart(2, "0")} · ${color.hex}</option>`
    ).join("");

    foregroundSelect.innerHTML = options;
    backgroundSelect.innerHTML = options;
    foregroundSelect.value = currentForeground;
    backgroundSelect.value = currentBackground;
    if (foregroundSelect.selectedIndex < 0) foregroundSelect.value = "0";
    if (backgroundSelect.selectedIndex < 0) backgroundSelect.value = "1";

    const foreground = hexToRgb(palette[Number(foregroundSelect.value)].hex);
    const background = hexToRgb(palette[Number(backgroundSelect.value)].hex);
    const ratio = contrastRatio(foreground, background);
    const largeText = document.getElementById("large-text-check").checked;
    const aaThreshold = largeText ? 3 : 4.5;
    const aaaThreshold = largeText ? 4.5 : 7;
    const level = ratio >= aaaThreshold ? "AAA" : ratio >= aaThreshold ? "AA" : "Belum lolos AA";
    const passes = ratio >= aaThreshold;
    const result = document.getElementById("contrast-result");
    result.innerHTML = `<strong class="${passes ? "" : "fails"}">${ratio.toFixed(2)}:1 · ${level}</strong><span>Ambang AA ${aaThreshold}:1${largeText ? " (teks besar)" : ""}</span>`;
    const sample = document.getElementById("contrast-sample-box");
    sample.style.color = palette[Number(foregroundSelect.value)].hex;
    sample.style.backgroundColor = palette[Number(backgroundSelect.value)].hex;
  }

  function renderPalette() {
    paletteGrid.innerHTML = palette.map((color, index) => {
      const rgb = hexToRgb(color.hex);
      const whiteContrast = contrastRatio(rgb, { r: 255, g: 255, b: 255 });
      const blackContrast = contrastRatio(rgb, { r: 0, g: 0, b: 0 });
      const useWhite = whiteContrast >= blackContrast;
      const readableLabel = useWhite ? "Teks putih" : "Teks hitam";
      const darkLevel = blackContrast >= 7 ? "AAA" : blackContrast >= 4.5 ? "AA" : "Gagal AA";
      const lightLevel = whiteContrast >= 7 ? "AAA" : whiteContrast >= 4.5 ? "AA" : "Gagal AA";
      const lockIcon = color.locked
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 7.8-1"></path></svg>';

      return `
        <article class="color-card">
          <div class="color-swatch" style="background-color: ${color.hex}">
            <span class="color-index">${String(index + 1).padStart(2, "0")}</span>
            <div class="swatch-actions">
              <input class="color-picker" type="color" value="${color.hex}" data-color-index="${index}" aria-label="Pilih warna ${index + 1}">
              <button class="lock-button${color.locked ? " is-locked" : ""}" type="button" data-lock-index="${index}" aria-label="${color.locked ? "Buka kunci" : "Kunci"} warna ${index + 1}" aria-pressed="${color.locked}">${lockIcon}</button>
            </div>
          </div>
          <div class="color-details">
            <button class="hex-button" type="button" data-copy="${color.hex}" aria-label="Salin kode HEX ${color.hex}">${color.hex}</button>
            <button class="rgb-button" type="button" data-copy="rgb(${rgb.r}, ${rgb.g}, ${rgb.b})" aria-label="Salin kode RGB">${rgb.r}, ${rgb.g}, ${rgb.b}</button>
            <div class="contrast-line" title="Teks gelap ${blackContrast.toFixed(2)}:1 (${darkLevel}); teks cerah ${whiteContrast.toFixed(2)}:1 (${lightLevel})">
              <span class="contrast-copy"><span class="contrast-sample" style="color:${useWhite ? "#fff" : "#000"};background:${useWhite ? "#292d28" : "#e4e6df"}">Aa</span>Rekomendasi: ${readableLabel}</span>
              <span class="contrast-rating">
                <span class="${darkLevel === "Gagal AA" ? "is-low" : "is-aa"}">Gelap ${blackContrast.toFixed(1)} · ${darkLevel}</span>
                <span class="${lightLevel === "Gagal AA" ? "is-low" : "is-aa"}">Cerah ${whiteContrast.toFixed(1)} · ${lightLevel}</span>
              </span>
            </div>
            <form class="hex-edit-form" data-edit-index="${index}">
              <input class="hex-editor" type="text" value="${color.hex}" maxlength="7" pattern="#?[0-9a-fA-F]{6}" aria-label="Edit HEX warna ${index + 1}" spellcheck="false">
              <button class="hex-edit-button" type="submit">Atur</button>
            </form>
          </div>
        </article>`;
    }).join("");
    updateGradient();
    updateContrastChecker();
  }

  function generatePalette() {
    const harmony = harmonySelect.value;
    const saturation = Number(saturationRange.value) / 100;
    const brightness = Number(brightnessRange.value) / 100;
    const lockedBase = palette.find(color => color.locked);
    const lockedRgb = lockedBase ? hexToRgb(lockedBase.hex) : null;
    const baseHue = lockedRgb ? rgbToHsl(lockedRgb.r, lockedRgb.g, lockedRgb.b).h : Math.random() * 360;
    const offsets = {
      monochromatic: [0, 0, 0, 0, 0],
      analogous: [-40, -20, 0, 20, 40],
      complementary: [-12, 0, 12, 168, 192],
      "split-complementary": [-30, 0, 30, 150, 210],
      triadic: [-8, 8, 112, 128, 232],
      square: [0, 0, 90, 180, 270],
      tetradic: [0, 60, 180, 240, 60],
      compound: [-30, -15, 0, 165, 195],
      pastel: [-40, -20, 0, 20, 40]
    };
    const lightness = [-0.18, -0.09, 0, 0.09, 0.18];

    palette.forEach((color, index) => {
      if (color.locked) return;
      if (harmony === "random") {
        const hue = Math.random() * 360;
        const randomSaturation = Math.max(0, Math.min(1, saturation + (Math.random() - 0.5) * 0.18));
        const randomBrightness = Math.max(0.15, Math.min(0.85, brightness + (Math.random() - 0.5) * 0.24));
        color.hex = hslToHex(hue, randomSaturation, randomBrightness);
      } else if (harmony === "monochromatic") {
        const shift = lightness[index] * 1.15;
        color.hex = hslToHex(baseHue, saturation, Math.max(0.15, Math.min(0.85, brightness + shift)));
      } else if (harmony === "achromatic") {
        color.hex = hslToHex(baseHue, 0, Math.max(0.12, Math.min(0.88, brightness + lightness[index])));
      } else if (harmony === "pastel") {
        const pastelSaturation = Math.max(0, Math.min(0.7, saturation * 0.75));
        const pastelBrightness = Math.max(0.68, Math.min(0.86, 0.68 + brightness * 0.25));
        const adjustedSaturation = Math.max(0, Math.min(0.75, pastelSaturation + ((index % 2) ? -0.035 : 0.035)));
        color.hex = hslToHex(baseHue + offsets[harmony][index], adjustedSaturation, Math.max(0.66, Math.min(0.9, pastelBrightness + lightness[index] * 0.25)));
      } else {
        const adjustedSaturation = Math.max(0, Math.min(1, saturation + ((index % 2) ? -0.06 : 0.04)));
        color.hex = hslToHex(baseHue + offsets[harmony][index], adjustedSaturation, Math.max(0.15, Math.min(0.85, brightness + lightness[index])));
      }
    });
    pushHistory();
    renderPalette();
  }

  function parseUserHex(value) {
    const input = value.trim();
    return normalizeHex(input.startsWith("#") ? input : `#${input}`);
  }

  function extractColorsFromPixels(imageData) {
    const buckets = new Map();
    for (let index = 0; index < imageData.data.length; index += 4) {
      const alpha = imageData.data[index + 3];
      if (alpha < 128) continue;
      const red = imageData.data[index];
      const green = imageData.data[index + 1];
      const blue = imageData.data[index + 2];
      const key = `${red >> 4},${green >> 4},${blue >> 4}`;
      const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
      bucket.r += red;
      bucket.g += green;
      bucket.b += blue;
      bucket.count += 1;
      buckets.set(key, bucket);
    }

    const candidates = Array.from(buckets.values())
      .sort((a, b) => b.count - a.count)
      .map(bucket => ({
        hex: rgbToHex(bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count),
        rgb: { r: bucket.r / bucket.count, g: bucket.g / bucket.count, b: bucket.b / bucket.count },
        count: bucket.count
      }));
    const selected = [];
    for (const candidate of candidates) {
      const distinct = selected.every(color => {
        const distance = Math.hypot(
          color.rgb.r - candidate.rgb.r,
          color.rgb.g - candidate.rgb.g,
          color.rgb.b - candidate.rgb.b
        );
        return distance > 42;
      });
      if (distinct) selected.push(candidate);
      if (selected.length === 5) break;
    }
    return selected.map(color => color.hex);
  }

  function makeFiveColors(colors) {
    const lightnessOffsets = [0, 0.13, -0.13, 0.22, -0.22];
    return Array.from({ length: 5 }, (_, index) => {
      const source = colors[index % colors.length];
      if (colors.length >= 5 || index < colors.length) return source;
      const rgb = hexToRgb(source);
      const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
      const variation = Math.floor(index / colors.length);
      return hslToHex(hsl.h, Math.max(0.25, hsl.s - variation * 0.04), Math.max(0.12, Math.min(0.88, hsl.l + lightnessOffsets[variation])));
    });
  }

  async function generateFromImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Pilih file gambar yang valid.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("Ukuran gambar maksimal 10 MB.");
      return;
    }

    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 96 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas tidak tersedia.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const colors = extractColorsFromPixels(context.getImageData(0, 0, canvas.width, canvas.height));
      if (!colors.length) {
        showToast("Tidak ditemukan warna pada gambar.");
        return;
      }

      const unlockedIndexes = palette.map((color, index) => color.locked ? -1 : index).filter(index => index >= 0);
      if (!unlockedIndexes.length) {
        showToast("Buka kunci warna sebelum mengganti palet.");
        return;
      }
      const paletteColors = makeFiveColors(colors);
      unlockedIndexes.forEach((paletteIndex, colorIndex) => {
        palette[paletteIndex].hex = paletteColors[colorIndex];
      });
      pushHistory();
      renderPalette();
      showToast(`Palet dibuat dari gambar · ${colors.length} warna ditemukan.`);
    } catch (error) {
      showToast("Gambar tidak dapat dibaca. Coba format gambar lain.");
    } finally {
      if (bitmap) bitmap.close();
    }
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

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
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
    const searchTerm = document.getElementById("favorite-search").value.trim().toLocaleLowerCase("id-ID");
    const selectedCategory = document.getElementById("favorite-filter").value;
    const filteredFavorites = favorites.filter(favorite => {
      const name = (favorite.name || "Palet favorit").toLocaleLowerCase("id-ID");
      const category = favorite.category || "Umum";
      return name.includes(searchTerm) && (selectedCategory === "all" || category === selectedCategory);
    });
    emptyFavorites.hidden = filteredFavorites.length > 0;
    emptyFavorites.textContent = favorites.length
      ? "Tidak ada palet yang cocok dengan pencarian atau kategori ini."
      : "Belum ada palet tersimpan. Simpan kombinasi favoritmu untuk menemukannya lagi.";
    favoriteList.innerHTML = filteredFavorites.map((favorite, index) => {
      const id = escapeHtml(favorite.id);
      const savedDate = new Date(favorite.createdAt);
      const dateLabel = Number.isNaN(savedDate.getTime())
        ? "Palet favorit"
        : savedDate.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
      return `
        <article class="favorite-item">
          <div class="favorite-swatches" aria-label="Warna dalam palet">
            ${favorite.colors.map(color => `<span style="background-color:${color}" title="${color}"></span>`).join("")}
          </div>
          <span class="favorite-name">${escapeHtml(favorite.name || `PALET ${String(index + 1).padStart(2, "0")}`)}</span>
          <span class="favorite-category-badge">${escapeHtml(favorite.category || "Umum")}</span>
          <span class="favorite-date">${dateLabel}</span>
          <div class="favorite-actions">
            <button class="small-button" type="button" data-load-favorite="${id}">Muat</button>
            <button class="small-button delete-button" type="button" data-delete-favorite="${id}" aria-label="Hapus palet ${index + 1}">Hapus</button>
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
      name: document.getElementById("favorite-name").value.trim() || `Palet ${favorites.length + 1}`,
      category: document.getElementById("favorite-category").value,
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
      pushHistory();
      renderPalette();
    }
  });

  paletteGrid.addEventListener("change", event => {
    const picker = event.target.closest("[data-color-index]");
    if (picker) {
      const index = Number(picker.dataset.colorIndex);
      if (normalizeHex(picker.value) && palette[index].hex !== picker.value.toUpperCase()) {
        palette[index].hex = picker.value.toUpperCase();
        pushHistory();
        renderPalette();
      }
      return;
    }

    const editor = event.target.closest(".hex-editor");
    if (editor) editor.setCustomValidity(parseUserHex(editor.value) ? "" : "Masukkan HEX yang valid, misalnya #A1B2C3.");
  });

  paletteGrid.addEventListener("submit", event => {
    const form = event.target.closest(".hex-edit-form");
    if (!form) return;
    event.preventDefault();
    const editor = form.querySelector(".hex-editor");
    const hex = parseUserHex(editor.value);
    if (!hex) {
      editor.setCustomValidity("Masukkan HEX yang valid, misalnya #A1B2C3.");
      editor.reportValidity();
      return;
    }
    editor.setCustomValidity("");
    const index = Number(form.dataset.editIndex);
    if (palette[index].hex !== hex) {
      palette[index].hex = hex;
      pushHistory();
      renderPalette();
      showToast("Warna diperbarui!");
    }
  });

  document.getElementById("undo-palette").addEventListener("click", () => restoreHistory(historyIndex - 1));
  document.getElementById("redo-palette").addEventListener("click", () => restoreHistory(historyIndex + 1));
  document.getElementById("image-upload").addEventListener("change", event => {
    const [file] = event.target.files;
    generateFromImage(file);
    event.target.value = "";
  });
  saturationRange.addEventListener("input", () => {
    document.getElementById("saturation-value").textContent = `${saturationRange.value}%`;
  });
  brightnessRange.addEventListener("input", () => {
    document.getElementById("brightness-value").textContent = `${brightnessRange.value}%`;
  });

  ["contrast-foreground", "contrast-background", "large-text-check"].forEach(id => {
    document.getElementById(id).addEventListener("change", updateContrastChecker);
  });
  document.getElementById("vision-simulation").addEventListener("change", event => {
    if (event.target.value === "none") document.body.removeAttribute("data-vision");
    else document.body.dataset.vision = event.target.value;
  });
  document.getElementById("favorite-search").addEventListener("input", renderFavorites);
  document.getElementById("favorite-filter").addEventListener("change", renderFavorites);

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
        pushHistory();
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
      (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !isTyping) {
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        restoreHistory(historyIndex + (event.shiftKey ? 1 : -1));
        return;
      }
      if (event.key.toLowerCase() === "y") {
        event.preventDefault();
        restoreHistory(historyIndex + 1);
        return;
      }
    }
    const isButton = target instanceof HTMLButtonElement;
    if (event.code === "Space" && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !isTyping && !isButton) {
      event.preventDefault();
      generatePalette();
    }
  });

  pushHistory();
  renderPalette();
  renderFavorites();
})();
