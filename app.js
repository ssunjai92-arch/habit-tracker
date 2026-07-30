/**
 * Notion-Style Habit Tracker Engine
 * Full-featured state management, view renderers, formula calculation & audio feedback
 */

// Sound Effects via Web Audio API
const AudioEngine = {
  ctx: null,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
  },
  playComplete() {
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, this.ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, this.ctx.currentTime + 0.1); // E5
      osc.frequency.exponentialRampToValueAtTime(783.99, this.ctx.currentTime + 0.2); // G5
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.35);
    } catch (e) {}
  },
  playUncheck() {
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(250, this.ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.15);
    } catch (e) {}
  }
};

// Default Demo Habits & Pre-populated Historical Logs
function getInitialData() {
  const habits = [
    { id: 'h1', title: 'Morning Workout & Stretch', emoji: '🏋️', category: 'Health', frequency: 7, color: 'emerald', created: '2026-07-01' },
    { id: 'h2', title: 'Read 20 Pages of Book', emoji: '📚', category: 'Learning', frequency: 7, color: 'blue', created: '2026-07-01' },
    { id: 'h3', title: '15-Min Mindfulness Meditation', emoji: '🧘', category: 'Mindset', frequency: 5, color: 'purple', created: '2026-07-01' },
    { id: 'h4', title: 'Drink 2.5L Water', emoji: '💧', category: 'Health', frequency: 7, color: 'blue', created: '2026-07-01' },
    { id: 'h5', title: 'Deep Work & Coding (2 Hours)', emoji: '💻', category: 'Productivity', frequency: 5, color: 'amber', created: '2026-07-01' },
    { id: 'h6', title: 'Eat Healthy Whole Food Meals', emoji: '🥗', category: 'Nutrition', frequency: 7, color: 'emerald', created: '2026-07-01' }
  ];

  const logs = {};
  const today = new Date();
  
  // Generate 30 days of realistic history
  for (let i = 30; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    logs[dateStr] = {};

    habits.forEach(h => {
      // High completion probability for demo realism (80-90%)
      const isPast = i > 0;
      const isToday = i === 0;
      if (isPast) {
        logs[dateStr][h.id] = Math.random() > 0.25;
      } else if (isToday) {
        // Pre-check 3 habits today
        logs[dateStr][h.id] = (h.id === 'h1' || h.id === 'h2' || h.id === 'h4');
      }
    });
  }

  return {
    meta: {
      title: 'Habit Tracker ⚡',
      emoji: '🎯',
      theme: 'dark'
    },
    habits,
    logs
  };
}

// Global Application State
class AppState {
  constructor() {
    this.data = this.load();
    this.currentView = 'focus'; // 'focus', 'table', 'calendar', 'analytics', 'settings'
    this.selectedDate = new Date().toISOString().split('T')[0];
    this.searchQuery = '';
    this.categoryFilter = 'all';
    this.currentCalendarMonth = new Date();
  }

