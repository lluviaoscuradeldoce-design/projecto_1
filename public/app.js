// Define login functions on global window object immediately
window.selectUser = function (name) {
    if (!name) return;
    currentUsername = name;
    localStorage.setItem('chatUsername', name);
    const loginModal = document.getElementById('loginModal');
    if (loginModal) loginModal.style.display = 'none';
    if (typeof requestNotificationPermission === 'function') {
        requestNotificationPermission(); // Request on login
    }
};

window.selectCustomUser = function () {
    const customNameInput = document.getElementById('customName');
    const name = customNameInput ? customNameInput.value.trim() : '';
    if (name) {
        window.selectUser(name);
    } else {
        alert('Por favor escribe un nombre.');
    }
};

// Global scope alias functions
function selectUser(name) { window.selectUser(name); }
function selectCustomUser() { window.selectCustomUser(); }

const socket = typeof io !== 'undefined' ? io() : null;
let allFiles = [];
let soundEnabled = true;
let selectedTags = [];
let itemsLimit = 20;
let isLoadingMore = false;

// Gamification state
let gamification = {
    xp: 0,
    level: 1,
    points: 0,
    completed: 0,
    streak: 0,
    lastActive: null,
    achievements: []
};

// Motivational quotes
const quotes = [
    { text: "El éxito es la suma de pequeños esfuerzos repetidos día tras día.", author: "Robert Collier" },
    { text: "La creatividad es la inteligencia divirtiéndose.", author: "Albert Einstein" },
    { text: "Cada proyecto terminado es un paso más cerca del éxito.", author: "Anónimo" },
    { text: "No esperes la inspiración, trabaja.", author: "Jack London" },
    { text: "El diseño no es solo lo que se ve, es cómo funciona.", author: "Steve Jobs" },
    { text: "La perfección se alcanza no cuando no hay más que agregar, sino cuando no hay más que quitar.", author: "Antoine de Saint-Exupéry" },
    { text: "Tu próximo cliente puede ser el mejor trabajo que jamás hayas hecho.", author: "Anónimo" },
    { text: "El trabajo duro supera al talento cuando el talento no trabaja duro.", author: "Tim Notke" },
    { text: "Los detalles no son detalles, hacen el diseño.", author: "Charles Eames" },
    { text: "Hoy es un buen día para hacer un gran trabajo.", author: "Anónimo" }
];

// Debounce & throttle helpers
function debounce(fn, delay) {
    let timeout;
    return (...args) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => fn(...args), delay);
    };
}

