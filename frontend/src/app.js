const API = "/api";
const LOGS_PER_PAGE = 25;

let roomsCache = [];
let usersCache = [];
let adminLogsCache = [];
let adminLogsPage = 1;
let changeHistoryCache = [];
let changeHistoryPage = 1;
let doorResetTimer = null;

// Funkcja escapeHtml dodana z pomoca AI (ochrona przed XSS przy innerHTML)
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

// Odczyt nazwy operatora (naglowek X-Actor) dodany z pomoca AI
function getActor() {
    const input = document.querySelector("#actor-name");
    return input?.value.trim() || "admin";
}

// Funkcja api napisana i zaktualizowana (obsluga bledow 422 i naglowka X-Actor) z pomoca AI
async function api(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {}),
    };
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        headers["X-Actor"] = getActor();
    }

    const res = await fetch(`${API}${path}`, {
        ...options,
        headers,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        const message = Array.isArray(err.detail)
            ? err.detail.map((item) => item.msg || JSON.stringify(item)).join(", ")
            : err.detail || "Błąd żądania";
        throw new Error(message);
    }
    return res.status === 204 ? null : res.json();
}

function setupNavigation() {
    document.querySelector(".app-nav").addEventListener("click", (e) => {
        const btn = e.target.closest(".nav-btn");
        if (!btn) return;

        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));

        btn.classList.add("active");
        document.querySelector(`#view-${btn.dataset.view}`).classList.add("active");
    });
}

async function loadHealth() {
    const el = document.querySelector("#health-status");
    try {
        const data = await api("/health");
        const ok = data.database === "connected";
        el.textContent = ok ? "Online (DB połączona)" : "Błąd bazy danych";
        el.className = `badge ${ok ? "badge-ok" : "badge-deny"}`;
    } catch (err) {
        el.textContent = err.message === "Database disconnected" ? "Błąd bazy danych" : "Backend niedostępny";
        el.className = "badge badge-deny";
    }
}

// Funkcja zostala zrobiona za pomoca AI
function updateRoomPlaqueMeta() {
    const code = document.querySelector("#sim-room-select").value;
    const room = roomsCache.find((r) => r.code === code);
    const meta = document.querySelector("#sim-room-meta");
    if (!room) {
        meta.textContent = "Brak pomieszczeń";
        return;
    }
    meta.textContent = `Wymagany poziom: ${room.min_access_level} | ${room.is_active ? "AKTYWNE" : "ZABLOKOWANE"}`;
}


function updateCardVisual() {
    const selectVal = document.querySelector("#sim-user-select").value;
    const ownerEl = document.querySelector("#card-display-owner");
    const idEl = document.querySelector("#card-display-id");
    const levelEl = document.querySelector("#card-display-level");
    const statusEl = document.querySelector("#card-display-status");

    const user = usersCache.find((u) => u.card_id === selectVal);
    if (!user) {
        ownerEl.textContent = "---";
        idEl.textContent = "---";
        levelEl.textContent = "Poziom: -";
        statusEl.textContent = "Brak użytkowników";
        return;
    }

    ownerEl.textContent = `${user.first_name} ${user.last_name}`;
    idEl.textContent = user.card_id;
    levelEl.textContent = `Poziom: ${user.access_level}`;
    statusEl.textContent = user.is_active ? "Aktywna" : "Nieaktywna";
}

// Funkcja zrobiona na podstawie funkcji updateRoomPlaqueMeta; escapowanie HTML dodane z pomoca AI
async function loadRooms() {
    roomsCache = await api("/rooms");

    const simSelect = document.querySelector("#sim-room-select");
    const prevSim = simSelect.value;
    simSelect.innerHTML = roomsCache
        .map((r) => `<option value="${escapeHtml(r.code)}">${escapeHtml(r.code)} - ${escapeHtml(r.name)}</option>`)
        .join("");
    if (roomsCache.some((r) => r.code === prevSim)) simSelect.value = prevSim;
    updateRoomPlaqueMeta();

    const filterSelect = document.querySelector("#log-filter-room");
    const prevFilter = filterSelect.value;
    filterSelect.innerHTML =
        `<option value="">Wszystkie pomieszczenia</option>` +
        roomsCache
            .map((r) => `<option value="${escapeHtml(r.code)}">${escapeHtml(r.code)} - ${escapeHtml(r.name)}</option>`)
            .join("");
    filterSelect.value = roomsCache.some((r) => r.code === prevFilter) ? prevFilter : "";

    document.querySelector("#rooms-table tbody").innerHTML = roomsCache
        .map(
            (r) => `
        <tr>
            <td>${escapeHtml(r.code)}</td>
            <td>${escapeHtml(r.name)}</td>
            <td>${r.min_access_level}</td>
            <td><span class="badge ${r.is_active ? "badge-ok" : "badge-deny"}">${r.is_active ? "AKTYWNE" : "ZABLOKOWANE"}</span></td>
            <td>
                <button type="button" class="action-btn" data-action="edit-room" data-id="${r.id}">Edytuj</button>
                <button type="button" class="action-btn" data-action="history-room" data-id="${r.id}">Historia</button>
                <button type="button" class="action-btn" data-action="delete-room" data-id="${r.id}">Usuń</button>
            </td>
        </tr>`
        )
        .join("");
    // .map() zostalo podpowiedziane przez AI
}

