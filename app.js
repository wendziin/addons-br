"use strict";

/* ============================================================
   Configuração
   ============================================================ */

const API_URL = "https://stremio-addons.net/api/v0/addons";
const PAGE_SIZE = 100;
const MIN_SCORE = 3;

/* Regras fortes: sozinhas já indicam conteúdo em português brasileiro. */
const STRONG_RULES = [
  { weight: 3, label: "Dublado", group: "dublado", re: /\bdublad[oa]s?\b|\bdublagem\b/ },
  { weight: 3, label: "PT-BR", group: "idioma", re: /\bpt[\s._-]?br\b/ },
  { weight: 3, label: "Português", group: "idioma", re: /\bportugu[eê]s\b/ },
  { weight: 3, label: "Brasil", group: "idioma", re: /\bbrasileir[oa]s?\b|\bbrasil\b|\bbrazilian\b/ },
  { weight: 3, label: "Novelas", group: "filmes", re: /\bnovelas?\b/ },
  { weight: 2, label: "Filmes", group: "filmes", re: /\bfilmes?\b/ },
  { weight: 2, label: "Canais", group: "tv", re: /\bcanais\b/ },
  { weight: 2, label: "Desenhos", group: "tv", re: /\bdesenhos?\b/ },
  { weight: 2, label: "Legendas", group: "legendas", re: /\blegendad[oa]s?\b|\blegendas?\b/ },
  { weight: 2, label: "Ao vivo", group: "tv", re: /\bao vivo\b/ },
  { weight: 2, label: "Doramas", group: "filmes", re: /\bdoramas?\b/ },
];

/* Regras fracas: "séries", "animes" e "episódios" também existem em
   inglês/espanhol, então só contam pontos — não classificam sozinhas. */
const WEAK_RULES = [
  { weight: 1, label: "Séries", group: "filmes", re: /\bs[eé]ries\b/ },
  { weight: 1, label: "Animes", group: "animes", re: /\banimes?\b/ },
  { weight: 1, label: "Episódios", group: "filmes", re: /\btemporadas?\b|\bepis[oó]dios?\b/ },
];

/* Sinais explícitos de Brasil e de Portugal. */
const BR_MARKERS =
  /\bpt[\s._-]?br\b|\bbrasileir[oa]s?\b|\bbrasil\b|\bbrazilian\b|\bdublad[oa]s?\b|\bdublagem\b|🇧🇷/;
const PT_MARKERS =
  /\bportugal\b|\bportugueses\b|\bpt[\s._-]?pt\b|🇵🇹|\btuga\b|\bem direto\b|\bdobragem\b|\bdobrad[oa]s?\b|\bsic\b|\btvi\b|\brtp\b|(?:^|[\s·-])pt$/;

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "filmes", label: "Filmes & séries" },
  { id: "tv", label: "Canais & TV" },
  { id: "animes", label: "Animes" },
  { id: "dublado", label: "Dublados" },
  { id: "legendas", label: "Legendas" },
  { id: "idioma", label: "PT-BR" },
];

const numberFormat = new Intl.NumberFormat("pt-BR");
const htmlParser = new DOMParser();

/* ============================================================
   Estado e elementos
   ============================================================ */

const state = {
  all: [],
  items: [],
  totalAnalyzed: 0,
  pagesRead: 0,
  totalPages: 0,
  failedPages: 0,
  query: "",
  group: "todos",
  loading: false,
};

const els = {
  grid: document.getElementById("grid"),
  chips: document.getElementById("chips"),
  search: document.getElementById("search"),
  clearSearch: document.getElementById("clearSearch"),
  reload: document.getElementById("reload"),
  retry: document.getElementById("retry"),
  resetFilters: document.getElementById("resetFilters"),
  resultCount: document.getElementById("resultCount"),
  resultsHint: document.getElementById("resultsHint"),
  status: document.getElementById("status"),
  empty: document.getElementById("empty"),
  emptyText: document.getElementById("emptyText"),
  error: document.getElementById("error"),
  errorMessage: document.getElementById("errorMessage"),
  statTotal: document.getElementById("statTotal"),
  statBr: document.getElementById("statBr"),
  statPages: document.getElementById("statPages"),
  panelFoot: document.getElementById("panelFoot"),
  installApp: document.getElementById("installApp"),
};