function throttle(fn, limit) {
    let inThrottle;
    return (...args) => {
        if (!inThrottle) {
            fn(...args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

// Cache DOM elements
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// Elements cached safely
const uploadForm = document.getElementById('uploadForm');
const fileList = document.getElementById('fileList');
const progressContainer = document.getElementById('progressContainer');
const progressBar = document.getElementById('progressBar');
const searchInput = document.getElementById('searchInput');
const filterStatus = document.getElementById('filterStatus');
const filterPriority = document.getElementById('filterPriority');
const messagesBox = document.getElementById('messagesBox');
const chatInput = document.getElementById('chatInput');
const sendMsgBtn = document.getElementById('sendMsgBtn');
const toggleSoundBtn = document.getElementById('toggleSoundBtn');
const alertSound = document.getElementById('alertSound');
const messageSound = document.getElementById('messageSound');
const notificationBanner = document.getElementById('notificationBanner');
const chatCard = messagesBox ? messagesBox.closest('.card') : null;

let titleInterval = null;
const originalTitle = document.title;
let isAlertActive = false;
let currentUsername = localStorage.getItem('chatUsername');

// Socket events safely attached
if (socket) {
    socket.on('chat history', (history) => {
        if (messagesBox) messagesBox.innerHTML = '';
        history.forEach(msg => appendMessage(msg, false));
    });

    socket.on('chat message', (msg) => {
        appendMessage(msg, true);
        // Only notify if it's NOT my own message
        if (msg.user !== currentUsername) {
            handleVisualNotification(msg); // Pass full msg object
        }
    });

    socket.on('refresh files', () => {
        loadFiles();
    });

    // Event listener for new file uploads
    socket.on('file-uploaded', (newFile) => {
        console.log('New file uploaded via socket, refreshing list and playing sound.');
        loadFiles(); // Refresh the file list to show the new file
        if (soundEnabled && alertSound) {
            alertSound.play().catch(e => console.error("Error playing notification sound:", e));
        }
    });
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadPreferences();
    loadGamification();
    checkLogin();
    loadFiles();
    setupEventListeners();
    initServiceWorker();
});

// Service Worker registration
function initServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then((reg) => console.log('SW registered:', reg.scope))
            .catch((err) => console.log('SW registration failed:', err));
    }
}

// --- PERSISTENCE ---
function loadPreferences() {
    const prefs = JSON.parse(localStorage.getItem('appPreferences') || '{}');
    
    if (prefs.soundEnabled !== undefined) soundEnabled = prefs.soundEnabled;
    if (filterStatus && prefs.filterStatus) filterStatus.value = prefs.filterStatus;
    if (filterPriority && prefs.filterPriority) filterPriority.value = prefs.filterPriority;
    if (searchInput && prefs.search) searchInput.value = prefs.search;
    
    if (toggleSoundBtn) toggleSoundBtn.textContent = soundEnabled ? '🔊 Silenciar' : '🔇 Sonido';
    
    // Restore itemsLimit
    if (prefs.itemsLimit) itemsLimit = prefs.itemsLimit;
    
    // Restore theme
    if (prefs.theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        if ($('#themeToggle')) $('#themeToggle').textContent = '☀️';
    }
}

function savePreferences() {
    const prefs = {
        soundEnabled,
        filterStatus: filterStatus ? filterStatus.value : 'todos',
        filterPriority: filterPriority ? filterPriority.value : 'todas',
        search: searchInput ? searchInput.value : '',
        itemsLimit,
        theme: document.documentElement.getAttribute('data-theme') || 'light'
    };
    localStorage.setItem('appPreferences', JSON.stringify(prefs));
}

// --- LOGIN LOGIC ---
function checkLogin() {
    const modal = document.getElementById('loginModal');
    if (!currentUsername) {
        if (modal) modal.style.display = 'flex';
    } else {
        if (modal) modal.style.display = 'none';
        console.log(`Logged in as: ${currentUsername}`);
        if (typeof requestNotificationPermission === 'function') {
            requestNotificationPermission(); // Request on load
        }
    }
}

function setupEventListeners() {
    document.querySelectorAll('.tag-option').forEach(tag => {
        tag.addEventListener('click', function () {
            this.classList.toggle('selected');
            const tagValue = this.dataset.tag;
            if (this.classList.contains('selected')) {
                selectedTags.push(tagValue);
            } else {
                selectedTags = selectedTags.filter(t => t !== tagValue);
            }
        });
    });

    const customNameInput = document.getElementById('customName');
    if (customNameInput) {
        customNameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                window.selectCustomUser();
            }
        });
    }

    if (uploadForm) {
        uploadForm.addEventListener('submit', handleUpload);

        // Drag & Drop
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            uploadForm.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            uploadForm.addEventListener(eventName, () => uploadForm.classList.add('drag-over'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            uploadForm.addEventListener(eventName, () => uploadForm.classList.remove('drag-over'), false);
        });

        uploadForm.addEventListener('drop', handleDrop, false);

        function handleDrop(e) {
            const dt = e.dataTransfer;
            const files = dt.files;
            const designFileInput = document.getElementById('designFile');
            if (designFileInput) designFileInput.files = files;
        }
    }

    const debouncedRender = debounce(renderFiles, 300);
    const debouncedSave = debounce(savePreferences, 500);
    
    if (searchInput) searchInput.addEventListener('input', () => { itemsLimit = 20; debouncedRender(); debouncedSave(); });
    if (filterStatus) filterStatus.addEventListener('change', () => { itemsLimit = 20; renderFiles(); savePreferences(); });
    if (filterPriority) filterPriority.addEventListener('change', () => { itemsLimit = 20; renderFiles(); savePreferences(); });

    if (sendMsgBtn) sendMsgBtn.addEventListener('click', sendMessage);
    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    // Set initial text based on default
    toggleSoundBtn.textContent = soundEnabled ? '🔊 Silenciar' : '🔇 Sonido';

    toggleSoundBtn.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        toggleSoundBtn.textContent = soundEnabled ? '🔊 Silenciar' : '🔇 Sonido';
        savePreferences();
        if (soundEnabled) {
            // Play a brief sound to confirm activation
            alertSound.play().catch(() => { });
        }
    });

    // Theme toggle
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            
            if (newTheme === 'dark') {
                document.documentElement.setAttribute('data-theme', 'dark');
                themeToggle.textContent = '☀️';
            } else {
                document.documentElement.removeAttribute('data-theme');
                themeToggle.textContent = '🌙';
            }
            
            savePreferences();
        });
    }

    // NEW: Test Notification Button
    const testBtn = document.getElementById('testNotifyBtn');
    if (testBtn) {
        testBtn.addEventListener('click', () => {
            if ("Notification" in window) {
                Notification.requestPermission().then(permission => {
                    console.log("Permission Result:", permission);
                    if (permission === 'granted') {
                        try {
                            const n = new Notification("Prueba Exitosa", {
                                body: "Las notificaciones est\u00e1n funcionando!",
                                icon: '/favicon.ico',
                                requireInteraction: true
                            });
                            n.onclick = function () { window.focus(); this.close(); };
                        } catch (e) { alert("Error: " + e); }
                    } else {
                        alert(`Permiso: ${permission}. Desbloqu\u00e9alo en el candado de la URL.`);
                    }
                });
            } else {
                alert("Tu navegador no soporta notificaciones.");
            }
        });
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Allow shortcuts in inputs for some keys
        const isInput = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA';
        
        // Ctrl/Cmd + F: Focus search
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            searchInput.focus();
            return;
        }
        
        // Ctrl/Cmd + N: Focus chat (only when not in input)
        if ((e.ctrlKey || e.metaKey) && e.key === 'n' && !isInput) {
            e.preventDefault();
            chatInput.focus();
            return;
        }
        
        // Ctrl/Cmd + U: Upload
        if ((e.ctrlKey || e.metaKey) && e.key === 'u' && !isInput) {
            e.preventDefault();
            document.getElementById('designFile').click();
            return;
        }
        
        // Escape: Close modal/clear alerts
        if (e.key === 'Escape') {
            clearVisualAlerts();
            $('#loginModal').style.display = 'none';
            return;
        }
        
        // Number keys 1-9 for quick filters (when not in input)
        if (!isInput && ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
            const filters = ['', 'nuevo', 'en-produccion', 'en-impresion', 'en-corte', 'en-laminado', 'en-terminacion', 'completado', 'correccion'];
            filterStatus.value = filters[parseInt(e.key)];
            itemsLimit = 20;
            renderFiles();
        }
        
        // 'C' to clear filters
        if (!isInput && e.key === 'c' && !e.ctrlKey && !e.metaKey) {
            searchInput.value = '';
            filterStatus.value = '';
            filterPriority.value = '';
            itemsLimit = 20;
            renderFiles();
        }
    });
}