// Funkcja zrobiona recznie; escapowanie HTML i przycisk usuwania dodane z pomoca AI
async function loadUsers() {
    usersCache = await api("/users");

    const userSelect = document.querySelector("#sim-user-select");
    const prevUser = userSelect.value;
    userSelect.innerHTML = usersCache
        .map(
            (u) =>
                `<option value="${escapeHtml(u.card_id)}">${escapeHtml(u.card_id)} - ${escapeHtml(u.first_name)} ${escapeHtml(u.last_name)} (poz. ${u.access_level})</option>`
        )
        .join("");
    if (usersCache.some((u) => u.card_id === prevUser)) {
        userSelect.value = prevUser;
    }
    updateCardVisual();

    document.querySelector("#users-table tbody").innerHTML = usersCache
        .map(
            (u) => `
        <tr>
            <td>${escapeHtml(u.first_name)}</td>
            <td>${escapeHtml(u.last_name)}</td>
            <td>${escapeHtml(u.card_id)}</td>
            <td>${u.access_level}</td>
            <td><span class="badge ${u.is_active ? "badge-ok" : "badge-deny"}">${u.is_active ? "AKTYWNA" : "NIEAKTYWNA"}</span></td>
            <td>
                <button type="button" class="action-btn" data-action="edit-user" data-id="${u.id}">Edytuj</button>
                <button type="button" class="action-btn" data-action="toggle-user" data-id="${u.id}">Przełącz</button>
                <button type="button" class="action-btn" data-action="history-user" data-id="${u.id}">Historia</button>
                <button type="button" class="action-btn" data-action="delete-user" data-id="${u.id}">Usuń</button>
            </td>
        </tr>`
        )
        .join("");
}

// Funkcja zrobiona recznie; czyszczenie pustego stanu i escapowanie HTML dodane z pomoca AI
async function loadSimLogs() {
    const tbody = document.querySelector("#sim-logs-table tbody");
    const roomCode = document.querySelector("#sim-room-select").value;
    if (!roomCode) {
        tbody.innerHTML = "";
        return;
    }
    const logs = await api(`/access/logs?limit=5&room_code=${encodeURIComponent(roomCode)}`);
    tbody.innerHTML = logs
        .map(
            (l) => `
        <tr>
            <td>${escapeHtml(new Date(l.created_at).toLocaleString())}</td>
            <td>${escapeHtml(l.card_id)}</td>
            <td>${l.first_name ? `${escapeHtml(l.first_name)} ${escapeHtml(l.last_name)}` : "-"}</td>
            <td><span class="badge ${l.granted ? "badge-ok" : "badge-deny"}">${l.granted ? "PRZYZNANO" : "ODMOWA"}</span></td>
            <td>${escapeHtml(l.reason)}</td>
        </tr>`
        )
        .join("");
    // funkcja z data zaproponowana zostala przez AI
}

