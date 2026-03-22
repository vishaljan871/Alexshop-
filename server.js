const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Store rooms and their users
const rooms = {};

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-room', (roomId, userId) => {
        socket.join(roomId);
        
        // Initialize room if it doesn't exist
        if (!rooms[roomId]) {
            rooms[roomId] = [];
        }
        
        // Add user to room
        rooms[roomId].push(socket.id);
        
        // Notify other users in room
        socket.to(roomId).emit('user-connected', userId);
        
        console.log(`User ${userId} joined room ${roomId}`);
        
        // Handle disconnection
        socket.on('disconnect', () => {
            console.log('User disconnected:', socket.id);
            
            // Remove user from room
            if (rooms[roomId]) {
                const index = rooms[roomId].indexOf(socket.id);
                if (index > -1) {
                    rooms[roomId].splice(index, 1);
                }
                
                // Delete room if empty
                if (rooms[roomId].length === 0) {
                    delete rooms[roomId];
                }
            }
            
            socket.to(roomId).emit('user-disconnected', userId);
        });
        
        // Handle offer
        socket.on('offer', (offer, targetUserId) => {
            socket.to(targetUserId).emit('offer', offer, socket.id);
        });
        
        // Handle answer
        socket.on('answer', (answer, targetUserId) => {
            socket.to(targetUserId).emit('answer', answer, socket.id);
        });
        
        // Handle ICE candidates
        socket.on('ice-candidate', (candidate, targetUserId) => {
            socket.to(targetUserId).emit('ice-candidate', candidate, socket.id);
        });
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