// ... existing code ...

function sendMessage() {
    if (chatInput.value.trim()) {
        if (!currentUsername) {
            alert('Debes iniciar sesión primero (recarga la página).');
            return;
        }
        // Send object with text AND user
        socket.emit('chat message', {
            text: chatInput.value.trim(),
            user: currentUsername
        });
        chatInput.value = '';
    }
}

function appendMessage(msg, playSound) {
    const isMine = msg.user === currentUsername;
    const isAI = msg.user === '🤖 Gemini';

    // Normalize user if missing (legacy messages)
    const user = msg.user || 'Anónimo';

    const div = document.createElement('div');
    div.className = `message-item ${isMine ? 'mine' : ''} ${isAI ? 'ai' : ''} ${msg.isPrivate ? 'private' : ''}`;
    div.innerHTML = `
        <div class="message-user">${user}</div>
        <div class="message-time">${new Date(msg.timestamp).toLocaleString('es')}</div>
        <div class="message-text">${msg.text}</div>
    `;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    // Play sound only if enabled AND not my own message
    if (playSound && soundEnabled && !isMine) {
        messageSound.play().catch(() => { });
    }
}

// --- VISUAL ALERT LOGIC ---

// New: Request Desktop Permission
function requestNotificationPermission() {
    if ("Notification" in window) {
        Notification.requestPermission().then(permission => {
            console.log("Notification permission:", permission);
        });
    }
}

// New: Show Desktop Notification
function showDesktopNotification(title, body) {
    if ("Notification" in window && Notification.permission === "granted") {
        try {
            const notification = new Notification(title, {
                body: body,
                icon: '/favicon.ico', // Optional: Add a real icon path if available
                requireInteraction: true // Keep it on screen until user interacts
            });

            notification.onclick = function () {
                window.focus();
                this.close();
            };
        } catch (e) {
            console.error("Notification Error:", e);
        }
    }
}