  load() {
    const saved = localStorage.getItem('notion_habit_tracker_data');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved state, starting fresh', e);
      }
    }
    return getInitialData();
  }

  save() {
    localStorage.setItem('notion_habit_tracker_data', JSON.stringify(this.data));
  }

  getTodayString() {
    return new Date().toISOString().split('T')[0];
  }

  toggleHabit(habitId, dateStr = this.getTodayString()) {
    if (!this.data.logs[dateStr]) {
      this.data.logs[dateStr] = {};
    }
    const current = !!this.data.logs[dateStr][habitId];
    this.data.logs[dateStr][habitId] = !current;
    
    if (!current) {
      AudioEngine.playComplete();
      showToast('Habit checked off! Great job! 🎉');
    } else {
      AudioEngine.playUncheck();
    }

    this.save();
    renderApp();
  }

  addHabit(habit) {
    habit.id = 'h_' + Date.now();
    habit.created = this.getTodayString();
    this.data.habits.push(habit);
    this.save();
    showToast(`Added habit "${habit.title}"!`);
    renderApp();
  }

  deleteHabit(habitId) {
    const h = this.data.habits.find(x => x.id === habitId);
    this.data.habits = this.data.habits.filter(x => x.id !== habitId);
    this.save();
    showToast(`Deleted habit "${h ? h.title : habitId}"`);
    renderApp();
  }

  // Formula Calculations
  calculateStreak(habitId) {
    let streak = 0;
    const today = new Date();
    
    // Check backwards starting from today or yesterday
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      
      const isDone = this.data.logs[dateStr] && this.data.logs[dateStr][habitId];
      if (isDone) {
        streak++;
      } else {
        // If today is not checked off yet, don't break streak from yesterday
        if (i === 0) continue;
        break;
      }
    }
    return streak;
  }

  calculateLongestStreak(habitId) {
    let maxStreak = 0;
    let current = 0;
    const sortedDates = Object.keys(this.data.logs).sort();
    
    sortedDates.forEach(dateStr => {
      if (this.data.logs[dateStr][habitId]) {
        current++;
        if (current > maxStreak) maxStreak = current;
      } else {
        current = 0;
      }
    });
    return maxStreak;
  }

  getDayCompletionStats(dateStr) {
    const activeHabits = this.getFilteredHabits();
    if (!activeHabits.length) return { completed: 0, total: 0, percent: 0 };
    
    const dayLog = this.data.logs[dateStr] || {};
    let completed = 0;
    activeHabits.forEach(h => {
      if (dayLog[h.id]) completed++;
    });
    
    return {
      completed,
      total: activeHabits.length,
      percent: Math.round((completed / activeHabits.length) * 100)
    };
  }

  getFilteredHabits() {
    return this.data.habits.filter(h => {
      const matchesSearch = h.title.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
                            h.category.toLowerCase().includes(this.searchQuery.toLowerCase());
      const matchesCategory = this.categoryFilter === 'all' || h.category === this.categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }
}

const state = new AppState();

// UI Toast Notification helper
function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>⚡</span> <span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// RENDER APP CORE
function renderApp() {
  // Update Theme
  document.documentElement.setAttribute('data-theme', state.data.meta.theme || 'dark');
  
  // Header Meta
  const pageTitleInput = document.getElementById('page-title-input');
  if (pageTitleInput) pageTitleInput.value = state.data.meta.title;
  
  const pageEmoji = document.getElementById('page-emoji');
  if (pageEmoji) pageEmoji.textContent = state.data.meta.emoji;

  // Category filter dropdown update options
  updateCategoryDropdown();

  // Tab Badge counts
  const focusBadge = document.getElementById('focus-count-badge');
  if (focusBadge) {
    const todayStats = state.getDayCompletionStats(state.getTodayString());
    focusBadge.textContent = `${todayStats.completed}/${todayStats.total}`;
  }

  // Active View Panel rendering
  renderFocusView();
  renderTableView();
  renderCalendarView();
  renderAnalyticsView();
  renderSettingsView();
}

// 1. FOCUS VIEW RENDERER
function renderFocusView() {
  const todayStr = state.getTodayString();
  const stats = state.getDayCompletionStats(todayStr);
  
  // Date Hero Info
  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  const formattedDate = new Date().toLocaleDateString('en-US', options);
  
  const dateHeading = document.getElementById('hero-date-heading');
  if (dateHeading) dateHeading.textContent = formattedDate;

  const dateSub = document.getElementById('hero-date-sub');
  if (dateSub) {
    dateSub.textContent = stats.percent === 100 
      ? '🎉 Amazing! You completed all your habits for today!' 
      : `${stats.completed} of ${stats.total} habits finished today (${stats.percent}%)`;
  }

  // SVG Progress Ring
  const circle = document.getElementById('progress-ring-circle');
  const text = document.getElementById('progress-ring-text');
  if (circle && text) {
    const strokeDash = 220; // 2 * pi * r
    const offset = strokeDash - (stats.percent / 100) * strokeDash;
    circle.style.strokeDashoffset = offset;
    text.textContent = `${stats.percent}%`;
  }

  // Checklist Items
  const listContainer = document.getElementById('focus-habit-list');
  if (!listContainer) return;
  
  const habits = state.getFilteredHabits();
  if (habits.length === 0) {
    listContainer.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-tertiary);">No habits found. Click "+ Add Habit" to start!</div>`;
    return;
  }

  const todayLogs = state.data.logs[todayStr] || {};

  listContainer.innerHTML = habits.map(h => {
    const isCompleted = !!todayLogs[h.id];
    const streak = state.calculateStreak(h.id);
    
    return `
      <div class="habit-card ${isCompleted ? 'completed' : ''}" onclick="state.toggleHabit('${h.id}')">
        <div class="habit-card-left">
          <div class="checkbox-custom">
            ${isCompleted ? '✓' : ''}
          </div>
          <div class="habit-details">
            <h3>${h.emoji} ${h.title}</h3>
            <div class="habit-tags">
              <span class="tag-pill" style="background: var(--bg-tertiary);">${h.category}</span>
              <span>Target: ${h.frequency}x/wk</span>
            </div>
          </div>
        </div>
        <div class="streak-pill">
          🔥 ${streak} day streak
        </div>
      </div>
    `;
  }).join('');

  // Sidebar Leaderboard
  const leaderContainer = document.getElementById('sidebar-leaderboard');
  if (leaderContainer) {
    const sorted = [...state.data.habits].sort((a, b) => state.calculateStreak(b.id) - state.calculateStreak(a.id));
    leaderContainer.innerHTML = sorted.slice(0, 4).map(h => {
      const s = state.calculateStreak(h.id);
      return `
        <div class="leader-item">
          <span>${h.emoji} ${h.title}</span>
          <span style="font-family: var(--font-mono); font-weight: 700; color: var(--accent-amber);">🔥 ${s}</span>
        </div>
      `;
    }).join('');
  }
}

