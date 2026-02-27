// Lobby functionality module

import { getCookie, setCookie } from "./cookies.js";
import { showError, hideError } from "./errors.js";
import { validateRoomId, validateNickname } from "/shared/validation.js";
import { getMapMetadataList } from "/shared/map.js";
import { SPELLS, REQUIRED_SPELL_LOADOUT_SIZE } from "/shared/spells.js";

const bgLayerContainers = document.querySelectorAll(".bg-layer");
const runes = document.querySelector(".floating-runes");
const mainContainer = document.querySelector(".card");

function getRoomIdErrorMessage(validationResult) {
  switch (validationResult.reason) {
    case "required":
      return "The chamber requires a name, wizard.";
    case "length":
      return "Chamber name must be 3-20 characters.";
    case "format":
      return "Chamber name can only contain letters and numbers.";
    default:
      return "Invalid chamber name.";
  }
}

function getNicknameErrorMessage(validationResult) {
  switch (validationResult.reason) {
    case "required":
      return "A wizard must have a name!";
    case "length":
      return "Wizard name must be 2-15 characters.";
    case "format":
      return "Wizard name can only contain letters, numbers, and spaces.";
    default:
      return "Invalid wizard name.";
  }
}

export function initLobby(
  socket,
  lobby,
  room,
  joinBtn,
  startBtn,
  playersList,
  currentRoomIdLabel,
  errorDiv,
  errorText,
  errorRoomDiv,
  errorRoomText,
  onRoomJoined,
  onGameStarted,
) {
  const mapSelectionSection = document.getElementById("map-selection-section");
  const mapSelect = document.getElementById("mapSelect");
  const mapSummary = document.getElementById("map-selection-summary");
  const spellLoadoutSection = document.getElementById("spell-loadout-section");
  const spellOptions = document.getElementById("spell-options");
  const spellSelectionSummary = document.getElementById("spell-selection-summary");
  const mapMetadataList = getMapMetadataList();
  const mapMetadataById = new Map(mapMetadataList.map((map) => [map.id, map]));

  let activeRoomId = null;
  let players = {};
  let hostId = null;
  let selectedMapId = mapMetadataList[0]?.id || null;
  let selectedSpellsByPlayerId = {};
  let selfSelectedSpellIds = [];
  let suppressSpellOptionEvents = false;

  let selfPlayerId = null;

  // Load saved data
  const savedRoomId = getCookie("roomId");
  const savedNickname = getCookie("nickname");

  if (savedRoomId) {
    document.getElementById("roomId").value = savedRoomId;
  }
  if (savedNickname) {
    document.getElementById("nickname").value = savedNickname;
  }

  if (mapSelect) {
    mapSelect.innerHTML = "";
    mapMetadataList.forEach((map) => {
      const option = document.createElement("option");
      option.value = map.id;
      option.textContent = map.name;
      mapSelect.appendChild(option);
    });
    if (selectedMapId) {
      mapSelect.value = selectedMapId;
    }
  }

  if (spellOptions) {
    spellOptions.innerHTML = "";
    SPELLS.forEach((spell) => {
      const optionLabel = document.createElement("label");
      optionLabel.className = "spell-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = spell.id;

      const labelText = document.createElement("span");
      labelText.textContent = spell.name;

      optionLabel.appendChild(checkbox);
      optionLabel.appendChild(labelText);
      spellOptions.appendChild(optionLabel);
    });
  }

  function getMapName(mapId) {
    return mapMetadataById.get(mapId)?.name || "Unknown map";
  }

  function renderMapSelection() {
    const isHost = hostId === selfPlayerId;
    if (mapSelectionSection) {
      mapSelectionSection.style.display = isHost ? "block" : "none";
    }
    if (mapSelect) {
      if (selectedMapId && mapMetadataById.has(selectedMapId)) {
        mapSelect.value = selectedMapId;
      }
      mapSelect.disabled = !isHost;
    }
    if (mapSummary) {
      mapSummary.textContent = `Selected map: ${getMapName(selectedMapId)}`;
    }
  }

  function getSelectedSpellNames(spellIds) {
    return spellIds
      .map((spellId) => SPELLS.find((spell) => spell.id === spellId)?.name || spellId)
      .join(", ");
  }

  function hasValidLoadout(spellIds) {
    if (!Array.isArray(spellIds) || spellIds.length !== REQUIRED_SPELL_LOADOUT_SIZE) {
      return false;
    }
    return new Set(spellIds).size === REQUIRED_SPELL_LOADOUT_SIZE;
  }

  function areAllPlayersLoadoutReady() {
    const playerIds = Object.keys(players);
    if (playerIds.length === 0) {
      return false;
    }
    return playerIds.every((playerId) =>
      hasValidLoadout(selectedSpellsByPlayerId[playerId]),
    );
  }

  function renderSpellSelection() {
    if (spellLoadoutSection) {
      spellLoadoutSection.style.display = activeRoomId ? "block" : "none";
    }
    if (!spellSelectionSummary) {
      return;
    }

    const currentLoadout = selfSelectedSpellIds;
    const selectedCount = currentLoadout.length;
    const spellNames = getSelectedSpellNames(currentLoadout);
    const spellSuffix = spellNames ? `: ${spellNames}` : "";
    spellSelectionSummary.textContent = `Selected ${selectedCount}/${REQUIRED_SPELL_LOADOUT_SIZE} spells${spellSuffix}`;
  }

  function syncSpellOptionSelection() {
    if (!spellOptions) {
      return;
    }

    const currentLoadout = selectedSpellsByPlayerId[selfPlayerId] || [];
    suppressSpellOptionEvents = true;
    const checkboxElements = spellOptions.querySelectorAll("input[type='checkbox']");
    checkboxElements.forEach((checkboxElement) => {
      checkboxElement.checked = currentLoadout.includes(checkboxElement.value);
    });
    suppressSpellOptionEvents = false;
  }

  function renderStartButtonState() {
    const isHost = hostId === selfPlayerId;
    startBtn.style.display = isHost ? "flex" : "none";
    if (!isHost) {
      return;
    }

    const allReady = areAllPlayersLoadoutReady();
    startBtn.disabled = !allReady;
    startBtn.title = allReady
      ? ""
      : `Every player must pick ${REQUIRED_SPELL_LOADOUT_SIZE} spells`;
  }

  // Join room event
  joinBtn.addEventListener("click", () => {
    const roomIdInput = document.getElementById("roomId").value.trim();
    const nickname = document.getElementById("nickname").value.trim();

    const roomValidation = validateRoomId(roomIdInput);
    const nicknameValidation = validateNickname(nickname);

    let errorMessage = null;
    if (!roomValidation.ok) {
      errorMessage = getRoomIdErrorMessage(roomValidation);
    } else if (!nicknameValidation.ok) {
      errorMessage = getNicknameErrorMessage(nicknameValidation);
    }

    if (errorMessage) {
      showError(errorDiv, errorText, errorMessage);
      return;
    }

    hideError(errorDiv);

    // Set cookies
    setCookie("roomId", roomIdInput);
    setCookie("nickname", nickname);
    setCookie("id", socket.id);

    // Emit join-room event
    socket.emit("join-room", { roomId: roomIdInput, nickname }, (data) => {
      if (!data?.ok) {
        showError(errorDiv, errorText, data?.message || "Failed to join room");
        return;
      }

      hideError(errorDiv);
      activeRoomId = roomIdInput;
      currentRoomIdLabel.textContent = roomIdInput;

      // Transition to room view with animation
      lobby.style.animation = "cardDisappear 0.4s ease forwards";
      setTimeout(() => {
        lobby.style.display = "none";
        room.style.display = "block";
        room.style.animation = "cardAppear 0.6s ease forwards";
      }, 400);

      selfPlayerId = data.selfPlayerId;
      onRoomJoined(activeRoomId, selfPlayerId);
    });
  });

  // Player updates
  function updateLobbyState(payload) {
    const playersData = payload?.players || {};
    const host = payload?.host || null;

    players = playersData;
    hostId = host;
    selectedMapId = payload?.selectedMapId || selectedMapId;
    selectedSpellsByPlayerId = payload?.selectedSpellsByPlayerId || {};
    selfSelectedSpellIds = selectedSpellsByPlayerId[selfPlayerId] || [];
    playersList.innerHTML = "";

    for (const id in playersData) {
      const li = document.createElement("li");
      const isYou = id === selfPlayerId;
      const isHost = id === host;

      // Add appropriate classes
      if (isYou && isHost) {
        li.classList.add("is-you", "is-host");
      } else if (isYou) {
        li.classList.add("is-you");
      } else if (isHost) {
        li.classList.add("is-host");
      }

      // Player name
      const nameSpan = document.createElement("span");
      nameSpan.className = "player-name";
      nameSpan.textContent = playersData[id].name;
      li.appendChild(nameSpan);

      // Tags
      if (isHost) {
        const hostTag = document.createElement("span");
        hostTag.className = "player-tag tag-host";
        hostTag.textContent = "Host";
        li.appendChild(hostTag);
      }

      if (isYou) {
        const youTag = document.createElement("span");
        youTag.className = "player-tag tag-you";
        youTag.textContent = "You";
        li.appendChild(youTag);
      }

      const loadoutTag = document.createElement("span");
      const selectedSpellIds = selectedSpellsByPlayerId[id] || [];
      const isLoadoutReady = hasValidLoadout(selectedSpellIds);
      loadoutTag.className = `player-tag ${isLoadoutReady ? "tag-ready" : "tag-pending"}`;
      loadoutTag.textContent = `Spells ${selectedSpellIds.length}/${REQUIRED_SPELL_LOADOUT_SIZE}`;
      li.appendChild(loadoutTag);

      playersList.appendChild(li);
    }

    renderMapSelection();
    syncSpellOptionSelection();
    renderSpellSelection();
    renderStartButtonState();
  }

  socket.on("player-joined", (data) => {
    updateLobbyState(data);
  });

  socket.on("player-left", (data) => {
    updateLobbyState(data);
  });

  socket.on("lobby-updated", (data) => {
    updateLobbyState(data);
  });

  if (mapSelect) {
    mapSelect.addEventListener("change", () => {
      if (!activeRoomId) {
        return;
      }

      const nextMapId = mapSelect.value;
      socket.emit(
        "lobby:set-map",
        { roomId: activeRoomId, mapId: nextMapId },
        (response) => {
          if (!response?.ok) {
            showError(
              errorRoomDiv,
              errorRoomText,
              response?.message || "Failed to update map selection",
            );
            renderMapSelection();
            return;
          }

          hideError(errorRoomDiv);
        },
      );
    });
  }

  if (spellOptions) {
    spellOptions.addEventListener("change", (event) => {
      if (suppressSpellOptionEvents || !activeRoomId) {
        return;
      }

      const changedElement = event.target;
      if (!(changedElement instanceof HTMLInputElement)) {
        return;
      }

      const checkedSpellIds = Array.from(
        spellOptions.querySelectorAll("input[type='checkbox']:checked"),
      ).map((checkboxElement) => checkboxElement.value);

      if (checkedSpellIds.length > REQUIRED_SPELL_LOADOUT_SIZE) {
        changedElement.checked = false;
        showError(
          errorRoomDiv,
          errorRoomText,
          `You can only select ${REQUIRED_SPELL_LOADOUT_SIZE} spells`,
        );
        return;
      }
      hideError(errorRoomDiv);

      selfSelectedSpellIds = checkedSpellIds;
      renderSpellSelection();

      if (checkedSpellIds.length !== REQUIRED_SPELL_LOADOUT_SIZE) {
        return;
      }

      socket.emit(
        "lobby:set-spells",
        { roomId: activeRoomId, spellIds: checkedSpellIds },
        (response) => {
          if (!response?.ok) {
            showError(
              errorRoomDiv,
              errorRoomText,
              response?.message || "Failed to update spell selection",
            );
            syncSpellOptionSelection();
            renderSpellSelection();
            renderStartButtonState();
            return;
          }

          hideError(errorRoomDiv);
          selectedSpellsByPlayerId = {
            ...selectedSpellsByPlayerId,
            [selfPlayerId]: [...checkedSpellIds],
          };
          renderStartButtonState();
        },
      );
    });
  }

  renderMapSelection();
  renderSpellSelection();
  renderStartButtonState();

  // Start game
  startBtn.addEventListener("click", () => {
    socket.emit("start-game", activeRoomId, (data) => {
      if (data?.message) {
        showError(errorRoomDiv, errorRoomText, data.message);
        return;
      }
    });
  });

  socket.on("game-started", (data) => {
    hideError(errorRoomDiv);

    bgLayerContainers.forEach((container) => {
      container.remove();
    });
    runes?.remove();
    mainContainer?.remove();
    onGameStarted(data, activeRoomId);
  });

  return {
    getCurrentRoomId: () => activeRoomId,
    getPlayers: () => players,
    getHostId: () => hostId,
    getSelectedMapId: () => selectedMapId,
    getSelectedSpellsByPlayerId: () => selectedSpellsByPlayerId,
  };
}