// Funkcja renderowania stron logów dodana z pomocą AI
function getPaginationItems(currentPage, totalPages) {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 4) {
        return [1, 2, 3, 4, 5, "...", totalPages];
    }
    if (currentPage >= totalPages - 3) {
        return [1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
}

function renderPagination(container, currentPage, totalPages) {
    if (totalPages <= 1) {
        container.innerHTML = "";
        return;
    }

    const buttons = [
        `<button type="button" class="page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""} aria-label="Poprzednia strona">&lsaquo;</button>`,
    ];

    for (const item of getPaginationItems(currentPage, totalPages)) {
        if (item === "...") {
            buttons.push(`<span class="page-ellipsis">...</span>`);
        } else {
            buttons.push(
                `<button type="button" class="page-btn ${item === currentPage ? "active" : ""}" data-page="${item}">${item}</button>`
            );
        }
    }

    buttons.push(
        `<button type="button" class="page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? "disabled" : ""} aria-label="Następna strona">&rsaquo;</button>`
    );

    container.innerHTML = buttons.join("");
}

// Filtrowanie (karta, uzytkownik), sortowanie (data/karta/uzytkownik, ASC/DESC) i paginacja (25/strone) dodane z pomoca AI
function renderAdminLogs() {
    const tbody = document.querySelector("#admin-logs-table tbody");
    const paginationEl = document.querySelector("#admin-logs-pagination");
    const cardFilter = document.querySelector("#log-filter-card").value.trim().toLowerCase();
    const userFilter = document.querySelector("#log-filter-user").value.trim().toLowerCase();
    const sortBy = document.querySelector("#log-sort-by").value;
    const sortDir = document.querySelector("#log-sort-dir").value === "asc" ? 1 : -1;

    const filtered = adminLogsCache.filter((l) => {
        const cardMatch = !cardFilter || (l.card_id || "").toLowerCase().includes(cardFilter);
        const fullName = l.first_name ? `${l.first_name} ${l.last_name}`.toLowerCase() : "";
        const userMatch = !userFilter || fullName.includes(userFilter);
        return cardMatch && userMatch;
    });

    filtered.sort((a, b) => {
        if (sortBy === "card") {
            return (a.card_id || "").localeCompare(b.card_id || "", "pl", { sensitivity: "base" }) * sortDir;
        }
        if (sortBy === "user") {
            const userA = a.first_name ? `${a.first_name} ${a.last_name}` : "";
            const userB = b.first_name ? `${b.first_name} ${b.last_name}` : "";
            return userA.localeCompare(userB, "pl", { sensitivity: "base" }) * sortDir;
        }
        return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * sortDir;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Brak pasujących logów</td></tr>`;
        paginationEl.innerHTML = "";
        return;
    }

    const totalPages = Math.ceil(filtered.length / LOGS_PER_PAGE);
    adminLogsPage = Math.min(Math.max(1, adminLogsPage), totalPages);
    const start = (adminLogsPage - 1) * LOGS_PER_PAGE;
    const pageItems = filtered.slice(start, start + LOGS_PER_PAGE);

    tbody.innerHTML = pageItems
        .map(
            (l) => `
        <tr>
            <td>${escapeHtml(new Date(l.created_at).toLocaleString())}</td>
            <td>${escapeHtml(l.card_id)}</td>
            <td>${l.first_name ? `${escapeHtml(l.first_name)} ${escapeHtml(l.last_name)}` : "-"}</td>
            <td>${escapeHtml(l.room_code)}</td>
            <td><span class="badge ${l.granted ? "badge-ok" : "badge-deny"}">${l.granted ? "PRZYZNANO" : "ODMOWA"}</span></td>
            <td>${escapeHtml(l.reason)}</td>
        </tr>`
        )
        .join("");

    renderPagination(paginationEl, adminLogsPage, totalPages);
}

// Funkcja zrobiona recznie; escapowanie HTML i podpiecie cache pod filtry/sortowanie/paginacje dodane z pomoca AI
async function loadAdminLogs() {
    const roomCode = document.querySelector("#log-filter-room").value;
    const query = roomCode ? `?limit=200&room_code=${encodeURIComponent(roomCode)}` : "?limit=200";
    adminLogsCache = await api(`/access/logs${query}`);
    renderAdminLogs();
}

// Renderowanie i paginacja ogolnej historii zmian dodane z pomoca AI
function renderChangeHistory() {
    const tbody = document.querySelector("#change-history-table tbody");
    const paginationEl = document.querySelector("#change-history-pagination");

    if (changeHistoryCache.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Brak wpisów w historii zmian</td></tr>`;
        paginationEl.innerHTML = "";
        return;
    }

    const totalPages = Math.ceil(changeHistoryCache.length / LOGS_PER_PAGE);
    changeHistoryPage = Math.min(Math.max(1, changeHistoryPage), totalPages);
    const start = (changeHistoryPage - 1) * LOGS_PER_PAGE;
    const pageItems = changeHistoryCache.slice(start, start + LOGS_PER_PAGE);

    tbody.innerHTML = pageItems
        .map((item) => {
            const actor = item.changed_by || item.actor || "admin";
            const resource = item.entity_type
                ? `${item.entity_type} #${item.entity_id ?? "-"}`
                : item.resource || "-";
            const action = item.action || "-";
            const details =
                typeof item.details === "object" && item.details !== null
                    ? JSON.stringify(item.details)
                    : item.details || "-";
            const time = item.created_at ? new Date(item.created_at).toLocaleString() : "-";
            return `
        <tr>
            <td>${escapeHtml(time)}</td>
            <td>${escapeHtml(actor)}</td>
            <td>${escapeHtml(resource)}</td>
            <td><span class="badge">${escapeHtml(action)}</span></td>
            <td>${escapeHtml(details)}</td>
        </tr>`;
        })
        .join("");

    renderPagination(paginationEl, changeHistoryPage, totalPages);
}

// Ladowanie ogolnej historii zmian (GET /api/history) dodane z pomoca AI
async function loadChangeHistory() {
    try {
        const items = await api("/history");
        changeHistoryCache = Array.isArray(items) ? items : [];
    } catch {
        changeHistoryCache = [];
    }
    renderChangeHistory();
}

// Obsluga przelacznika rodzaju logow, filtrow, sortowania i paginacji w panelu Logi dodana z pomoca AI
function setupLogs() {
    const typeSelect = document.querySelector("#log-type-select");
    const accessPanel = document.querySelector("#logs-panel-access");
    const historyPanel = document.querySelector("#logs-panel-history");
    const titleEl = document.querySelector("#logs-card-title");

    typeSelect.addEventListener("change", () => {
        const isHistory = typeSelect.value === "history";
        accessPanel.classList.toggle("hidden", isHistory);
        historyPanel.classList.toggle("hidden", !isHistory);
        titleEl.textContent = isHistory ? "Historia zmian" : "Logi dostępu";
    });

    document.querySelector("#log-filter-room").addEventListener("change", () => {
        adminLogsPage = 1;
        loadAdminLogs().catch(() => {});
    });
    document.querySelector("#log-filter-card").addEventListener("input", () => {
        adminLogsPage = 1;
        renderAdminLogs();
    });
    document.querySelector("#log-filter-user").addEventListener("input", () => {
        adminLogsPage = 1;
        renderAdminLogs();
    });
    document.querySelector("#log-sort-by").addEventListener("change", () => {
        adminLogsPage = 1;
        renderAdminLogs();
    });
    document.querySelector("#log-sort-dir").addEventListener("change", () => {
        adminLogsPage = 1;
        renderAdminLogs();
    });

    document.querySelector("#admin-logs-pagination").addEventListener("click", (e) => {
        const btn = e.target.closest(".page-btn");
        if (!btn || btn.disabled) return;
        adminLogsPage = Number(btn.dataset.page);
        renderAdminLogs();
    });

    document.querySelector("#change-history-pagination").addEventListener("click", (e) => {
        const btn = e.target.closest(".page-btn");
        if (!btn || btn.disabled) return;
        changeHistoryPage = Number(btn.dataset.page);
        renderChangeHistory();
    });
}


function setupSimulator() {
    const roomSelect = document.querySelector("#sim-room-select");
    const cardBtn = document.querySelector("#rfid-card");
    const cardConfig = document.querySelector("#card-config");
    const userSelect = document.querySelector("#sim-user-select");

    roomSelect.addEventListener("change", () => {
        updateRoomPlaqueMeta();
        loadSimLogs().catch(() => {});
    });

    cardBtn.addEventListener("click", () => {
        cardConfig.classList.toggle("hidden");
    });

    userSelect.addEventListener("change", updateCardVisual);

    document.querySelector("#scan-btn").addEventListener("click", async () => {
        const roomCode = roomSelect.value;
        const cardId = userSelect.value;
        const screen = document.querySelector("#reader-status");
        const door = document.querySelector("#door-frame");

        clearTimeout(doorResetTimer);
        door.classList.remove("open");

        try {
            if (!cardId || !roomCode) {
                throw new Error("Brak danych karty lub pokoju");
            }

            screen.className = "reader-screen";
            screen.textContent = "SPRAWDZANIE...";

            const res = await api("/access", {
                method: "POST",
                body: JSON.stringify({ card_id: cardId, room_code: roomCode }),
            });

            if (res.granted) {
                screen.className = "reader-screen ok";
                screen.textContent = "PRZYZNANO";
                door.classList.add("open");
            } else {
                screen.className = "reader-screen deny";
                screen.textContent = "ODMOWA";
            }

            await Promise.all([loadSimLogs(), loadAdminLogs()]);
        } catch {
            screen.className = "reader-screen deny";
            screen.textContent = "BŁĄD";
        } finally {
            // Reset stanu czytnika w bloku finally dodany z pomoca AI
            doorResetTimer = setTimeout(() => {
                screen.className = "reader-screen";
                screen.textContent = "GOTOWY";
                door.classList.remove("open");
            }, 3000);
        }
    });
}

// Obsluga okna historii zmian rekordu (zmiana od klienta) dodana z pomoca AI
async function openHistoryModal(title, path) {
    const dialog = document.querySelector("#history-dialog");
    const titleEl = document.querySelector("#history-title");
    const errEl = document.querySelector("#history-error");
    const tbody = document.querySelector("#history-table tbody");

    titleEl.textContent = title;
    errEl.textContent = "";
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Ładowanie...</td></tr>`;
    dialog.showModal();

    try {
        const items = await api(path);
        if (!Array.isArray(items) || items.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Brak wpisów w historii zmian</td></tr>`;
            return;
        }
        tbody.innerHTML = items
            .map((item) => {
                const actor = item.changed_by || item.actor || "admin";
                const action = item.action || "-";
                const details =
                    typeof item.details === "object" && item.details !== null
                        ? JSON.stringify(item.details)
                        : item.details || "-";
                const time = item.created_at ? new Date(item.created_at).toLocaleString() : "-";
                return `
        <tr>
            <td>${escapeHtml(time)}</td>
            <td>${escapeHtml(actor)}</td>
            <td><span class="badge">${escapeHtml(action)}</span></td>
            <td>${escapeHtml(details)}</td>
        </tr>`;
            })
            .join("");
    } catch (err) {
        tbody.innerHTML = "";
        errEl.textContent = err.message;
    }
}

