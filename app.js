const config = window.APP_CONFIG || {};
const SUPABASE_URL = config.supabaseUrl || "";
const SUPABASE_KEY = config.supabaseKey || "";
const TABLE_NAME = config.tableName || "eventos";
const LOGO_BUCKET = "logo-clientes";
const LOCALE = config.locale || "es-MX";
const STATUSES = config.statuses || ["Confirmado", "Anticipo", "Pendiente"];

const sb =
  window.supabase && SUPABASE_URL && SUPABASE_KEY
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

const THEME_STORAGE_KEY = "agenda_buffet_theme";
const AGENDA_PIN = "1234"; // Cámbiala al PIN que quieras o déjala "" si no quieres pedir clave
const COVER_STORAGE_KEY = "agenda_claudia_pinedo_open";

let currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedDate = formatDateKey(new Date());
let eventsByDate = {};
let editingEventId = null;

const monthLabel = document.getElementById("monthLabel");
const calendarGrid = document.getElementById("calendarGrid");
const selectedDateTitle = document.getElementById("selectedDateTitle");
const eventForm = document.getElementById("eventForm");
const eventIdInput = document.getElementById("eventId");
const eventDateInput = document.getElementById("eventDate");
const eventTitleInput = document.getElementById("eventTitle");
const eventClientInput = document.getElementById("eventClient");
const eventCompanyInput = document.getElementById("eventCompany");
const eventLogoFileInput = document.getElementById("eventLogoFile");
const eventLogoUrlInput = document.getElementById("eventLogoUrl");
const eventAreaInput = document.getElementById("eventArea");
const eventStatusSelect = document.getElementById("eventStatus");
const eventNotesInput = document.getElementById("eventNotes");
const dayEventsList = document.getElementById("dayEventsList");
const clearFormBtn = document.getElementById("clearForm");
const prevMonthBtn = document.getElementById("prevMonth");
const nextMonthBtn = document.getElementById("nextMonth");
const themeToggleBtn = document.getElementById("themeToggle");

const coverEl = document.getElementById("agendaCover");
const pinInputEl = document.getElementById("coverPinInput");
const coverErrorEl = document.getElementById("coverError");
const openAgendaBtn = document.getElementById("openAgendaBtn");
const closeCoverBtn = document.getElementById("closeCoverBtn");

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.classList.toggle("dark-mode", isDark);
  if (themeToggleBtn) {
    themeToggleBtn.textContent = isDark ? "Modo claro" : "Modo oscuro";
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  } catch (_) {}
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
  } catch (_) {}
  applyTheme(saved === "light" ? "light" : "dark");
}

function setCoverOpen(isOpen) {
  if (!coverEl) return;
  coverEl.classList.toggle("is-hidden", isOpen);
  try {
    sessionStorage.setItem(COVER_STORAGE_KEY, isOpen ? "1" : "0");
  } catch (_) {}
  if (coverErrorEl) coverErrorEl.textContent = "";
  if (!isOpen && pinInputEl) {
    pinInputEl.value = "";
  }
}

function handleOpenAgenda() {
  if (!AGENDA_PIN) {
    setCoverOpen(true);
    return;
  }

  const enteredPin = pinInputEl ? pinInputEl.value.trim() : "";
  if (enteredPin === AGENDA_PIN) {
    setCoverOpen(true);
  } else if (coverErrorEl) {
    coverErrorEl.textContent = "Clave incorrecta. Intenta de nuevo.";
  }
}