function handleVisualNotification(msg) {
    const text = typeof msg === 'string' ? msg : msg.text;
    const user = typeof msg === 'object' ? msg.user : 'Alguien';

    // 1. Desktop Notification (High Visibility - Always try to show if allowed)
    // Removed document.hidden check to ensure they see it even if window is technically "visible" but they are looking away
    showDesktopNotification(`Nuevo mensaje de ${user}`, text);

    isAlertActive = true;

    // 2. Flash Chat Container
    chatCard.classList.add('visual-alert');

    // 3. Show Banner
    const bannerMsg = `NUEVO de ${user}: ${text.substring(0, 20)}${text.length > 20 ? '...' : ''}`;
    notificationBanner.querySelector('span:last-child').textContent = bannerMsg;
    notificationBanner.classList.add('visible');

    // 4. Blink Title
    if (!titleInterval) {
        let state = false;
        titleInterval = setInterval(() => {
            document.title = state ? "🔔 NUEVO MENSAJE!" : `💬 ${user} dice...`;
            state = !state;
        }, 1000);
    }
}

function clearVisualAlerts() {
    if (!isAlertActive) return;

    isAlertActive = false;

    // 1. Remove Flash
    chatCard.classList.remove('visual-alert');

    // 2. Hide Banner
    notificationBanner.classList.remove('visible');

    // 3. Stop Title Blink
    if (titleInterval) {
        clearInterval(titleInterval);
        titleInterval = null;
        document.title = originalTitle;
    }
}

function isChatVisible() {
    const rect = messagesBox.getBoundingClientRect();
    return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
        rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
}

// Global click listener to dismiss alerts
document.addEventListener('click', () => {
    clearVisualAlerts();
});

// Also clear on keypress (e.g. typing a reply)
document.addEventListener('keydown', () => {
    clearVisualAlerts();
});

async function handleUpload(e) {
    e.preventDefault();

    const fileInput = document.getElementById('designFile');
    if (!fileInput.files || fileInput.files.length === 0) {
        alert('Por favor, selecciona un archivo para subir.');
        return;
    }

    const formData = new FormData(uploadForm);
    formData.append('tags', JSON.stringify(selectedTags));

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/upload', true);

    xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            progressBar.style.width = percent + '%';
            progressBar.textContent = percent + '%';
        }
    };

    xhr.onloadstart = () => {
        progressContainer.style.display = 'block';
        progressBar.style.width = '0%';
        progressBar.textContent = '0%';
    };

    xhr.onload = () => {
        progressContainer.style.display = 'none';
        progressBar.style.width = '0%';
        if (xhr.status === 200) {
            uploadForm.reset();
            selectedTags = [];
            document.querySelectorAll('.tag-option.selected').forEach(t => t.classList.remove('selected'));
            
            // Visual feedback
            const submitBtn = uploadForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.textContent = '✓ Subido';
            submitBtn.style.background = 'var(--success)';
            setTimeout(() => {
                submitBtn.textContent = originalText;
                submitBtn.style.background = '';
            }, 2000);
        } else {
            alert(`Error al subir el archivo: ${xhr.statusText}`);
        }
    };

    xhr.onerror = () => {
        // Handle network errors
        progressContainer.style.display = 'none';
        alert('Error de red al intentar subir el archivo.');
    };

    xhr.send(formData);
}

async function loadFiles() {
    fileList.innerHTML = '<div class="loading"><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></div>';
    try {
        console.log('Loading files...');
        const response = await fetch('/files');
        console.log('Response status:', response.status);
        
        if (!response.ok) {
            let detail = '';
            try {
                const errJson = await response.json();
                if (errJson && errJson.error) detail = ': ' + errJson.error;
            } catch (_) {
                try { detail = ': ' + await response.text(); } catch (_) {}
            }
            throw new Error(`Servidor respondió ${response.status}${detail}. ¿Está corriendo node server.js? Abre http://localhost:3000`);
        }
        
        const files = await response.json();
        if (files && files.error === 'offline') {
            throw new Error('Sin conexión con el servidor (modo offline del Service Worker).');
        }
        if (!Array.isArray(files)) {
            throw new Error('Respuesta inesperada del servidor (no es una lista).');
        }
        console.log('Files loaded:', files.length);
        
        allFiles = files;
        updateStats();
        renderFiles();
        
    } catch (error) {
        console.error('Error loading files:', error);
        fileList.innerHTML = `<div class="no-files">Error al cargar archivos<br><small>${error.message}</small><br><br><button class="btn btn-primary btn-small" onclick="loadFiles()">🔄 Reintentar</button><br><small>Verifica: 1) que el servidor esté corriendo (doble clic a start_server.bat), 2) que abras http://localhost:3000 y NO el archivo index.html directamente, 3) <a href="/api/health" target="_blank">ver diagnóstico</a></small></div>`;
    }
}

