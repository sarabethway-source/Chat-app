// Near the top of the file, outside any function, add:
let today = new Date().toDateString();

const socket = io();

let username = '';
let isAdmin = false;
let adminCode = '';
let currentChat = 'public'; // 'public' or username for DM
let onlineUsers = [];
let privateChats = {}; // Store private messages for each user

const usernameInput = document.getElementById('usernameInput');
const usernameWrapper = document.getElementById('usernameWrapper');
const usernameDisplay = document.getElementById('usernameDisplay');
const currentUsernameSpan = document.getElementById('currentUsername');
const changeNameButton = document.getElementById('changeNameButton');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');
const messagesContainer = document.getElementById('messages');
const adminButton = document.getElementById('adminButton');
const adminPanel = document.getElementById('adminPanel');
const adminCodeInput = document.getElementById('adminCodeInput');
const adminLoginButton = document.getElementById('adminLoginButton');
const adminCancelButton = document.getElementById('adminCancelButton');
const clearAllButton = document.getElementById('clearAllButton');
const userList = document.getElementById('userList');
const chatTitle = document.getElementById('chatTitle');
const chatSubtitle = document.getElementById('chatSubtitle');

// Check if username is stored in localStorage
const storedUsername = localStorage.getItem('chatUsername');
if (storedUsername) {
    username = storedUsername;
    setUsername(username);
}

// Check if admin status is stored
const storedAdmin = localStorage.getItem('chatAdmin');
const storedAdminCode = localStorage.getItem('chatAdminCode');
if (storedAdmin === 'true' && storedAdminCode) {
    adminCode = storedAdminCode;
    socket.emit('admin login', adminCode);
    clearAllButton.style.display = 'flex';
    adminButton.style.background = 'linear-gradient(135deg, #ffd700 0%, #ffed4e 100%)';
    adminButton.style.color = '#2d3748';
    adminButton.style.borderColor = '#ffd700';
    isAdmin = true;
}

// Request notification permission
let notificationsEnabled = false;
if ('Notification' in window) {
    if (Notification.permission === 'granted') {
        notificationsEnabled = true;
    } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
            notificationsEnabled = permission === 'granted';
        });
    }
}

function setUsername(name) {
    username = name;
    localStorage.setItem('chatUsername', username);
    usernameWrapper.style.display = 'none';
    usernameDisplay.classList.add('active');
    currentUsernameSpan.textContent = username;
    if (isAdmin) {
        currentUsernameSpan.innerHTML = username + ' <span class="admin-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/></svg>Admin</span>';
    }
    messageInput.disabled = false;
    sendButton.disabled = false;
    messageInput.focus();
    
    // Notify server that user joined
    socket.emit('user joined', username);
}

// Handle username input
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && usernameInput.value.trim()) {
        setUsername(usernameInput.value.trim());
    }
});

// Handle name change
changeNameButton.addEventListener('click', () => {
    usernameDisplay.classList.remove('active');
    usernameWrapper.style.display = 'flex';
    usernameInput.value = '';
    usernameInput.focus();
});

// Admin panel toggle
adminButton.addEventListener('click', () => {
    adminPanel.classList.toggle('active');
    if (adminPanel.classList.contains('active')) {
        adminCodeInput.focus();
    }
});

adminCancelButton.addEventListener('click', () => {
    adminPanel.classList.remove('active');
    adminCodeInput.value = '';
});

// Admin login
adminLoginButton.addEventListener('click', () => {
    const code = adminCodeInput.value.trim();
    if (code) {
        socket.emit('admin login', code);
    }
});

adminCodeInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const code = adminCodeInput.value.trim();
        if (code) {
            socket.emit('admin login', code);
        }
    }
});

// Handle admin login result
socket.on('admin login result', (result) => {
    if (result.success) {
        isAdmin = true;
        adminCode = adminCodeInput.value.trim();
        localStorage.setItem('chatAdmin', 'true');
        localStorage.setItem('chatAdminCode', adminCode);
        adminPanel.classList.remove('active');
        adminCodeInput.value = '';
        adminButton.style.background = 'linear-gradient(135deg, #ffd700 0%, #ffed4e 100%)';
        adminButton.style.color = '#2d3748';
        adminButton.style.borderColor = '#ffd700';
        clearAllButton.style.display = 'flex';
        
        // Show edit updates button
        const editUpdatesBtn = document.getElementById('editUpdatesBtn');
        if (editUpdatesBtn) editUpdatesBtn.style.display = 'flex';
        
        // Show add reminder button
        const addReminderBtn = document.getElementById('addReminderBtn');
        if (addReminderBtn) addReminderBtn.style.display = 'flex';
        
        if (username) {
            setUsername(username);
        }
        alert('Admin access granted!');
    } else {
        alert('Invalid admin code');
        adminCodeInput.value = '';
    }
});

// Handle clear all messages
clearAllButton.addEventListener('click', () => {
    if (confirm('Are you sure you want to delete ALL messages? This cannot be undone!')) {
        socket.emit('clear all messages', { adminCode });
    }
});

// Handle all messages cleared event
socket.on('all messages cleared', () => {
    if (currentChat === 'public') {
        const messages = messagesContainer.querySelectorAll('.message');
        messages.forEach(msg => {
            msg.style.opacity = '0';
            msg.style.transform = 'scale(0.8)';
            setTimeout(() => msg.remove(), 300);
        });
        
        setTimeout(() => {
            if (messagesContainer.querySelectorAll('.message').length === 0) {
                showWelcomeMessage();
            }
        }, 350);
    }
});

// Handle message input
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && messageInput.value.trim()) {
        sendMessage();
    }
});

sendButton.addEventListener('click', () => {
    sendMessage();
});

function sendMessage() {
    const message = messageInput.value.trim();
    if (message && username) {
        const messageData = {
            username: username,
            message: message
        };
        
        // Add reply data if replying
        if (currentReplyTo) {
            messageData.replyTo = currentReplyTo;
        }
        
        if (currentChat === 'public') {
            socket.emit('chat message', messageData);
        } else {
            // Send private message
            socket.emit('private message', {
                from: username,
                to: currentChat,
                message: message,
                replyTo: currentReplyTo
            });
        }
        
        messageInput.value = '';
        cancelReply();
    }
}

// Receive message history
socket.on('message history', (messages) => {
    const welcomeMsg = messagesContainer.querySelector('.welcome-message');
    if (welcomeMsg && messages.length > 0) {
        welcomeMsg.remove();
    }
    
    messages.forEach(data => {
        displayMessage(data, 'public');
    });
});

// Receive new public messages
socket.on('chat message', (data) => {
    const welcomeMsg = messagesContainer.querySelector('.welcome-message');
    if (welcomeMsg) {
        welcomeMsg.remove();
    }
    
    if (currentChat === 'public') {
        displayMessage(data, 'public');
    }
    
    // Show notification if not focused on this chat or tab is hidden
    if (data.username !== username && (currentChat !== 'public' || document.hidden)) {
        showNotification(data.username, data.message, 'public');
    }
});

// Receive private messages
socket.on('private message', (data) => {
    const chatWith = data.from === username ? data.to : data.from;
    
    if (!privateChats[chatWith]) {
        privateChats[chatWith] = [];
    }
    privateChats[chatWith].push(data);
    
    if (currentChat === chatWith) {
        displayMessage(data, 'private');
    } else {
        // Show unread indicator
        updateUnreadIndicator(chatWith);
    }
    
    // Show notification for private messages from others
    if (data.from !== username) {
        showNotification(data.from, data.message, 'private');
    }
});

// Receive private message history
socket.on('private history', (data) => {
    privateChats[data.chatWith] = data.messages;
    if (currentChat === data.chatWith) {
        messagesContainer.innerHTML = '';
        data.messages.forEach(msg => displayMessage(msg, 'private'));
    }
});

// Update user list
socket.on('users update', (users) => {
    onlineUsers = users.filter(u => u.username !== username);
    updateUserList();
});

function updateUserList() {
    // Keep the public chat item
    const publicItem = userList.querySelector('[data-chat="public"]');
    userList.innerHTML = '';
    userList.appendChild(publicItem);
    
    // Add online users
    onlineUsers.forEach(user => {
        const userItem = document.createElement('div');
        userItem.className = 'user-item';
        userItem.dataset.chat = user.username;
        
        const unread = privateChats[user.username] && privateChats[user.username].some(m => m.unread);
        
        userItem.innerHTML = `
            <div class="user-avatar">${user.username.charAt(0).toUpperCase()}</div>
            <div class="user-badge"></div>
            <div class="user-info">
                <div class="user-name">${user.username}</div>
                <div class="user-status">Online</div>
            </div>
            ${unread ? '<span class="unread-indicator">●</span>' : ''}
            ${isAdmin ? `<button class="kick-button" onclick="kickUser('${user.username}'); event.stopPropagation();">Remove</button>` : ''}
        `;
        
        userItem.addEventListener('click', () => switchChat(user.username));
        userList.appendChild(userItem);
    });
}

function kickUser(targetUsername) {
    if (confirm(`Remove ${targetUsername} from the chat?`)) {
        socket.emit('kick user', { username: targetUsername, adminCode });
    }
}

// Handle being kicked
socket.on('kicked', (data) => {
    alert(`You have been removed from the chat by an admin.\nReason: ${data.reason}`);
    // Clear localStorage
    localStorage.removeItem('chatUsername');
    localStorage.removeItem('chatAdmin');
    localStorage.removeItem('chatAdminCode');
    // Reload page
    window.location.reload();
});

function switchChat(chatName) {
    currentChat = chatName;
    
    // Clear unread indicator for this chat
    const userItem = userList.querySelector(`[data-chat="${chatName}"]`);
    if (userItem) {
        const unreadIndicator = userItem.querySelector('.unread-indicator');
        if (unreadIndicator) {
            unreadIndicator.remove();
        }
    }
    
    // Update active state in user list
    document.querySelectorAll('.user-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.chat === chatName) {
            item.classList.add('active');
        }
    });
    
    // Update title
    if (chatName === 'public') {
        chatTitle.textContent = 'Student Hub';
        chatSubtitle.textContent = 'Anyone with the link can join';
        clearAllButton.style.display = isAdmin ? 'flex' : 'none';
    } else {
        chatTitle.textContent = chatName;
        chatSubtitle.textContent = 'Private conversation';
        clearAllButton.style.display = 'none';
        
        // Request private message history
        if (!privateChats[chatName]) {
            socket.emit('request private history', { user1: username, user2: chatName });
        }
    }
    
    // Clear and reload messages
    messagesContainer.innerHTML = '';
    
    if (chatName === 'public') {
        // Public messages are automatically loaded
        socket.emit('message history');
    } else {
        // Load private messages
        if (privateChats[chatName]) {
            privateChats[chatName].forEach(msg => displayMessage(msg, 'private'));
        } else {
            showWelcomeMessage('Start a conversation with ' + chatName);
        }
    }
}

function displayMessage(data, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message';
    messageDiv.dataset.messageId = data.id;
    
    // Message actions (appear on hover)
    const messageActions = document.createElement('div');
    messageActions.className = 'message-actions';
    messageActions.innerHTML = `
        <button class="message-action-btn" onclick="showReactionPicker(${data.id}); event.stopPropagation();">
            <svg viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
                <path d="M8 14C8 14 9.5 16 12 16C14.5 16 16 14 16 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <circle cx="8" cy="9" r="1.5" fill="currentColor"/>
                <circle cx="16" cy="9" r="1.5" fill="currentColor"/>
            </svg>
            <span style="font-size: 16px;">+</span>
        </button>
        <button class="message-action-btn" onclick="replyToMessage(${data.id}, '${data.username || data.from}', '${data.message.replace(/'/g, "\\'")}'); event.stopPropagation();">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M9 17L4 12L9 7M4 12H20" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </button>
    `;
    messageDiv.appendChild(messageActions);
    
    const messageHeader = document.createElement('div');
    messageHeader.className = 'message-header';
    
    const usernameSpan = document.createElement('span');
    usernameSpan.className = 'message-username';
    
    if (type === 'private') {
        usernameSpan.textContent = data.from === username ? 'You' : data.from;
    } else {
        usernameSpan.textContent = data.username;
    }
    
    const timeSpan = document.createElement('span');
    timeSpan.className = 'message-time';
    timeSpan.textContent = formatTime(data.timestamp);
    
    messageHeader.appendChild(usernameSpan);
    messageHeader.appendChild(timeSpan);
    
    messageDiv.appendChild(messageHeader);
    
    // Reply preview if this is a reply (show before the main message)
    if (data.replyTo) {
        const replyPreview = document.createElement('div');
        replyPreview.className = 'reply-preview';
        replyPreview.innerHTML = `
            <div class="reply-preview-name">↩️ ${data.replyTo.username}</div>
            <div class="reply-preview-text">${data.replyTo.message}</div>
        `;
        messageDiv.appendChild(replyPreview);
    }
    
    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';
    
    const messageText = document.createElement('span');
    messageText.className = 'message-text';
    messageText.textContent = data.message;
    messageContent.appendChild(messageText);
    
    // Check if this is a game message and make it clickable
    makeGameClickable(messageContent, data.message);
    
    // Add delete button for admins in public chat
    if (isAdmin && type === 'public') {
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-button';
        deleteBtn.textContent = 'Delete';
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            deleteMessage(data.id);
        };
        messageContent.appendChild(deleteBtn);
    }
    
    messageDiv.appendChild(messageContent);
    
    // Add reactions if any
    if (data.reactions && Object.keys(data.reactions).length > 0) {
        const reactionsDiv = document.createElement('div');
        reactionsDiv.className = 'message-reactions';
        reactionsDiv.dataset.messageId = data.id;
        updateReactionsDisplay(reactionsDiv, data.reactions);
        messageDiv.appendChild(reactionsDiv);
    }
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function deleteMessage(messageId) {
    if (confirm('Delete this message?')) {
        socket.emit('delete message', { messageId, adminCode });
    }
}

