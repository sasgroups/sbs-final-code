import React, { useEffect, useState, useCallback } from "react";
import io from "socket.io-client";
import axios from "axios";
import {
  Wifi,
  WifiOff,
  Scale,
  Camera,
  Barcode,
  AlertCircle,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  MapPin,
  Power
} from "lucide-react";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:7000";
const socket = io(API_URL);

const KioskStatusDashboard = () => {
  const [allKiosks, setAllKiosks] = useState([]);
  const [kioskStatuses, setKioskStatuses] = useState({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: "status", direction: "desc" });

  // Fetch all kiosks from the API
  const fetchAllKiosks = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/kiosks/getAllKiosks`);
      setAllKiosks(res.data || []);
    } catch (err) {
      console.error("Error fetching all kiosks:", err);
    }
  };

  // Fetch real-time statuses
  const fetchStatuses = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/api/kiosks/all`);
      setKioskStatuses(res.data || {});
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Error fetching kiosk statuses:", err);
    }
  }, []);

  // Initial data fetch
  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      await Promise.all([fetchAllKiosks(), fetchStatuses()]);
      setLoading(false);
    };
    
    fetchInitialData();
    const interval = setInterval(fetchStatuses, 3000);
    
    return () => clearInterval(interval);
  }, [fetchStatuses]);

  // Socket.IO real-time updates
  useEffect(() => {
    socket.on("update_dashboard", (data) => {
      console.log("📡 Real-time update received:", data);
      setKioskStatuses(data);
      setLastUpdated(new Date());
    });

    return () => {
      socket.off("update_dashboard");
    };
  }, []);

  // Merge and sort kiosks
  const mergedKiosks = allKiosks
    .map(kiosk => {
      const kioskId = kiosk.id || kiosk.kiosk_id || kiosk.kiosk_name;
      const status = kioskStatuses[kioskId] || {};
      
      const scaleOnline = status.scaleStatus?.includes("Online") || false;
      const scannerOnline = status.scannerStatus?.includes("Online") || false;
      const cameraOnline = status.realsenseStatus?.includes("online") || false;
      
      const isOnline = status.isOnline || (scaleOnline && scannerOnline && cameraOnline);
      
      // Calculate individual component status with names
      const components = {
        scale: {
          online: scaleOnline,
          name: "Weighing Scale"
        },
        scanner: {
          online: scannerOnline,
          name: "Barcode Scanner"
        },
        camera: {
          online: cameraOnline,
          name: "Camera"
        }
      };
      
      const onlineComponents = Object.values(components).filter(comp => comp.online).length;
      const totalComponents = Object.keys(components).length;
      
      return {
        ...kiosk,
        ...status,
        id: kioskId,
        isOnline,
        components,
        onlineComponents,
        totalComponents,
        kiosk_name: kiosk.kiosk_name || status.kiosk_name || kioskId,
        kiosk_location: kiosk.kiosk_location || status.kiosk_location || "Unknown",
        lastUpdated: status.lastUpdated || status.lastSeen || kiosk.last_updated
      };
    })
    .sort((a, b) => {
      // Sort by status (online first), then by number of online components
      if (sortConfig.key === "status") {
        if (a.isOnline !== b.isOnline) {
          return sortConfig.direction === "desc" 
            ? (b.isOnline ? 1 : -1) - (a.isOnline ? 1 : -1)
            : (a.isOnline ? 1 : -1) - (b.isOnline ? 1 : -1);
        }
        return sortConfig.direction === "desc"
          ? b.onlineComponents - a.onlineComponents
          : a.onlineComponents - b.onlineComponents;
      }
      
      // Sort by other fields
      if (a[sortConfig.key] < b[sortConfig.key]) {
        return sortConfig.direction === "asc" ? -1 : 1;
      }
      if (a[sortConfig.key] > b[sortConfig.key]) {
        return sortConfig.direction === "asc" ? 1 : -1;
      }
      return 0;
    });

  // Handle sort
  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc"
    }));
  };

  // Summary counts
  const totalKiosks = mergedKiosks.length;
  const onlineKiosks = mergedKiosks.filter(k => k.isOnline).length;
  const offlineKiosks = totalKiosks - onlineKiosks;

  // Filter kiosks
  const filteredKiosks = mergedKiosks.filter(k => {
    if (filter === "all") return true;
    return filter === "online" ? k.isOnline : !k.isOnline;
  });

  // Manual refresh
  const handleRefresh = async () => {
    setLoading(true);
    await Promise.all([fetchAllKiosks(), fetchStatuses()]);
    setLoading(false);
  };

  // Component status indicator for individual columns
  const ComponentStatusCell = ({ online, name }) => (
    <div className="flex flex-col items-center">
      {name === "Weighing Scale" && <Scale size={24} className={online ? "text-green-500" : "text-red-500"} />}
      {name === "Barcode Scanner" && <Barcode size={24} className={online ? "text-green-500" : "text-red-500"} />}
      {name === "Camera" && <Camera size={24} className={online ? "text-green-500" : "text-red-500"} />}
      <span className={`text-xs mt-1 px-2 py-1 rounded-full ${online ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
        {online ? "Online" : "Offline"}
      </span>
    </div>
  ); 

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-800 flex items-center">
              <div className="mr-3 p-2 bg-blue-100 rounded-lg">
                <Power className="text-blue-600" size={28} />
              </div>
              Kiosk Status Dashboard
            </h1>
            <p className="text-gray-600 mt-2">Monitor all kiosk devices in real-time</p>
          </div>
          
          <div className="mt-4 md:mt-0 flex items-center space-x-4">
            <div className="text-sm text-gray-500">
              <Clock size={16} className="inline mr-1" />
              Last updated: {lastUpdated ? lastUpdated.toLocaleTimeString() : "Never"}
            </div>
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={18} className={`mr-2 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <SummaryCard
            title="Total Kiosks"
            count={totalKiosks}
            icon={<Power size={24} />}
            color="bg-gradient-to-r from-gray-500 to-gray-600"
            onClick={() => setFilter("all")}
            active={filter === "all"}
          />
          <SummaryCard
            title="Online"
            count={onlineKiosks}
            icon={<Wifi size={24} />}
            color="bg-gradient-to-r from-green-500 to-emerald-600"
            onClick={() => setFilter("online")}
            active={filter === "online"}
          />
          <SummaryCard
            title="Offline"
            count={offlineKiosks}
            icon={<WifiOff size={24} />}
            color="bg-gradient-to-r from-red-500 to-rose-600"
            onClick={() => setFilter("offline")}
            active={filter === "offline"}
          />
        </div>
      </div>

      {/* Kiosk Table */}
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold text-gray-800">
              Kiosk Status ({filteredKiosks.length} of {totalKiosks})
            </h2>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">Filter:</span>
              <div className="flex bg-gray-100 rounded-lg p-1">
                {["all", "online", "offline"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                      filter === f
                        ? "bg-white shadow text-blue-600"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort("status")}
                >
                  <div className="flex items-center">
                    Status
                    {sortConfig.key === "status" && (
                      <span className="ml-1">{sortConfig.direction === "asc" ? "↑" : "↓"}</span>
                    )}
                  </div>
                </th>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort("kiosk_name")}
                >
                  <div className="flex items-center">
                    Kiosk Name
                    {sortConfig.key === "kiosk_name" && (
                      <span className="ml-1">{sortConfig.direction === "asc" ? "↑" : "↓"}</span>
                    )}
                  </div>
                </th>
                <th 
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort("kiosk_location")}
                >
                  <div className="flex items-center">
                    <MapPin size={14} className="mr-1" />
                    Location
                  </div>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Weighing Scale
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Barcode Scanner
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Camera
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Last Active
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center">
                    <div className="flex justify-center items-center">
                      <RefreshCw className="animate-spin text-blue-500 mr-3" />
                      <span className="text-gray-600">Loading kiosk data...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredKiosks.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center text-gray-500">
                      <AlertCircle size={48} className="mb-4 text-gray-400" />
                      <p className="text-lg">No kiosks found</p>
                      <p className="text-sm mt-1">Try changing your filter settings</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredKiosks.map((kiosk, idx) => (
                  <tr 
                    key={kiosk.id} 
                    className={`hover:bg-gray-50 transition-colors ${
                      kiosk.isOnline ? 'bg-green-50/50' : 'bg-red-50/50'
                    }`}
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className={`p-2 rounded-lg mr-3 ${
                          kiosk.isOnline ? 'bg-green-100' : 'bg-red-100'
                        }`}>
                          {kiosk.isOnline ? (
                            <CheckCircle className="text-green-600" size={20} />
                          ) : (
                            <XCircle className="text-red-600" size={20} />
                          )}
                        </div>
                        <div>
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                            kiosk.isOnline
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {kiosk.isOnline ? 'Online' : 'Offline'}
                          </span>
                          <p className="text-xs text-gray-500 mt-1">
                            {kiosk.onlineComponents} of {kiosk.totalComponents} components online
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <div className="font-medium text-gray-900">{kiosk.kiosk_name}</div>
                        {/* <div className="text-sm text-gray-500 font-mono">{kiosk.id}</div> */}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <MapPin size={16} className="text-gray-400 mr-2" />
                        <span className="text-gray-700">{kiosk.kiosk_location}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <ComponentStatusCell online={kiosk.components.scale.online} name={kiosk.components.scale.name} />
                    </td>
                    <td className="px-6 py-4">
                      <ComponentStatusCell online={kiosk.components.scanner.online} name={kiosk.components.scanner.name} />
                    </td>
                    <td className="px-6 py-4">
                      <ComponentStatusCell online={kiosk.components.camera.online} name={kiosk.components.camera.name} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <Clock size={16} className="text-gray-400 mr-2" />
                        <div>
                          <div className="text-gray-900">
                            {kiosk.lastUpdated 
                              ? new Date(kiosk.lastUpdated).toLocaleDateString()
                              : "Never"
                            }
                          </div>
                          <div className="text-sm text-gray-500">
                            {kiosk.lastUpdated 
                              ? new Date(kiosk.lastUpdated).toLocaleTimeString()
                              : ""
                            }
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
          <div className="flex justify-between items-center text-sm text-gray-500">
            <div>
              Showing <span className="font-semibold">{filteredKiosks.length}</span> of{' '}
              <span className="font-semibold">{totalKiosks}</span> kiosks
            </div>
            <div className="flex items-center space-x-4">
              <span className="flex items-center">
                <div className="w-3 h-3 bg-green-500 rounded-full mr-1"></div>
                <span className="mr-3">Online</span>
                <div className="w-3 h-3 bg-red-500 rounded-full mr-1"></div>
                <span>Offline</span>
              </span>
              <span className="text-xs">
                Auto-refresh every 3 seconds
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-6 p-4 bg-white rounded-lg shadow">
        <h3 className="font-medium text-gray-700 mb-3">Status Legend</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg mr-3">
              <CheckCircle className="text-green-600" size={20} />
            </div>
            <div>
              <p className="font-medium">Online</p>
              <p className="text-sm text-gray-600">All components functioning</p>
            </div>
          </div>
          <div className="flex items-center">
            <div className="p-2 bg-red-100 rounded-lg mr-3">
              <XCircle className="text-red-600" size={20} />
            </div>
            <div>
              <p className="font-medium">Offline</p>
              <p className="text-sm text-gray-600">One or more components offline</p>
            </div>
          </div>
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg mr-3">
              <AlertCircle className="text-blue-600" size={20} />
            </div>
            <div>
              <p className="font-medium">Degraded</p>
              <p className="text-sm text-gray-600">Some components not responding</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const SummaryCard = ({ title, count, icon, color, onClick, active }) => (
  <div
    onClick={onClick}
    className={`relative p-5 rounded-xl shadow-lg cursor-pointer transition-all transform hover:scale-[1.02] ${
      active ? "ring-2 ring-offset-2 ring-blue-500 shadow-lg" : ""
    } ${color} text-white`}
  >
    <div className="flex justify-between items-start">
      <div>
        <p className="text-sm opacity-90">{title}</p>
        <p className="text-3xl font-bold mt-2">{count}</p>
      </div>
      <div className="p-3 bg-white/20 rounded-lg">
        {icon}
      </div>
    </div>
    {active && (
      <div className="absolute -top-2 -right-2 w-4 h-4 bg-blue-500 rounded-full"></div>
    )}
  </div>
);

export default KioskStatusDashboard;