/* ============================================================
   Utilidades
   ============================================================ */

/** Minúsculas e sem acentos: "Séries" e "series" viram "series". */
function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Converte a descrição (que pode ter HTML) em texto simples. */
function plainText(value) {
  if (!value) return "";
  const withSpaces = String(value)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, " ");
  const doc = htmlParser.parseFromString(withSpaces, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function formatNumber(value) {
  return numberFormat.format(value || 0);
}

function isWebUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isImageUrl(value) {
  return isWebUrl(value) || (typeof value === "string" && /^data:image\//i.test(value));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ============================================================
   Classificação dos addons
   ============================================================ */

function classify(addon) {
  const manifest = addon.manifest || {};
  const haystack = normalize(
    [manifest.description, manifest.name, addon.slug].filter(Boolean).join(" \n ")
  );

  let score = 0;
  let hasPrimary = false;
  const tags = [];
  const groups = new Set();

  for (const rule of STRONG_RULES) {
    if (!rule.re.test(haystack)) continue;
    score += rule.weight;
    hasPrimary = true;
    if (!tags.includes(rule.label)) tags.push(rule.label);
    groups.add(rule.group);
  }

  for (const rule of WEAK_RULES) {
    if (!rule.re.test(haystack)) continue;
    score += rule.weight;
    if (!tags.includes(rule.label)) tags.push(rule.label);
  }

  const brazil = BR_MARKERS.test(haystack);
  const portugal = PT_MARKERS.test(haystack);
  const isBrazilian = hasPrimary && score >= MIN_SCORE && (brazil || !portugal);

  return { score, tags, groups, brazil, portugal, isBrazilian };
}

/* ============================================================
   API
   ============================================================ */

async function fetchPage(page) {
  const url = new URL(API_URL);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("page", String(page));

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`A API respondeu ${response.status} na página ${page}.`);
  }

  const data = await response.json();
  if (!data || !Array.isArray(data.addons)) {
    throw new Error("A API devolveu uma resposta inesperada.");
  }
  return data;
}

async function fetchPageWithRetry(page, attempts = 2) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fetchPage(page);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await delay(600 * attempt);
    }
  }
  throw lastError;
}

function setStatus(message, tone) {
  els.status.textContent = message || "";
  if (tone) {
    els.status.dataset.tone = tone;
  } else {
    delete els.status.dataset.tone;
  }
}

function updateProgress() {
  els.statPages.textContent = formatNumber(state.pagesRead);
  setStatus(`Lendo o catálogo… página ${state.pagesRead} de ${state.totalPages}`);
}