// 2. TABLE VIEW RENDERER (NOTION DATABASE STYLE)
function renderTableView() {
  const tableBody = document.getElementById('notion-table-body');
  if (!tableBody) return;

  const habits = state.getFilteredHabits();
  const today = new Date();
  
  // Build 7 recent date headers (Mon-Sun or past 7 days)
  const past7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    past7Days.push({
      str: d.toISOString().split('T')[0],
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateNum: d.getDate()
    });
  }

  // Header Days Rendering
  const headerDaysRow = document.getElementById('table-header-days');
  if (headerDaysRow) {
    headerDaysRow.innerHTML = past7Days.map(d => `<th>${d.dayLabel} ${d.dateNum}</th>`).join('');
  }

  tableBody.innerHTML = habits.map(h => {
    const streak = state.calculateStreak(h.id);
    const maxStreak = state.calculateLongestStreak(h.id);
    
    // Past 7 days checkboxes
    const dayCells = past7Days.map(d => {
      const isDone = !!(state.data.logs[d.str] && state.data.logs[d.str][h.id]);
      return `
        <td class="table-checkbox-cell" onclick="state.toggleHabit('${h.id}', '${d.str}')">
          <div class="table-checkbox ${isDone ? 'checked' : ''}">
            ${isDone ? '✓' : ''}
          </div>
        </td>
      `;
    }).join('');

    // Weekly completion % formula
    let weekDone = 0;
    past7Days.forEach(d => {
      if (state.data.logs[d.str] && state.data.logs[d.str][h.id]) weekDone++;
    });
    const weekPercent = Math.round((weekDone / 7) * 100);

    return `
      <tr>
        <td style="font-weight: 600;">
          <span style="font-size: 16px; margin-right: 6px;">${h.emoji}</span> ${h.title}
        </td>
        <td><span class="tag-pill" style="background: var(--bg-tertiary);">${h.category}</span></td>
        ${dayCells}
        <td style="font-family: var(--font-mono);">
          <div class="progress-bar-inline">
            <div class="progress-bar-fill" style="width: ${weekPercent}%;"></div>
          </div>
          ${weekPercent}%
        </td>
        <td style="font-family: var(--font-mono); font-weight: 600; color: var(--accent-amber);">
          🔥 ${streak} (Best: ${maxStreak})
        </td>
      </tr>
    `;
  }).join('');
}