// Handle message deletion
socket.on('message deleted', (data) => {
    const messageDiv = document.querySelector(`[data-message-id="${data.messageId}"]`);
    if (messageDiv) {
        messageDiv.style.opacity = '0';
        messageDiv.style.transform = 'scale(0.8)';
        setTimeout(() => messageDiv.remove(), 300);
    }
});

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) {
        return 'just now';
    }
    
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes}m ago`;
    }
    
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    }
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function showWelcomeMessage(customText) {
    const welcomeMsg = document.createElement('div');
    welcomeMsg.className = 'welcome-message';
    welcomeMsg.innerHTML = `
        <div class="welcome-icon">🏠</div>
        <h2>${customText || 'Welcome to the Student Hub'}</h2>
        <p>${customText ? 'Send a message to get started' : 'Share this link to invite others to chat'}</p>
    `;
    messagesContainer.appendChild(welcomeMsg);
}

function updateUnreadIndicator(chatWith) {
    const userItem = userList.querySelector(`[data-chat="${chatWith}"]`);
    if (userItem && !userItem.querySelector('.unread-indicator')) {
        const indicator = document.createElement('span');
        indicator.className = 'unread-indicator';
        indicator.textContent = '●';
        userItem.appendChild(indicator);
    }
}

function showNotification(sender, message, type) {
    if (!notificationsEnabled) return;
    
    const title = type === 'private' ? `💬 ${sender} (Private)` : `💬 ${sender}`;
    const body = message.length > 100 ? message.substring(0, 100) + '...' : message;
    
    // Play notification sound
    playNotificationSound();
    
    // Create notification
    const notification = new Notification(title, {
        body: body,
        icon: '💬',
        badge: '💬',
        tag: type === 'private' ? `dm-${sender}` : 'public-chat',
        requireInteraction: false,
        silent: false
    });
    
    // Click notification to focus window and switch to that chat
    notification.onclick = () => {
        window.focus();
        if (type === 'private') {
            switchChat(sender);
        } else {
            switchChat('public');
        }
        notification.close();
    };
    
    // Auto close after 5 seconds
    setTimeout(() => notification.close(), 5000);
}

function playNotificationSound() {
    // Create a simple notification sound using Web Audio API
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
    } catch (e) {
        // Silently fail if audio can't play
    }
}

// Initialize public chat on click
document.querySelector('[data-chat="public"]').addEventListener('click', () => {
    switchChat('public');
});

// ============ CUSTOMIZATION FEATURES ============

// PATCH: Settings diagnostics
function settingsLog(...args) {
    console.log('[Settings]', ...args);
}
const settingsButton = document.getElementById('settingsButton');
const settingsPanel = document.getElementById('settingsPanel');
const closeSettings = document.getElementById('closeSettings');
if (!settingsButton) settingsLog('Missing #settingsButton');
if (!settingsPanel) settingsLog('Missing #settingsPanel');
if (!closeSettings) settingsLog('Missing #closeSettings');
settingsLog('Script ready for panel listeners');
if (settingsButton && settingsPanel) {
    settingsButton.addEventListener('click', () => {
        settingsLog('Opening settings panel');
        settingsPanel.classList.toggle('active');
    });
}
if (closeSettings && settingsPanel) {
    closeSettings.addEventListener('click', () => {
        settingsLog('Closing settings panel');
        settingsPanel.classList.remove('active');
    });
}

const profilePicInput = document.getElementById('profilePicInput');
const currentProfilePic = document.getElementById('currentProfilePic');
const profilePicPreview = document.getElementById('profilePicPreview');
const clearProfilePic = document.getElementById('clearProfilePic');
const bgImageInput = document.getElementById('bgImageInput');
const clearBg = document.getElementById('clearBg');
const bgChatName = document.getElementById('bgChatName');

// Load saved customizations
let customSettings = JSON.parse(localStorage.getItem('chatCustomSettings')) || {
    theme: 'blue',
    profilePic: null,
    backgrounds: {}
};

// Apply saved settings on load
applySavedSettings();

function applySavedSettings() {
    // Apply theme
    applyTheme(customSettings.theme);
    document.querySelector(`.color-option[data-theme="${customSettings.theme}"]`)?.classList.add('active');
    
    // Apply profile pic
    if (customSettings.profilePic) {
        currentProfilePic.style.backgroundImage = `url(${customSettings.profilePic})`;
        profilePicPreview.style.display = 'none';
        updateAllAvatars();
    } else if (username) {
        profilePicPreview.textContent = username.charAt(0).toUpperCase();
    }
    
    // Apply background for current chat
    applyBackground(currentChat);
}

// Settings panel toggle
settingsButton.addEventListener('click', () => {
    settingsPanel.classList.toggle('active');
    bgChatName.textContent = currentChat === 'public' ? 'Public Chat' : currentChat;
    
    // Update username display in settings
    const settingsUsername = document.getElementById('settingsUsername');
    if (settingsUsername && username) {
        settingsUsername.textContent = username;
    }
});

closeSettings.addEventListener('click', () => {
    settingsPanel.classList.remove('active');
});

// Change name from settings
const changeNameFromSettings = document.getElementById('changeNameFromSettings');
if (changeNameFromSettings) {
    changeNameFromSettings.addEventListener('click', () => {
        const newName = prompt('Enter your new name:', username);
        if (newName && newName.trim()) {
            const oldName = username;
            setUsername(newName.trim());
            
            // Update display in settings
            const settingsUsername = document.getElementById('settingsUsername');
            if (settingsUsername) {
                settingsUsername.textContent = newName.trim();
            }
            
            // Notify users of name change
            socket.emit('chat message', {
                username: 'System',
                message: `${oldName} changed their name to ${newName.trim()}`
            });
        }
    });
}

// Profile picture upload
profilePicInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
            const imageData = event.target.result;
            customSettings.profilePic = imageData;
            currentProfilePic.style.backgroundImage = `url(${imageData})`;
            profilePicPreview.style.display = 'none';
            saveSettings();
            updateAllAvatars();
        };
        reader.readAsDataURL(file);
    }
});

clearProfilePic.addEventListener('click', () => {
    customSettings.profilePic = null;
    currentProfilePic.style.backgroundImage = '';
    profilePicPreview.style.display = 'flex';
    profilePicPreview.textContent = username ? username.charAt(0).toUpperCase() : '?';
    saveSettings();
    updateAllAvatars();
});

function updateAllAvatars() {
    // Update avatars in user list
    const myUserItem = Array.from(document.querySelectorAll('.user-item')).find(
        item => item.querySelector('.user-name')?.textContent === username
    );
    if (myUserItem) {
        const avatar = myUserItem.querySelector('.user-avatar');
        if (customSettings.profilePic) {
            avatar.style.backgroundImage = `url(${customSettings.profilePic})`;
            avatar.style.backgroundSize = 'cover';
            avatar.textContent = '';
        }
    }
}

// Theme colors
document.querySelectorAll('.color-option').forEach(option => {
    option.addEventListener('click', () => {
        const theme = option.dataset.theme;
        document.querySelectorAll('.color-option').forEach(opt => opt.classList.remove('active'));
        option.classList.add('active');
        customSettings.theme = theme;
        applyTheme(theme);
        saveSettings();
    });
});

function applyTheme(theme) {
    const themes = {
        blue: { primary: '#7db3e8', secondary: '#a8d5ff', light: 'rgba(125, 179, 232, 0.2)' },
        purple: { primary: '#b794f6', secondary: '#d4b5ff', light: 'rgba(183, 148, 246, 0.2)' },
        green: { primary: '#6ee7b7', secondary: '#a7f3d0', light: 'rgba(110, 231, 183, 0.2)' },
        pink: { primary: '#f9a8d4', secondary: '#fcc9e5', light: 'rgba(249, 168, 212, 0.2)' },
        orange: { primary: '#fbbf24', secondary: '#fde68a', light: 'rgba(251, 191, 36, 0.2)' },
        red: { primary: '#fca5a5', secondary: '#fecaca', light: 'rgba(252, 165, 165, 0.2)' }
    };
    
    const colors = themes[theme];
    document.documentElement.style.setProperty('--theme-primary', colors.primary);
    document.documentElement.style.setProperty('--theme-secondary', colors.secondary);
    document.documentElement.style.setProperty('--theme-light', colors.light);
    
    // Update button colors
    document.querySelectorAll('button:not(.kick-button):not(.delete-button):not(.clear-btn):not(.cancel-btn):not(.close-btn):not(.bg-btn):not(.upload-btn)').forEach(btn => {
        if (!btn.classList.contains('icon-button') && !btn.classList.contains('text-button')) {
            btn.style.background = `linear-gradient(135deg, ${colors.primary} 0%, ${colors.secondary} 100%)`;
        }
    });
    
    // Update message bubbles
    document.querySelectorAll('.message-content').forEach(msg => {
        msg.style.background = colors.light;
        msg.style.borderColor = colors.light;
    });
    
    // Update user avatars
    document.querySelectorAll('.user-avatar').forEach(avatar => {
        if (!avatar.style.backgroundImage) {
            avatar.style.background = `linear-gradient(135deg, ${colors.primary} 0%, ${colors.secondary} 100%)`;
        }
    });
}

// Background customization
document.querySelectorAll('.bg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const bg = btn.dataset.bg;
        document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        customSettings.backgrounds[currentChat] = { type: 'preset', value: bg };
        applyBackground(currentChat);
        saveSettings();
    });
});

bgImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
            const imageData = event.target.result;
            customSettings.backgrounds[currentChat] = { type: 'image', value: imageData };
            applyBackground(currentChat);
            saveSettings();
        };
        reader.readAsDataURL(file);
    }
});

clearBg.addEventListener('click', () => {
    delete customSettings.backgrounds[currentChat];
    applyBackground(currentChat);
    saveSettings();
    document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
});

function applyBackground(chatName) {
    const bg = customSettings.backgrounds[chatName];
    const container = messagesContainer;
    
    if (!bg) {
        // Default
        container.style.background = '';
        container.style.backgroundImage = '';
        return;
    }
    
    if (bg.type === 'image') {
        container.style.backgroundImage = `url(${bg.value})`;
        container.style.backgroundSize = 'cover';
        container.style.backgroundPosition = 'center';
        container.style.backgroundAttachment = 'local';
    } else if (bg.type === 'preset') {
        container.style.backgroundImage = '';
        switch(bg.value) {
            case 'gradient1':
                container.style.background = 'linear-gradient(135deg, #e0c3fc 0%, #f3e7ff 100%)';
                break;
            case 'gradient2':
                container.style.background = 'linear-gradient(135deg, #ffdee9 0%, #fff5f7 100%)';
                break;
            case 'gradient3':
                container.style.background = 'linear-gradient(135deg, #d9f3ff 0%, #f0f9ff 100%)';
                break;
            case 'pattern':
                container.style.background = '#fff9f0';
                container.style.backgroundImage = `
                    radial-gradient(circle at 20px 20px, #ffc0cb40 2px, transparent 2px),
                    radial-gradient(circle at 60px 60px, #b794f640 2px, transparent 2px),
                    radial-gradient(circle at 40px 80px, #a8d5ff40 2px, transparent 2px)
                `;
                container.style.backgroundSize = '100px 100px, 100px 100px, 100px 100px';
                container.style.backgroundPosition = '0 0, 0 0, 0 0';
                break;
            default:
                container.style.background = '';
        }
    }
}

function saveSettings() {
    localStorage.setItem('chatCustomSettings', JSON.stringify(customSettings));
}

// Update background indicator when switching chats
const originalSwitchChat = switchChat;
switchChat = function(chatName) {
    originalSwitchChat.call(this, chatName);
    bgChatName.textContent = chatName === 'public' ? 'Public Chat' : chatName;
    applyBackground(chatName);
    
    // Update active background button
    document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
    const currentBg = customSettings.backgrounds[chatName];
    if (currentBg && currentBg.type === 'preset') {
        document.querySelector(`.bg-btn[data-bg="${currentBg.value}"]`)?.classList.add('active');
    }
};

// ============ MESSAGE REACTIONS & REPLIES ============

let currentReplyTo = null;
const quickReactionEmojis = ['❤️', '😂', '👍', '🎉', '😍', '🔥'];

window.showReactionPicker = function(messageId) {
    // Remove any existing reaction pickers
    document.querySelectorAll('.quick-reactions').forEach(picker => picker.remove());
    
    const messageDiv = document.querySelector(`[data-message-id="${messageId}"]`);
    if (!messageDiv) return;
    
    const reactionPicker = document.createElement('div');
    reactionPicker.className = 'quick-reactions active';
    
    quickReactionEmojis.forEach(emoji => {
        const btn = document.createElement('button');
        btn.className = 'quick-reaction-btn';
        btn.textContent = emoji;
        btn.onclick = (e) => {
            e.stopPropagation();
            addReaction(messageId, emoji);
            reactionPicker.remove();
        };
        reactionPicker.appendChild(btn);
    });
    
    messageDiv.appendChild(reactionPicker);
    
    // Close on click outside
    setTimeout(() => {
        document.addEventListener('click', function closeReactions() {
            reactionPicker.remove();
            document.removeEventListener('click', closeReactions);
        });
    }, 100);
};

function addReaction(messageId, emoji) {
    socket.emit('add reaction', {
        messageId: messageId,
        emoji: emoji,
        username: username,
        chat: currentChat
    });
}

window.replyToMessage = function(messageId, messageUsername, messageText) {
    currentReplyTo = {
        id: messageId,
        username: messageUsername,
        message: messageText.substring(0, 50)
    };
    
    // Show reply preview above input
    let replyBanner = document.getElementById('replyBanner');
    if (!replyBanner) {
        replyBanner = document.createElement('div');
        replyBanner.id = 'replyBanner';
        replyBanner.style.cssText = 'background: rgba(125, 179, 232, 0.1); border-left: 3px solid #7db3e8; padding: 8px 12px; margin-bottom: 12px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center;';
        messageInput.parentElement.parentElement.insertBefore(replyBanner, messageInput.parentElement);
    }
    
    replyBanner.innerHTML = `
        <div>
            <div style="color: #5b8fd1; font-weight: 600; font-size: 12px;">Replying to ${messageUsername}</div>
            <div style="color: #718096; font-size: 12px;">${messageText.substring(0, 50)}${messageText.length > 50 ? '...' : ''}</div>
        </div>
        <button onclick="cancelReply()" style="background: transparent; border: none; color: #718096; cursor: pointer; font-size: 20px; padding: 4px;">×</button>
    `;
    
    messageInput.focus();
};

window.cancelReply = function() {
    currentReplyTo = null;
    const replyBanner = document.getElementById('replyBanner');
    if (replyBanner) replyBanner.remove();
};

function updateReactionsDisplay(reactionsDiv, reactions) {
    reactionsDiv.innerHTML = '';
    const messageId = reactionsDiv.dataset.messageId;
    
    Object.entries(reactions).forEach(([emoji, users]) => {
        if (users.length > 0) {
            const bubble = document.createElement('div');
            bubble.className = 'reaction-bubble' + (users.includes(username) ? ' mine' : '');
            bubble.innerHTML = `
                <span class="reaction-emoji">${emoji}</span>
                <span class="reaction-count">${users.length}</span>
            `;
            
            // Make clickable to add/remove reaction
            bubble.addEventListener('click', (e) => {
                e.stopPropagation();
                addReaction(messageId, emoji);
            });
            
            // Show tooltip on hover
            bubble.title = users.includes(username) ? 'Click to remove your reaction' : 'Click to react';
            
            reactionsDiv.appendChild(bubble);
        }
    });
}

// ============ EMOJI PICKER ============

const emojiButton = document.getElementById('emojiButton');
const emojiPicker = document.getElementById('emojiPicker');
const emojiPickerContent = document.getElementById('emojiPickerContent');

const emojiCategories = {
    smileys: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐'],
    animals: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞'],
    food: ['🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬', '🌶️', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🌭', '🍔', '🍟', '🍕', '🥪', '🥙', '🌮', '🌯', '🥗', '🥘', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥', '🥠', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦', '🥧', '🧁', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰', '🥜'],
    activities: ['⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '🥍', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹', '🛼', '🛷', '⛸️', '🥌'],
    objects: ['💡', '🔦', '🕯️', '🪔', '🧯', '🛢️', '💸', '💵', '💴', '💶', '💷', '🪙', '💰', '💳', '💎', '⚖️', '🪜', '🧰', '🔧', '🔨', '⚒️', '🛠️', '⛏️', '🪚', '🔩', '⚙️', '🪤', '🧱', '⛓️', '🧲', '🔫', '💣'],
    symbols: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️', '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐', '⛎', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️', '📴', '📳', '🈶', '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘', '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️', '⚠️', '🚸', '🔱', '⚜️', '🔰', '♻️', '✅', '🈯', '💹', '❇️', '✳️', '❎', '🌐', '💠', '➿', '🌀', '✔️', '☑️', '🔘', '🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪', '🟤', '🔺', '🔻', '🔸', '🔹', '🔶', '🔷', '🔳', '🔲', '▪️', '▫️', '◾', '◽', '◼️', '◻️', '🟥', '🟧', '🟨', '🟩', '🟦', '🟪', '⬛', '⬜', '🟫']
};

// Emoji picker toggle
emojiButton.addEventListener('click', (e) => {
    e.stopPropagation();
    emojiPicker.classList.toggle('active');
    if (emojiPicker.classList.contains('active')) {
        showEmojiCategory('smileys');
    }
});

// Close emoji picker when clicking outside
document.addEventListener('click', (e) => {
    if (!emojiPicker.contains(e.target) && e.target !== emojiButton) {
        emojiPicker.classList.remove('active');
    }
});

// Category switching
document.querySelectorAll('.emoji-category').forEach(cat => {
    cat.addEventListener('click', () => {
        document.querySelectorAll('.emoji-category').forEach(c => c.classList.remove('active'));
        cat.classList.add('active');
        showEmojiCategory(cat.dataset.category);
    });
});

function showEmojiCategory(category) {
    const emojis = emojiCategories[category];
    emojiPickerContent.innerHTML = '';
    
    emojis.forEach(emoji => {
        const emojiItem = document.createElement('div');
        emojiItem.className = 'emoji-item';
        emojiItem.textContent = emoji;
        emojiItem.addEventListener('click', () => {
            insertEmoji(emoji);
        });
        emojiPickerContent.appendChild(emojiItem);
    });
}

function insertEmoji(emoji) {
    const input = messageInput;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const text = input.value;
    
    input.value = text.substring(0, start) + emoji + text.substring(end);
    input.focus();
    
    // Set cursor position after emoji
    const newPos = start + emoji.length;
    input.setSelectionRange(newPos, newPos);
}

// ============ MINI GAMES FEATURE ============

const gamesButton = document.getElementById('gamesButton');
const gamesMenu = document.getElementById('gamesMenu');
const closeGames = document.getElementById('closeGames');
const plusMenuTitle = document.getElementById('plusMenuTitle');
const plusMenuList = document.getElementById('plusMenuList');
const pollModal = document.getElementById('pollModal');
const closePollModal = document.getElementById('closePollModal');
const pollQuestion = document.getElementById('pollQuestion');
const pollOptionsContainer = document.getElementById('pollOptionsContainer');
const addPollOption = document.getElementById('addPollOption');
const sendPoll = document.getElementById('sendPoll');
const wordleWordModal = document.getElementById('wordleWordModal');
const closeWordleWordModal = document.getElementById('closeWordleWordModal');
const wordleWordInput = document.getElementById('wordleWordInput');
const sendWordleWord = document.getElementById('sendWordleWord');

const numberEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
let pendingWordleGameType = null;

// Toggle games menu
gamesButton.addEventListener('click', (e) => {
    e.stopPropagation();
    updatePlusMenu();
    gamesMenu.classList.toggle('active');
});

function updatePlusMenu() {
    if (currentChat === 'public') {
        // Show poll option
        plusMenuTitle.textContent = '📊 Quick Actions';
        plusMenuList.innerHTML = `
            <button class="game-option" onclick="openPollCreator()">
                <span class="game-icon">📊</span>
                <div class="game-info">
                    <div class="game-name">Create Poll</div>
                    <div class="game-desc">Ask everyone a question</div>
                </div>
            </button>
        `;
    } else {
        // Show games menu
        plusMenuTitle.textContent = '🎮 Mini Games';
        plusMenuList.innerHTML = `
            <button class="game-option" data-game="connect4">
                <span class="game-icon">🔴</span>
                <div class="game-info">
                    <div class="game-name">Connect 4</div>
                    <div class="game-desc">Drop & connect!</div>
                </div>
            </button>
            <button class="game-option" data-game="wordle">
                <span class="game-icon">🟩</span>
                <div class="game-info">
                    <div class="game-name">Wordle</div>
                    <div class="game-desc">Guess the 5-letter word!</div>
                </div>
            </button>
        `;
        
        // Re-attach game option handlers
        document.querySelectorAll('.game-option[data-game]').forEach(option => {
            option.addEventListener('click', () => {
                const gameType = option.dataset.game;
                
                if (gameType === 'wordle') {
                    // Show pretty modal for wordle word input
                    gamesMenu.classList.remove('active');
                    wordleWordModal.classList.add('active');
                    wordleWordInput.focus();
                } else {
                    const gameMessage = generateGameMessage(gameType);
                    
                    if (gameMessage) {
                        socket.emit('private message', {
                            from: username,
                            to: currentChat,
                            message: gameMessage
                        });
                        gamesMenu.classList.remove('active');
                    }
                }
            });
        });
    }
}

closeGames.addEventListener('click', () => {
    gamesMenu.classList.remove('active');
});

// Close menu when clicking outside
document.addEventListener('click', (e) => {
    if (!gamesMenu.contains(e.target) && e.target !== gamesButton) {
        gamesMenu.classList.remove('active');
    }
});

// Wordle Word Modal Handlers
closeWordleWordModal.addEventListener('click', () => {
    wordleWordModal.classList.remove('active');
    wordleWordInput.value = '';
});

wordleWordModal.addEventListener('click', (e) => {
    if (e.target === wordleWordModal) {
        wordleWordModal.classList.remove('active');
        wordleWordInput.value = '';
    }
});

sendWordleWord.addEventListener('click', () => {
    const word = wordleWordInput.value.toUpperCase().trim();
    
    if (word.length !== 5) {
        alert('Please enter exactly 5 letters!');
        return;
    }
    
    if (!/^[A-Z]+$/.test(word)) {
        alert('Please use only letters!');
        return;
    }
    
    const gameMessage = generateGameMessage('wordle', word);
    
    if (gameMessage) {
        socket.emit('private message', {
            from: username,
            to: currentChat,
            message: gameMessage
        });
        wordleWordModal.classList.remove('active');
        wordleWordInput.value = '';
    }
});

wordleWordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendWordleWord.click();
    }
});

// Poll Modal Handlers
closePollModal.addEventListener('click', () => {
    pollModal.classList.remove('active');
});

pollModal.addEventListener('click', (e) => {
    if (e.target === pollModal) {
        pollModal.classList.remove('active');
    }
});

window.openPollCreator = function() {
    gamesMenu.classList.remove('active');
    pollModal.classList.add('active');
    pollQuestion.focus();
};

// Add poll option
addPollOption.addEventListener('click', () => {
    const currentOptions = pollOptionsContainer.querySelectorAll('.poll-option-row').length;
    if (currentOptions >= 10) {
        alert('Maximum 10 options allowed!');
        return;
    }
    
    const optionRow = document.createElement('div');
    optionRow.className = 'poll-option-row';
    optionRow.innerHTML = `
        <span class="option-number">${numberEmojis[currentOptions]}</span>
        <input type="text" class="poll-option-input" placeholder="Option ${currentOptions + 1}" maxlength="100">
        <button class="remove-option-btn" onclick="removeOption(this)">✕</button>
    `;
    pollOptionsContainer.appendChild(optionRow);
});

window.removeOption = function(btn) {
    const row = btn.closest('.poll-option-row');
    const allRows = pollOptionsContainer.querySelectorAll('.poll-option-row');
    
    if (allRows.length <= 2) {
        alert('Poll must have at least 2 options!');
        return;
    }
    
    row.remove();
    
    // Renumber remaining options
    const rows = pollOptionsContainer.querySelectorAll('.poll-option-row');
    rows.forEach((row, index) => {
        row.querySelector('.option-number').textContent = numberEmojis[index];
        row.querySelector('.poll-option-input').placeholder = `Option ${index + 1}`;
    });
};

// Send poll
sendPoll.addEventListener('click', () => {
    const question = pollQuestion.value.trim();
    if (!question) {
        alert('Please enter a poll question!');
        return;
    }
    
    const options = [];
    pollOptionsContainer.querySelectorAll('.poll-option-input').forEach(input => {
        const value = input.value.trim();
        if (value) options.push(value);
    });
    
    if (options.length < 2) {
        alert('Please add at least 2 options!');
        return;
    }
    
    const pollId = Date.now();
    let pollMessage = `📊 POLL: ${question}\n\n[POLL:${pollId}]`;
    
    // Send poll created event to server
    socket.emit('poll created', {
        pollId: pollId,
        question: question,
        options: options
    });
    
    socket.emit('chat message', {
        username: username,
        message: pollMessage
    });
    
    // Reset and close
    pollQuestion.value = '';
    pollOptionsContainer.innerHTML = `
        <div class="poll-option-row">
            <span class="option-number">1️⃣</span>
            <input type="text" class="poll-option-input" placeholder="Option 1" maxlength="100">
        </div>
        <div class="poll-option-row">
            <span class="option-number">2️⃣</span>
            <input type="text" class="poll-option-input" placeholder="Option 2" maxlength="100">
        </div>
    `;
    pollModal.classList.remove('active');
});

// Game data and state
const activeGames = {};

function generateGameMessage(gameType, wordleWord = null) {
    const gameId = Date.now();
    
    if (gameType === 'connect4') {
        const message = `🎮 ${username} invited you to play Connect 4!\n\n🔴 Click to play! 🟡\n\n[GAME:${gameId}:connect4]`;
        
        activeGames[gameId] = {
            type: 'connect4',
            board: Array(42).fill(' '),
            players: {
                '🔴': username,
                '🟡': currentChat
            },
            currentColor: '🔴',
            gameOver: false,
            winner: null
        };
        
        console.log('Created Connect 4 game:', gameId, 'with players:', activeGames[gameId].players);
        
        // Emit game created event
        socket.emit('game created', {
            gameId: gameId,
            gameType: 'connect4',
            gameData: activeGames[gameId],
            opponent: currentChat
        });
        
        return message;
    } else if (gameType === 'wordle') {
        if (!wordleWord) return null;
        
        const message = `🎮 ${username} invited you to play Wordle!\n\n🟩 Click to play!\n\n[GAME:${gameId}:wordle]`;
        
        activeGames[gameId] = {
            type: 'wordle',
            word: wordleWord,
            guesses: [],
            creator: username,
            guesser: currentChat,
            gameOver: false,
            won: false
        };
        
        console.log('Created Wordle game:', gameId);
        
        // Emit game created event
        socket.emit('game created', {
            gameId: gameId,
            gameType: 'wordle',
            gameData: activeGames[gameId],
            opponent: currentChat
        });
        
        return message;
    }
    
    return null;
}

// Game Modal Handlers
const gameModal = document.getElementById('gameModal');
const gameModalTitle = document.getElementById('gameModalTitle');
const gameModalBody = document.getElementById('gameModalBody');
const closeGameModal = document.getElementById('closeGameModal');

closeGameModal.addEventListener('click', () => {
    gameModal.classList.remove('active');
});

// Close modal when clicking outside
gameModal.addEventListener('click', (e) => {
    if (e.target === gameModal) {
        gameModal.classList.remove('active');
    }
});

// Make game/poll messages clickable and interactive
function makeGameClickable(messageElement, messageText) {
    const gameMatch = messageText.match(/\[GAME:(\d+):(\w+)\]/);
    const pollMatch = messageText.match(/\[POLL:(\d+)\]/);
    
    if (gameMatch) {
        const [, gameId, gameType] = gameMatch;
        messageElement.classList.add('game-invitation');
        
        // Clean up the display text
        const textSpan = messageElement.querySelector('.message-text');
        if (textSpan) {
            textSpan.textContent = messageText.replace(/\[GAME:\d+:\w+\]/, '').trim();
        }
        
        messageElement.addEventListener('click', (e) => {
            if (!e.target.classList.contains('delete-button')) {
                openGameModal(parseInt(gameId), gameType);
            }
        });
    } else if (pollMatch) {
        const [, pollId] = pollMatch;
        messageElement.classList.add('poll-card');
        messageElement.dataset.pollId = pollId;
        
        // Request poll data from server
        socket.emit('get poll', { pollId: parseInt(pollId) });
    }
}

// Socket handler for receiving poll data
socket.on('poll data', (data) => {
    const { pollId, question, options, totalVotes } = data;
    renderPollInMessage(pollId, question, options, totalVotes);
});

// Socket handler for poll updates
socket.on('poll update', (data) => {
    const { pollId, options, totalVotes } = data;
    updatePollResults(pollId, options, totalVotes);
});

function renderPollInMessage(pollId, question, options, totalVotes) {
    const messageElement = document.querySelector(`.message-content[data-poll-id="${pollId}"]`);
    if (!messageElement) return;
    
    const textSpan = messageElement.querySelector('.message-text');
    if (!textSpan) return;
    
    let html = `<div class="poll-display">`;
    html += `<div class="poll-question">📊 ${question}</div>`;
    html += `<div class="poll-options-list">`;
    
    options.forEach((option, i) => {
        const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
        html += `
            <button class="poll-vote-btn" onclick="votePoll(${pollId}, ${i}); event.stopPropagation();">
                <div class="poll-option-content">
                    <span class="poll-emoji">${numberEmojis[i]}</span>
                    <span class="poll-text">${option.text}</span>
                    <span class="poll-percentage">${percentage}%</span>
                </div>
                <div class="poll-bar-bg">
                    <div class="poll-bar" style="width: ${percentage}%"></div>
                </div>
            </button>
        `;
    });
    
    html += `</div>`;
    html += `<div class="poll-footer">${totalVotes} vote${totalVotes !== 1 ? 's' : ''}</div>`;
    html += `</div>`;
    
    textSpan.innerHTML = html;
}

function updatePollResults(pollId, options, totalVotes) {
    const messageElement = document.querySelector(`.message-content[data-poll-id="${pollId}"]`);
    if (!messageElement) return;
    
    options.forEach((option, i) => {
        const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
        const pollBtn = messageElement.querySelectorAll('.poll-vote-btn')[i];
        if (pollBtn) {
            pollBtn.querySelector('.poll-percentage').textContent = `${percentage}%`;
            pollBtn.querySelector('.poll-bar').style.width = `${percentage}%`;
        }
    });
    
    const footer = messageElement.querySelector('.poll-footer');
    if (footer) {
        footer.textContent = `${totalVotes} vote${totalVotes !== 1 ? 's' : ''}`;
    }
}

window.votePoll = function(pollId, optionIndex) {
    socket.emit('poll vote', {
        pollId: pollId,
        optionIndex: optionIndex,
        username: username
    });
};

function openGameModal(gameId, gameType) {
    const game = activeGames[gameId];
    if (!game) {
        console.log('Game not found:', gameId);
        return;
    }
    
    console.log('Opening game modal:', gameType, gameId);
    gameModal.classList.add('active');
    
    if (gameType === 'connect4') {
        renderConnect4(gameId, game);
    } else if (gameType === 'wordle') {
        renderWordle(gameId, game);
    }
}

function renderConnect4(gameId, game) {
    gameModalTitle.textContent = '🔴 Connect 4 🟡';
    
    let html = '<div class="game-board">';
    
    // Determine which color the current user is
    let myColor = null;
    if (game.players['🔴'] === username) myColor = '🔴';
    if (game.players['🟡'] === username) myColor = '🟡';
    
    const isMyTurn = myColor === game.currentColor;
    
    if (game.gameOver && game.winner) {
        const winnerName = game.players[game.winner];
        const iWon = game.winner === myColor;
        
        if (iWon) {
            // Show trophy and confetti
            html += '<div class="game-result">';
            html += '<div class="result-icon">🏆</div>';
            html += '<div class="result-message win">You Win!</div>';
            html += '<div class="game-info">🎉 Congratulations! 🎉</div>';
            html += '</div>';
            
            // Trigger confetti
            setTimeout(() => showConfetti(), 100);
        } else {
            // Show X mark
            html += '<div class="game-result">';
            html += '<div class="result-icon">❌</div>';
            html += '<div class="result-message lose">You Lost</div>';
            html += '<div class="game-info">Better luck next time!</div>';
            html += '</div>';
        }
    } else {
        const currentPlayerName = game.players[game.currentColor];
        html += `<div class="game-status">${game.currentColor} ${currentPlayerName}'s turn!</div>`;
        if (!isMyTurn && myColor) {
            html += '<div class="game-info">⏳ Waiting for opponent...</div>';
        }
    }
    
    // Column buttons
    html += '<div style="display: flex; gap: 6px; justify-content: center; margin: 10px 0;">';
    for(let col = 0; col < 7; col++) {
        const disabled = !isMyTurn || game.gameOver;
        html += `<button class="game-button" style="padding: 8px 12px; font-size: 14px; ${disabled ? 'opacity: 0.5; cursor: not-allowed;' : ''}" onclick="playConnect4(${gameId}, ${col})" ${disabled ? 'disabled' : ''}>${col+1}</button>`;
    }
    html += '</div>';
    
    // Game board
    html += '<div class="connect4-board">';
    for(let row = 0; row < 6; row++) {
        for(let col = 0; col < 7; col++) {
            const index = row * 7 + col;
            const cell = game.board[index];
            html += `<div class="connect4-cell">${cell === ' ' ? '⚪' : cell}</div>`;
        }
    }
    html += '</div>';
    
    if (myColor) {
        html += `<div class="game-info" style="margin-top: 12px;">You are ${myColor} • ${isMyTurn ? 'Your turn!' : 'Wait for your turn'}</div>`;
    }
    html += '</div>';
    
    gameModalBody.innerHTML = html;
}

function playConnect4(gameId, col) {
    const game = activeGames[gameId];
    if (!game || game.gameOver) return;
    
    // Check if it's the player's turn
    let myColor = null;
    if (game.players['🔴'] === username) myColor = '🔴';
    if (game.players['🟡'] === username) myColor = '🟡';
    
    if (myColor !== game.currentColor) {
        alert("It's not your turn!");
        return;
    }
    
    // Find lowest empty row in column
    let placed = false;
    let placedRow = -1;
    for(let row = 5; row >= 0; row--) {
        const index = row * 7 + col;
        if (game.board[index] === ' ') {
            game.board[index] = game.currentColor;
            placed = true;
            placedRow = row;
            
            // Check for winner
            if (checkConnect4Winner(game, row, col)) {
                game.gameOver = true;
                game.winner = game.currentColor;
                
                // Update the game message in chat
                updateGameMessage(gameId, game);
            }
            
            // Switch player
            game.currentColor = game.currentColor === '🔴' ? '🟡' : '🔴';
            break;
        }
    }
    
    if (placed) {
        // Send move to opponent
        const opponent = game.players['🔴'] === username ? game.players['🟡'] : game.players['🔴'];
        socket.emit('game move', {
            gameId: gameId,
            move: { col: col, row: placedRow },
            gameState: game,
            opponent: opponent
        });
        
        renderConnect4(gameId, game);
    }
}

function checkConnect4Winner(game, row, col) {
    const board = game.board;
    const color = board[row * 7 + col];
    
    // Check horizontal
    let count = 0;
    for(let c = 0; c < 7; c++) {
        if (board[row * 7 + c] === color) {
            count++;
            if (count >= 4) return true;
        } else {
            count = 0;
        }
    }
    
    // Check vertical
    count = 0;
    for(let r = 0; r < 6; r++) {
        if (board[r * 7 + col] === color) {
            count++;
            if (count >= 4) return true;
        } else {
            count = 0;
        }
    }
    
    // Check diagonal (top-left to bottom-right)
    count = 0;
    const startRow1 = row - Math.min(row, col);
    const startCol1 = col - Math.min(row, col);
    for(let i = 0; i < 6; i++) {
        const r = startRow1 + i;
        const c = startCol1 + i;
        if (r >= 6 || c >= 7) break;
        if (board[r * 7 + c] === color) {
            count++;
            if (count >= 4) return true;
        } else {
            count = 0;
        }
    }
    
    // Check diagonal (top-right to bottom-left)
    count = 0;
    const startRow2 = row - Math.min(row, 6 - col);
    const startCol2 = col + Math.min(row, 6 - col);
    for(let i = 0; i < 6; i++) {
        const r = startRow2 + i;
        const c = startCol2 - i;
        if (r >= 6 || c < 0) break;
        if (board[r * 7 + c] === color) {
            count++;
            if (count >= 4) return true;
        } else {
            count = 0;
        }
    }
    
    return false;
}

window.playConnect4 = playConnect4;

// ============ WORDLE GAME ============

function renderWordle(gameId, game) {
    gameModalTitle.textContent = '🟩 Wordle';
    
    let html = '<div class="game-board">';
    
    // Check if user is the guesser
    const isGuesser = game.guesser === username;
    
    if (game.gameOver) {
        if (game.won) {
            if (isGuesser) {
                html += '<div class="game-result">';
                html += '<div class="result-icon">🏆</div>';
                html += '<div class="result-message win">You Won!</div>';
                html += `<div class="game-info">You guessed it in ${game.guesses.length} ${game.guesses.length === 1 ? 'try' : 'tries'}!</div>`;
                html += '</div>';
                setTimeout(() => showConfetti(), 100);
            } else {
                html += '<div class="game-result">';
                html += '<div class="result-icon">❌</div>';
                html += '<div class="result-message lose">They Guessed It!</div>';
                html += `<div class="game-info">${game.guesser} won in ${game.guesses.length} tries!</div>`;
                html += '</div>';
            }
        } else {
            if (isGuesser) {
                html += '<div class="game-result">';
                html += '<div class="result-icon">❌</div>';
                html += '<div class="result-message lose">Game Over</div>';
                html += `<div class="game-info">The word was: ${game.word}</div>`;
                html += '</div>';
            } else {
                html += '<div class="game-result">';
                html += '<div class="result-icon">🎉</div>';
                html += '<div class="result-message win">They Didn\'t Guess It!</div>';
                html += `<div class="game-info">The word was: ${game.word}</div>`;
                html += '</div>';
            }
        }
    } else {
        if (!isGuesser) {
            html += `<div class="game-status">Waiting for ${game.guesser} to guess...</div>`;
            html += `<div class="game-info">Your word: ${game.word}</div>`;
        } else {
            html += `<div class="game-status">Guess the 5-letter word!</div>`;
            html += `<div class="game-info">${6 - game.guesses.length} guess${6 - game.guesses.length !== 1 ? 'es' : ''} remaining</div>`;
        }
    }
    
    // Render guess grid
    html += '<div class="wordle-grid">';
    
    for (let i = 0; i < 6; i++) {
        html += '<div class="wordle-row">';
        if (i < game.guesses.length) {
            const guess = game.guesses[i];
            const colors = getWordleColors(guess, game.word);
            for (let j = 0; j < 5; j++) {
                html += `<div class="wordle-tile ${colors[j]}">${guess[j]}</div>`;
            }
        } else {
            for (let j = 0; j < 5; j++) {
                html += `<div class="wordle-tile empty"></div>`;
            }
        }
        html += '</div>';
    }
    
    html += '</div>';
    
    // Input for guessing (only if guesser and game not over)
    if (isGuesser && !game.gameOver) {
        html += '<input type="text" id="wordleInput" class="game-input" placeholder="Enter 5-letter word..." maxlength="5" style="text-transform: uppercase; margin-top: 16px;">';
        html += `<button class="game-button" onclick="makeWordleGuess(${gameId})">Submit Guess</button>`;
    }
    
    html += '</div>';
    gameModalBody.innerHTML = html;
    
    // Add enter key handler after input is created
    if (isGuesser && !game.gameOver) {
        setTimeout(() => {
            const input = document.getElementById('wordleInput');
            if (input) {
                input.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') {
                        makeWordleGuess(gameId);
                    }
                });
                input.focus();
            }
        }, 100);
    }
}