function updateStats() {
    const active = allFiles.filter(f => !f.archived);
    const total = active.length;
    const nuevos = active.filter(f => f.status === 'nuevo').length;
    const produccion = active.filter(f => f.status === 'en-produccion').length;
    const completados = active.filter(f => f.status === 'completado').length;
    const urgentes = active.filter(f => f.priority === 'urgente').length;
    
    $('#stat-total').textContent = total;
    $('#stat-nuevos').textContent = nuevos;
    $('#stat-produccion').textContent = produccion;
    $('#stat-completados').textContent = completados;
    $('#stat-urgentes').textContent = urgentes;
    
    // Update bar widths
    const max = Math.max(total, 1);
    $('#bar-total').style.width = '100%';
    $('#bar-nuevos').style.width = `${(nuevos / max) * 100}%`;
    $('#bar-produccion').style.width = `${(produccion / max) * 100}%`;
    $('#bar-completados').style.width = `${(completados / max) * 100}%`;
    $('#bar-urgentes').style.width = `${(urgentes / max) * 100}%`;
    
    updateDashboard();
}

// Gamification functions
function loadGamification() {
    const saved = localStorage.getItem('gamification');
    if (saved) {
        gamification = JSON.parse(saved);
    }
    checkDailyStreak();
    updateGamificationUI();
    showRandomQuote();
}

function saveGamification() {
    localStorage.setItem('gamification', JSON.stringify(gamification));
}

function addXP(amount) {
    gamification.xp += amount;
    gamification.points += amount;
    
    // Level up check
    const xpNeeded = gamification.level * 100;
    if (gamification.xp >= xpNeeded) {
        gamification.xp -= xpNeeded;
        gamification.level++;
        celebrateLevelUp();
    }
    
    saveGamification();
    updateGamificationUI();
}

function addCompleted() {
    gamification.completed++;
    addXP(25); // 25 XP per completed file
    
    // Check achievements
    checkAchievements();
    saveGamification();
    updateGamificationUI();
}

function checkDailyStreak() {
    const today = new Date().toDateString();
    const lastActive = gamification.lastActive;
    
    if (lastActive !== today) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        
        if (lastActive === yesterday.toDateString()) {
            gamification.streak++;
        } else if (lastActive !== today) {
            gamification.streak = 0;
        }
        
        gamification.lastActive = today;
        saveGamification();
    }
}

function checkAchievements() {
    const ach = gamification.achievements;
    
    // First file
    if (gamification.completed >= 1 && !ach.includes('first-file')) {
        ach.push('first-file');
        showAchievement('first-file', '¡Primer Archivo Completado! 📁');
    }
    
    // 10 files
    if (gamification.completed >= 10 && !ach.includes('ten-files')) {
        ach.push('ten-files');
        showAchievement('ten-files', '¡10 Archivos Completados! 📚');
    }
    
    // Streak 3 days
    if (gamification.streak >= 3 && !ach.includes('streak-3')) {
        ach.push('streak-3');
        showAchievement('streak-3', '🔥 3 Días Seguidos');
    }
    
    // 5 in one day
    const todayFiles = allFiles.filter(f => f.status === 'completado' && 
        new Date(f.uploadTimestamp).toDateString() === new Date().toDateString()).length;
    if (todayFiles >= 5 && !ach.includes('speed-demon')) {
        ach.push('speed-demon');
        showAchievement('speed-demon', '⚡ 5 en un día');
    }
}

function updateGamificationUI() {
    const xpNeeded = gamification.level * 100;
    const xpPercent = (gamification.xp / xpNeeded) * 100;
    
    $('#currentLevel').textContent = gamification.level;
    $('#levelBadge').textContent = gamification.level;
    $('#currentXP').textContent = gamification.xp;
    $('#xpNeeded').textContent = xpNeeded;
    $('#xpFill').style.width = xpPercent + '%';
    $('#stat-points').textContent = gamification.points;
    $('#stat-completed').textContent = gamification.completed;
    $('#stat-streak').textContent = gamification.streak;
    
    // Update achievements
    gamification.achievements.forEach(a => {
        const el = $(`.achievement[data-achievement="${a}"]`);
        if (el) el.classList.add('unlocked', 'locked');
    });
}

function celebrateLevelUp() {
    // Visual celebration
    const levelBadge = document.getElementById('levelBadge');
    levelBadge.classList.add('celebrate');
    setTimeout(() => levelBadge.classList.remove('celebrate'), 600);
    
    // Confetti
    createConfetti(20);
    
    if (soundEnabled) {
        alertSound.play().catch(() => {});
    }
    
    alert(`🎉 ¡Subiste al Nivel ${gamification.level}! 🎉`);
}