// 3. CALENDAR VIEW RENDERER
function renderCalendarView() {
  const calendarGrid = document.getElementById('calendar-grid');
  const monthTitle = document.getElementById('calendar-month-title');
  if (!calendarGrid || !monthTitle) return;

  const year = state.currentCalendarMonth.getFullYear();
  const month = state.currentCalendarMonth.getMonth();
  
  const monthNames = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  monthTitle.textContent = `${monthNames[month]} ${year}`;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = state.getTodayString();

  let html = `
    <div class="calendar-weekday-header">Sun</div>
    <div class="calendar-weekday-header">Mon</div>
    <div class="calendar-weekday-header">Tue</div>
    <div class="calendar-weekday-header">Wed</div>
    <div class="calendar-weekday-header">Thu</div>
    <div class="calendar-weekday-header">Fri</div>
    <div class="calendar-weekday-header">Sat</div>
  `;

  // Empty cells before month start
  for (let i = 0; i < firstDay; i++) {
    html += `<div class="calendar-day-cell other-month"></div>`;
  }

  const activeHabits = state.getFilteredHabits();

  // Month days
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    // Format YYYY-MM-DD cleanly
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const dateStr = `${year}-${mm}-${dd}`;
    
    const isToday = dateStr === todayStr;
    const stats = state.getDayCompletionStats(dateStr);
    
    let heatLevel = 0;
    if (stats.percent > 0 && stats.percent <= 25) heatLevel = 1;
    else if (stats.percent > 25 && stats.percent <= 50) heatLevel = 2;
    else if (stats.percent > 50 && stats.percent <= 75) heatLevel = 3;
    else if (stats.percent > 75) heatLevel = 4;

    const miniDots = activeHabits.map(h => {
      const isDone = state.data.logs[dateStr] && state.data.logs[dateStr][h.id];
      return `<div class="mini-dot ${isDone ? 'done' : ''}" title="${h.title}"></div>`;
    }).join('');

    html += `
      <div class="calendar-day-cell ${isToday ? 'today' : ''}" onclick="openDayDetailModal('${dateStr}')">
        <div>
          <div class="day-number">${day}</div>
          <div class="day-completion-badge heat-level-${heatLevel}">
            ${stats.completed}/${stats.total} (${stats.percent}%)
          </div>
        </div>
        <div class="day-habits-mini">
          ${miniDots}
        </div>
      </div>
    `;
  }

  calendarGrid.innerHTML = html;
}

