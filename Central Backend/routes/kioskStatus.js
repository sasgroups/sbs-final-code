module.exports = (kiosks, socketConnections, io) => {
  const express = require("express");
  const router = express.Router();

  const ACTIVE_TIMEOUT = 30000; // 30 seconds
  const REMOVE_TIMEOUT = 1 * 60 * 1000; // 5 minutes

  // ---------------- POST /update ----------------
router.post("/update", (req, res) => {
  const apiKey = req.headers["x-api-key"];
  const validKey = process.env.API_KEY || "YOUR_SECRET_KEY";
  if (apiKey !== validKey) {
    return res.status(403).json({ error: "Invalid API key" });
  }

  const { kioskId, ...data } = req.body;
  if (!kioskId) return res.status(400).json({ error: "Missing kioskId" });

  // Always use current server time for lastUpdated
  const updated = {
    kioskId,
    ...data,
    lastUpdated: Date.now(), // Force current server timestamp
    timestamp: new Date().toISOString()
  };

  // Ensure status fields are properly formatted
  if (!updated.scaleStatus && updated.scaleStatus !== "Offline ❌") {
    updated.scaleStatus = "Online ✅";
  }
  if (!updated.scannerStatus && updated.scannerStatus !== "Offline ❌") {
    updated.scannerStatus = "Online ✅";
  }
  if (!updated.realsenseStatus && updated.realsenseStatus !== "Offline ❌") {
    updated.realsenseStatus = "Online ✅";
  }

  kiosks.set(kioskId, updated);

  // console.log(`📡 Kiosk update from ${kioskId}:`, {
  //   name: updated.kiosk_name,
  //   scale: updated.scaleStatus,
  //   scanner: updated.scannerStatus,
  //   realsense: updated.realsenseStatus,
  //   time: new Date(updated.lastUpdated).toLocaleString()
  // });

  emitAllKiosks();
  res.json({ success: true });
});

  // ---------------- GET /all ----------------
  router.get("/all", (req, res) => {
    res.json(getAllKiosksWithStatus());
  });

  // ---------------- GET /status/:kioskId ----------------
  router.get("/status/:kioskId", (req, res) => {
    const kioskId = req.params.kioskId;
    const kioskData = kiosks.get(kioskId);
    
    if (!kioskData) {
      return res.status(404).json({ error: "Kiosk not found" });
    }
    
    res.json(getKioskWithStatus(kioskId, kioskData));
  });

  // ---------------- Helper: get kiosk with current status ----------------
// Replace the getKioskWithStatus function with this:
const getKioskWithStatus = (kioskId, kioskData) => {
  const now = Date.now();
  
  // Ensure lastUpdated is a valid number
  let lastUpdated = kioskData.lastUpdated;
  
  // If lastUpdated is a string, convert it to timestamp
  if (typeof lastUpdated === 'string') {
    lastUpdated = new Date(lastUpdated).getTime();
  }
  
  // If lastUpdated is still invalid, use current time
  if (!lastUpdated || isNaN(lastUpdated)) {
    lastUpdated = now;
  }
  
  // Calculate time difference in seconds
  const timeDiff = (now - lastUpdated) / 1000; // Convert to seconds
  
  // Kiosk is considered online if updated within last 10 seconds
  const isActive = timeDiff <= 10; // 10 seconds tolerance
  
  // Check if kiosk has active socket connection (optional)
  let hasActiveSocket = false;
  for (const [socketId, socketData] of socketConnections) {
    if (String(socketData.kioskId) === String(kioskId)) {
      hasActiveSocket = true;
      break;
    }
  }
  
  // Get status from kiosk data or default to "Online ✅" if active
  const scaleStatus = isActive 
    ? (kioskData.scaleStatus || "Online ✅") 
    : "Offline ❌";
    
  const scannerStatus = isActive 
    ? (kioskData.scannerStatus || "Online ✅") 
    : "Offline ❌";
    
  const realsenseStatus = isActive 
    ? (kioskData.realsenseStatus || "Online ✅") 
    : "Offline ❌";
  
  // Format lastSeen timestamp
  let lastSeenFormatted = "Invalid Date";
  try {
    lastSeenFormatted = new Date(lastUpdated).toLocaleString();
  } catch (e) {
    console.error("Error formatting date:", e);
  }
  
  return {
    kioskId: kioskId,
    kiosk_name: kioskData.kiosk_name || `Kiosk-${kioskId}`,
    kiosk_location: kioskData.kiosk_location || "Unknown Location",
    scaleStatus: scaleStatus,
    scannerStatus: scannerStatus,
    realsenseStatus: realsenseStatus,
    weight: kioskData.weight || 0,
    realsenseConnected: isActive ? (kioskData.realsenseConnected || false) : false,
    lastUpdated: lastUpdated,
    lastSeen: lastSeenFormatted,
    isOnline: isActive,
    hasActiveSocket: hasActiveSocket,
    timestamp: new Date(lastUpdated).toISOString(),
    // Add debugging info
    _debug: {
      now: now,
      lastUpdated: lastUpdated,
      timeDiffSeconds: timeDiff,
      isActive: isActive
    }
  };
};

  // ---------------- Helper: get all kiosks with status ----------------
// Add this at the beginning of your getAllKiosksWithStatus function:
const getAllKiosksWithStatus = () => {
  const now = Date.now();
  //console.log("🕐 Current server time:", now, new Date(now).toLocaleString());
  
  const result = {};
  
  for (const [kioskId, kioskData] of kiosks) {
    // console.log(`🔍 Processing kiosk ${kioskId}:`, {
    //   lastUpdated: kioskData.lastUpdated,
    //   lastUpdatedDate: new Date(kioskData.lastUpdated).toLocaleString(),
    //   type: typeof kioskData.lastUpdated
    // });
    
    result[kioskId] = getKioskWithStatus(kioskId, kioskData);
  }
  
  return result;
};

  // ---------------- Helper: emit all kiosks ----------------
  const emitAllKiosks = () => {
    io.emit("update_dashboard", getAllKiosksWithStatus());
  };

  // ---------------- Cleanup interval ----------------
  setInterval(() => {
    const now = Date.now();
    let changed = false;

    // Remove kiosks that haven't updated in REMOVE_TIMEOUT
    for (const [kioskId, kioskData] of kiosks) {
      if (now - kioskData.lastUpdated > REMOVE_TIMEOUT) {
        kiosks.delete(kioskId);
        changed = true;
        console.log(`🗑️ Kiosk ${kioskId} removed due to extended inactivity`);
      }
    }

    if (changed) emitAllKiosks();
  }, 60000); // Check every minute

  // ---------------- Logout endpoint ----------------
  router.post("/logout", (req, res) => {
    const apiKey = req.headers["x-api-key"];
    const validKey = process.env.API_KEY || "YOUR_SECRET_KEY";
    if (apiKey !== validKey) {
      return res.status(403).json({ error: "Invalid API key" });
    }

    const { kioskId } = req.body;
    if (!kioskId) return res.status(400).json({ error: "Missing kioskId" });

    // Remove kiosk from both maps
    kiosks.delete(kioskId);
    
    // Also remove socket connections for this kiosk
    for (const [socketId, socketData] of socketConnections) {
      if (socketData.kioskId === kioskId) {
        socketConnections.delete(socketId);
      }
    }

    console.log(`🚪 Kiosk ${kioskId} logged out and removed`);

    // Notify dashboard
    io.emit("update_dashboard", getAllKiosksWithStatus());
    
    res.json({ success: true, message: `Kiosk ${kioskId} logged out` });
  });

  return router;
};