function showAchievement(id, message) {
    const el = $(`.achievement[data-achievement="${id}"]`);
    if (el) {
        el.classList.remove('locked');
        el.classList.add('unlocked');
    }
    
    if (soundEnabled) {
        alertSound.play().catch(() => {});
    }
    
    alert(`🏆 Logro Desbloqueado: ${message}`);
}

function createConfetti(count) {
    for (let i = 0; i < count; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.top = '100vh';
        confetti.style.background = ['#1a1a1a', '#333333', '#666666', '#999999'][Math.floor(Math.random() * 4)];
        confetti.style.animationDelay = Math.random() * 0.5 + 's';
        document.body.appendChild(confetti);
        
        setTimeout(() => confetti.remove(), 1500);
    }
}

function showRandomQuote() {
    const quote = quotes[Math.floor(Math.random() * quotes.length)];
    $('#quoteText').textContent = `"${quote.text}"`;
    $('#quoteAuthor').textContent = `- ${quote.author}`;
}

window.newQuote = function() {
    showRandomQuote();
};

function updateDashboard() {
    console.log('updateDashboard called, files:', allFiles.length);
    const active = allFiles.filter(f => !f.archived);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    // Files uploaded today
    const todayFiles = active.filter(f => new Date(f.uploadTimestamp) >= today);
    const todayEl = $('#dash-hoy');
    if (todayEl) todayEl.textContent = todayFiles.length;
    
    // Files this week
    const weekFiles = active.filter(f => new Date(f.uploadTimestamp) >= weekAgo);
    const semanaEl = $('#dash-semana');
    if (semanaEl) semanaEl.textContent = weekFiles.length;
    
    const totalEl = $('#dash-total');
    if (totalEl) totalEl.textContent = active.length;
    
    // Completion rate
    const completed = active.filter(f => f.status === 'completado').length;
    const rate = active.length > 0 ? Math.round((completed / active.length) * 100) : 0;
    const tasaEl = $('#dash-tasa');
    if (tasaEl) tasaEl.textContent = rate + '%';
    
    // Status chart
    const statuses = ['nuevo', 'en-produccion', 'en-impresion', 'en-corte', 'en-laminado', 'en-terminacion', 'completado'];
    const statusCounts = statuses.map(s => active.filter(f => f.status === s).length);
    const maxStatus = Math.max(...statusCounts, 1);
    
    statuses.forEach((status, index) => {
        const count = statusCounts[index];
        const el = $(`.chart-bar[data-status="${status}"]`);
        if (el) {
            // Width based on count relative to max
            const width = count === 0 ? 0 : (count / maxStatus) * 100;
            el.style.width = `${width}%`;
            // Update the number inside
            el.querySelector('span').textContent = count;
        }
    });
    
    // Recent activity
    const recentFiles = [...active]
        .sort((a, b) => new Date(b.uploadTimestamp) - new Date(a.uploadTimestamp))
        .slice(0, 10);
    
    const activityList = $('#activityList');
    if (activityList) {
        if (recentFiles.length > 0) {
            activityList.innerHTML = recentFiles.map(f => `
                <div class="activity-item">
                    <div>${f.originalName}</div>
                    <div class="activity-time">${new Date(f.uploadTimestamp).toLocaleString('es')} - ${f.status}</div>
                </div>
            `).join('');
        } else {
            activityList.innerHTML = '<div class="no-activity">Sin actividad reciente</div>';
        }
    }
}

function renderFiles() {
    let files = allFiles.filter(f => !f.archived);

    const search = searchInput.value.toLowerCase();
    const status = filterStatus.value;
    const priority = filterPriority.value;

    if (search || status || priority) {
        files = files.filter(f => {
            if (search && !f.originalName.toLowerCase().includes(search)) return false;
            if (status && f.status !== status) return false;
            if (priority && f.priority !== priority) return false;
            return true;
        });
    }

    const po = { urgente: 0, alta: 1, normal: 2, baja: 3 };
    files.sort((a, b) => {
        if (po[a.priority] !== po[b.priority]) return po[a.priority] - po[b.priority];
        return new Date(b.uploadTimestamp) - new Date(a.uploadTimestamp);
    });

    if (files.length === 0) {
        fileList.innerHTML = '<div class="no-files">Sin archivos</div>';
        attachFileListeners();
        return;
    }

    const visibleCount = Math.min(files.length, itemsLimit);
    const visibleFiles = files.slice(0, visibleCount);
    
    let html = visibleFiles.map(renderFileItem).join('');
    
    if (files.length > itemsLimit) {
        html += `
            <div style="text-align: center; margin: 20px;">
                <button id="loadMoreBtn" class="btn btn-primary">Ver más (${files.length - itemsLimit} restantes)</button>
            </div>
        `;
    }
    
    fileList.innerHTML = html;
    attachFileListeners();

    const loadMoreBtn = document.getElementById('loadMoreBtn');
    if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', () => {
            itemsLimit += 20;
            renderFiles();
        });
    }
}