// Funkcja zaktualizowana o try/catch, usuwanie uzytkownika, odswiezanie logow i historie zmian z pomoca AI
function setupAdmin() {
    const roomDialog = document.querySelector("#edit-room-dialog");
    const userDialog = document.querySelector("#edit-user-dialog");
    const historyDialog = document.querySelector("#history-dialog");
    const roomErrEl = document.querySelector("#room-error");
    const userErrEl = document.querySelector("#user-error");
    const editRoomErrEl = document.querySelector("#edit-room-error");
    const editUserErrEl = document.querySelector("#edit-user-error");

    document.querySelector("#room-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        roomErrEl.textContent = "";
        try {
            await api("/rooms", {
                method: "POST",
                body: JSON.stringify({
                    code: document.querySelector("#room-code").value,
                    name: document.querySelector("#room-name").value,
                    min_access_level: Number(document.querySelector("#room-level").value),
                }),
            });
            e.target.reset();
            await Promise.all([loadRooms(), loadChangeHistory()]);
        } catch (err) {
            roomErrEl.textContent = err.message;
        }
    });

    document.querySelector("#user-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        userErrEl.textContent = "";
        try {
            await api("/users", {
                method: "POST",
                body: JSON.stringify({
                    first_name: document.querySelector("#user-first-name").value,
                    last_name: document.querySelector("#user-last-name").value,
                    card_id: document.querySelector("#user-card").value,
                    access_level: Number(document.querySelector("#user-level").value),
                }),
            });
            e.target.reset();
            await Promise.all([loadUsers(), loadChangeHistory()]);
        } catch (err) {
            userErrEl.textContent = err.message;
        }
    });

    document.querySelector("#rooms-table tbody").addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        const id = Number(btn.dataset.id);

        if (btn.dataset.action === "delete-room") {
            roomErrEl.textContent = "";
            try {
                await api(`/rooms/${id}`, { method: "DELETE" });
                await loadRooms();
                await Promise.all([loadSimLogs(), loadAdminLogs(), loadChangeHistory()]);
            } catch (err) {
                roomErrEl.textContent = err.message;
            }
        } else if (btn.dataset.action === "edit-room") {
            const room = roomsCache.find((r) => r.id === id);
            if (!room) return;
            editRoomErrEl.textContent = "";
            document.querySelector("#edit-room-id").value = room.id;
            document.querySelector("#edit-room-code").textContent = room.code;
            document.querySelector("#edit-room-name").value = room.name;
            document.querySelector("#edit-room-level").value = room.min_access_level;
            document.querySelector("#edit-room-active").checked = room.is_active;
            roomDialog.showModal();
        } else if (btn.dataset.action === "history-room") {
            const room = roomsCache.find((r) => r.id === id);
            if (!room) return;
            await openHistoryModal(`Pokój ${room.code}`, `/rooms/${id}/history`);
        }
    });

    document.querySelector("#users-table tbody").addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        const id = Number(btn.dataset.id);

        if (btn.dataset.action === "toggle-user") {
            userErrEl.textContent = "";
            try {
                await api(`/users/${id}/toggle`, { method: "PATCH" });
                await Promise.all([loadUsers(), loadChangeHistory()]);
            } catch (err) {
                userErrEl.textContent = err.message;
            }
        } else if (btn.dataset.action === "delete-user") {
            userErrEl.textContent = "";
            try {
                await api(`/users/${id}`, { method: "DELETE" });
                await Promise.all([loadUsers(), loadSimLogs(), loadAdminLogs(), loadChangeHistory()]);
            } catch (err) {
                userErrEl.textContent = err.message;
            }
        } else if (btn.dataset.action === "edit-user") {
            const user = usersCache.find((u) => u.id === id);
            if (!user) return;
            editUserErrEl.textContent = "";
            document.querySelector("#edit-user-id").value = user.id;
            document.querySelector("#edit-user-card").textContent = user.card_id;
            document.querySelector("#edit-user-first").value = user.first_name;
            document.querySelector("#edit-user-last").value = user.last_name;
            document.querySelector("#edit-user-level").value = user.access_level;
            document.querySelector("#edit-user-active").checked = user.is_active;
            userDialog.showModal();
        } else if (btn.dataset.action === "history-user") {
            const user = usersCache.find((u) => u.id === id);
            if (!user) return;
            await openHistoryModal(
                `${user.first_name} ${user.last_name} (${user.card_id})`,
                `/users/${id}/history`
            );
        }
    });

    document.querySelector("#cancel-room-edit").addEventListener("click", () => roomDialog.close());
    document.querySelector("#cancel-user-edit").addEventListener("click", () => userDialog.close());
    document.querySelector("#close-history-dialog").addEventListener("click", () => historyDialog.close());

    document.querySelector("#edit-room-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        editRoomErrEl.textContent = "";
        const id = document.querySelector("#edit-room-id").value;
        try {
            await api(`/rooms/${id}`, {
                method: "PUT",
                body: JSON.stringify({
                    name: document.querySelector("#edit-room-name").value,
                    min_access_level: Number(document.querySelector("#edit-room-level").value),
                    is_active: document.querySelector("#edit-room-active").checked,
                }),
            });
            roomDialog.close();
            await Promise.all([loadRooms(), loadSimLogs(), loadAdminLogs(), loadChangeHistory()]);
        } catch (err) {
            editRoomErrEl.textContent = err.message;
        }
    });

    document.querySelector("#edit-user-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        editUserErrEl.textContent = "";
        const id = document.querySelector("#edit-user-id").value;
        try {
            await api(`/users/${id}`, {
                method: "PUT",
                body: JSON.stringify({
                    first_name: document.querySelector("#edit-user-first").value,
                    last_name: document.querySelector("#edit-user-last").value,
                    access_level: Number(document.querySelector("#edit-user-level").value),
                    is_active: document.querySelector("#edit-user-active").checked,
                }),
            });
            userDialog.close();
            await Promise.all([loadUsers(), loadSimLogs(), loadAdminLogs(), loadChangeHistory()]);
        } catch (err) {
            editUserErrEl.textContent = err.message;
        }
    });
}

async function init() {
    setupNavigation();
    setupSimulator();
    setupAdmin();
    setupLogs();
    await loadHealth();
    try {
        await Promise.all([loadRooms(), loadUsers()]);
        await Promise.all([loadSimLogs(), loadAdminLogs(), loadChangeHistory()]);
    } catch (err) {
        console.error("Błąd inicjalizacji danych:", err);
    }
    setInterval(loadHealth, 5000); // Funkcja wywolujaca odswiezanie stanu polaczenia z baza i backendem
}

init();