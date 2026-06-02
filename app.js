/**
 * AuraTrack - Core Application Logic
 * Implements state management, localStorage syncing, responsive DOM updates,
 * animated liquid indicators, contribution grids, and analytics dashboards.
 */

// Global State Object
let state = {
  activeTab: 'dashboard',
  currentDate: '', // YYYY-MM-DD
  habits: [],
  water: {
    target: 2000,
    today: 0,
    logs: [] // Array of { time: 'HH:MM', amount: 250 }
  },
  moods: [], // Array of { date: 'YYYY-MM-DD', mood: 1-5, journal: 'string' }
  tasks: [] // Array of { id: 'string', text: 'string', completed: boolean, priority: 'low|medium|high' }
};

// Default setup if no data exists in localStorage
const DEFAULT_HABITS = [
  { id: 'h1', name: 'Drink 2L Water', category: 'health', streak: 0, lastDoneDate: null, history: [] },
  { id: 'h2', name: '30 Mins Workout', category: 'fitness', streak: 0, lastDoneDate: null, history: [] },
  { id: 'h3', name: 'Read 15 Pages', category: 'mind', streak: 0, lastDoneDate: null, history: [] },
  { id: 'h4', name: 'Review Daily Plan', category: 'work', streak: 0, lastDoneDate: null, history: [] }
];

const DEFAULT_TASKS = [
  { id: 't1', text: 'Complete daily journaling', completed: false, priority: 'medium' },
  { id: 't2', text: 'Workout in the evening', completed: false, priority: 'high' }
];

