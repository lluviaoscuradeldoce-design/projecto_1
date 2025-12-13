const socket = io();
let allFiles = [];
let soundEnabled = false;
let selectedTags = [];

// Elements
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
const chatCard = messagesBox.closest('.card'); // Get the card container for pulsing

// Visual Alert State
let titleInterval = null;
const originalTitle = document.title;
let isAlertActive = false;
let currentUsername = localStorage.getItem('chatUsername');

// Socket events
socket.on('chat history', (history) => {
    messagesBox.innerHTML = '';
    history.forEach(msg => appendMessage(msg, false));
});

socket.on('chat message', (msg) => {
    appendMessage(msg, true);
    // Only notify if it's NOT my own message
    if (msg.user !== currentUsername) {
        handleVisualNotification(msg.text);
    }
});

socket.on('refresh files', () => {
    loadFiles();
});

// Event listener for new file uploads
socket.on('file-uploaded', (newFile) => {
    console.log('New file uploaded via socket, refreshing list and playing sound.');
    loadFiles(); // Refresh the file list to show the new file
    if (soundEnabled) {
        alertSound.play().catch(e => console.error("Error playing notification sound:", e));
    }
});


// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkLogin(); // Check if user is logged in
    loadFiles();
    setupEventListeners();
    // Start recurring check for new files after initial setup
    setInterval(checkNewFilesAndPlaySound, 15000); // Check every 15 seconds
});

// --- LOGIN LOGIC ---
function checkLogin() {
    if (!currentUsername) {
        document.getElementById('loginModal').style.display = 'flex';
    } else {
        document.getElementById('loginModal').style.display = 'none';
        console.log(`Logged in as: ${currentUsername}`);
    }
}

window.selectUser = function (name) {
    currentUsername = name;
    localStorage.setItem('chatUsername', name);
    document.getElementById('loginModal').style.display = 'none';
};

window.selectCustomUser = function () {
    const name = document.getElementById('customName').value.trim();
    if (name) {
        selectUser(name);
    } else {
        alert('Por favor escribe un nombre.');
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
        document.getElementById('designFile').files = files;
    }

    searchInput.addEventListener('input', renderFiles);
    filterStatus.addEventListener('change', renderFiles);
    filterPriority.addEventListener('change', renderFiles);

    sendMsgBtn.addEventListener('click', sendMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    toggleSoundBtn.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        toggleSoundBtn.textContent = soundEnabled ? '🔊 Silenciar' : '🔇 Sonido';
        if (soundEnabled) {
            // Play a brief sound to confirm activation, then pause it.
            alertSound.play().then(() => {
                setTimeout(() => {
                    alertSound.pause();
                    alertSound.currentTime = 0;
                }, 500);
            }).catch(() => { });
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

function handleVisualNotification(text) {
    if (document.hasFocus() && isChatVisible()) {
        // If user is looking at the chat, we might not need extreme alerts, 
        // but we'll show them anyway to be safe, or maybe just a subtle one?
        // Current decision: Show everything until they Interact.
    }

    isAlertActive = true;

    // 1. Flash Chat Container
    chatCard.classList.add('visual-alert');

    // 2. Show Banner
    notificationBanner.querySelector('span:last-child').textContent = `NUEVO: ${text.substring(0, 20)}${text.length > 20 ? '...' : ''}`;
    notificationBanner.classList.add('visible');

    // 3. Blink Title
    if (!titleInterval) {
        let state = false;
        titleInterval = setInterval(() => {
            document.title = state ? "🔔 NUEVO MENSAJE!" : "🔴 LEER AHORA";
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
        if (xhr.status === 200) {
            // The alert is removed. The page will be updated via the 'file-uploaded' socket event.
            uploadForm.reset();
            // Clear selected tags UI and array
            selectedTags = [];
            document.querySelectorAll('.tag-option.selected').forEach(t => t.classList.remove('selected'));
        } else {
            // Handle upload error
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
    try {
        const response = await fetch('/files');
        allFiles = await response.json();
        updateStats();
        renderFiles();
    } catch (error) {
        fileList.innerHTML = '<div class="no-files">Error</div>';
    }
}

function updateStats() {
    const active = allFiles.filter(f => !f.archived);
    document.getElementById('stat-total').textContent = active.length;
    document.getElementById('stat-nuevos').textContent = active.filter(f => f.status === 'nuevo').length;
    document.getElementById('stat-produccion').textContent = active.filter(f => f.status === 'en-produccion').length;
    document.getElementById('stat-completados').textContent = active.filter(f => f.status === 'completado').length;
    document.getElementById('stat-urgentes').textContent = active.filter(f => f.priority === 'urgente').length;
}

function renderFiles() {
    let files = allFiles.filter(f => !f.archived);

    const search = searchInput.value.toLowerCase();
    const status = filterStatus.value;
    const priority = filterPriority.value;

    files = files.filter(f => {
        if (search && !f.originalName.toLowerCase().includes(search)) return false;
        if (status && f.status !== status) return false;
        if (priority && f.priority !== priority) return false;
        return true;
    });

    files.sort((a, b) => {
        const po = { urgente: 0, alta: 1, normal: 2, baja: 3 };
        if (po[a.priority] !== po[b.priority]) return po[a.priority] - po[b.priority];
        return new Date(b.uploadTimestamp) - new Date(a.uploadTimestamp);
    });

    if (files.length === 0) {
        fileList.innerHTML = '<div class="no-files">Sin archivos</div>';
        return;
    }

    fileList.innerHTML = files.map(renderFileItem).join('');
    attachFileListeners();
}

function renderFileItem(file) {
    const date = new Date(file.uploadTimestamp).toLocaleString('es');
    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(file.filename);

    return `
        <div class="file-item priority-${file.priority}">
            <div class="file-header">
                <div class="file-name">${file.originalName}</div>
            </div>
            
            ${isImage ? `
            <div class="file-preview-container">
                <a href="/uploads/${file.filename}" target="_blank">
                    <img src="/uploads/${file.filename}" class="file-preview" alt="Preview">
                </a>
            </div>
            ` : ''}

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
                    <option value="completado" ${file.status === 'completado' ? 'selected' : ''}>Completado</option>
                    <option value="correccion" ${file.status === 'correccion' ? 'selected' : ''}>Corrección</option>
                </select>
                <a href="/download/${file.filename}" class="btn btn-success btn-small">Descargar</a>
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
            await fetch(`/files/${e.target.dataset.file}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: e.target.value })
            });
        });
    });

    document.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            if (confirm('Eliminar?')) {
                await fetch(`/files/${e.target.dataset.file}`, { method: 'DELETE' });
            }
        });
    });

    document.querySelectorAll('.btn-add-comment').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const input = document.querySelector(`.comment-input[data-file="${e.target.dataset.file}"]`);
            if (input.value.trim()) {
                await fetch(`/files/${e.target.dataset.file}/comments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ comment: input.value.trim() })
                });
                input.value = '';
            }
        });
    });
}

function sendMessage() {
    if (chatInput.value.trim()) {
        socket.emit('chat message', { text: chatInput.value.trim() });
        chatInput.value = '';
    }
}

function appendMessage(msg, playSound) {
    const div = document.createElement('div');
    div.className = 'message-item';
    div.innerHTML = `
        <div class="message-time">${new Date(msg.timestamp).toLocaleString('es')}</div>
        <div class="message-text">${msg.text}</div>
    `;
    messagesBox.appendChild(div);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    if (playSound && soundEnabled) messageSound.play().catch(() => { });
}