function getWordleColors(guess, word) {
    const colors = Array(5).fill('gray');
    const wordArray = word.split('');
    const guessArray = guess.split('');
    
    // First pass: mark correct positions (green)
    for (let i = 0; i < 5; i++) {
        if (guessArray[i] === wordArray[i]) {
            colors[i] = 'green';
            wordArray[i] = null; // Mark as used
        }
    }
    
    // Second pass: mark wrong positions (yellow)
    for (let i = 0; i < 5; i++) {
        if (colors[i] === 'gray' && wordArray.includes(guessArray[i])) {
            colors[i] = 'yellow';
            wordArray[wordArray.indexOf(guessArray[i])] = null; // Mark as used
        }
    }
    
    return colors;
}

function makeWordleGuess(gameId) {
    const game = activeGames[gameId];
    const input = document.getElementById('wordleInput');
    const guess = input.value.toUpperCase().trim();
    
    if (guess.length !== 5) {
        alert('Please enter a 5-letter word!');
        return;
    }
    
    if (!/^[A-Z]+$/.test(guess)) {
        alert('Please use only letters!');
        return;
    }
    
    game.guesses.push(guess);
    
    // Check if won
    if (guess === game.word) {
        game.gameOver = true;
        game.won = true;
        updateGameMessage(gameId, game);
    } else if (game.guesses.length >= 6) {
        game.gameOver = true;
        game.won = false;
        updateGameMessage(gameId, game);
    }
    
    // Send move to opponent
    socket.emit('game move', {
        gameId: gameId,
        move: { guess: guess },
        gameState: game,
        opponent: game.creator
    });
    
    input.value = '';
    renderWordle(gameId, game);
}

