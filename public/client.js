let localStream;
let remoteStream;
let peerConnection;
let roomId;
let userId;
let socket;

const configuration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// Generate random user ID
userId = Math.random().toString(36).substring(2, 15);

// Initialize socket connection
socket = io();

// Socket event handlers
socket.on('user-connected', async (remoteUserId) => {
    console.log('User connected:', remoteUserId);
    document.getElementById('waitingMessage').style.display = 'none';
    await createOffer(remoteUserId);
});

socket.on('user-disconnected', (remoteUserId) => {
    console.log('User disconnected:', remoteUserId);
    if (remoteStream) {
        remoteStream.getTracks().forEach(track => track.stop());
    }
    document.getElementById('waitingMessage').style.display = 'block';
    document.getElementById('remoteVideo').srcObject = null;
    remoteStream = null;
});

socket.on('offer', async (offer, fromUserId) => {
    console.log('Received offer from:', fromUserId);
    await createAnswer(offer, fromUserId);
});

socket.on('answer', async (answer, fromUserId) => {
    console.log('Received answer from:', fromUserId);
    if (peerConnection) {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
    }
});

socket.on('ice-candidate', async (candidate, fromUserId) => {
    console.log('Received ICE candidate from:', fromUserId);
    if (peerConnection) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
});

async function joinCall() {
    const roomInput = document.getElementById('roomInput');
    roomId = roomInput.value.trim();
    
    if (!roomId) {
        alert('Please enter a room name');
        return;
    }
    
    await joinRoom(roomId);
}

async function createRoom() {
    roomId = Math.random().toString(36).substring(2, 10);
    document.getElementById('roomInput').value = roomId;
    await joinRoom(roomId);
}

async function joinRoom(roomId) {
    try {
        // Get local media stream
        localStream = await navigator.mediaDevices.getUserMedia({ 
            video: true, 
            audio: true 
        });
        
        document.getElementById('localVideo').srcObject = localStream;
        
        // Join room
        socket.emit('join-room', roomId, userId);
        
        // Update UI
        document.getElementById('joinSection').style.display = 'none';
        document.getElementById('callSection').style.display = 'block';
        document.getElementById('roomName').textContent = roomId;
        
        // Initialize peer connection
        initializePeerConnection();
        
    } catch (error) {
        console.error('Error joining room:', error);
        alert('Could not access camera/microphone. Please check permissions.');
    }
}

function initializePeerConnection() {
    peerConnection = new RTCPeerConnection(configuration);
    
    // Add local stream tracks
    if (localStream) {
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });
    }
    
    // Handle remote stream
    peerConnection.ontrack = (event) => {
        if (!remoteStream) {
            remoteStream = new MediaStream();
            document.getElementById('remoteVideo').srcObject = remoteStream;
        }
        event.streams[0].getTracks().forEach(track => {
            remoteStream.addTrack(track);
        });
    };
    
    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', event.candidate, roomId);
        }
    };
}

async function createOffer(remoteUserId) {
    try {
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        socket.emit('offer', offer, remoteUserId);
    } catch (error) {
        console.error('Error creating offer:', error);
    }
}

async function createAnswer(offer, fromUserId) {
    try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        socket.emit('answer', answer, fromUserId);
    } catch (error) {
        console.error('Error creating answer:', error);
    }
}

function leaveCall() {
    // Stop all tracks
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    if (remoteStream) {
        remoteStream.getTracks().forEach(track => track.stop());
    }
    
    // Close peer connection
    if (peerConnection) {
        peerConnection.close();
    }
    
    // Reset UI
    document.getElementById('joinSection').style.display = 'flex';
    document.getElementById('callSection').style.display = 'none';
    document.getElementById('roomInput').value = '';
    document.getElementById('waitingMessage').style.display = 'block';
    document.getElementById('localVideo').srcObject = null;
    document.getElementById('remoteVideo').srcObject = null;
    
    // Reset variables
    localStream = null;
    remoteStream = null;
    peerConnection = null;
    
    // Reconnect socket
    socket.disconnect();
    socket.connect();
}

function toggleMute() {
    if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            const muteBtn = document.getElementById('muteBtn');
            muteBtn.textContent = audioTrack.enabled ? '🎤 Mute' : '🔇 Unmute';
            muteBtn.classList.toggle('active', !audioTrack.enabled);
        }
    }
}

function toggleVideo() {
    if (localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            const videoBtn = document.getElementById('videoBtn');
            videoBtn.textContent = videoTrack.enabled ? '📹 Stop Video' : '📹 Start Video';
            videoBtn.classList.toggle('active', !videoTrack.enabled);
        }
    }
}

async function shareScreen() {
    try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        
        // Replace video track
        const videoTrack = screenStream.getVideoTracks()[0];
        const sender = peerConnection.getSenders().find(s => s.track.kind === 'video');
        
        if (sender) {
            sender.replaceTrack(videoTrack);
        }
        
        // Update local video
        localStream.getVideoTracks()[0].stop();
        localStream.removeTrack(localStream.getVideoTracks()[0]);
        localStream.addTrack(videoTrack);
        document.getElementById('localVideo').srcObject = localStream;
        
        // Handle screen sharing stop
        videoTrack.onended = () => {
            // Restore camera
            navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
                const newVideoTrack = stream.getVideoTracks()[0];
                const sender = peerConnection.getSenders().find(s => s.track.kind === 'video');
                if (sender) {
                    sender.replaceTrack(newVideoTrack);
                }
                localStream.removeTrack(localStream.getVideoTracks()[0]);
                localStream.addTrack(newVideoTrack);
                document.getElementById('localVideo').srcObject = localStream;
            });
        };
        
    } catch (error) {
        console.error('Error sharing screen:', error);
    }
}