async function loadCatalog() {
  if (state.loading) return;

  state.loading = true;
  state.failedPages = 0;
  state.pagesRead = 0;
  els.reload.classList.add("is-loading");
  els.reload.disabled = true;
  els.search.disabled = true;
  els.grid.setAttribute("aria-busy", "true");
  els.error.hidden = true;
  els.empty.hidden = true;
  renderSkeletons();
  els.resultsHint.textContent = "Consultando a API pública de stremio-addons.net…";
  setStatus("Conectando…");

  try {
    const first = await fetchPageWithRetry(1);
    const totalPages = Math.max(1, Number(first.pagination?.totalPages) || 1);
    const total = Number(first.pagination?.total) || first.addons.length;

    state.totalPages = totalPages;
    state.pagesRead = 1;
    const collected = [...first.addons];
    updateProgress();

    for (let page = 2; page <= totalPages; page += 1) {
      try {
        const data = await fetchPageWithRetry(page);
        collected.push(...data.addons);
      } catch (error) {
        state.failedPages += 1;
        console.warn(`Falha ao carregar a página ${page}:`, error);
      }
      state.pagesRead += 1;
      updateProgress();
    }

    const unique = new Map();
    for (const addon of collected) {
      const key = addon.uuid || addon.slug || addon.manifestUrl;
      if (key && !unique.has(key)) unique.set(key, addon);
    }

    const brazilian = [];
    for (const addon of unique.values()) {
      const meta = classify(addon);
      if (!meta.isBrazilian) continue;

      const manifest = addon.manifest || {};
      const description = plainText(manifest.description);
      const categories = (Array.isArray(addon.categories) ? addon.categories : [])
        .map((category) => category.name)
        .filter(Boolean);
      const searchText = normalize(
        [manifest.name, description, addon.slug, ...categories, ...meta.tags]
          .filter(Boolean)
          .join(" ")
      );

      brazilian.push({ addon, description, categories, searchText, ...meta });
    }

    brazilian.sort((a, b) => {
      const stars = (Number(b.addon.stars) || 0) - (Number(a.addon.stars) || 0);
      if (stars !== 0) return stars;
      return String(a.addon.manifest?.name || "").localeCompare(
        String(b.addon.manifest?.name || ""),
        "pt-BR"
      );
    });

    state.all = brazilian;
    state.totalAnalyzed = total || unique.size;
    state.items = brazilian;

    els.statTotal.textContent = formatNumber(state.totalAnalyzed);
    els.statBr.textContent = formatNumber(state.all.length);
    els.statPages.textContent = formatNumber(state.pagesRead);
    els.panelFoot.textContent = `Varredura concluída às ${new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;

    if (state.failedPages > 0) {
      setStatus(
        `${state.failedPages} página(s) não carregaram; alguns addons podem estar faltando.`,
        "warn"
      );
    } else {
      setStatus("");
    }

    renderChips();
    applyFilters();
  } catch (error) {
    console.error(error);
    state.all = [];
    state.items = [];
    els.grid.replaceChildren();
    els.empty.hidden = true;
    els.error.hidden = false;
    els.errorMessage.textContent = navigator.onLine
      ? "A API pública não respondeu agora. Pode ser instabilidade momentânea — tente novamente."
      : "Você parece estar sem conexão. Verifique sua internet e tente novamente.";
    els.statTotal.textContent = "—";
    els.statBr.textContent = "—";
    els.statPages.textContent = "—";
    els.panelFoot.textContent = "não foi possível concluir a varredura";
    els.resultCount.textContent = "—";
    els.resultsHint.textContent = "Falha ao consultar o catálogo.";
    renderChips();
  } finally {
    state.loading = false;
    els.reload.classList.remove("is-loading");
    els.reload.disabled = false;
    els.search.disabled = false;
    els.grid.setAttribute("aria-busy", "false");
  }
}

/* ============================================================
   Renderização
   ============================================================ */

const cardTemplate = document.getElementById("cardTemplate");

function renderSkeletons() {
  const skeleton = `
    <article class="card skeleton" aria-hidden="true">
      <div class="card-head">
        <div class="sk sk-logo"></div>
        <div style="flex:1">
          <div class="sk sk-title"></div>
          <div class="sk sk-meta"></div>
        </div>
      </div>
      <div>
        <div class="sk sk-line"></div>
        <div class="sk sk-line"></div>
        <div class="sk sk-line short"></div>
      </div>
      <div class="sk-tags">
        <span class="sk sk-tag"></span>
        <span class="sk sk-tag"></span>
        <span class="sk sk-tag"></span>
      </div>
      <div class="card-actions">
        <span class="sk sk-btn"></span>
        <span class="sk sk-btn"></span>
      </div>
    </article>`;

  els.grid.innerHTML = skeleton.repeat(6);
}

function renderChips() {
  els.chips.replaceChildren();

  if (state.all.length === 0) {
    state.group = "todos";
    return;
  }

  const visible = FILTERS.map((filter) => ({
    ...filter,
    count:
      filter.id === "todos"
        ? state.all.length
        : state.all.filter((item) => item.groups.has(filter.id)).length,
  })).filter((filter) => filter.id === "todos" || filter.count > 0);

  if (!visible.some((filter) => filter.id === state.group)) {
    state.group = "todos";
  }

  const fragment = document.createDocumentFragment();

  for (const filter of visible) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.dataset.group = filter.id;
    button.setAttribute("aria-pressed", String(state.group === filter.id));
    if (state.group === filter.id) button.classList.add("is-active");

    const label = document.createElement("span");
    label.textContent = filter.label;

    const count = document.createElement("span");
    count.className = "chip-count";
    count.textContent = formatNumber(filter.count);

    button.append(label, count);
    fragment.appendChild(button);
  }

  els.chips.appendChild(fragment);
}

function applyFilters() {
  const query = normalize(state.query).trim();
  const terms = query ? query.split(/\s+/) : [];

  state.items = state.all.filter((item) => {
    if (state.group !== "todos" && !item.groups.has(state.group)) return false;
    if (terms.length === 0) return true;
    return terms.every((term) => item.searchText.includes(term));
  });

  renderCards();
  updateSummary();
}

function updateSummary() {
  const shown = state.items.length;
  const brazilian = state.all.length;
  const total = state.totalAnalyzed;
  const query = state.query.trim();

  els.resultCount.textContent = formatNumber(shown);

  if (brazilian === 0) {
    els.resultsHint.textContent = "Nenhum addon brasileiro identificado no catálogo.";
  } else if (query) {
    els.resultsHint.textContent = `${formatNumber(shown)} de ${formatNumber(
      brazilian
    )} addons brasileiros para “${query}” · ${formatNumber(total)} analisados`;
  } else if (state.group !== "todos") {
    const active = FILTERS.find((filter) => filter.id === state.group);
    els.resultsHint.textContent = `${formatNumber(shown)} de ${formatNumber(
      brazilian
    )} addons em “${active?.label ?? state.group}” · ${formatNumber(total)} analisados`;
  } else {
    els.resultsHint.textContent = `${formatNumber(
      brazilian
    )} addons brasileiros entre ${formatNumber(total)} analisados · ${formatNumber(
      state.pagesRead
    )} páginas`;
  }
}

function renderCards() {
  const fragment = document.createDocumentFragment();
  state.items.forEach((item, index) => fragment.appendChild(buildCard(item, index)));
  els.grid.replaceChildren(fragment);

  const isEmpty = state.items.length === 0;
  els.empty.hidden = !isEmpty;

  if (isEmpty) {
    els.emptyText.textContent = state.query.trim()
      ? `Nenhum addon brasileiro corresponde a “${state.query.trim()}”. Tente outra palavra.`
      : "Nenhum addon brasileiro neste filtro. Tente outra categoria.";
  }
}

function buildCard(item, index) {
  const addon = item.addon;
  const manifest = addon.manifest || {};
  const name = manifest.name || addon.slug || "Addon sem nome";
  const node = cardTemplate.content.firstElementChild.cloneNode(true);

  node.style.setProperty("--i", String(Math.min(index, 12)));

  const nameEl = node.querySelector(".card-name");
  nameEl.textContent = name;
  nameEl.title = name;

  const versionEl = node.querySelector(".card-version");
  const separator = node.querySelector(".dot-sep");
  if (manifest.version) {
    versionEl.textContent = `v${manifest.version}`;
  } else {
    versionEl.remove();
    separator?.remove();
  }

  const stars = Number(addon.stars) || 0;
  const starsEl = node.querySelector(".card-stars");
  starsEl.textContent = `★ ${formatNumber(stars)}`;
  starsEl.title = `${formatNumber(stars)} estrela(s)`;

  if (addon.nsfw) {
    node.querySelector(".nsfw-badge").hidden = false;
  }

  const description = item.description || "Sem descrição informada.";
  const descEl = node.querySelector(".card-desc");
  descEl.textContent = description;
  descEl.title = description;

  const tagsEl = node.querySelector(".card-tags");
  for (const label of item.tags.slice(0, 5)) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = label;
    tagsEl.appendChild(tag);
  }
  if (item.tags.length > 5) {
    const extra = document.createElement("span");
    extra.className = "tag";
    extra.textContent = `+${item.tags.length - 5}`;
    tagsEl.appendChild(extra);
  }

  const catsEl = node.querySelector(".card-cats");
  if (item.categories.length > 0) {
    catsEl.textContent = `Categorias: ${item.categories.slice(0, 3).join(" · ")}`;
    catsEl.title = item.categories.join(" · ");
  } else {
    catsEl.remove();
  }

  setupLogo(node, manifest.logo, name);

  const install = node.querySelector(".btn-install");
  if (isWebUrl(addon.manifestUrl)) {
    install.href = "stremio://" + addon.manifestUrl.replace(/^https?:\/\//i, "");
    install.title = "Abrir no Stremio para instalar";
  } else {
    install.hidden = true;
  }

  const page = node.querySelector(".btn-ghost");
  const target = addon.configureUrl || addon.url;
  if (isWebUrl(target)) {
    page.href = target;
    page.target = "_blank";
    page.rel = "noopener noreferrer";
    page.textContent = addon.configureUrl ? "Configurar ↗" : "Ver página ↗";
    if (addon.configureUrl) page.title = "Abrir a página de configuração do addon";
  } else {
    page.remove();
  }

  return node;
}

function setupLogo(node, logo, name) {
  const image = node.querySelector(".card-logo img");
  const fallback = node.querySelector(".logo-fallback");
  const initial = Array.from(String(name).trim())[0] || "?";
  fallback.textContent = initial.toUpperCase();

  if (!isImageUrl(logo)) {
    image.remove();
    return;
  }

  image.hidden = false;
  fallback.hidden = true;
  image.alt = `Logo de ${name}`;
  image.addEventListener(
    "error",
    () => {
      image.hidden = true;
      fallback.hidden = false;
    },
    { once: true }
  );
  image.src = logo;
}

/* ============================================================
   Eventos
   ============================================================ */

let searchTimer;

function clearSearch() {
  els.search.value = "";
  state.query = "";
  els.clearSearch.hidden = true;
  applyFilters();
  els.search.focus();
}

function setupEvents() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    els.clearSearch.hidden = state.query.length === 0;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 110);
  });

  els.search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearSearch();
  });

  els.clearSearch.addEventListener("click", clearSearch);

  els.chips.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip || !els.chips.contains(chip)) return;

    state.group = chip.dataset.group || "todos";
    for (const button of els.chips.querySelectorAll(".chip")) {
      const active = button.dataset.group === state.group;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    applyFilters();
  });

  els.reload.addEventListener("click", loadCatalog);
  els.retry.addEventListener("click", loadCatalog);

  els.resetFilters.addEventListener("click", () => {
    state.group = "todos";
    els.search.value = "";
    state.query = "";
    els.clearSearch.hidden = true;
    delete els.status.dataset.tone;
    setStatus("");
    renderChips();
    applyFilters();
    els.search.focus();
  });
}

/* ============================================================
   PWA
   ============================================================ */

function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js").catch((error) => {
    console.warn("Service worker não registrado:", error);
  });
}

function setupInstallPrompt() {
  if (!els.installApp) return;

  let deferredPrompt = null;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    els.installApp.hidden = false;
  });

  els.installApp.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.installApp.hidden = true;
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    els.installApp.hidden = true;
  });
}

function init() {
  setupEvents();
  setupInstallPrompt();
  loadCatalog();

  if (document.readyState === "complete") setupServiceWorker();
  else window.addEventListener("load", setupServiceWorker, { once: true });
}

init();