// Helper: Get formatted date strings
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayString() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatPrettyDate(dateStr) {
  const [year, month, day] = dateStr.split('-');
  const dateObj = new Date(year, month - 1, day);
  return dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function formatPrettyTime() {
  const d = new Date();
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// -------------------------------------------------------------
// CORE STATE CONTROLLER
// -------------------------------------------------------------

function loadState() {
  const stored = localStorage.getItem('auratrack_state');
  const today = getTodayString();
  
  if (stored) {
    try {
      state = JSON.parse(stored);
    } catch (e) {
      console.error("Failed to parse localStorage state. Resetting to defaults.", e);
    }
  }

  // Ensure arrays exist
  if (!state.habits || state.habits.length === 0) state.habits = [...DEFAULT_HABITS];
  if (!state.tasks || state.tasks.length === 0) state.tasks = [...DEFAULT_TASKS];
  if (!state.water) state.water = { target: 2000, today: 0, logs: [] };
  if (!state.moods) state.moods = [];

  // Check for Rollover (New Day)
  if (state.currentDate !== today) {
    performDailyRollover(today);
  }

  saveState();
}

function saveState() {
  localStorage.setItem('auratrack_state', JSON.stringify(state));
  updateUI();
}

function performDailyRollover(today) {
  const yesterday = getYesterdayString();
  
  // 1. Process streaks for habits
  state.habits.forEach(habit => {
    // If completed yesterday, keep streak. If completed today, keep streak.
    // If lastDoneDate is strictly before yesterday, reset streak to 0.
    if (habit.lastDoneDate) {
      if (habit.lastDoneDate !== yesterday && habit.lastDoneDate !== today) {
        habit.streak = 0;
      }
    } else {
      habit.streak = 0;
    }
  });

  // 2. Clear yesterday's completed tasks (keep uncompleted)
  state.tasks = state.tasks.filter(task => !task.completed);

  // 3. Reset daily water intake
  state.water.today = 0;
  state.water.logs = [];

  // 4. Update state tracking date
  state.currentDate = today;
  console.log(`Rollover completed. Welcome to a new day: ${today}`);
}

// -------------------------------------------------------------
// USER INTERFACE RENDERING ENGINE
// -------------------------------------------------------------

function updateUI() {
  // Update Date Badges & Headers
  const todayPretty = formatPrettyDate(getTodayString());
  document.getElementById('header-date').innerText = todayPretty;

  // Render current tab active states in Nav Bar
  document.querySelectorAll('.nav-link').forEach(link => {
    if (link.getAttribute('data-tab') === state.activeTab) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // Toggle Tab content panels visibility
  document.querySelectorAll('.tracker-tabs-content').forEach(panel => {
    if (panel.getAttribute('id') === `tab-${state.activeTab}`) {
      panel.classList.add('active');
    } else {
      panel.classList.remove('active');
    }
  });

  // Update Welcoming Subtitles with dynamic suggestions
  const score = calculateAuraScore();
  const welcomeTitle = document.getElementById('welcome-title');
  const welcomeSubtitle = document.getElementById('welcome-subtitle');
  if (score === 100) {
    welcomeTitle.innerText = "Absolute Perfection!";
    welcomeSubtitle.innerText = "You've fully charged your Aura dashboard today!";
  } else if (score >= 50) {
    welcomeTitle.innerText = "Keep It Up!";
    welcomeSubtitle.innerText = "You're more than halfway to an optimal routine today.";
  } else {
    welcomeTitle.innerText = "Elevate Your Day";
    welcomeSubtitle.innerText = "Small steps accumulate into massive progress.";
  }

  // Call Sub-Renders based on Active Tab
  renderOverviewScoreAndStats();
  
  if (state.activeTab === 'dashboard') {
    renderDashboardHabits();
    renderDashboardTasks();
    renderWaterUI();
    renderMoodUI();
  } else if (state.activeTab === 'habits') {
    renderHabitsTab();
  } else if (state.activeTab === 'hydration') {
    renderHydrationTab();
  } else if (state.activeTab === 'mood') {
    renderMoodTab();
  } else if (state.activeTab === 'analytics') {
    renderAnalyticsTab();
  }
}

// -------------------------------------------------------------
// DYNAMIC SCORE CALCULATIONS (THE CORE AURA ENGINE)
// -------------------------------------------------------------

function calculateAuraScore() {
  const today = getTodayString();
  
  // Weights: Habits (40%), Tasks (30%), Hydration (20%), Mood Logged (10%)
  let habitsWeight = 40;
  let tasksWeight = 30;
  let waterWeight = 20;
  let moodWeight = 10;

  // Handle cases where lists are empty (redistribute weights)
  const totalHabits = state.habits.length;
  const totalTasks = state.tasks.length;

  if (totalHabits === 0) {
    tasksWeight += habitsWeight / 2;
    waterWeight += habitsWeight / 2;
    habitsWeight = 0;
  }
  if (totalTasks === 0) {
    habitsWeight += tasksWeight / 2;
    waterWeight += tasksWeight / 2;
    tasksWeight = 0;
  }

  // Calculate Habits Part
  let habitsScore = 0;
  if (totalHabits > 0) {
    const doneToday = state.habits.filter(h => h.lastDoneDate === today).length;
    habitsScore = (doneToday / totalHabits) * habitsWeight;
  }

  // Calculate Tasks Part
  let tasksScore = 0;
  if (totalTasks > 0) {
    const doneTasks = state.tasks.filter(t => t.completed).length;
    tasksScore = (doneTasks / totalTasks) * tasksWeight;
  }

  // Calculate Water Part
  const waterPercent = Math.min(state.water.today / state.water.target, 1);
  const waterScore = waterPercent * waterWeight;

  // Calculate Mood Part
  const moodLogged = state.moods.some(m => m.date === today);
  const moodScore = moodLogged ? moodWeight : 0;

  return Math.round(habitsScore + tasksScore + waterScore + moodScore);
}

function renderOverviewScoreAndStats() {
  const today = getTodayString();
  const score = calculateAuraScore();

  // Update main header dashboards
  document.getElementById('overall-percentage-txt').innerText = `${score}%`;
  document.getElementById('dashboard-progress-txt').innerText = `${score}%`;

  // Draw SVG Progress Ring
  const circle = document.getElementById('dashboard-progress-ring');
  if (circle) {
    const radius = circle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (score / 100) * circumference;
    circle.style.strokeDashoffset = offset;
  }

  // 4 Top Cards Update
  const doneHabits = state.habits.filter(h => h.lastDoneDate === today).length;
  document.getElementById('stat-habits-done').innerText = `${doneHabits}/${state.habits.length}`;
  document.getElementById('stat-water-logged').innerText = `${state.water.today} ml`;
  
  const todayMoodObj = state.moods.find(m => m.date === today);
  const moodLabels = { 1: 'Down 😔', 2: 'Tired 🥱', 3: 'Okay 😐', 4: 'Good 😊', 5: 'Great 😇' };
  document.getElementById('stat-mood-value').innerText = todayMoodObj ? moodLabels[todayMoodObj.mood] : 'Not Logged';

  const completedTasks = state.tasks.filter(t => t.completed).length;
  document.getElementById('stat-tasks-done').innerText = `${completedTasks}/${state.tasks.length}`;
}

// -------------------------------------------------------------
// MODULE 1: QUICK & DETAILED HABITS TRACKER
// -------------------------------------------------------------

function renderDashboardHabits() {
  const today = getTodayString();
  const listContainer = document.getElementById('dashboard-habit-list');
  listContainer.innerHTML = '';

  if (state.habits.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 20px; font-size: 14px;">
        No habits registered. Create some in the <strong style="color: var(--color-indigo);">Habit Tracker</strong> tab!
      </div>
    `;
    return;
  }

  // Populate first 4 habits for quick check-in on main dashboard
  state.habits.slice(0, 5).forEach(habit => {
    const isChecked = habit.lastDoneDate === today;
    const row = document.createElement('div');
    row.className = 'habit-row';
    
    // Select category SVGs
    let svgIcon = `
      <svg viewBox="0 0 24 24"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
    `; // default
    if (habit.category === 'fitness') {
      svgIcon = `<svg viewBox="0 0 24 24"><path d="M18 8h1a4 4 0 0 1 0 8h-1M6 8H5a4 4 0 0 0 0 8h1M2 12h20M12 2v20"></path></svg>`;
    } else if (habit.category === 'mind') {
      svgIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M8 14s1.5 2 4 2 4-2 4-2"></path></svg>`;
    } else if (habit.category === 'health') {
      svgIcon = `<svg viewBox="0 0 24 24"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>`;
    }

    row.innerHTML = `
      <div class="habit-info">
        <div class="habit-icon-wrap" style="background: rgba(${getCategoryColorRGB(habit.category)}, 0.1);">
          <svg style="stroke: rgb(${getCategoryColorRGB(habit.category)});" viewBox="0 0 24 24">${svgIcon}</svg>
        </div>
        <div class="habit-details">
          <span class="habit-title">${habit.name}</span>
          <div class="habit-meta">
            <span class="category-pill-indicator" style="color: rgb(${getCategoryColorRGB(habit.category)});">#${habit.category}</span>
            <span class="streak-flame">🔥 ${habit.streak}d Streak</span>
          </div>
        </div>
      </div>
      <button class="habit-checkbox ${isChecked ? 'checked' : ''}" data-id="${habit.id}">
        <svg viewBox="0 0 24 24">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>
    `;

    // Click handler for checkboxes
    row.querySelector('.habit-checkbox').addEventListener('click', () => {
      toggleHabitCompletion(habit.id);
    });

    listContainer.appendChild(row);
  });
}

function getCategoryColorRGB(category) {
  switch (category) {
    case 'health': return '16, 185, 129'; // emerald
    case 'fitness': return '236, 72, 153'; // pink
    case 'mind': return '14, 165, 233'; // blue
    case 'work': return '168, 85, 247'; // purple
    default: return '99, 102, 241';
  }
}

function toggleHabitCompletion(id) {
  const today = getTodayString();
  const yesterday = getYesterdayString();
  const habit = state.habits.find(h => h.id === id);
  if (!habit) return;

  const isCompleted = habit.lastDoneDate === today;

  if (isCompleted) {
    // Unchecking habit
    habit.lastDoneDate = habit.history.length > 1 ? habit.history[habit.history.length - 2] : null;
    habit.history = habit.history.filter(date => date !== today);
    
    // Re-adjust streak
    if (habit.lastDoneDate === yesterday) {
      habit.streak = Math.max(0, habit.streak - 1); // simply decrease back
    } else {
      habit.streak = 0;
    }
  } else {
    // Checking habit
    if (habit.lastDoneDate === yesterday || habit.streak === 0) {
      habit.streak += 1;
    } else if (habit.lastDoneDate !== today) {
      // If done after a break, set streak back to 1
      habit.streak = 1;
    }
    habit.lastDoneDate = today;
    if (!habit.history.includes(today)) {
      habit.history.push(today);
    }
  }

  saveState();
}

// Habits tab full configuration
function renderHabitsTab() {
  renderContributionGrid();
  renderHabitEditorList();
}

function renderContributionGrid() {
  const grid = document.getElementById('habit-contribution-grid');
  grid.innerHTML = '';

  const today = new Date();
  
  // Render grid for the past 30 days chronologically
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    // Calculate how many habits were done on this date
    let doneCount = 0;
    state.habits.forEach(h => {
      if (h.history && h.history.includes(dateStr)) {
        doneCount++;
      }
    });

    // Level calculation (0-3)
    let level = 0;
    if (doneCount > 0) {
      if (doneCount <= 1) level = 1;
      else if (doneCount <= 3) level = 2;
      else level = 3;
    }

    const cell = document.createElement('div');
    cell.className = 'grid-day-cell';
    cell.setAttribute('data-level', level);
    cell.setAttribute('data-date', dateStr);
    
    const prettyDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    cell.setAttribute('data-tooltip', `${prettyDate}: ${doneCount} habit${doneCount === 1 ? '' : 's'} done`);

    grid.appendChild(cell);
  }
}

function renderHabitEditorList() {
  const list = document.getElementById('custom-habit-editor-list');
  list.innerHTML = '';

  if (state.habits.length === 0) {
    list.innerHTML = `<div style="color: var(--text-dim); text-align: center; font-size: 13px;">No habits listed.</div>`;
    return;
  }

  state.habits.forEach(habit => {
    const item = document.createElement('div');
    item.className = 'habit-editor-item';
    item.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px;">
        <span class="category-dot ${habit.category}"></span>
        <span style="font-size: 14px; font-weight: 500;">${habit.name}</span>
      </div>
      <div class="habit-editor-btn-group">
        <span style="font-size: 11px; color: var(--text-dim); margin-right: 6px;">Streak: ${habit.streak}d</span>
        <button class="habit-delete-btn" data-id="${habit.id}">
          <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
      </div>
    `;

    item.querySelector('.habit-delete-btn').addEventListener('click', () => {
      state.habits = state.habits.filter(h => h.id !== habit.id);
      saveState();
      renderHabitsTab();
    });

    list.appendChild(item);
  });
}

// -------------------------------------------------------------
// MODULE 2: HYDRATION LOG ENGINE
// -------------------------------------------------------------

function renderWaterUI() {
  const percentage = Math.min((state.water.today / state.water.target) * 100, 100);
  
  // Dashboard Mini Widget
  document.getElementById('dash-water-amount').innerText = `${state.water.today} ml`;
  document.getElementById('dash-water-liquid').style.height = `${percentage}%`;
}

function renderHydrationTab() {
  const percentage = Math.min((state.water.today / state.water.target) * 100, 100);
  
  // Detailed Widget renders
  document.getElementById('detailed-water-amount').innerText = `${state.water.today} ml`;
  document.getElementById('detailed-water-liquid').style.height = `${percentage}%`;

  // Render logs
  const logsList = document.getElementById('water-history-list');
  logsList.innerHTML = '';

  if (state.water.logs.length === 0) {
    logsList.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 40px 0; font-size: 13.5px;">
        You haven't logged any hydration entries today. Drink up!
      </div>
    `;
    return;
  }

  // Reverse chronological log listing
  [...state.water.logs].reverse().forEach(log => {
    const row = document.createElement('div');
    row.className = 'water-history-row';
    row.innerHTML = `
      <span class="water-history-time">Intake at ${log.time}</span>
      <span class="water-history-amount">+${log.amount} ml</span>
    `;
    logsList.appendChild(row);
  });
}

function adjustWaterIntake(amount) {
  const time = formatPrettyTime();
  
  if (amount > 0) {
    state.water.today += amount;
    state.water.logs.push({ time, amount });
  } else {
    // Minus operates on the last logged entry
    if (state.water.logs.length > 0) {
      const removed = state.water.logs.pop();
      state.water.today = Math.max(0, state.water.today - removed.amount);
    }
  }

  saveState();
}

// -------------------------------------------------------------
// MODULE 3: MOOD LOGGER & JOURNAL
// -------------------------------------------------------------

function renderMoodUI() {
  const today = getTodayString();
  const loggedMood = state.moods.find(m => m.date === today);

  // Clear selections
  document.querySelectorAll('#dash-mood-selector .mood-emoji-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  if (loggedMood) {
    const btn = document.querySelector(`#dash-mood-selector .mood-emoji-btn[data-mood="${loggedMood.mood > 3 ? 5 : loggedMood.mood === 3 ? 3 : 1}"]`);
    if (btn) btn.classList.add('active');
    
    document.getElementById('dash-mood-journal').value = loggedMood.journal || '';
  } else {
    document.getElementById('dash-mood-journal').value = '';
  }
}

function renderMoodTab() {
  const today = getTodayString();
  const loggedMood = state.moods.find(m => m.date === today);

  // Clear selections in the detailed logger
  document.querySelectorAll('#detailed-mood-selector .mood-emoji-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  if (loggedMood) {
    const btn = document.querySelector(`#detailed-mood-selector .mood-emoji-btn[data-mood="${loggedMood.mood}"]`);
    if (btn) btn.classList.add('active');
    
    document.getElementById('detailed-mood-journal-input').value = loggedMood.journal || '';
  } else {
    document.getElementById('detailed-mood-journal-input').value = '';
  }

  // Render Mood History cards
  const historyList = document.getElementById('mood-history-list');
  historyList.innerHTML = '';

  const moodEmojis = { 1: '😔', 2: '🥱', 3: '😐', 4: '😊', 5: '😇' };
  
  if (state.moods.length === 0) {
    historyList.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 40px 0; font-size: 13.5px;">
        No history found. Express yourself above to log your first wellness journal!
      </div>
    `;
    return;
  }

  [...state.moods].reverse().forEach(log => {
    const card = document.createElement('div');
    card.className = 'mood-history-card';
    card.innerHTML = `
      <div class="mood-card-badge">${moodEmojis[log.mood] || '😐'}</div>
      <div class="mood-card-details">
        <div class="mood-card-meta">
          <span class="mood-card-day">${formatPrettyDate(log.date)}</span>
          <span class="mood-card-date">${log.date}</span>
        </div>
        <p class="mood-card-reflection">${log.journal ? `"${log.journal}"` : 'Logged with no comments.'}</p>
      </div>
    `;
    historyList.appendChild(card);
  });
}

function saveMoodJournal(moodRating, journalText) {
  const today = getTodayString();
  const index = state.moods.findIndex(m => m.date === today);

  const entry = {
    date: today,
    mood: parseInt(moodRating),
    journal: journalText.trim()
  };

  if (index >= 0) {
    state.moods[index] = entry;
  } else {
    state.moods.push(entry);
  }

  saveState();
  
  // Show active feedback animation
  console.log("Mood reflection logged successfully!");
}

// -------------------------------------------------------------
// MODULE 4: TO-DO TASK CHECKLIST
// -------------------------------------------------------------

function renderDashboardTasks() {
  const container = document.getElementById('dashboard-task-list');
  container.innerHTML = '';

  if (state.tasks.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 40px 0; font-size: 13.5px;">
        All targets met! Add a new goal in the input field below.
      </div>
    `;
    return;
  }

  state.tasks.forEach(task => {
    const item = document.createElement('div');
    item.className = 'task-item';
    item.innerHTML = `
      <div class="task-checkbox-wrap">
        <button class="task-checkbox ${task.completed ? 'checked' : ''}" data-id="${task.id}">
          <svg viewBox="0 0 24 24">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </button>
      </div>
      <div class="task-content">
        <span class="task-text">${task.text}</span>
        <div class="task-badge-row">
          <span class="task-badge ${task.priority}">${task.priority} Priority</span>
        </div>
      </div>
      <button class="task-delete-btn" data-id="${task.id}">
        <svg viewBox="0 0 24 24">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      </button>
    `;

    // Complete toggler
    item.querySelector('.task-checkbox').addEventListener('click', () => {
      task.completed = !task.completed;
      saveState();
    });

    // Delete button
    item.querySelector('.task-delete-btn').addEventListener('click', () => {
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      saveState();
    });

    container.appendChild(item);
  });
}

// -------------------------------------------------------------
// MODULE 5: VISUAL ANALYTICS BOARD
// -------------------------------------------------------------

function renderAnalyticsTab() {
  // 1. Habit Streaks Card
  const streakContainer = document.getElementById('analytics-streaks-container');
  streakContainer.innerHTML = '';

  if (state.habits.length === 0) {
    streakContainer.innerHTML = `<span style="color: var(--text-dim); font-size: 13px;">No habits defined to display streaks.</span>`;
  } else {
    state.habits.forEach(habit => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.alignItems = 'center';
      row.style.padding = '8px 0';
      row.style.borderBottom = '1px solid var(--border-light)';
      
      row.innerHTML = `
        <span style="font-size: 13.5px; font-weight: 500;">${habit.name}</span>
        <span style="font-family: var(--font-outfit); font-weight: 700; color: var(--color-amber);">🔥 ${habit.streak} Days</span>
      `;
      streakContainer.appendChild(row);
    });
  }

  // 2. Weekly Hydration volume calculations
  // Get aggregate of last 7 entries or today's logs
  const totalLoggedToday = state.water.today;
  const target = state.water.target;
  const percentMet = Math.round(Math.min((totalLoggedToday / target) * 100, 100));

  document.getElementById('analytics-water-total-avg').innerText = `${totalLoggedToday} ml`;
  document.getElementById('analytics-water-progress-bar').style.width = `${percentMet}%`;
  document.getElementById('analytics-water-target-percent').innerText = `${percentMet}% of daily target met`;

  // 3. Mood Breakdown (Pie/Donut dynamic charts)
  const pie = document.getElementById('analytics-mood-pie');
  if (state.moods.length === 0) {
    pie.style.background = 'rgba(255, 255, 255, 0.05)';
    return;
  }

  // Count mood ratings
  let counts = { excellent: 0, neutral: 0, tired: 0, down: 0 };
  state.moods.forEach(entry => {
    if (entry.mood >= 4) counts.excellent++;
    else if (entry.mood === 3) counts.neutral++;
    else if (entry.mood === 2) counts.tired++;
    else counts.down++;
  });

  const totalMoods = state.moods.length;
  const excPct = (counts.excellent / totalMoods) * 100;
  const neuPct = (counts.neutral / totalMoods) * 100;
  const tirPct = (counts.tired / totalMoods) * 100;
  const dwnPct = (counts.down / totalMoods) * 100;

  // Render dynamic CSS Conic gradient on the circle
  // 0% -> excPct -> excPct+neuPct -> excPct+neuPct+tirPct -> 100%
  const excVal = excPct;
  const neuVal = excVal + neuPct;
  const tirVal = neuVal + tirPct;

  pie.style.background = `conic-gradient(
    var(--color-emerald) 0% ${excVal}%,
    var(--color-indigo) ${excVal}% ${neuVal}%,
    var(--color-amber) ${neuVal}% ${tirVal}%,
    var(--color-rose) ${tirVal}% 100%
  )`;
}

// -------------------------------------------------------------
// EVENT HANDLERS & NAVIGATION BINDINGS
// -------------------------------------------------------------

function setupEventListeners() {
  
  // Navigation tabs switching
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const tabName = link.getAttribute('data-tab');
      state.activeTab = tabName;
      saveState();
    });
  });

  // Action Button in Dashboard
  document.getElementById('dashboard-cta-btn').addEventListener('click', () => {
    state.activeTab = 'analytics';
    saveState();
  });

  // Navigation redirect links inside dashboard
  document.getElementById('nav-to-habits-tab').addEventListener('click', () => {
    state.activeTab = 'habits';
    saveState();
  });

  // Water click increments - Dashboard Widget
  document.getElementById('dash-water-plus').addEventListener('click', () => adjustWaterIntake(250));
  document.getElementById('dash-water-minus').addEventListener('click', () => adjustWaterIntake(-250));

  // Water click increments - Detailed Hydration Tab
  document.getElementById('detailed-water-plus-250').addEventListener('click', () => adjustWaterIntake(250));
  document.getElementById('detailed-water-plus-500').addEventListener('click', () => adjustWaterIntake(500));
  document.getElementById('detailed-water-minus').addEventListener('click', () => adjustWaterIntake(-250));

  // Quick Mood selections on main dashboard
  document.querySelectorAll('#dash-mood-selector .mood-emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const moodValue = btn.getAttribute('data-mood');
      const journalText = document.getElementById('dash-mood-journal').value;
      saveMoodJournal(moodValue, journalText);
    });
  });

  // Quick Mood journal typing auto-save
  document.getElementById('dash-mood-journal').addEventListener('blur', (e) => {
    const activeBtn = document.querySelector('#dash-mood-selector .mood-emoji-btn.active');
    const moodValue = activeBtn ? activeBtn.getAttribute('data-mood') : 3; // Neutral default if not chosen
    saveMoodJournal(moodValue, e.target.value);
  });

  // Detailed Mood & Journal Tab Save button
  document.getElementById('save-mood-journal-btn').addEventListener('click', () => {
    const activeBtn = document.querySelector('#detailed-mood-selector .mood-emoji-btn.active');
    if (!activeBtn) {
      alert("Please click one of the mood emojis to log your daily level!");
      return;
    }
    const moodValue = activeBtn.getAttribute('data-mood');
    const journalText = document.getElementById('detailed-mood-journal-input').value;
    
    saveMoodJournal(moodValue, journalText);
    
    // Smooth scroll or feedback back to history
    alert("Mood and daily reflection logged successfully!");
    updateUI();
  });

  // Detailed Mood emoji click selectors
  document.querySelectorAll('#detailed-mood-selector .mood-emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#detailed-mood-selector .mood-emoji-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Add Task checklist handler
  document.getElementById('add-task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const textInput = document.getElementById('new-task-input');
    const prioritySelect = document.getElementById('new-task-priority');

    if (!textInput.value.trim()) return;

    const newTask = {
      id: 't_' + Date.now(),
      text: textInput.value.trim(),
      completed: false,
      priority: prioritySelect.value
    };

    state.tasks.push(newTask);
    textInput.value = '';
    saveState();
  });

  // Clear completed tasks button
  document.getElementById('clear-completed-tasks').addEventListener('click', () => {
    state.tasks = state.tasks.filter(t => !t.completed);
    saveState();
  });

  // Habit Category selector pills
  document.querySelectorAll('#habit-category-select .category-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#habit-category-select .category-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
    });
  });

  // Habit Creation Submit handler
  document.getElementById('create-habit-submit').addEventListener('click', () => {
    const nameInput = document.getElementById('habit-title-input');
    const activePill = document.querySelector('#habit-category-select .category-pill.active');

    if (!nameInput.value.trim()) {
      alert("Please input a valid name for your new habit.");
      return;
    }

    const newHabit = {
      id: 'h_' + Date.now(),
      name: nameInput.value.trim(),
      category: activePill ? activePill.getAttribute('data-category') : 'health',
      streak: 0,
      lastDoneDate: null,
      history: []
    };

    state.habits.push(newHabit);
    nameInput.value = '';
    saveState();
    renderHabitsTab();
  });
}

// -------------------------------------------------------------
// BOOTSTRAP INITIALIZER
// -------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  loadState();
  setupEventListeners();
});