window.makeWordleGuess = makeWordleGuess;

// Update game message when game ends
function updateGameMessage(gameId, game) {
    // Find the message element with this game ID
    const messages = document.querySelectorAll('.message');
    messages.forEach(msg => {
        const messageText = msg.querySelector('.message-text');
        if (messageText && messageText.textContent.includes(`[GAME:${gameId}:`)) {
            let iWon = false;
            let resultText = '';
            
            if (game.type === 'connect4') {
                // Determine if current user won or lost
                let myColor = null;
                if (game.players['🔴'] === username) myColor = '🔴';
                if (game.players['🟡'] === username) myColor = '🟡';
                
                iWon = game.winner === myColor;
                const winnerName = game.players[game.winner];
                
                if (iWon) {
                    resultText = `🎮 You won at Connect 4! 🎉\n\n😊 Great job!`;
                } else {
                    resultText = `🎮 You lost at Connect 4 😢\n\n${winnerName} won!`;
                }
            } else if (game.type === 'wordle') {
                const isGuesser = game.guesser === username;
                
                if (game.won) {
                    if (isGuesser) {
                        iWon = true;
                        resultText = `🎮 You won at Wordle! 🎉\n\n😊 Guessed in ${game.guesses.length}!`;
                    } else {
                        resultText = `🎮 They guessed your word! 😢\n\n${game.guesser} won!`;
                    }
                } else {
                    if (isGuesser) {
                        resultText = `🎮 You lost at Wordle 😢\n\nThe word was ${game.word}`;
                    } else {
                        iWon = true;
                        resultText = `🎮 They didn't guess it! 🎉\n\n😊 Your word stumped them!`;
                    }
                }
            }
            
            messageText.textContent = resultText;
            
            // Update styling
            const messageContent = msg.querySelector('.message-content');
            if (iWon) {
                messageContent.style.background = 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(52, 211, 153, 0.2) 100%)';
                messageContent.style.borderColor = 'rgba(16, 185, 129, 0.5)';
            } else {
                messageContent.style.background = 'linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(248, 113, 113, 0.2) 100%)';
                messageContent.style.borderColor = 'rgba(239, 68, 68, 0.5)';
            }
            
            // Remove click handler
            messageContent.style.cursor = 'default';
            messageContent.replaceWith(messageContent.cloneNode(true));
        }
    });
}