function populateStatuses() {
  eventStatusSelect.innerHTML = STATUSES.map(
    (st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`
  ).join("");
}

function resetForm(dateStr = selectedDate) {
  editingEventId = null;
  eventIdInput.value = "";
  eventDateInput.value = dateStr;
  eventTitleInput.value = "";
  eventClientInput.value = "";
  eventCompanyInput.value = "";
  eventLogoFileInput.value = "";
  eventLogoUrlInput.value = "";
  eventAreaInput.value = "";
  eventStatusSelect.value = STATUSES[0] || "Confirmado";
  eventNotesInput.value = "";
}

async function loadMonthEvents() {
  if (!sb) return;
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const startDate = formatDateKey(new Date(year, month, 1));
  const endDate = formatDateKey(new Date(year, month + 1, 0));

  const { data, error } = await sb
    .from(TABLE_NAME)
    .select("*")
    .gte("date", startDate)
    .lte("date", endDate)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error cargando eventos:", error);
    return;
  }

  eventsByDate = {};
  (data || []).forEach((ev) => {
    if (!eventsByDate[ev.date]) eventsByDate[ev.date] = [];
    eventsByDate[ev.date].push(ev);
  });
}

function renderCalendar() {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const label = new Date(year, month, 1).toLocaleDateString(LOCALE, {
    month: "long",
    year: "numeric"
  });
  monthLabel.textContent = label;

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const d = new Date(year, month - 1, dayNum);
    cells.push({ dateKey: formatDateKey(d), dayNum, muted: true });
  }

  for (let dNum = 1; dNum <= daysInMonth; dNum++) {
    const d = new Date(year, month, dNum);
    cells.push({ dateKey: formatDateKey(d), dayNum: dNum, muted: false });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let nextNum = 1; nextNum <= needed; nextNum++) {
      const d = new Date(year, month + 1, nextNum);
      cells.push({ dateKey: formatDateKey(d), dayNum: nextNum, muted: true });
    }
  }

  calendarGrid.innerHTML = cells
    .map((cell) => {
      const dayEvents = eventsByDate[cell.dateKey] || [];
      const isSelected = cell.dateKey === selectedDate;
      const chips = dayEvents
        .slice(0, 3)
        .map(
          (ev) =>
            `<div class="chip st-${escapeHtml(ev.status || "Pendiente")}">${escapeHtml(ev.title)}</div>`
        )
        .join("");
      const more =
        dayEvents.length > 3
          ? `<div class="chip">+${dayEvents.length - 3} más</div>`
          : "";

      return `
        <div class="day ${cell.muted ? "muted-day" : ""} ${isSelected ? "selected" : ""}" data-date="${cell.dateKey}">
          <div class="day-num">${cell.dayNum}</div>
          ${chips}
          ${more}
        </div>
      `;
    })
    .join("");

  calendarGrid.querySelectorAll(".day").forEach((el) => {
    el.addEventListener("click", async () => {
      const clickedDate = el.getAttribute("data-date");
      selectedDate = clickedDate;
      if (clickedDate.slice(0, 7) !== `${year}-${String(month + 1).padStart(2, "0")}`) {
        const [y, m] = clickedDate.split("-").map(Number);
        currentMonth = new Date(y, m - 1, 1);
        await loadMonthEvents();
      }
      resetForm(selectedDate);
      renderCalendar();
      renderDayEvents();
    });
  });
}

function renderDayEvents() {
  selectedDateTitle.textContent = `Eventos: ${selectedDate}`;
  const list = eventsByDate[selectedDate] || [];

  if (!list.length) {
    dayEventsList.innerHTML = `<div class="event-meta empty-msg">No hay eventos registrados para este día.</div>`;
    return;
  }

  dayEventsList.innerHTML = list
    .map((ev) => {
      const logoHtml = ev.logo_url
        ? `<img src="${escapeHtml(ev.logo_url)}" alt="Logo" class="event-logo" onerror="this.style.display='none'" />`
        : "";
      const clientLine = ev.client_name
        ? `<div class="event-meta">Cliente: ${escapeHtml(ev.client_name)}</div>`
        : "";
      const companyLine = ev.company_name
        ? `<div class="event-meta">Empresa: ${escapeHtml(ev.company_name)}</div>`
        : "";
      const areaLine = ev.area
        ? `<div class="event-meta">Área: ${escapeHtml(ev.area)}</div>`
        : "";
      const notesLine = ev.notes
        ? `<div class="event-meta">${escapeHtml(ev.notes)}</div>`
        : "";

      return `
        <div class="event-item">
          <div class="event-header-row">
            ${logoHtml}
            <div style="flex: 1; min-width: 0;">
              <div class="event-top">
                <span class="event-title">${escapeHtml(ev.title)}</span>
                <span class="chip st-${escapeHtml(ev.status || "Pendiente")}">${escapeHtml(ev.status || "Pendiente")}</span>
              </div>
              ${clientLine}
              ${companyLine}
            </div>
          </div>
          ${areaLine}
          ${notesLine}
          <div class="event-actions">
            <button type="button" class="btn" data-edit="${ev.id}">Editar</button>
            <button type="button" class="btn btn-danger" data-delete="${ev.id}">Eliminar</button>
          </div>
        </div>
      `;
    })
    .join("");

  dayEventsList.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-edit");
      const ev = list.find((item) => String(item.id) === String(id));
      if (!ev) return;
      editingEventId = ev.id;
      eventIdInput.value = ev.id;
      eventDateInput.value = ev.date;
      eventTitleInput.value = ev.title || "";
      eventClientInput.value = ev.client_name || "";
      eventCompanyInput.value = ev.company_name || "";
      eventLogoFileInput.value = "";
      eventLogoUrlInput.value = ev.logo_url || "";
      eventAreaInput.value = ev.area || "";
      eventStatusSelect.value = ev.status || STATUSES[0] || "Confirmado";
      eventNotesInput.value = ev.notes || "";
    });
  });

  dayEventsList.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-delete");
      const ev = list.find((item) => String(item.id) === String(id));
      const nombre = ev && ev.title ? `"${ev.title}"` : "este evento";
      const confirmado = window.confirm(
        `¿Seguro que deseas eliminar ${nombre}? Esta acción no se puede deshacer.`
      );
      if (!confirmado) return;

      const { error } = await sb.from(TABLE_NAME).delete().eq("id", id);
      if (error) {
        alert("No se pudo eliminar el evento: " + error.message);
        return;
      }

      if (String(editingEventId) === String(id)) {
        resetForm(selectedDate);
      }
      await loadMonthEvents();
      renderCalendar();
      renderDayEvents();
    });
  });
}

async function uploadLogoIfSelected() {
  const file = eventLogoFileInput.files && eventLogoFileInput.files[0];
  const typedUrl = (eventLogoUrlInput.value || "").trim();

  if (!file) {
    return typedUrl;
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `${Date.now()}_${safeName}`;

  const { error: uploadError } = await sb.storage
    .from(LOGO_BUCKET)
    .upload(filePath, file, { upsert: false });

  if (uploadError) {
    throw new Error("Error subiendo logo: " + uploadError.message);
  }

  const { data } = sb.storage.from(LOGO_BUCKET).getPublicUrl(filePath);
  return (data && data.publicUrl) || typedUrl;
}

eventForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sb) return;

  try {
    const finalLogoUrl = await uploadLogoIfSelected();
    const id = editingEventId || `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id,
      date: eventDateInput.value,
      title: eventTitleInput.value.trim(),
      client_name: eventClientInput.value.trim(),
      company_name: eventCompanyInput.value.trim(),
      logo_url: finalLogoUrl,
      area: eventAreaInput.value.trim(),
      status: eventStatusSelect.value,
      notes: eventNotesInput.value.trim()
    };

    const { error } = editingEventId
      ? await sb.from(TABLE_NAME).update(payload).eq("id", editingEventId)
      : await sb.from(TABLE_NAME).insert(payload);

    if (error) {
      alert("Error guardando evento: " + error.message);
      return;
    }

    selectedDate = payload.date;
    const [y, m] = selectedDate.split("-").map(Number);
    currentMonth = new Date(y, m - 1, 1);

    resetForm(selectedDate);
    await loadMonthEvents();
    renderCalendar();
    renderDayEvents();

    // Cierra la portada automáticamente al terminar de agendar
    setCoverOpen(false);
  } catch (err) {
    alert(err.message || "Ocurrió un error al guardar el evento.");
  }
});

clearFormBtn.addEventListener("click", () => {
  resetForm(selectedDate);
});

prevMonthBtn.addEventListener("click", async () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
  await loadMonthEvents();
  renderCalendar();
});

nextMonthBtn.addEventListener("click", async () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
  await loadMonthEvents();
  renderCalendar();
});

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const isDark = document.body.classList.contains("dark-mode");
    applyTheme(isDark ? "light" : "dark");
  });
}

openAgendaBtn?.addEventListener("click", handleOpenAgenda);
pinInputEl?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleOpenAgenda();
});
closeCoverBtn?.addEventListener("click", () => setCoverOpen(false));

(async function init() {
  initTheme();
  let savedOpen = false;
  try {
    savedOpen = sessionStorage.getItem(COVER_STORAGE_KEY) === "1" && !AGENDA_PIN;
  } catch (_) {}
  setCoverOpen(savedOpen);
  populateStatuses();
  resetForm(selectedDate);
  await loadMonthEvents();
  renderCalendar();
  renderDayEvents();
})();