function renderFileItem(file) {
    const date = new Date(file.uploadTimestamp).toLocaleString('es');
    const deadline = file.deadline ? new Date(file.deadline).toLocaleDateString('es') : '';
    const isOverdue = file.deadline && new Date(file.deadline) < new Date() && file.status !== 'completado';
    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(file.filename);

    const clientInfo = file.client ? `<div class="file-client">👤 ${file.client}</div>` : '';
    const deadlineInfo = file.deadline ? `<div class="file-deadline ${isOverdue ? 'overdue' : ''}">📅 Límite: ${deadline}</div>` : '';
    const specsInfo = file.specs ? `
        <div class="file-specs">
            ${file.specs.material ? `<span class="spec-tag">📦 ${file.specs.material}</span>` : ''}
            ${file.specs.size ? `<span class="spec-tag">📏 ${file.specs.size}</span>` : ''}
            ${file.specs.quantity ? `<span class="spec-tag">✂️ ${file.specs.quantity}u</span>` : ''}
            ${file.specs.finish ? `<span class="spec-tag">✨ ${file.specs.finish}</span>` : ''}
        </div>
    ` : '';

    return `
        <div class="file-item priority-${file.priority}" data-filename="${file.filename}">
            <div class="file-header">
                <input type="checkbox" class="file-checkbox" data-file="${file.filename}">
                <div class="file-name">${file.originalName}</div>
            </div>
            ${clientInfo}
            ${deadlineInfo}
            ${specsInfo}
            
            <!-- Preview removed for performance -->

            <div class="file-meta">
                <span class="status-badge status-${file.status}">${file.status}</span>
                <span class="priority-badge priority-${file.priority}">${file.priority}</span>
                <span>${date}</span>
            </div>
            ${file.tags ? `<div class="file-tags">${file.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
            <div class="file-actions">
                <select data-file="${file.filename}" class="status-selector">
                    <option value="nuevo" ${file.status === 'nuevo' ? 'selected' : ''}>Nuevo</option>
                    <option value="en-produccion" ${file.status === 'en-produccion' ? 'selected' : ''}>Producción</option>
                    <option value="en-impresion" ${file.status === 'en-impresion' ? 'selected' : ''}>En Impresión</option>
                    <option value="en-corte" ${file.status === 'en-corte' ? 'selected' : ''}>En Corte</option>
                    <option value="en-laminado" ${file.status === 'en-laminado' ? 'selected' : ''}>En Laminado</option>
                    <option value="en-terminacion" ${file.status === 'en-terminacion' ? 'selected' : ''}>En Terminación</option>
                    <option value="completado" ${file.status === 'completado' ? 'selected' : ''}>Completado</option>
                    <option value="correccion" ${file.status === 'correccion' ? 'selected' : ''}>Corrección</option>
                </select>
                <a href="/download/${encodeURIComponent(file.filename)}" class="btn btn-success btn-small">Descargar</a>
                <button data-file="${file.filename}" class="btn-delete btn btn-danger btn-small">Eliminar</button>
            </div>
            ${file.comments && file.comments.length ? `
                <div class="comments-section">
                    ${file.comments.map(c => `<div class="comment-item"><div>${c.text}</div><div class="comment-time">${new Date(c.timestamp).toLocaleString('es')}</div></div>`).join('')}
                </div>
            ` : ''}
            <div class="add-comment">
                <input type="text" data-file="${file.filename}" class="comment-input" placeholder="Comentario...">
                <button data-file="${file.filename}" class="btn-add-comment btn btn-info btn-small">Añadir</button>
            </div>
        </div>
    `;
}

function attachFileListeners(files) {
    document.querySelectorAll('.status-selector').forEach(sel => {
        sel.addEventListener('change', async (e) => {
            const target = e.currentTarget || e.target;
            const filename = target.dataset.file;
            const newStatus = target.value;
            const prevStatus = allFiles.find(f => f.filename === filename)?.status || null;

            // Actualización optimista: refleja el cambio al instante
            const local = allFiles.find(f => f.filename === filename);
            if (local) {
                local.status = newStatus;
                updateStats();
                renderFiles();
            }

            try {
                const res = await fetch(`/files/${encodeURIComponent(filename)}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: newStatus })
                });
                if (!res.ok) throw new Error(`Servidor respondió ${res.status}`);
                // Recarga para confirmar lo guardado en db.json
                await loadFiles();
            } catch (err) {
                console.error('Error actualizando estado:', err);
                alert('No se pudo actualizar el estado: ' + err.message);
                await loadFiles(); // revierte la vista optimista
                return;
            }

            // Gamification: celebrate when completing
            if (newStatus === 'completado' && prevStatus !== 'completado') {
                setTimeout(() => {
                    addCompleted();
                    createConfetti(10);
                }, 300);
            }
        });
    });

    document.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const filename = (e.currentTarget || e.target).dataset.file;
            const file = allFiles.find(f => f.filename === filename);
            if (!confirm(`Eliminar "${file ? file.originalName : filename}"?`)) return;
            const btnEl = e.currentTarget || e.target;
            btnEl.disabled = true;
            try {
                const res = await fetch(`/files/${encodeURIComponent(filename)}`, { method: 'DELETE' });
                if (!res.ok) {
                    const txt = await res.text().catch(() => '');
                    throw new Error(`Servidor respondió ${res.status}${txt ? ': ' + txt : ''}`);
                }
                // Quita al instante de la vista y recarga para confirmar
                allFiles = allFiles.filter(f => f.filename !== filename);
                updateStats();
                renderFiles();
                await loadFiles();
            } catch (err) {
                console.error('Error eliminando:', err);
                alert('No se pudo eliminar: ' + err.message);
                btnEl.disabled = false;
                await loadFiles();
            }
        });
    });

    document.querySelectorAll('.btn-add-comment').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const filename = (e.currentTarget || e.target).dataset.file;
            const input = document.querySelector(`.comment-input[data-file="${CSS.escape(filename)}"]`);
            if (input && input.value.trim()) {
                try {
                    const res = await fetch(`/files/${encodeURIComponent(filename)}/comments`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ comment: input.value.trim() })
                    });
                    if (!res.ok) throw new Error(`Servidor respondió ${res.status}`);
                    input.value = '';
                    await loadFiles();
                } catch (err) {
                    console.error('Error añadiendo comentario:', err);
                    alert('No se pudo añadir el comentario: ' + err.message);
                }
            }
        });
    });
    
    // Checkbox listeners
    document.querySelectorAll('.file-checkbox').forEach(cb => {
        cb.addEventListener('change', updateBulkActions);
    });
}