// Confetti animation
function showConfetti() {
    const colors = ['#ff6b9d', '#feca57', '#48dbfb', '#ff9ff3', '#54a0ff', '#00d2d3'];
    const confettiCount = 100;
    
    // Create confetti container if it doesn't exist
    let container = document.getElementById('confetti-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'confetti-container';
        container.className = 'confetti-container';
        document.body.appendChild(container);
    }
    
    for (let i = 0; i < confettiCount; i++) {
        setTimeout(() => {
            const confetti = document.createElement('div');
            confetti.className = 'confetti';
            confetti.style.left = Math.random() * 100 + '%';
            confetti.style.background = colors[Math.floor(Math.random() * colors.length)];
            confetti.style.width = (Math.random() * 10 + 5) + 'px';
            confetti.style.height = (Math.random() * 10 + 5) + 'px';
            confetti.style.animationDuration = (Math.random() * 2 + 2) + 's';
            confetti.style.animationDelay = (Math.random() * 0.5) + 's';
            
            container.appendChild(confetti);
            
            setTimeout(() => confetti.remove(), 3500);
        }, i * 10);
    }
    
    // Remove container after animation
    setTimeout(() => {
        if (container) container.remove();
    }, 4000);
}

// Socket handlers for game synchronization
socket.on('game created', (data) => {
    console.log('Received game created:', data);
    activeGames[data.gameId] = data.gameData;
});

socket.on('game move', (data) => {
    console.log('Received game move:', data);
    const game = activeGames[data.gameId];
    if (game) {
        // Update local game state
        activeGames[data.gameId] = data.gameState;
        
        // If game is over, update the message
        if (data.gameState.gameOver) {
            updateGameMessage(data.gameId, data.gameState);
        }
        
        // If the game modal is open for this game, refresh it based on game type
        if (gameModal.classList.contains('active')) {
            if (data.gameState.type === 'connect4') {
                renderConnect4(data.gameId, data.gameState);
            } else if (data.gameState.type === 'wordle') {
                renderWordle(data.gameId, data.gameState);
            }
        }
    }
});

// Handle reaction updates
socket.on('reaction update', (data) => {
    const { messageId, reactions } = data;
    const messageDiv = document.querySelector(`[data-message-id="${messageId}"]`);
    
    if (messageDiv) {
        let reactionsDiv = messageDiv.querySelector('.message-reactions');
        
        if (!reactionsDiv) {
            reactionsDiv = document.createElement('div');
            reactionsDiv.className = 'message-reactions';
            reactionsDiv.dataset.messageId = messageId;
            messageDiv.appendChild(reactionsDiv);
        }
        
        updateReactionsDisplay(reactionsDiv, reactions);
    }
});

// ============ POMODORO SCHEDULE & TIMER ============

const pomodoroSchedule = {
    Monday: [
        { start: '8:45 AM',  end: '9:12 AM',  name: 'Pomodoro 1' },
        { start: '9:12 AM',  end: '9:18 AM',  name: 'Break'        },
        { start: '9:18 AM',  end: '9:45 AM',  name: 'Pomodoro 2' },
        { start: '9:45 AM',  end: '9:51 AM',  name: 'Break'        },
        { start: '9:51 AM',  end: '10:18 AM', name: 'Pomodoro 3' },
        { start: '10:18 AM', end: '10:28 AM', name: 'Long Break'   },
        { start: '10:28 AM', end: '10:55 AM', name: 'Pomodoro 4' },
        { start: '10:55 AM', end: '11:01 AM', name: 'Break'        },
        { start: '11:01 AM', end: '11:28 AM', name: 'Pomodoro 5' },
        { start: '11:28 AM', end: '11:34 AM', name: 'Break'        },
        { start: '11:34 AM', end: '12:00 PM', name: 'Pomodoro 6' },
        { start: '12:00 PM', end: '12:45 PM', name: 'Lunch'        },
        { start: '12:45 PM', end: '1:15 PM',  name: 'Brain Lift'  },
        { start: '1:15 PM',  end: '1:30 PM',  name: 'Focus Time'  },
        { start: '1:30 PM',  end: '1:36 PM',  name: 'Break'       },
        { start: '1:36 PM',  end: '2:03 PM',  name: 'Focus Time'  },
        { start: '2:03 PM',  end: '2:09 PM',  name: 'Break'       },
        { start: '2:09 PM',  end: '2:36 PM',  name: 'Focus Time'  },
        { start: '2:36 PM',  end: '2:42 PM',  name: 'Break'       },
        { start: '2:42 PM',  end: '3:09 PM',  name: 'Focus Time'  },
        { start: '3:09 PM',  end: '3:15 PM',  name: 'Break'       },
        { start: '3:15 PM',  end: '3:45 PM',  name: 'Insights'    },
        { start: '3:45 PM',  end: '3:55 PM',  name: 'Clean Up'    },
        { start: '3:55 PM',  end: '4:00 PM',  name: 'Buffer'      },
        { start: '4:00 PM',  end: '11:59 PM', name: 'Free Time'   }
    ],
    Tuesday: [
        { start: '8:45 AM',  end: '9:12 AM',  name: 'Pomodoro 1' },
        { start: '9:12 AM',  end: '9:18 AM',  name: 'Break'        },
        { start: '9:18 AM',  end: '9:45 AM',  name: 'Pomodoro 2' },
        { start: '9:45 AM',  end: '9:51 AM',  name: 'Break'        },
        { start: '9:51 AM',  end: '10:18 AM', name: 'Pomodoro 3' },
        { start: '10:18 AM', end: '10:28 AM', name: 'Long Break'   },
        { start: '10:28 AM', end: '10:55 AM', name: 'Pomodoro 4' },
        { start: '10:55 AM', end: '11:01 AM', name: 'Break'        },
        { start: '11:01 AM', end: '11:28 AM', name: 'Pomodoro 5' },
        { start: '11:28 AM', end: '11:34 AM', name: 'Break'        },
        { start: '11:34 AM', end: '12:00 PM', name: 'Pomodoro 6' },
        { start: '12:00 PM', end: '12:45 PM', name: 'Lunch'        },
        { start: '12:45 PM', end: '1:15 PM',  name: 'Brain Lift'  },
        { start: '1:15 PM',  end: '1:30 PM',  name: 'Focus Time'  },
        { start: '1:30 PM',  end: '1:36 PM',  name: 'Break'       },
        { start: '1:36 PM',  end: '2:03 PM',  name: 'Focus Time'  },
        { start: '2:03 PM',  end: '2:09 PM',  name: 'Break'       },
        { start: '2:09 PM',  end: '2:36 PM',  name: 'Focus Time'  },
        { start: '2:36 PM',  end: '2:42 PM',  name: 'Break'       },
        { start: '2:42 PM',  end: '3:09 PM',  name: 'Focus Time'  },
        { start: '3:09 PM',  end: '3:15 PM',  name: 'Break'       },
        { start: '3:15 PM',  end: '3:45 PM',  name: 'Insights'    },
        { start: '3:45 PM',  end: '3:55 PM',  name: 'Clean Up'    },
        { start: '3:55 PM',  end: '4:00 PM',  name: 'Buffer'      },
        { start: '4:00 PM',  end: '11:59 PM', name: 'Free Time'   }
    ],
    Wednesday: [
        { start: '8:45 AM',  end: '9:12 AM',  name: 'Pomodoro 1' },
        { start: '9:12 AM',  end: '9:18 AM',  name: 'Break'        },
        { start: '9:18 AM',  end: '9:45 AM',  name: 'Pomodoro 2' },
        { start: '9:45 AM',  end: '9:51 AM',  name: 'Break'        },
        { start: '9:51 AM',  end: '10:18 AM', name: 'Pomodoro 3' },
        { start: '10:18 AM', end: '10:28 AM', name: 'Long Break'   },
        { start: '10:28 AM', end: '10:55 AM', name: 'Pomodoro 4' },
        { start: '10:55 AM', end: '11:01 AM', name: 'Break'        },
        { start: '11:01 AM', end: '11:28 AM', name: 'Pomodoro 5' },
        { start: '11:28 AM', end: '11:34 AM', name: 'Break'        },
        { start: '11:34 AM', end: '12:00 PM', name: 'Pomodoro 6' },
        { start: '12:00 PM', end: '12:45 PM', name: 'Lunch'        },
        { start: '12:45 PM', end: '1:15 PM',  name: 'Brain Lift'  },
        { start: '1:15 PM',  end: '1:30 PM',  name: 'Focus Time'  },
        { start: '1:30 PM',  end: '1:36 PM',  name: 'Break'       },
        { start: '1:36 PM',  end: '2:03 PM',  name: 'Focus Time'  },
        { start: '2:03 PM',  end: '2:09 PM',  name: 'Break'       },
        { start: '2:09 PM',  end: '2:36 PM',  name: 'Focus Time'  },
        { start: '2:36 PM',  end: '2:42 PM',  name: 'Break'       },
        { start: '2:42 PM',  end: '3:09 PM',  name: 'Focus Time'  },
        { start: '3:09 PM',  end: '3:15 PM',  name: 'Break'       },
        { start: '3:15 PM',  end: '3:45 PM',  name: 'Insights'    },
        { start: '3:45 PM',  end: '3:55 PM',  name: 'Clean Up'    },
        { start: '3:55 PM',  end: '4:00 PM',  name: 'Buffer'      },
        { start: '4:00 PM',  end: '11:59 PM', name: 'Free Time'   }
    ],
    Thursday: [
        { start: '8:45 AM',  end: '9:12 AM',  name: 'Pomodoro 1' },
        { start: '9:12 AM',  end: '9:18 AM',  name: 'Break'        },
        { start: '9:18 AM',  end: '9:45 AM',  name: 'Pomodoro 2' },
        { start: '9:45 AM',  end: '9:51 AM',  name: 'Break'        },
        { start: '9:51 AM',  end: '10:18 AM', name: 'Pomodoro 3' },
        { start: '10:18 AM', end: '10:28 AM', name: 'Long Break'   },
        { start: '10:28 AM', end: '10:55 AM', name: 'Pomodoro 4' },
        { start: '10:55 AM', end: '11:01 AM', name: 'Break'        },
        { start: '11:01 AM', end: '11:28 AM', name: 'Pomodoro 5' },
        { start: '11:28 AM', end: '11:34 AM', name: 'Break'        },
        { start: '11:34 AM', end: '12:00 PM', name: 'Pomodoro 6' },
        { start: '12:00 PM', end: '12:45 PM', name: 'Lunch'        },
        { start: '12:45 PM', end: '1:15 PM',  name: 'Brain Lift'  },
        { start: '1:15 PM',  end: '1:30 PM',  name: 'Focus Time'  },
        { start: '1:30 PM',  end: '1:36 PM',  name: 'Break'       },
        { start: '1:36 PM',  end: '2:03 PM',  name: 'Focus Time'  },
        { start: '2:03 PM',  end: '2:09 PM',  name: 'Break'       },
        { start: '2:09 PM',  end: '2:36 PM',  name: 'Focus Time'  },
        { start: '2:36 PM',  end: '2:42 PM',  name: 'Break'       },
        { start: '2:42 PM',  end: '3:09 PM',  name: 'Focus Time'  },
        { start: '3:09 PM',  end: '3:15 PM',  name: 'Break'       },
        { start: '3:15 PM',  end: '3:45 PM',  name: 'Insights'    },
        { start: '3:45 PM',  end: '3:55 PM',  name: 'Clean Up'    },
        { start: '3:55 PM',  end: '4:00 PM',  name: 'Buffer'      },
        { start: '4:00 PM',  end: '11:59 PM', name: 'Free Time'   }
    ],
    Friday: [
        { start: '8:45 AM',  end: '9:12 AM',  name: 'Pomodoro 1' },
        { start: '9:12 AM',  end: '9:18 AM',  name: 'Break'        },
        { start: '9:18 AM',  end: '9:45 AM',  name: 'Pomodoro 2' },
        { start: '9:45 AM',  end: '9:51 AM',  name: 'Break'        },
        { start: '9:51 AM',  end: '10:18 AM', name: 'Pomodoro 3' },
        { start: '10:18 AM', end: '10:28 AM', name: 'Long Break'   },
        { start: '10:28 AM', end: '10:55 AM', name: 'Pomodoro 4' },
        { start: '10:55 AM', end: '11:01 AM', name: 'Break'        },
        { start: '11:01 AM', end: '11:28 AM', name: 'Pomodoro 5' },
        { start: '11:28 AM', end: '11:34 AM', name: 'Break'        },
        { start: '11:34 AM', end: '12:00 PM', name: 'Pomodoro 6' },
        { start: '12:00 PM', end: '12:45 PM', name: 'Lunch'        },
        { start: '12:45 PM', end: '1:15 PM',  name: 'Brain Lift'  },
        { start: '1:15 PM',  end: '1:30 PM',  name: 'Focus Time'  },
        { start: '1:30 PM',  end: '1:36 PM',  name: 'Break'       },
        { start: '1:36 PM',  end: '2:03 PM',  name: 'Focus Time'  },
        { start: '2:03 PM',  end: '2:09 PM',  name: 'Break'       },
        { start: '2:09 PM',  end: '2:36 PM',  name: 'Focus Time'  },
        { start: '2:36 PM',  end: '2:42 PM',  name: 'Break'       },
        { start: '2:42 PM',  end: '3:09 PM',  name: 'Focus Time'  },
        { start: '3:09 PM',  end: '3:15 PM',  name: 'Break'       },
        { start: '3:15 PM',  end: '3:45 PM',  name: 'Insights'    },
        { start: '3:45 PM',  end: '3:55 PM',  name: 'Clean Up'    },
        { start: '3:55 PM',  end: '4:00 PM',  name: 'Buffer'      },
        { start: '4:00 PM',  end: '11:59 PM', name: 'Free Time'   }
    ]
};