// 4. ANALYTICS VIEW RENDERER
function renderAnalyticsView() {
  const habits = state.data.habits;
  if (!habits.length) return;

  // Stat Cards Calculation
  let totalCompletions = 0;
  Object.values(state.data.logs).forEach(dayLog => {
    Object.values(dayLog).forEach(val => {
      if (val) totalCompletions++;
    });
  });

  const totalCompletionsEl = document.getElementById('stat-total-completions');
  if (totalCompletionsEl) totalCompletionsEl.textContent = totalCompletions;

  let topStreak = 0;
  let topHabitName = '-';
  habits.forEach(h => {
    const s = state.calculateStreak(h.id);
    if (s > topStreak) {
      topStreak = s;
      topHabitName = `${h.emoji} ${h.title}`;
    }
  });

  const bestStreakEl = document.getElementById('stat-best-streak');
  if (bestStreakEl) bestStreakEl.textContent = `🔥 ${topStreak} days`;

  const topHabitEl = document.getElementById('stat-top-habit');
  if (topHabitEl) topHabitEl.textContent = topHabitName;

  // Weekly Activity Bar Chart SVG Rendering
  const chartSvg = document.getElementById('weekly-chart-svg');
  if (chartSvg) {
    const past7Days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const str = d.toISOString().split('T')[0];
      const stats = state.getDayCompletionStats(str);
      past7Days.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        percent: stats.percent
      });
    }

    const svgWidth = 500;
    const svgHeight = 180;
    const barWidth = 40;
    const gap = 30;
    const startX = 25;

    chartSvg.innerHTML = past7Days.map((d, index) => {
      const x = startX + index * (barWidth + gap);
      const barHeight = (d.percent / 100) * 120;
      const y = svgHeight - 30 - barHeight;

      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4" fill="var(--accent-emerald)" opacity="0.9" />
        <text x="${x + barWidth / 2}" y="${y - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="600">${d.percent}%</text>
        <text x="${x + barWidth / 2}" y="${svgHeight - 10}" text-anchor="middle" fill="var(--text-tertiary)" font-size="12">${d.label}</text>
      `;
    }).join('');
  }
}

// 5. SETTINGS VIEW RENDERER
function renderSettingsView() {
  const managerList = document.getElementById('settings-habit-manager');
  if (!managerList) return;

  managerList.innerHTML = state.data.habits.map(h => `
    <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: var(--radius-md); margin-bottom: 8px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <span style="font-size: 20px;">${h.emoji}</span>
        <div>
          <strong style="font-size: 15px;">${h.title}</strong>
          <div style="font-size: 12px; color: var(--text-secondary);">${h.category} • Target: ${h.frequency}x/week</div>
        </div>
      </div>
      <button class="btn btn-sm" style="color: var(--accent-red); border-color: var(--accent-red-bg);" onclick="state.deleteHabit('${h.id}')">
        Delete
      </button>
    </div>
  `).join('');
}

// Helper dropdown updater
function updateCategoryDropdown() {
  const dropdown = document.getElementById('category-filter-select');
  if (!dropdown) return;
  
  const categories = Array.from(new Set(state.data.habits.map(h => h.category)));
  const currentVal = dropdown.value;
  
  dropdown.innerHTML = `<option value="all">All Categories</option>` + 
    categories.map(c => `<option value="${c}">${c}</option>`).join('');
  
  dropdown.value = currentVal || 'all';
}

// DAY DETAIL MODAL
function openDayDetailModal(dateStr) {
  const modal = document.getElementById('day-detail-modal');
  const title = document.getElementById('modal-day-title');
  const list = document.getElementById('modal-day-habit-list');
  if (!modal || !title || !list) return;

  const d = new Date(dateStr + 'T00:00:00');
  title.textContent = d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const activeHabits = state.getFilteredHabits();
  const dayLogs = state.data.logs[dateStr] || {};

  list.innerHTML = activeHabits.map(h => {
    const isDone = !!dayLogs[h.id];
    return `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: var(--bg-secondary); border-radius: var(--radius-md); margin-bottom: 8px; cursor: pointer;" onclick="state.toggleHabit('${h.id}', '${dateStr}'); openDayDetailModal('${dateStr}');">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span>${h.emoji}</span>
          <span style="font-weight: 500; ${isDone ? 'text-decoration: line-through; color: var(--text-tertiary);' : ''}">${h.title}</span>
        </div>
        <div class="checkbox-custom" style="${isDone ? 'background: var(--accent-emerald); border-color: var(--accent-emerald); color: white;' : ''}">
          ${isDone ? '✓' : ''}
        </div>
      </div>
    `;
  }).join('');

  modal.classList.add('active');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('active');
}

// EVENT LISTENERS INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
  // Navigation Tabs Switching
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      const viewName = tab.dataset.view;
      state.currentView = viewName;
      
      document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
      const activePanel = document.getElementById(`view-${viewName}`);
      if (activePanel) activePanel.classList.add('active');

      renderApp();
    });
  });

  // Search Input listener
  const searchInput = document.getElementById('habit-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderApp();
    });
  }

  // Category Filter Select
  const categorySelect = document.getElementById('category-filter-select');
  if (categorySelect) {
    categorySelect.addEventListener('change', (e) => {
      state.categoryFilter = e.target.value;
      renderApp();
    });
  }

  // Page Title Inline Editing
  const titleInput = document.getElementById('page-title-input');
  if (titleInput) {
    titleInput.addEventListener('change', (e) => {
      state.data.meta.title = e.target.value;
      state.save();
    });
  }

  // Theme Toggle Button
  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      state.data.meta.theme = state.data.meta.theme === 'dark' ? 'light' : 'dark';
      state.save();
      renderApp();
    });
  }

  // Calendar Month Nav
  const prevMonthBtn = document.getElementById('cal-prev-month');
  const nextMonthBtn = document.getElementById('cal-next-month');
  if (prevMonthBtn) {
    prevMonthBtn.addEventListener('click', () => {
      state.currentCalendarMonth.setMonth(state.currentCalendarMonth.getMonth() - 1);
      renderCalendarView();
    });
  }
  if (nextMonthBtn) {
    nextMonthBtn.addEventListener('click', () => {
      state.currentCalendarMonth.setMonth(state.currentCalendarMonth.getMonth() + 1);
      renderCalendarView();
    });
  }

  // Add Habit Form Submission
  const addHabitForm = document.getElementById('add-habit-form');
  if (addHabitForm) {
    addHabitForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('habit-title-input').value;
      const emoji = document.getElementById('habit-emoji-input').value || '📌';
      const category = document.getElementById('habit-category-input').value || 'Personal';
      const frequency = parseInt(document.getElementById('habit-frequency-input').value) || 7;

      if (!title) return;

      state.addHabit({ title, emoji, category, frequency });
      closeModal('add-habit-modal');
      addHabitForm.reset();
    });
  }

  // Export Data JSON
  const exportBtn = document.getElementById('export-data-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.data, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `notion_habit_backup_${state.getTodayString()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('Exported backup file successfully!');
    });
  }

  // Initial render
  renderApp();
});
