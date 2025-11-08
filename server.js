const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server);

app.use(express.static('public'));

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

// Store message history (in-memory)
const messageHistory = [];
const privateMessages = {}; // Store private messages by user pairs
const MAX_MESSAGES = 100;
const onlineUsers = new Map(); // Map of socket.id to user data
const polls = {}; // Store poll data and votes
const messageReactions = {}; // Store reactions for messages

// Admin code (change this to your desired code)
const ADMIN_CODE = 'sbiscool';

io.on('connection', (socket) => {
  console.log('A user connected');
  
  // Handle user joining
  socket.on('user joined', (username) => {
    onlineUsers.set(socket.id, { username, socketId: socket.id });
    
    // Broadcast updated user list to all clients
    io.emit('users update', Array.from(onlineUsers.values()));
    
    console.log(`${username} joined the chat`);
  });
  
  // Send message history to newly connected user
  socket.emit('message history', messageHistory);
  
  // Handle incoming messages
  socket.on('chat message', (data) => {
    const messageData = {
      id: Date.now() + Math.random(), // Unique ID for each message
      username: data.username,
      message: data.message,
      timestamp: new Date().toISOString()
    };
    
    // Store in history
    messageHistory.push(messageData);
    if (messageHistory.length > MAX_MESSAGES) {
      messageHistory.shift();
    }
    
    // Broadcast to all connected clients
    io.emit('chat message', messageData);
  });
  
  // Handle admin login
  socket.on('admin login', (code) => {
    if (code === ADMIN_CODE) {
      socket.emit('admin login result', { success: true });
    } else {
      socket.emit('admin login result', { success: false });
    }
  });
  
  // Handle message deletion
  socket.on('delete message', (data) => {
    if (data.adminCode === ADMIN_CODE) {
      // Find and remove message from history
      const index = messageHistory.findIndex(msg => msg.id === data.messageId);
      if (index !== -1) {
        messageHistory.splice(index, 1);
      }
      // Broadcast deletion to all clients
      io.emit('message deleted', { messageId: data.messageId });
    }
  });
  
  // Handle clear all messages
  socket.on('clear all messages', (data) => {
    if (data.adminCode === ADMIN_CODE) {
      // Clear all messages from history
      messageHistory.length = 0;
      // Broadcast to all clients
      io.emit('all messages cleared');
      console.log('Admin cleared all messages');
    }
  });
  
  // Handle private messages
  socket.on('private message', (data) => {
    const { to, message, from } = data;
    const messageData = {
      id: Date.now() + Math.random(),
      from,
      to,
      message,
      timestamp: new Date().toISOString()
    };
    
    // Store private message
    const chatKey = [from, to].sort().join('_');
    if (!privateMessages[chatKey]) {
      privateMessages[chatKey] = [];
    }
    privateMessages[chatKey].push(messageData);
    if (privateMessages[chatKey].length > MAX_MESSAGES) {
      privateMessages[chatKey].shift();
    }
    
    // Send to recipient
    const recipient = Array.from(onlineUsers.entries()).find(([id, user]) => user.username === to);
    if (recipient) {
      io.to(recipient[0]).emit('private message', messageData);
    }
    
    // Send back to sender
    socket.emit('private message', messageData);
  });
  
  // Handle request for private message history
  socket.on('request private history', (data) => {
    const { user1, user2 } = data;
    const chatKey = [user1, user2].sort().join('_');
    const history = privateMessages[chatKey] || [];
    socket.emit('private history', { chatWith: user2, messages: history });
  });
  
  // Handle game creation
  socket.on('game created', (data) => {
    const { gameId, gameType, gameData, opponent } = data;
    console.log(`Game created: ${gameType} (${gameId})`);
    
    // Send game to opponent
    const recipientEntry = Array.from(onlineUsers.entries()).find(([id, user]) => user.username === opponent);
    if (recipientEntry) {
      io.to(recipientEntry[0]).emit('game created', data);
    }
  });
  
  // Handle game moves
  socket.on('game move', (data) => {
    const { gameId, move, gameState, opponent } = data;
    console.log(`Game move in ${gameId}: column ${move.col}`);
    
    // Send move to opponent
    const recipientEntry = Array.from(onlineUsers.entries()).find(([id, user]) => user.username === opponent);
    if (recipientEntry) {
      io.to(recipientEntry[0]).emit('game move', data);
    }
  });
  
  // Handle poll creation
  socket.on('poll created', (data) => {
    const { pollId, question, options } = data;
    polls[pollId] = {
      question,
      options: options.map(opt => ({ text: opt, votes: 0 })),
      voters: [],
      totalVotes: 0
    };
    console.log(`Poll created: ${pollId} - ${question}`);
  });
  
  // Handle get poll request
  socket.on('get poll', (data) => {
    const { pollId } = data;
    const poll = polls[pollId];
    
    if (poll) {
      socket.emit('poll data', {
        pollId,
        question: poll.question,
        options: poll.options,
        totalVotes: poll.totalVotes
      });
    }
  });
  
  // Handle poll vote
  socket.on('poll vote', (data) => {
    const { pollId, optionIndex, username } = data;
    const poll = polls[pollId];
    
    if (poll) {
      // Remove previous vote if exists
      const existingVoteIndex = poll.voters.findIndex(v => v === username);
      if (existingVoteIndex !== -1) {
        // Find which option they voted for
        for (let i = 0; i < poll.options.length; i++) {
          if (poll.options[i].votes > 0) {
            poll.options[i].votes--;
            break;
          }
        }
        poll.voters.splice(existingVoteIndex, 1);
        poll.totalVotes--;
      }
      
      // Add new vote
      poll.options[optionIndex].votes++;
      poll.voters.push(username);
      poll.totalVotes++;
      
      // Broadcast updated poll results to all users
      io.emit('poll update', {
        pollId,
        options: poll.options,
        totalVotes: poll.totalVotes
      });
      
      console.log(`Vote recorded for poll ${pollId}: option ${optionIndex} by ${username}`);
    }
  });
  
  // Handle reactions
  socket.on('add reaction', (data) => {
    const { messageId, emoji, username, chat } = data;
    
    if (!messageReactions[messageId]) {
      messageReactions[messageId] = {};
    }
    
    if (!messageReactions[messageId][emoji]) {
      messageReactions[messageId][emoji] = [];
    }
    
    // Toggle reaction (remove if already exists, add if not)
    const index = messageReactions[messageId][emoji].indexOf(username);
    if (index > -1) {
      messageReactions[messageId][emoji].splice(index, 1);
    } else {
      messageReactions[messageId][emoji].push(username);
    }
    
    // Broadcast reaction update
    if (chat === 'public') {
      io.emit('reaction update', {
        messageId,
        reactions: messageReactions[messageId]
      });
    } else {
      // Send to both users in DM
      const recipientEntry = Array.from(onlineUsers.entries()).find(([id, user]) => user.username === chat);
      if (recipientEntry) {
        io.to(recipientEntry[0]).emit('reaction update', {
          messageId,
          reactions: messageReactions[messageId]
        });
      }
      socket.emit('reaction update', {
        messageId,
        reactions: messageReactions[messageId]
      });
    }
    
    console.log(`Reaction ${emoji} on message ${messageId} by ${username}`);
  });
  
  // Handle reminders
  socket.on('reminder added', (reminder) => {
    console.log(`Reminder added: ${reminder.text}`);
    // Broadcast to all users
    io.emit('reminder added', reminder);
  });
  
  socket.on('reminder removed', (data) => {
    console.log(`Reminder removed: ${data.reminderId}`);
    // Broadcast to all users
    io.emit('reminder removed', data);
  });
  
  // Handle kick user (admin only)
  socket.on('kick user', (data) => {
    if (data.adminCode === ADMIN_CODE) {
      const { username } = data;
      // Find the user's socket
      const userEntry = Array.from(onlineUsers.entries()).find(([id, user]) => user.username === username);
      
      if (userEntry) {
        const [socketId, user] = userEntry;
        // Send kick notification to the user
        io.to(socketId).emit('kicked', { reason: 'Removed by admin' });
        // Disconnect the user
        io.sockets.sockets.get(socketId)?.disconnect(true);
        console.log(`Admin kicked user: ${username}`);
      }
    }
  });
  
  socket.on('disconnect', () => {
    // Remove user from online users
    const user = onlineUsers.get(socket.id);
    if (user) {
      console.log(`${user.username} disconnected`);
      onlineUsers.delete(socket.id);
      // Broadcast updated user list
      io.emit('users update', Array.from(onlineUsers.values()));
    } else {
      console.log('A user disconnected');
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Share this with others on your network: http://YOUR_LOCAL_IP:${PORT}`);
});