// Bulk operations
let selectedFiles = new Set();

function updateBulkActions() {
    selectedFiles.clear();
    document.querySelectorAll('.file-checkbox:checked').forEach(cb => {
        selectedFiles.add(cb.dataset.file);
    });
    
    const bulkActions = document.getElementById('bulkActions');
    const countEl = document.getElementById('selectedCount');
    
    if (selectedFiles.size > 0) {
        bulkActions.style.display = 'flex';
        countEl.textContent = `${selectedFiles.size} seleccionado${selectedFiles.size > 1 ? 's' : ''}`;
    } else {
        bulkActions.style.display = 'none';
    }
}

window.bulkUpdateStatus = async function(status) {
    if (selectedFiles.size === 0) return;
    
    if (!confirm(`Actualizar ${selectedFiles.size} archivo(s) a "${status}"?`)) return;
    
    const updates = Array.from(selectedFiles).map(async (filename) => {
        const res = await fetch(`/files/${encodeURIComponent(filename)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
        if (!res.ok) throw new Error(`${filename}: ${res.status}`);
    });
    
    try {
        await Promise.all(updates);
    } catch (err) {
        console.error('Error en actualización masiva:', err);
        alert('Algunas actualizaciones fallaron: ' + err.message);
    }
    clearSelection();
    loadFiles();
};

window.bulkDelete = async function() {
    if (selectedFiles.size === 0) return;
    
    if (!confirm(`Eliminar ${selectedFiles.size} archivo(s)?`)) return;
    
    const deletes = Array.from(selectedFiles).map(async (filename) => {
        const res = await fetch(`/files/${encodeURIComponent(filename)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error(`${filename}: ${res.status}`);
    });
    
    try {
        await Promise.all(deletes);
    } catch (err) {
        console.error('Error en eliminación masiva:', err);
        alert('Algunas eliminaciones fallaron: ' + err.message);
    }
    clearSelection();
    loadFiles();
};

function clearSelection() {
    selectedFiles.clear();
    document.querySelectorAll('.file-checkbox').forEach(cb => cb.checked = false);
    document.getElementById('bulkActions').style.display = 'none';
}