// Copy same schedule for Tuesday only (Wednesday, Thursday, Friday have their own schedules above)
pomodoroSchedule.Tuesday = pomodoroSchedule.Monday;

function parseTime(timeStr) {
    const [time, period] = timeStr.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    
    return hours * 60 + minutes; // Return minutes since midnight
}

function getCurrentSession() {
    const now = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = dayNames[now.getDay()];
    
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const currentSeconds = now.getSeconds();
    const schedule = pomodoroSchedule[dayName];
    
    if (!schedule) {
        return { name: 'No Schedule', timeLeft: 0, progress: 0, next: 'Enjoy your weekend!', schedule: [] };
    }
    
    for (let i = 0; i < schedule.length; i++) {
        const session = schedule[i];
        const startMinutes = parseTime(session.start);
        const endMinutes = parseTime(session.end);
        
        if (currentMinutes >= startMinutes && currentMinutes < endMinutes) {
            const totalDuration = endMinutes - startMinutes;
            const elapsed = currentMinutes - startMinutes;
            // Calculate exact time left including seconds
            const timeLeftInSeconds = (endMinutes - currentMinutes - 1) * 60 + (60 - currentSeconds);
            const progress = (elapsed / totalDuration) * 100;
            
            const nextSession = schedule[i + 1];
            const next = nextSession ? nextSession.name : 'End of day';
            
            return {
                name: session.name,
                timeLeft: timeLeftInSeconds, // Now in seconds
                progress: progress,
                next: next,
                schedule: schedule,
                currentIndex: i
            };
        }
    }
    
    return { name: 'Before Schedule', timeLeft: 0, progress: 0, next: schedule[0]?.name || 'N/A', schedule: schedule };
}

function updatePomodoroDisplay() {
    const session = getCurrentSession();
    const currentSessionName = document.getElementById('currentSessionName');
    const sessionTimer = document.getElementById('sessionTimer');
    const progressBar = document.getElementById('progressBar');
    const nextSession = document.getElementById('nextSession');
    const scheduleList = document.getElementById('scheduleList');
    const scheduleDay = document.getElementById('scheduleDay');
    
    if (!currentSessionName) return;
    
    // Update current session
    currentSessionName.textContent = session.name;
    
    // Update timer - countdown in MM:SS format
    const minutes = Math.floor(session.timeLeft / 60);
    const seconds = session.timeLeft % 60;
    sessionTimer.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    
    // Update progress
    progressBar.style.width = session.progress + '%';
    
    // Update next session
    nextSession.textContent = `Next: ${session.next}`;
    
    // Update schedule day
    const now = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    scheduleDay.textContent = `${dayNames[now.getDay()]}'s Schedule`;
    
    // Update schedule list
    if (session.schedule) {
        scheduleList.innerHTML = '';
        session.schedule.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'schedule-item' + (index === session.currentIndex ? ' current' : '');
            div.innerHTML = `
                <div class="schedule-item-time">${item.start} - ${item.end}</div>
                <div class="schedule-item-name">${item.name}</div>
            `;
            scheduleList.appendChild(div);
        });
    }
}

// Update every second
setInterval(updatePomodoroDisplay, 1000);
updatePomodoroDisplay();

// Show edit button for admins
if (isAdmin) {
    const editUpdatesBtn = document.getElementById('editUpdatesBtn');
    if (editUpdatesBtn) editUpdatesBtn.style.display = 'flex';
    
    const addReminderBtn = document.getElementById('addReminderBtn');
    if (addReminderBtn) addReminderBtn.style.display = 'flex';
}

// Toggle schedule visibility by clicking the pomodoro section
const scheduleSection = document.getElementById('scheduleSection');
const pomodoroPanel = document.getElementById('pomodoroPanel');
const pomodoroSection = document.getElementById('pomodoroSection');

if (pomodoroSection) {
    pomodoroSection.addEventListener('click', () => {
        const isExpanded = scheduleSection.style.display !== 'none';
        
        if (isExpanded) {
            scheduleSection.style.display = 'none';
            pomodoroPanel.classList.remove('expanded');
        } else {
            scheduleSection.style.display = 'block';
            pomodoroPanel.classList.add('expanded');
        }
    });
}

// ============ REMINDERS SYSTEM ============

let reminders = JSON.parse(localStorage.getItem('hubReminders')) || [];

const reminderModal = document.getElementById('reminderModal');
const closeReminderModal = document.getElementById('closeReminderModal');
const reminderText = document.getElementById('reminderText');
const saveReminder = document.getElementById('saveReminder');
const addReminderBtn = document.getElementById('addReminderBtn');
const remindersList = document.getElementById('remindersList');
const editUpdatesBtn = document.getElementById('editUpdatesBtn');

// Open reminder modal
if (addReminderBtn) {
    addReminderBtn.addEventListener('click', () => {
        reminderModal.classList.add('active');
        reminderText.focus();
    });
}

// Open reminder management
if (editUpdatesBtn) {
    editUpdatesBtn.addEventListener('click', () => {
        reminderModal.classList.add('active');
        reminderText.focus();
    });
}

// Close reminder modal
if (closeReminderModal) {
    closeReminderModal.addEventListener('click', () => {
        reminderModal.classList.remove('active');
        reminderText.value = '';
    });
}

if (reminderModal) {
    reminderModal.addEventListener('click', (e) => {
        if (e.target === reminderModal) {
            reminderModal.classList.remove('active');
            reminderText.value = '';
        }
    });
}

// Save reminder
if (saveReminder) {
    saveReminder.addEventListener('click', () => {
        const text = reminderText.value.trim();
        if (!text) {
            alert('Please enter a reminder!');
            return;
        }
        
        const reminder = {
            id: Date.now(),
            text: text,
            createdBy: username,
            timestamp: new Date().toISOString()
        };
        
        reminders.push(reminder);
        localStorage.setItem('hubReminders', JSON.stringify(reminders));
        
        // Broadcast to all users
        socket.emit('reminder added', reminder);
        
        reminderText.value = '';
        reminderModal.classList.remove('active');
        displayReminders();
    });
    
    reminderText.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            saveReminder.click();
        }
    });
}

function displayReminders() {
    if (!remindersList) return;
    
    remindersList.innerHTML = '';
    
    // Add day-specific alerts
    const now = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = dayNames[now.getDay()];
    
    // Monday and Wednesday: Insights alert
    if (dayName === 'Monday' || dayName === 'Wednesday') {
        const alertDiv = document.createElement('div');
        alertDiv.className = 'reminder-item alert-item';
        alertDiv.innerHTML = `
            <div class="reminder-text"><strong>Alert:</strong> Insights at 3:15</div>
        `;
        remindersList.appendChild(alertDiv);
    }
    
    // Friday: Accountability Presentations alert
    if (dayName === 'Friday') {
        const alertDiv = document.createElement('div');
        alertDiv.className = 'reminder-item alert-item';
        alertDiv.innerHTML = `
            <div class="reminder-text"><strong>Alert:</strong> Accountability Presentations at 3:00</div>
        `;
        remindersList.appendChild(alertDiv);
    }
    
    // Add custom reminders
    if (reminders.length === 0 && dayName !== 'Monday' && dayName !== 'Wednesday' && dayName !== 'Friday') {
        remindersList.innerHTML = '<div style="color: #a0aec0; font-size: 12px; text-align: center; padding: 12px;">No reminders yet</div>';
        return;
    }
    
    reminders.forEach(reminder => {
        const div = document.createElement('div');
        div.className = 'reminder-item';
        div.innerHTML = `
            <div class="reminder-text">${reminder.text}</div>
            ${isAdmin ? `<button class="remove-reminder-btn" onclick="removeReminder(${reminder.id}); event.stopPropagation();">×</button>` : ''}
        `;
        remindersList.appendChild(div);
    });
}

window.removeReminder = function(reminderId) {
    if (!isAdmin) return;
    
    reminders = reminders.filter(r => r.id !== reminderId);
    localStorage.setItem('hubReminders', JSON.stringify(reminders));
    
    // Broadcast removal
    socket.emit('reminder removed', { reminderId });
    
    displayReminders();
};

// Socket handlers for reminders
socket.on('reminder added', (reminder) => {
    if (!reminders.find(r => r.id === reminder.id)) {
        reminders.push(reminder);
        localStorage.setItem('hubReminders', JSON.stringify(reminders));
        displayReminders();
    }
});

socket.on('reminder removed', (data) => {
    reminders = reminders.filter(r => r.id !== data.reminderId);
    localStorage.setItem('hubReminders', JSON.stringify(reminders));
    displayReminders();
});

// Initial display
displayReminders();

// ============ COIN SYSTEM ============

let coins = parseInt(localStorage.getItem('hubCoins')) || 0;
const coinCountDisplay = document.getElementById('coinCount');

function updateCoinDisplay() {
    if (coinCountDisplay) {
        coinCountDisplay.textContent = coins;
    }
}

function addCoins(amount) {
    coins += amount;
    localStorage.setItem('hubCoins', coins.toString());
    updateCoinDisplay();
    
    // Celebrate earning coins
    showCoinAnimation();
}

function showCoinAnimation() {
    const coinDisplay = document.getElementById('coinDisplay');
    if (coinDisplay) {
        coinDisplay.style.transform = 'scale(1.2)';
        setTimeout(() => {
            coinDisplay.style.transform = 'scale(1)';
        }, 300);
    }
}

updateCoinDisplay();

// ============ TASKS SYSTEM ============

let tasks = JSON.parse(localStorage.getItem('hubTasks')) || [];
const dailyTasksKey = 'lastDailyTaskDate';
const lastDailyDate = localStorage.getItem(dailyTasksKey);

const taskModal = document.getElementById('taskModal');
const closeTaskModal = document.getElementById('closeTaskModal');
const taskText = document.getElementById('taskText');
const saveTask = document.getElementById('saveTask');
const addTaskBtn = document.getElementById('addTaskBtn');
const tasksList = document.getElementById('tasksList');
const updatesTab = document.getElementById('updatesTab');
const tasksTab = document.getElementById('tasksTab');
const taskGivesCoins = document.getElementById('taskGivesCoins');
const adminTaskOptions = document.getElementById('adminTaskOptions');

// Add daily AlphaX tasks if it's a new day
if (lastDailyDate !== today) {
    // Remove old daily tasks
    tasks = tasks.filter(t => !t.daily);
    
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Sunday, 5 = Friday
    
    // Add AlphaX tasks for weekdays (Mon-Fri)
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        tasks.unshift({
            id: Date.now() + 1,
            text: 'Set AlphaX goal',
            completed: false,
            daily: true,
            coins: 5,
            createdBy: 'System'
        });
        
        tasks.unshift({
            id: Date.now() + 2,
            text: 'Complete AlphaX goal',
            completed: false,
            daily: true,
            coins: 5,
            createdBy: 'System'
        });
    }
    
    localStorage.setItem('hubTasks', JSON.stringify(tasks));
    localStorage.setItem(dailyTasksKey, today);
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        
        // Update active state
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Show correct tab
        if (tab === 'updates') {
            updatesTab.style.display = 'block';
            tasksTab.style.display = 'none';
        } else {
            updatesTab.style.display = 'none';
            tasksTab.style.display = 'block';
        }
    });
});

// Open task modal
if (addTaskBtn) {
    addTaskBtn.addEventListener('click', () => {
        taskModal.classList.add('active');
        taskText.focus();
        
        // Show admin options if admin
        if (isAdmin && adminTaskOptions) {
            adminTaskOptions.style.display = 'block';
        }
    });
}

// Close task modal
if (closeTaskModal) {
    closeTaskModal.addEventListener('click', () => {
        taskModal.classList.remove('active');
        taskText.value = '';
    });
}

if (taskModal) {
    taskModal.addEventListener('click', (e) => {
        if (e.target === taskModal) {
            taskModal.classList.remove('active');
            taskText.value = '';
        }
    });
}

// Save task
if (saveTask) {
    saveTask.addEventListener('click', () => {
        const text = taskText.value.trim();
        if (!text) {
            alert('Please enter a task!');
            return;
        }
        
        const task = {
            id: Date.now(),
            text: text,
            completed: false,
            createdBy: username,
            timestamp: new Date().toISOString(),
            coins: (isAdmin && taskGivesCoins && taskGivesCoins.checked) ? 5 : 0
        };
        
        tasks.push(task);
        localStorage.setItem('hubTasks', JSON.stringify(tasks));
        
        taskText.value = '';
        if (taskGivesCoins) taskGivesCoins.checked = false;
        taskModal.classList.remove('active');
        displayTasks();
    });
    
    taskText.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            saveTask.click();
        }
    });
}

