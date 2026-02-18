// index.js - UPDATED WITH ADMIN WEBSOCKET EVENTS
require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const fileUpload = require('express-fileupload');
const path = require('path');
const { Server } = require("socket.io");
const kioskStatus = require("./routes/kioskStatus");
const configRoutes = require('./routes/configRoutes');
const serialPortsRoute = require('./routes/serialPorts');
const adRoutes = require('./routes/ads');
const adminRoutes = require('./routes/admin');
const flightRoutes = require('./routes/flightRoutes');
const baggageRoutes = require("./routes/baggageRoutes");
const kioskRoutes = require("./routes/kioskRoutes");
const pageTimeoutRoutes = require('./routes/pageTimeoutRoutes');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { 
  cors: { 
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Make io accessible to routes
app.set('socketio', io);

app.use(cors());
app.use(express.json());
app.use(fileUpload());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// In-memory data store for kiosk statuses

// In your main index.js file, change this section:

// In-memory data stores (SEPARATE them)
const kiosks = new Map(); // For kiosk status updates (from POST /update)
const socketConnections = new Map(); // For socket connections

io.on("connection", (socket) => {
  // console.log("🟢 Client connected via Socket.IO:", socket.id);
  
  // Handle kiosk joining
  socket.on('kiosk_join', (kioskId) => {
    socket.join(`kiosk_${kioskId}`);
    console.log(`Kiosk ${kioskId} joined room: kiosk_${kioskId}`);
    
    // Store socket connection separately
    socketConnections.set(socket.id, {
      kioskId: kioskId,
      connectedAt: new Date(),
      lastSeen: new Date()
    });
    
    socket.emit('joined', { kioskId, timestamp: new Date().toISOString() });
  });
  
  // ... other socket events ...
  
  socket.on("disconnect", () => {
    console.log("🔴 Client disconnected:", socket.id);
    socketConnections.delete(socket.id); // Remove from socket connections
  });
});

// Pass BOTH maps to your routes
app.use("/api/kiosks", kioskStatus(kiosks, socketConnections, io));

// Routes
app.use('/api/ads', adRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/flights', flightRoutes);
app.use('/api', configRoutes);
app.use('/api/serial-ports', serialPortsRoute);
app.use('/api/page-timeouts', pageTimeoutRoutes);
app.use("/api/baggage", baggageRoutes);
app.use('/api/kiosks', kioskRoutes);

// Default route
app.get("/", (req, res) => {
  res.send("✅ Central Server is running.");
});

const PORT = process.env.PORT || 7000;
server.listen(PORT, () => {
  console.log(`🚀 Central Server running on port ${PORT}`);
});