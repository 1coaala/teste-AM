(function () {
  "use strict";

  const STORAGE_KEY = "amigos_de_merda_state_v1";
  const ALL_EDITION = "Todas";

  const EDITION_COLORS = {
    "Principal": "#e4e4e7",
    "Rosa (+18)": "#ff2a85",
    "Vermelha": "#e63946"
  };

  const EDITION_ORDER = ["Principal", "Rosa (+18)", "Vermelha"];

  const allCards = (Array.isArray(window.AMIGOS_CARDS) ? window.AMIGOS_CARDS : []).filter(
    (c) => c && c.enabled !== false
  );
  const coversMap = window.AMIGOS_COVERS || {};
  const cardById = new Map(allCards.map((c) => [c.id, c]));

  // Detect available editions preserving preferred order
  const editionCounts = {};
  for (const c of allCards) {
    editionCounts[c.edition] = (editionCounts[c.edition] || 0) + 1;
  }
  const availableEditions = [ALL_EDITION];
  for (const ed of EDITION_ORDER) {
    if (editionCounts[ed]) availableEditions.push(ed);
  }
  for (const ed of Object.keys(editionCounts)) {
    if (!availableEditions.includes(ed)) availableEditions.push(ed);
  }

  // DOM refs
  const progressText = document.getElementById("progressText");
  const progressFill = document.getElementById("progressFill");
  const discardBadge = document.getElementById("discardBadge");
  const editionsBar = document.getElementById("editionsBar");
  const deckIdle = document.getElementById("deckIdle");
  const coverImage = document.getElementById("coverImage");
  const cardViewport = document.getElementById("cardViewport");
  const currentCardImg = document.getElementById("currentCardImg");
  const cardEditionDot = document.getElementById("cardEditionDot");
  const cardEditionLabel = document.getElementById("cardEditionLabel");
  const deckEmpty = document.getElementById("deckEmpty");
  const emptyMessage = document.getElementById("emptyMessage");
  const remainingLabel = document.getElementById("remainingLabel");
  const discardLabel = document.getElementById("discardLabel");
  const btnDraw = document.getElementById("btnDraw");
  const btnEmptyReset = document.getElementById("btnEmptyReset");
  const btnHistory = document.getElementById("btnHistory");
  const btnReset = document.getElementById("btnReset");

  // Modals
  const zoomModal = document.getElementById("zoomModal");
  const zoomScroll = document.getElementById("zoomScroll");
  const zoomImage = document.getElementById("zoomImage");
  const zoomCaption = document.getElementById("zoomCaption");
  const btnZoomToggle = document.getElementById("btnZoomToggle");
  const btnCloseZoom = document.getElementById("btnCloseZoom");

  const historyModal = document.getElementById("historyModal");
  const historySubtitle = document.getElementById("historySubtitle");
  const historyBody = document.getElementById("historyBody");
  const btnCloseHistory = document.getElementById("btnCloseHistory");

  const resetModal = document.getElementById("resetModal");
  const resetDescription = document.getElementById("resetDescription");
  const btnCancelReset = document.getElementById("btnCancelReset");
  const btnConfirmReset = document.getElementById("btnConfirmReset");
  const toastEl = document.getElementById("toast");

  let zoomLevelIndex = 0;
  const ZOOM_LEVELS = [1, 1.6, 2.2];
  let toastTimer = null;
  let preloadedSrc = null;

  // Cryptographically strong random integer [0, max)
  function randomInt(max) {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  // Fisher-Yates shuffle
  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getDeckCards(edition) {
    if (edition === ALL_EDITION) return allCards;
    return allCards.filter((c) => c.edition === edition);
  }

  function createFreshDeckState(edition) {
    const ids = getDeckCards(edition).map((c) => c.id);
    return {
      remaining: shuffle(ids),
      discard: [],
      currentId: null
    };
  }

  function loadState() {
    const fallback = {
      selectedEdition: ALL_EDITION,
      decks: {}
    };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      const selected = availableEditions.includes(parsed.selectedEdition)
        ? parsed.selectedEdition
        : ALL_EDITION;
      return {
        selectedEdition: selected,
        decks: parsed.decks && typeof parsed.decks === "object" ? parsed.decks : {}
      };
    } catch (_err) {
      return fallback;
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Silenciosamente ignora se localStorage estiver bloqueado/cheio
    }
  }

  function sanitizeDeckState(edition, rawDeck) {
    const validIds = getDeckCards(edition).map((c) => c.id);
    const validSet = new Set(validIds);
    if (!rawDeck || !Array.isArray(rawDeck.remaining) || !Array.isArray(rawDeck.discard)) {
      return createFreshDeckState(edition);
    }

    // Deduplicate and filter against current catalog
    const seen = new Set();
    const discard = [];
    for (const id of rawDeck.discard) {
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        discard.push(id);
      }
    }
    const remaining = [];
    for (const id of rawDeck.remaining) {
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        remaining.push(id);
      }
    }
    // Include any newly added cards that weren't in saved state yet
    const missing = validIds.filter((id) => !seen.has(id));
    if (missing.length > 0) {
      remaining.push(...shuffle(missing));
    }
    const currentId = rawDeck.currentId && validSet.has(rawDeck.currentId) && discard.includes(rawDeck.currentId)
      ? rawDeck.currentId
      : null;

    return { remaining, discard, currentId };
  }

  const state = loadState();

  function getCurrentDeck() {
    const ed = state.selectedEdition;
    if (!state.decks[ed]) {
      state.decks[ed] = createFreshDeckState(ed);
    } else {
      state.decks[ed] = sanitizeDeckState(ed, state.decks[ed]);
    }
    return state.decks[ed];
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2000);
  }

  function preloadNextCard(deck) {
    if (!deck.remaining.length) return;
    const nextCard = cardById.get(deck.remaining[deck.remaining.length - 1]);
    if (!nextCard || nextCard.image === preloadedSrc) return;
    const img = new Image();
    img.src = nextCard.image;
    preloadedSrc = nextCard.image;
  }

  function getCoverForEdition(ed) {
    if (ed !== ALL_EDITION && coversMap[ed]) return coversMap[ed];
    return coversMap["Principal"] || "assets/covers/capa-preta.webp";
  }

  function renderEditions() {
    editionsBar.innerHTML = "";
    for (const ed of availableEditions) {
      const count = ed === ALL_EDITION ? allCards.length : editionCounts[ed];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ed-pill" + (state.selectedEdition === ed ? " active" : "");
      btn.setAttribute("aria-pressed", state.selectedEdition === ed ? "true" : "false");

      if (ed !== ALL_EDITION) {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = EDITION_COLORS[ed] || "#e4e4e7";
        btn.appendChild(dot);
      }

      const label = document.createElement("span");
      label.textContent = ed;
      btn.appendChild(label);

      const countEl = document.createElement("span");
      countEl.className = "count";
      countEl.textContent = `(${count})`;
      btn.appendChild(countEl);

      btn.addEventListener("click", () => {
        if (state.selectedEdition === ed) return;
        state.selectedEdition = ed;
        saveState();
        render(false);
      });

      editionsBar.appendChild(btn);
    }
  }

  function render(animateCard) {
    const ed = state.selectedEdition;
    const deck = getCurrentDeck();
    const total = deck.remaining.length + deck.discard.length;
    const drawn = deck.discard.length;
    const remaining = deck.remaining.length;
    const pct = total > 0 ? Math.min(100, (drawn / total) * 100) : 0;

    renderEditions();

    progressText.textContent = `${drawn} / ${total}`;
    progressFill.style.width = `${pct}%`;
    discardBadge.textContent = String(drawn);
    remainingLabel.innerHTML = `Restam: <strong>${remaining}</strong>`;
    discardLabel.innerHTML = `Descarte: <strong>${drawn}</strong>`;

    coverImage.src = getCoverForEdition(ed);

    if (total === 0) {
      deckIdle.classList.add("hidden");
      cardViewport.classList.add("hidden");
      deckEmpty.classList.remove("hidden");
      emptyMessage.textContent = "Nenhuma carta disponível nesta edição.";
      btnDraw.textContent = "Baralho vazio";
      btnDraw.disabled = true;
      return;
    }

    btnDraw.disabled = false;

    if (remaining === 0 && drawn > 0) {
      // If user just drew the very last card, keep showing it until next tap,
      // otherwise show the exhausted screen when currentId is cleared.
      if (!deck.currentId) {
        deckIdle.classList.add("hidden");
        cardViewport.classList.add("hidden");
        deckEmpty.classList.remove("hidden");
        emptyMessage.textContent = `Todas as ${total} cartas da edição "${ed}" já foram sorteadas nesta rodada.`;
        btnDraw.textContent = "Embaralhar e jogar de novo";
        return;
      }
    }

    deckEmpty.classList.add("hidden");

    if (!deck.currentId) {
      deckIdle.classList.remove("hidden");
      cardViewport.classList.add("hidden");
      btnDraw.textContent = "Sortear carta";
    } else {
      const card = cardById.get(deck.currentId);
      if (card) {
        deckIdle.classList.add("hidden");
        cardViewport.classList.remove("hidden");
        currentCardImg.src = card.image;
        currentCardImg.alt = `Carta ${card.id} (${card.edition})`;
        cardEditionLabel.textContent = card.edition;
        cardEditionDot.style.background = EDITION_COLORS[card.edition] || "#e4e4e7";

        if (animateCard) {
          cardViewport.classList.remove("animate-in");
          void cardViewport.offsetWidth;
          cardViewport.classList.add("animate-in");
        }
      }
      btnDraw.textContent = remaining === 0 ? "Finalizar rodada" : "Próxima carta";
    }

    preloadNextCard(deck);
  }

  function drawNextCard() {
    const deck = getCurrentDeck();
    const total = deck.remaining.length + deck.discard.length;
    if (total === 0) return;

    if (deck.remaining.length === 0) {
      if (deck.currentId) {
        // Move to exhausted screen after viewing the last card
        deck.currentId = null;
        saveState();
        render(false);
      } else {
        resetCurrentDeck(false);
      }
      return;
    }

    const nextId = deck.remaining.pop();
    deck.discard.push(nextId);
    deck.currentId = nextId;
    saveState();
    render(true);
  }

  function resetCurrentDeck(showMessage) {
    const ed = state.selectedEdition;
    state.decks[ed] = createFreshDeckState(ed);
    saveState();
    render(false);
    if (showMessage) {
      showToast("Baralho resetado e embaralhado!");
    }
  }

  // Zoom modal controls
  function applyZoomLevel() {
    const scale = ZOOM_LEVELS[zoomLevelIndex];
    btnZoomToggle.textContent = `${scale === 1 ? "1" : scale}×`;
    if (scale === 1) {
      zoomScroll.classList.remove("zoomed");
      zoomImage.style.width = "";
    } else {
      zoomScroll.classList.add("zoomed");
      zoomImage.style.width = `${Math.round(scale * 100)}%`;
    }
  }

  function openZoom(card, captionText) {
    if (!card) return;
    zoomImage.src = card.image;
    zoomImage.alt = captionText || `Carta ${card.edition}`;
    zoomCaption.textContent = captionText || card.edition;
    zoomLevelIndex = 0;
    applyZoomLevel();
    zoomModal.classList.remove("hidden");
    zoomScroll.scrollTop = 0;
    zoomScroll.scrollLeft = 0;
  }

  function closeZoom() {
    zoomModal.classList.add("hidden");
  }

  // History modal controls
  function openHistory() {
    const deck = getCurrentDeck();
    const drawnIds = deck.discard;
    historySubtitle.textContent =
      drawnIds.length === 1
        ? "1 carta sorteada nesta rodada"
        : `${drawnIds.length} cartas sorteadas nesta rodada`;

    historyBody.innerHTML = "";
    if (!drawnIds.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = "Nenhuma carta sorteada ainda nesta rodada.";
      historyBody.appendChild(empty);
    } else {
      const grid = document.createElement("div");
      grid.className = "history-grid";
      // Newest first
      for (let i = drawnIds.length - 1; i >= 0; i--) {
        const id = drawnIds[i];
        const card = cardById.get(id);
        if (!card) continue;
        const orderNum = i + 1;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "history-item";
        btn.setAttribute("aria-label", `Ampliar carta número ${orderNum}`);

        const img = document.createElement("img");
        img.src = card.image;
        img.alt = `Carta #${orderNum} (${card.edition})`;
        img.loading = "lazy";
        img.decoding = "async";

        const badge = document.createElement("span");
        badge.className = "history-order";
        badge.textContent = `#${orderNum}`;

        btn.appendChild(img);
        btn.appendChild(badge);
        btn.addEventListener("click", () => {
          openZoom(card, `Descarte #${orderNum} · ${card.edition}`);
        });
        grid.appendChild(btn);
      }
      historyBody.appendChild(grid);
    }

    historyModal.classList.remove("hidden");
  }

  function closeHistory() {
    historyModal.classList.add("hidden");
  }

  // Reset confirmation modal
  function openResetModal() {
    const deck = getCurrentDeck();
    if (deck.discard.length === 0) {
      resetCurrentDeck(true);
      return;
    }
    resetDescription.textContent = `Todas as ${deck.discard.length} cartas sorteadas na edição "${state.selectedEdition}" voltam para o monte de compra e serão embaralhadas.`;
    resetModal.classList.remove("hidden");
  }

  function closeResetModal() {
    resetModal.classList.add("hidden");
  }

  // Events
  btnDraw.addEventListener("click", drawNextCard);
  btnEmptyReset.addEventListener("click", () => resetCurrentDeck(true));

  cardViewport.addEventListener("click", () => {
    const deck = getCurrentDeck();
    if (!deck.currentId) return;
    const card = cardById.get(deck.currentId);
    const orderNum = deck.discard.indexOf(deck.currentId) + 1;
    openZoom(card, `Carta #${orderNum} · ${card.edition}`);
  });

  btnHistory.addEventListener("click", openHistory);
  btnCloseHistory.addEventListener("click", closeHistory);

  btnReset.addEventListener("click", openResetModal);
  btnCancelReset.addEventListener("click", closeResetModal);
  btnConfirmReset.addEventListener("click", () => {
    closeResetModal();
    resetCurrentDeck(true);
  });

  btnCloseZoom.addEventListener("click", closeZoom);
  btnZoomToggle.addEventListener("click", () => {
    zoomLevelIndex = (zoomLevelIndex + 1) % ZOOM_LEVELS.length;
    applyZoomLevel();
  });
  zoomImage.addEventListener("click", () => {
    zoomLevelIndex = (zoomLevelIndex + 1) % ZOOM_LEVELS.length;
    applyZoomLevel();
  });

  // Close modals on backdrop click
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = document.getElementById(el.getAttribute("data-close"));
      if (target) target.classList.add("hidden");
    });
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!zoomModal.classList.contains("hidden")) closeZoom();
      else if (!resetModal.classList.contains("hidden")) closeResetModal();
      else if (!historyModal.classList.contains("hidden")) closeHistory();
      return;
    }
    const anyModalOpen =
      !zoomModal.classList.contains("hidden") ||
      !historyModal.classList.contains("hidden") ||
      !resetModal.classList.contains("hidden");
    if (!anyModalOpen && (e.key === " " || e.key === "Enter")) {
      const activeTag = (document.activeElement && document.activeElement.tagName) || "";
      if (activeTag !== "BUTTON") {
        e.preventDefault();
        drawNextCard();
      }
    }
  });

  // Initial render
  render(false);
})();