function displayTasks() {
    if (!tasksList) return;
    
    tasksList.innerHTML = '';
    
    if (tasks.length === 0) {
        tasksList.innerHTML = '<div style="color: #a0aec0; font-size: 12px; text-align: center; padding: 12px;">No tasks yet</div>';
        return;
    }
    
    tasks.forEach(task => {
        const div = document.createElement('div');
        div.className = 'task-item' + (task.completed ? ' completed' : '') + (task.daily ? ' daily-task' : '');
        div.innerHTML = `
            <div class="task-checkbox ${task.completed ? 'checked' : ''}" onclick="toggleTask(${task.id}); event.stopPropagation();"></div>
            <div class="task-text">${task.text}</div>
            ${task.coins > 0 ? `<div class="task-coins">💰 ${task.coins}</div>` : ''}
            ${!task.daily ? `<button class="remove-task-btn" onclick="removeTask(${task.id}); event.stopPropagation();">×</button>` : ''}
        `;
        tasksList.appendChild(div);
    });
}

window.toggleTask = function(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
        const wasCompleted = task.completed;
        task.completed = !task.completed;
        
        // Award or remove coins
        if (task.coins > 0) {
            if (task.completed && !wasCompleted) {
                // Just completed - award coins
                addCoins(task.coins);
            } else if (!task.completed && wasCompleted) {
                // Unchecked - remove coins
                coins = Math.max(0, coins - task.coins);
                localStorage.setItem('hubCoins', coins.toString());
                updateCoinDisplay();
            }
        }
        
        localStorage.setItem('hubTasks', JSON.stringify(tasks));
        displayTasks();
    }
};

window.removeTask = function(taskId) {
    tasks = tasks.filter(t => t.id !== taskId);
    localStorage.setItem('hubTasks', JSON.stringify(tasks));
    displayTasks();
};

// Initial display
displayTasks();

// ============ XP SYSTEM ============

let dailyXp = parseInt(localStorage.getItem('dailyXp')) || 0;
let xpRewardClaimed = localStorage.getItem('xpRewardClaimed') === 'true';
const xpGoal = 180;

const addXpBtn = document.getElementById('addXpBtn');
const addXpModal = document.getElementById('addXpModal');
const closeAddXp = document.getElementById('closeAddXp');
const xpInput = document.getElementById('xpInput');
const confirmAddXp = document.getElementById('confirmAddXp');
const xpAmountDisplay = document.getElementById('xpAmount');
const xpProgressFill = document.getElementById('xpProgressFill');

// Check if it's a new day (reset XP)
const xpDateKey = 'lastXpDate';
const lastXpDate = localStorage.getItem(xpDateKey);

if (lastXpDate !== today) {
    dailyXp = 0;
    xpRewardClaimed = false;
    localStorage.setItem('dailyXp', '0');
    localStorage.setItem('xpRewardClaimed', 'false');
    localStorage.setItem(xpDateKey, today);
}

function updateXpDisplay() {
    if (xpAmountDisplay) {
        xpAmountDisplay.textContent = dailyXp;
    }
    if (xpProgressFill) {
        const percentage = Math.min((dailyXp / xpGoal) * 100, 100);
        xpProgressFill.style.height = percentage + '%'; // Changed to height for vertical bar
    }
    
    // Check if goal reached and reward not claimed
    if (dailyXp >= xpGoal && !xpRewardClaimed) {
        xpRewardClaimed = true;
        localStorage.setItem('xpRewardClaimed', 'true');
        
        // Award 10 coins
        addCoins(10);
        
        // Show celebration
        const successMsg = document.createElement('div');
        successMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #ffd700 0%, #ffed4e 100%); color: #2d3748; padding: 24px 48px; border-radius: 16px; font-size: 20px; font-weight: 700; z-index: 10000; box-shadow: 0 8px 24px rgba(255, 215, 0, 0.4);';
        successMsg.textContent = '🎉 Daily XP Goal Reached! +10 Coins!';
        document.body.appendChild(successMsg);
        
        showConfetti();
        
        setTimeout(() => successMsg.remove(), 3000);
    }
}

// Open add XP modal
if (addXpBtn) {
    addXpBtn.addEventListener('click', () => {
        addXpModal.classList.add('active');
        xpInput.focus();
    });
}

// Close add XP modal
if (closeAddXp) {
    closeAddXp.addEventListener('click', () => {
        addXpModal.classList.remove('active');
        xpInput.value = '';
    });
}

if (addXpModal) {
    addXpModal.addEventListener('click', (e) => {
        if (e.target === addXpModal) {
            addXpModal.classList.remove('active');
            xpInput.value = '';
        }
    });
}

// Confirm add XP
if (confirmAddXp) {
    confirmAddXp.addEventListener('click', () => {
        const amount = parseInt(xpInput.value);
        if (!amount || amount < 1) {
            alert('Please enter a valid XP amount!');
            return;
        }
        
        dailyXp += amount;
        localStorage.setItem('dailyXp', dailyXp.toString());
        updateXpDisplay();
        
        xpInput.value = '';
        addXpModal.classList.remove('active');
        
        // Show success message
        const successMsg = document.createElement('div');
        successMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #10b981 0%, #6ee7b7 100%); color: white; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; z-index: 10000; box-shadow: 0 6px 20px rgba(16, 185, 129, 0.3);';
        successMsg.textContent = `+${amount} XP`;
        document.body.appendChild(successMsg);
        
        setTimeout(() => successMsg.remove(), 1500);
    });
    
    xpInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            confirmAddXp.click();
        }
    });
}

// Confirm subtract XP
const confirmSubtractXp = document.getElementById('confirmSubtractXp');
if (confirmSubtractXp) {
    confirmSubtractXp.addEventListener('click', () => {
        const amount = parseInt(xpInput.value);
        if (!amount || amount < 1) {
            alert('Please enter a valid XP amount!');
            return;
        }
        
        if (dailyXp - amount < 0) {
            alert('Cannot remove more XP than you have!');
            return;
        }
        
        dailyXp -= amount;
        localStorage.setItem('dailyXp', dailyXp.toString());
        updateXpDisplay();
        
        xpInput.value = '';
        addXpModal.classList.remove('active');
        
        // Show success message
        const successMsg = document.createElement('div');
        successMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #fca5a5 0%, #fecaca 100%); color: #ef4444; padding: 16px 32px; border-radius: 12px; font-size: 16px; font-weight: 600; z-index: 10000; box-shadow: 0 6px 20px rgba(239, 68, 68, 0.3);';
        successMsg.textContent = `-${amount} XP`;
        document.body.appendChild(successMsg);
        
        setTimeout(() => successMsg.remove(), 1500);
    });
}

// Initial display
updateXpDisplay();

// ============ LEARNING METRICS & GAMES ============

const learningMetricsBtn = document.getElementById('learningMetricsBtn');
const embeddedLearningMetrics = document.getElementById('embeddedLearningMetrics');
const closeEmbeddedMetrics = document.getElementById('closeEmbeddedMetrics');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const learningMetricsFullscreen = document.getElementById('learningMetricsFullscreen');
const exitFullscreen = document.getElementById('exitFullscreen');
const gamesIcon = document.getElementById('gamesIcon');

// Open Learning Metrics (in new window)
if (learningMetricsBtn) {
    learningMetricsBtn.addEventListener('click', () => {
        // Open in new window/tab
        window.open('https://alpha.timeback.com/app', '_blank', 'noopener,noreferrer');
    });
}


// Games icon - open gaming view in main area
const gamingView = document.getElementById('gamingView');
const closeGamingView = document.getElementById('closeGamingView');

// PATCH: Tank/Shop diagnostics
function tankLog(...args) {
    console.log('[Tank/Shop]', ...args);
}

if (gamesIcon) {
    gamesIcon.addEventListener('click', () => {
        tankLog('gamesIcon clicked - attempting to show tank/shop');
        if (!messagesContainer || !gamingView) {
            tankLog('ERROR: Missing required elements!');
            alert('Tank view elements not found. Please refresh the page.');
            return;
        }
        messagesContainer.style.display = 'none';
        gamingView.style.display = 'flex';
        gamingView.classList.add('active'); // Add active class for CSS
        chatTitle.textContent = 'Tank Game';
        chatSubtitle.textContent = 'Manage your tank';
        
        // Make sure tank tab is visible
        const tankTab = document.getElementById('tankViewTab');
        const shopTab = document.getElementById('shopViewTab');
        if (tankTab) tankTab.style.display = 'flex';
        if (shopTab) shopTab.style.display = 'none';
        
        // Set active tab button
        document.querySelectorAll('[data-game-tab]').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.gameTab === 'tank') btn.classList.add('active');
        });
        
        // Load tank fish when opening
        setTimeout(() => {
            tankLog('Loading tank fish...');
            loadTankFish();
            updateShopDisplay();
        }, 100);
    });
} else {
    console.error('[Tank/Shop] gamesIcon button not found!');
}

if (closeGamingView) {
    closeGamingView.addEventListener('click', () => {
        tankLog('Close gamingView');
        gamingView.style.display = 'none';
        gamingView.classList.remove('active'); // Remove active class
        messagesContainer.style.display = 'flex';
        if (currentChat === 'public') {
            chatTitle.textContent = 'Student Hub';
            chatSubtitle.textContent = 'Anyone with the link can join';
        } else {
            chatTitle.textContent = currentChat;
            chatSubtitle.textContent = 'Private conversation';
        }
    });
}

// Gaming view tab switching
document.querySelectorAll('[data-game-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
        tankLog('Tab switch:', btn.dataset.gameTab);
        const tab = btn.dataset.gameTab;
        const tankTab = document.getElementById('tankViewTab');
        const shopTab = document.getElementById('shopViewTab');
        
        if (!tankTab || !shopTab) {
            tankLog('ERROR: Tank or Shop tab element missing!');
            return;
        }
        
        // Update tab visibility
        tankTab.style.display = tab === 'tank' ? 'flex' : 'none';
        shopTab.style.display = tab === 'shop' ? 'flex' : 'none';
        
        // Update active button state
        document.querySelectorAll('[data-game-tab]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Load content for the selected tab
        if (tab === 'tank') {
            setTimeout(() => loadTankFish(), 100);
        } else if (tab === 'shop') {
            updateShopDisplay();
        }
    });
});

// Close fullscreen with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && learningMetricsFullscreen.classList.contains('active')) {
        learningMetricsFullscreen.classList.remove('active');
    }
});

// ============ SHOP & TANK SYSTEM ============

let tankFish = JSON.parse(localStorage.getItem('tankFish')) || [];
let pendingPurchase = null;

const purchaseModal = document.getElementById('purchaseModal');
const closePurchaseModal = document.getElementById('closePurchaseModal');
const confirmPurchase = document.getElementById('confirmPurchase');

// Show edit price buttons for admins
if (isAdmin) {
    document.querySelectorAll('.edit-price-btn').forEach(btn => {
        btn.style.display = 'inline-block';
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const itemId = btn.id.replace('edit-', '').replace('-price', '');
            const priceEl = document.getElementById(itemId + '-price');
            const newPrice = prompt('Enter new price:', priceEl.textContent);
            if (newPrice && !isNaN(newPrice) && parseInt(newPrice) >= 0) {
                priceEl.textContent = newPrice;
                localStorage.setItem('price-' + itemId, newPrice);
            }
        });
    });
}

// Load saved prices
const pufferfishPrice = localStorage.getItem('price-pufferfish');
if (pufferfishPrice) {
    const priceEl = document.getElementById('pufferfish-price');
    if (priceEl) priceEl.textContent = pufferfishPrice;
}

const plantPrice = localStorage.getItem('price-plant');
if (plantPrice) {
    const priceEl = document.getElementById('plant-price');
    if (priceEl) priceEl.textContent = plantPrice;
}

window.purchaseItem = function(itemId, defaultPrice, itemName, itemImage) {
    // Check if already owned
    const alreadyOwned = tankFish.some(f => f.type === itemId);
    if (alreadyOwned) {
        alert('You already own this item!');
        return;
    }
    
    const priceEl = document.getElementById(itemId + '-price');
    const price = priceEl ? parseInt(priceEl.textContent) : defaultPrice;
    
    // Check if user has enough coins (admins can bypass)
    if (coins < price && !isAdmin) {
        // Show nice "not enough coins" modal
        const notEnoughModal = document.getElementById('notEnoughCoinsModal');
        document.getElementById('coinsNeeded').textContent = price;
        document.getElementById('coinsHave').textContent = coins;
        notEnoughModal.classList.add('active');
        return;
    }
    
    pendingPurchase = { itemId, price, itemName, itemImage };
    
    // Show confirmation modal
    purchaseModal.classList.add('active');
    document.getElementById('purchaseItemImage').src = itemImage;
    document.getElementById('purchaseItemName').textContent = itemName;
    document.getElementById('purchaseItemCost').textContent = price;
};

// Update shop items display to show if owned
function updateShopDisplay() {
    document.querySelectorAll('.shop-item').forEach(item => {
        const itemId = item.dataset.item;
        const alreadyOwned = tankFish.some(f => f.type === itemId);
        const buyBtn = item.querySelector('.shop-buy-btn');
        
        if (alreadyOwned) {
            buyBtn.textContent = 'Owned';
            buyBtn.disabled = true;
            buyBtn.style.background = 'rgba(16, 185, 129, 0.2)';
            buyBtn.style.color = '#10b981';
            buyBtn.style.cursor = 'not-allowed';
        } else {
            // Reset button if not owned (in case it was sold)
            buyBtn.textContent = 'Buy';
            buyBtn.disabled = false;
            buyBtn.style.background = 'linear-gradient(135deg, #7db3e8 0%, #a8d5ff 100%)';
            buyBtn.style.color = 'white';
            buyBtn.style.cursor = 'pointer';
        }
    });
}

// Call when gaming view opens
const originalGamesIconClick = gamesIcon?.onclick;

if (closePurchaseModal) {
    closePurchaseModal.addEventListener('click', () => {
        purchaseModal.classList.remove('active');
        pendingPurchase = null;
    });
}

if (confirmPurchase) {
    confirmPurchase.addEventListener('click', () => {
        if (pendingPurchase) {
            const { itemId, price, itemName } = pendingPurchase;
            
            // Deduct coins (only if not admin or if admin has enough)
            if (!isAdmin || coins >= price) {
                coins -= price;
                localStorage.setItem('hubCoins', coins.toString());
                updateCoinDisplay();
            }
            // Admins can purchase even with insufficient coins (no deduction)
            
            // Add item to tank
            const itemIdNum = Date.now();
            tankFish.push({ id: itemIdNum, type: itemId });
            localStorage.setItem('tankFish', JSON.stringify(tankFish));
            
            // Spawn item in tank
            if (itemId === 'plant') {
                spawnPlant(itemIdNum, itemId);
            } else {
                spawnFish(itemIdNum, itemId);
            }
            
            purchaseModal.classList.remove('active');
            pendingPurchase = null;
            
            // Update shop display
            updateShopDisplay();
            
            // Show success message
            const successMsg = document.createElement('div');
            successMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #10b981 0%, #6ee7b7 100%); color: white; padding: 20px 40px; border-radius: 16px; font-size: 18px; font-weight: 600; z-index: 10000; box-shadow: 0 8px 24px rgba(16, 185, 129, 0.3);';
            successMsg.textContent = `🎉 ${itemName} purchased! Check your tank!`;
            document.body.appendChild(successMsg);
            
            setTimeout(() => successMsg.remove(), 2000);
        }
    });
}

// Close "not enough coins" modal
const closeNotEnoughCoins = document.getElementById('closeNotEnoughCoins');
if (closeNotEnoughCoins) {
    closeNotEnoughCoins.addEventListener('click', () => {
        document.getElementById('notEnoughCoinsModal').classList.remove('active');
    });
}

function spawnPlant(plantId, plantType) {
    const tankContainer = document.getElementById('tankViewTab');
    if (!tankContainer) return;
    
    // Check if plant is already spawned
    if (document.getElementById('plant-' + plantId)) return;
    
    const plant = document.createElement('img');
    plant.id = 'plant-' + plantId;
    plant.className = 'tank-plant';
    plant.src = 'plant.png';
    plant.alt = 'Aquarium Plant';
    
    // Position on left side, at bottom (moved up and right more, 30% bigger)
    plant.style.left = '15%';
    plant.style.bottom = '30%'; // Moved up from 20% to 30%
    plant.style.width = '106px'; // 96px * 1.1 = 105.6px ≈ 106px (30% bigger than original 80px)
    plant.style.height = 'auto';
    plant.style.position = 'absolute';
    plant.style.zIndex = '5';
    
    tankContainer.appendChild(plant);
}

function spawnFish(fishId, fishType) {
    const tankContainer = document.getElementById('tankViewTab');
    if (!tankContainer) return;
    
    // Check if fish is already spawned
    if (document.getElementById('fish-' + fishId)) return;
    
    const fish = document.createElement('img');
    fish.id = 'fish-' + fishId;
    fish.className = 'tank-fish';
    fish.dataset.fishType = fishType; // Store fish type for later use
    
    // Set image based on fish type
    if (fishType === 'fish2-right.png' || fishType === 'bluefish') {
        fish.src = 'fish2-right.png';
        fish.alt = 'Blue Tang Fish';
    } else {
        fish.src = 'fish-right.png';
        fish.alt = 'Pufferfish';
    }
    
    // Random starting position near center
    // Horizontal: 35% to 65% (30% range centered at 50%)
    // Vertical: 30% to 60% (30% range centered at 45%)
    fish.style.left = 35 + Math.random() * 30 + '%';
    fish.style.top = 30 + Math.random() * 30 + '%';
    fish.style.position = 'absolute';
    
    tankContainer.appendChild(fish);
    
    // Start animation
    animateFish(fish);
}

function animateFish(fishElement) {
    const fishType = fishElement.dataset.fishType;
    const isBluefish = (fishType === 'fish2-right.png' || fishType === 'bluefish');
    
    function move() {
        // Random direction
        const goingRight = Math.random() > 0.5;
        
        // Change image based on direction and fish type
        if (isBluefish) {
            fishElement.src = goingRight ? 'fish2-right.png' : 'fish2-left.png';
        } else {
            fishElement.src = goingRight ? 'fish-right.png' : 'fish-left.png';
        }
        
        // Random movement
        const currentLeft = parseFloat(fishElement.style.left) || 50;
        const currentTop = parseFloat(fishElement.style.top) || 50;
        
        // Smaller movements to stay more centered
        let newLeft = currentLeft + (goingRight ? 8 : -8);
        let newTop = currentTop + (Math.random() * 6 - 3);
        
        // Keep in bounds - tighter constraints to keep fish centered
        // Horizontal: 30% to 70% (40% range centered at 50%)
        // Vertical: 25% to 65% (40% range centered at 45%)
        newLeft = Math.max(30, Math.min(70, newLeft));
        newTop = Math.max(25, Math.min(65, newTop));
        
        // Bluefish collision avoidance - can't go within 5% of other fish
        if (isBluefish) {
            const allFish = document.querySelectorAll('.tank-fish');
            let tooClose = false;
            
            allFish.forEach(otherFish => {
                if (otherFish.id !== fishElement.id) {
                    const otherLeft = parseFloat(otherFish.style.left) || 50;
                    const otherTop = parseFloat(otherFish.style.top) || 50;
                    
                    const distanceX = Math.abs(newLeft - otherLeft);
                    const distanceY = Math.abs(newTop - otherTop);
                    
                    // If too close (within 5% in both directions), mark as too close
                    if (distanceX < 5 && distanceY < 5) {
                        tooClose = true;
                    }
                }
            });
            
            // If too close, try moving in opposite direction
            if (tooClose) {
                newLeft = currentLeft + (goingRight ? -8 : 8);
                newTop = currentTop + (Math.random() * 6 - 3);
                // Re-apply bounds
                newLeft = Math.max(30, Math.min(70, newLeft));
                newTop = Math.max(25, Math.min(65, newTop));
            }
        }
        
        fishElement.style.left = newLeft + '%';
        fishElement.style.top = newTop + '%';
        
        // Repeat movement
        setTimeout(move, 2000 + Math.random() * 2000);
    }
    
    move();
}

// Spawn existing items when tank tab is opened
function loadTankFish() {
    tankFish.forEach(item => {
        // Only spawn if active (not hidden)
        if (item.active !== false) {
            if (item.type === 'plant') {
                spawnPlant(item.id, item.type);
            } else {
                spawnFish(item.id, item.type);
            }
        }
    });
}

// Load fish when switching to tank tab
document.querySelectorAll('[data-game-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
        tankLog('Switching to tab:', btn.dataset.gameTab);
        if (btn.dataset.gameTab === 'tank') {
            setTimeout(() => {
                tankLog('Loading fish for tank tab...');
                loadTankFish();
            }, 150);
        }
    });
});

// ============ TANK INVENTORY ============

const tankInventoryBtn = document.getElementById('tankInventoryBtn');
const tankInventoryModal = document.getElementById('tankInventoryModal');
const closeTankInventory = document.getElementById('closeTankInventory');
const inventoryGrid = document.getElementById('inventoryGrid');

if (tankInventoryBtn) {
    tankInventoryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        tankInventoryModal.classList.add('active');
        displayInventory();
    });
}

if (closeTankInventory) {
    closeTankInventory.addEventListener('click', () => {
        tankInventoryModal.classList.remove('active');
    });
}

function displayInventory() {
    if (!inventoryGrid) return;
    
    inventoryGrid.innerHTML = '';
    
    if (tankFish.length === 0) {
        inventoryGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #a0aec0;">No items yet. Visit the shop to purchase!</div>';
        return;
    }
    
    tankFish.forEach(item => {
        // Get original price based on item type
        const priceEl = document.getElementById(item.type + '-price');
        const originalPrice = priceEl ? parseInt(priceEl.textContent) : (item.type === 'plant' ? 20 : 25);
        const sellPrice = Math.floor(originalPrice / 4); // 1/4 price, rounded down
        
        const itemName = item.type === 'plant' ? 'Aquarium Plant' : 'Pufferfish';
        const itemImage = item.type === 'plant' ? 'plant.png' : 'fish-right.png';
        
        const div = document.createElement('div');
        div.className = 'inventory-item' + (item.active !== false ? ' active' : ' inactive');
        div.innerHTML = `
            <img src="${itemImage}" alt="${itemName}" class="inventory-item-image">
            <div class="inventory-item-name">${itemName}</div>
            <div class="inventory-item-status">${item.active !== false ? 'Active' : 'Hidden'}</div>
            <button class="sell-item-btn" onclick="sellItem(${item.id}, ${sellPrice}, '${itemName}'); event.stopPropagation();">
                Sell for ${sellPrice} 💰
            </button>
        `;
        
        // Toggle visibility on clicking the item (but not the sell button)
        div.addEventListener('click', (e) => {
            if (!e.target.classList.contains('sell-item-btn')) {
                toggleFishVisibility(item.id);
            }
        });
        
        inventoryGrid.appendChild(div);
    });
}

function toggleFishVisibility(itemId) {
    const item = tankFish.find(f => f.id === itemId);
    if (item) {
        item.active = item.active === false ? true : false;
        localStorage.setItem('tankFish', JSON.stringify(tankFish));
        
        // Update visual based on item type
        if (item.type === 'plant') {
            const plantElement = document.getElementById('plant-' + itemId);
            if (plantElement) {
                if (item.active === false) {
                    plantElement.remove();
                }
            } else {
                if (item.active !== false) {
                    spawnPlant(itemId, item.type);
                }
            }
        } else {
            const fishElement = document.getElementById('fish-' + itemId);
            if (fishElement) {
                if (item.active === false) {
                    fishElement.remove();
                }
            } else {
                if (item.active !== false) {
                    spawnFish(itemId, item.type);
                }
            }
        }
        
        displayInventory();
    }
}

window.sellItem = function(itemId, sellPrice, itemName) {
    if (!confirm(`Sell this ${itemName} for ${sellPrice} coins?`)) {
        return;
    }
    
    // Find and remove the item
    const itemIndex = tankFish.findIndex(f => f.id === itemId);
    if (itemIndex > -1) {
        const item = tankFish[itemIndex];
        tankFish.splice(itemIndex, 1);
        localStorage.setItem('tankFish', JSON.stringify(tankFish));
        
        // Remove from tank visual
        if (item.type === 'plant') {
            const plantElement = document.getElementById('plant-' + itemId);
            if (plantElement) plantElement.remove();
        } else {
            const fishElement = document.getElementById('fish-' + itemId);
            if (fishElement) fishElement.remove();
        }
        
        // Add coins
        addCoins(sellPrice);
        
        // Update displays
        displayInventory();
        updateShopDisplay();
        
        // Show success message
        const successMsg = document.createElement('div');
        successMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #fbbf24 0%, #fde68a 100%); color: #2d3748; padding: 20px 40px; border-radius: 16px; font-size: 18px; font-weight: 700; z-index: 10000; box-shadow: 0 8px 24px rgba(251, 191, 36, 0.3);';
        successMsg.textContent = `💰 Sold for ${sellPrice} coins!`;
        document.body.appendChild(successMsg);
        
        setTimeout(() => successMsg.remove(), 2000);
    }
};

// ---- PATCH BELOW ----
function showUsernamePromptIfMissing() {
    try {
        if (!username || !username.trim()) {
            if (usernameWrapper) usernameWrapper.style.display = 'flex';
            if (usernameDisplay) usernameDisplay.classList.remove('active');
            if (usernameInput) {
                usernameInput.value = '';
                usernameInput.focus();
            }
            if (messageInput) messageInput.disabled = true;
            if (sendButton) sendButton.disabled = true;
        }
    } catch (err) {
        console.error('Error showing username prompt:', err);
    }
}

// Ensure DOM elements exist. If missing, log clearly so it doesn't silently break all UI.
[
    { el: usernameInput, name: 'usernameInput' },
    { el: sendButton, name: 'sendButton' },
    { el: messageInput, name: 'messageInput' },
    { el: usernameWrapper, name: 'usernameWrapper' },
    { el: usernameDisplay, name: 'usernameDisplay' }
].forEach(({el, name}) => {
    if (!el) {
        console.error('Critical: DOM element missing:', name);
    }
});

// Run on initial load
showUsernamePromptIfMissing();
// ---- END PATCH ----

document.addEventListener('DOMContentLoaded', () => {
    // === PATCHED: DELAY ALL JS INIT UNTIL DOM IS READY ===

    // Helper: log missing element and skip
    function safeGet(id) {
        const el = document.getElementById(id);
        if (!el) console.error('[DOM] Missing element:', id);
        return el;
    }

    // Re-assign all element references for safety
    const usernameInput = safeGet('usernameInput');
    const usernameWrapper = safeGet('usernameWrapper');
    const usernameDisplay = safeGet('usernameDisplay');
    const currentUsernameSpan = safeGet('currentUsername');
    const changeNameButton = safeGet('changeNameButton');
    const messageInput = safeGet('messageInput');
    const sendButton = safeGet('sendButton');
    const messagesContainer = safeGet('messages');
    const adminButton = safeGet('adminButton');
    const adminPanel = safeGet('adminPanel');
    const adminCodeInput = safeGet('adminCodeInput');
    const adminLoginButton = safeGet('adminLoginButton');
    const adminCancelButton = safeGet('adminCancelButton');
    const clearAllButton = safeGet('clearAllButton');
    const userList = safeGet('userList');
    const chatTitle = safeGet('chatTitle');
    const chatSubtitle = safeGet('chatSubtitle');
    // ... continue for all getElementById throughout file as above ...
    // Optionally, re-call all applySavedSettings, timer init, eventListener attachment, etc, here
    // For brevity, just demonstrate: re-run timer & xp setup after DOM ready
    if (typeof updatePomodoroDisplay === 'function') {
        setInterval(updatePomodoroDisplay, 1000);
        updatePomodoroDisplay();
    }
    if (typeof updateXpDisplay === 'function') {
        updateXpDisplay();
    }
    // Rewire/or re-add any critical listeners that rely on DOM presence!
    if (settingsButton && settingsPanel) {
        settingsButton.addEventListener('click', () => {
            settingsPanel.classList.toggle('active');
        });
    }
    if (addXpBtn && addXpModal && xpInput) {
        addXpBtn.addEventListener('click', () => {
            addXpModal.classList.add('active');
            xpInput.focus();
        });
    }
    // Repeat this pattern for other important listeners as needed...
});

// --- Tank diagnostics function ---
function tankLog(...args) { console.log('[Tank/Shop]', ...args); }


