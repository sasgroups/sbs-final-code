import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Timmer from "../components/Timmer";
import axios from "axios";
import { useTranslation } from "react-i18next";
import AdBanner from "./AdBanner";
import Language from "../components/Language";

const API_URL = process.env.REACT_APP_API_URL;
const API_URL2 = process.env.REACT_APP_API_URL_KIOSK;
const API_URL3 = process.env.REACT_APP_API_URL_Camera;

export default function BaggageCheckPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { baggageData = {} } = location.state || {};

  const [currentWeight, setCurrentWeight] = useState(0);
  const [volume, setVolume] = useState(0);
  const [dimensions, setDimensions] = useState({
    height: 0,
    width: 0,
    length: 0,
  });
  const [objectDetected, setObjectDetected] = useState(false);
  const [noBagTimeout, setNoBagTimeout] = useState(false);
  const [weightStable, setWeightStable] = useState(false);
  const [isLoadingLimits, setIsLoadingLimits] = useState(true);

  const { t } = useTranslation();
  const [limits, setLimits] = useState({ maxWeight: null, maxVolume: null });
  const { airline = "", flightType = "", origin, destination } = baggageData;

  const isLoadingVolume = currentWeight > 0.1 && (!objectDetected || volume === 0);
  const isReady = currentWeight > 0.1 && objectDetected && volume > 0;

  // Status functions with custom yellow thresholds
  const getWeightStatus = (value, limit) => {
    if (value <= 0) return "gray";
    const diff = value - limit;
    if (diff <= 0) return "green";
    if (diff > 0 && diff <= 1) return "yellow"; // 1 kg threshold for weight
    return "red";
  };

  const getVolumeStatus = (value, limit) => {
    if (value <= 0) return "gray";
    const diff = value - limit;
    if (diff <= 0) return "green";
    if (diff > 0 && diff <= 5) return "yellow"; // 5 cm threshold for volume
    return "red";
  };

  const handleCompleteCheck = async () => {
    if (!isReady) {
      alert(t("noBaggageDetectedAlert") || "Please place baggage on the scale");
      return;
    }

    const payload = {
      airline,
      flightType,
      origin,
      destination,
      weight: currentWeight,
      height: dimensions.height,
      width: dimensions.width,
      length: dimensions.length,
      volume,
      status: {
        weight: currentWeight <= limits.maxWeight ? "ok" : "over",
        volume: volume <= limits.maxVolume ? "ok" : "over",
      },
    };

    console.log("📦 Sending baggage data:", payload);

    try {
      const res = await axios.post(`${API_URL}/api/baggage/save-check`, payload);
      console.log("✅ Backend response:", res.data);
      navigate("/ad_player");
    } catch (err) {
      console.error("❌ Failed to save baggage check:", err.message);
      if (err.response) console.error("Server error:", err.response.data);
      alert("❌ Failed to save baggage check!");
    }
  };

  // Fetch weight every 1s with stability check
  useEffect(() => {
    let stableCount = 0;
    let previousWeight = 0;

    const fetchWeight = async () => {
      try {
        const res = await axios.get(`${API_URL2}/api/weight`);
        if (res.data?.weight !== undefined) {
          const newWeight = res.data.weight;
          setCurrentWeight(newWeight);

          if (Math.abs(newWeight - previousWeight) < 0.1) {
            stableCount++;
            if (stableCount >= 3 && newWeight > 0.1) {
              setWeightStable(true);
            }
          } else {
            stableCount = 0;
            setWeightStable(false);
          }
          previousWeight = newWeight;
        }
      } catch (err) {
        console.error("❌ Failed to fetch weight:", err.message);
      }
    };

    fetchWeight();
    const interval = setInterval(fetchWeight, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch object/dimensions every 5s
  useEffect(() => {
    let timeoutId;

    const fetchObject = async () => {
      try {
        const res = await axios.get(`${API_URL3}/api/detection`);
        if (res.data?.detected && weightStable && currentWeight > 0.1) {
          clearTimeout(timeoutId);
          setDimensions({
            height: res.data.height_cm,
            width: res.data.width_cm,
            length: res.data.length_cm,
          });
          const totalLinearCm = res.data.height_cm + res.data.width_cm + res.data.length_cm;
          setVolume(Math.round(totalLinearCm));
          setObjectDetected(true);
          setNoBagTimeout(false);
        } else {
          setDimensions({ height: 0, width: 0, length: 0 });
          setVolume(0);
          setObjectDetected(false);

          timeoutId = setTimeout(() => setNoBagTimeout(true), 1500);
        }
      } catch (err) {
        console.error("❌ Failed to fetch object data:", err.message);
      }
    };

    fetchObject();
    const interval = setInterval(fetchObject, 5000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeoutId);
    };
  }, [currentWeight, weightStable]);

  // Fetch airline limits with loading state
  useEffect(() => {
    const fetchLimits = async () => {
      setIsLoadingLimits(true);
      try {
        if (baggageData.maxWeight && baggageData.maxVolume) {
          setLimits({
            maxWeight: baggageData.maxWeight,
            maxVolume: baggageData.maxVolume,
          });
          setIsLoadingLimits(false);
          return;
        }

        if (airline && flightType) {
          const res = await axios.get(`${API_URL}/api/flights`);
          const match = res.data.find((f) => f.airline === airline);
          if (match) {
            setLimits({
              maxWeight:
                flightType === "Domestic"
                  ? match.max_weight_domestic
                  : match.max_weight_international,
              maxVolume:
                flightType === "Domestic"
                  ? match.max_volume_domestic
                  : match.max_volume_international,
            });
          } else {
            console.warn("No matching airline found");
            setLimits({ maxWeight: null, maxVolume: null });
          }
        } else {
          setLimits({ maxWeight: null, maxVolume: null });
        }
      } catch (err) {
        console.error("❌ Failed to fetch limits:", err.message);
        setLimits({ maxWeight: null, maxVolume: null });
      } finally {
        setIsLoadingLimits(false);
      }
    };

    fetchLimits();
  }, [airline, flightType, baggageData]);

  const weightLimit = parseFloat(limits.maxWeight) || 0;
  const volumeLimit = parseFloat(limits.maxVolume) || 0;

  const weightStatus = getWeightStatus(currentWeight, weightLimit);
  const volumeStatus = getVolumeStatus(volume, volumeLimit);

  const statusColors = {
    gray: {
      bg: "bg-slate-700/50",
      border: "border-slate-600/50",
      text: "text-slate-400",
      icon: "⚪",
    },
    green: {
      bg: "bg-emerald-500/10",
      border: "border-emerald-500/30",
      text: "text-emerald-400",
      icon: "✅",
    },
    yellow: {
      bg: "bg-amber-500/10",
      border: "border-amber-500/30",
      text: "text-amber-400",
      icon: "⚠️",
    },
    red: {
      bg: "bg-red-500/10",
      border: "border-red-500/30",
      text: "text-red-400",
      icon: "❌",
    },
  };

  if (isLoadingLimits) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-slate-900">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 shadow-lg max-w-md text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-slate-500 border-t-transparent mx-auto mb-4"></div>
          <p className="text-slate-300">Loading airline limits...</p>
        </div>
      </div>
    );
  }

  if (!limits.maxWeight || !limits.maxVolume) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-slate-900">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 shadow-lg max-w-md text-center">
          <h1 className="text-2xl font-bold text-red-400 mb-3">
            ❌ {t("missingData")}
          </h1>
          <p className="text-slate-300 mb-6">{t("missingDataDesc")}</p>
          <button
            className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors border border-slate-600"
            onClick={() => navigate(-1)}
          >
            {t("goBack")}
          </button>
        </div>
      </div>
    );
  }

  // Main UI
  return (
    <div className="min-h-screen flex flex-col bg-slate-900">
      {/* Top Ad */}
      <div style={{ height: "50vh" }}>
        <AdBanner height="100%" />
      </div>

      {/* Bottom Content */}
      <div className="h-full overflow-y-auto px-4" style={{ height: "50vh" }}>
        <Timmer />
        <div className="w-full">
          <Language />
        </div>

        <div className="bg-slate-800/50 text-white border border-slate-700/50 rounded-xl p-8 shadow-lg w-full max-w-7xl flex flex-col gap-6 text-center m-10 mx-auto backdrop-blur-sm">
          {currentWeight <= 0.1 ? (
            /* ----- No baggage at all ----- */
            <div className="flex flex-col items-center justify-center gap-4 py-20 bg-slate-800/70 border border-slate-700 rounded-xl text-slate-300 font-semibold">
              <span className="text-6xl mb-2">🛄</span>
              <p className="text-2xl text-slate-200">{t("No Baggage Detected")}</p>
              <p className="text-lg text-slate-400">{t("Please place your baggage on the scale")}</p>
              <div className="mt-4 p-4 bg-slate-900/50 rounded-lg">
                <p className="text-sm text-slate-500">
                  Current reading: Weight = {currentWeight.toFixed(2)} kg
                </p>
              </div>
            </div>
          ) : isLoadingVolume ? (
            /* ----- Weight detected, waiting for volume ----- */
            <div className="flex flex-col items-center justify-center gap-6 py-20 bg-slate-800/70 border border-slate-700 rounded-xl">
              <div className="animate-spin rounded-full h-16 w-16 border-4 border-slate-500 border-t-transparent"></div>
              <p className="text-2xl text-slate-200">{t("Measuring baggage size...")}</p>
              <p className="text-lg text-slate-400">{t("Please wait a moment")}</p>
              <div className="mt-2 p-3 bg-slate-900/50 rounded-lg">
                <p className="text-sm text-slate-400">
                  {t("Weight")}: <span className="text-white font-semibold">{currentWeight.toFixed(2)} kg</span>
                </p>
              </div>
            </div>
          ) : (
            /* ----- Both weight and volume available ----- */
            <>
              <div className="mb-2">
                <h1 className="text-3xl font-bold text-slate-100">⚖️ {t("placeBaggage")}</h1>
                <p className="mt-2 text-slate-400">{t("scaleInstruction")}</p>
                {airline && (
                  <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-slate-800 rounded-lg border border-slate-700">
                    <span className="text-slate-300">✈️ {airline}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">{flightType}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">
                      {origin} → {destination}
                    </span>
                  </div>
                )}
              </div>

              {/* Measurement Cards */}
              <div className="flex justify-center gap-8 w-full max-w-7xl">
                {/* Weight Card */}
                <div
                  className={`relative w-full sm:w-[500px] p-8 rounded-2xl shadow-xl backdrop-blur-sm transition-all duration-300 ${
                    statusColors[weightStatus].bg
                  } ${statusColors[weightStatus].border} border`}
                >
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-700 text-4xl rounded-full shadow-lg p-3 border border-slate-600">
                    ⚖️
                  </div>
                  <h2 className="text-xl font-semibold mb-4 text-slate-300">{t("weight")}</h2>
                  <p className="text-7xl font-dsdigital text-slate-100">
                    {currentWeight > 0 ? currentWeight.toFixed(2) : "--"}{" "}
                    <span className="text-2xl ml-2 text-slate-400">{t("kg")}</span>
                  </p>
                  <div className="mt-6 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-400">{t("max")}:</p>
                      <p className="text-xl font-semibold text-slate-300">
                        {limits.maxWeight || "--"} {t("kg")}
                      </p>
                    </div>
                    <div
                      className={`px-4 py-2 rounded-lg ${statusColors[weightStatus].bg} border ${statusColors[weightStatus].border}`}
                    >
                      <p
                        className={`text-lg font-semibold flex items-center gap-2 ${statusColors[weightStatus].text}`}
                      >
                        <span>{statusColors[weightStatus].icon}</span>
                        {weightStatus === "gray"
                          ? t("noBaggage")
                          : weightStatus === "green"
                          ? t("withinLimit")
                          : weightStatus === "yellow"
                          ? t("slightlyOver")
                          : t("overLimit")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Volume Card */}
                <div
                  className={`relative w-full sm:w-[500px] p-8 rounded-2xl shadow-xl backdrop-blur-sm transition-all duration-300 ${
                    statusColors[volumeStatus].bg
                  } ${statusColors[volumeStatus].border} border`}
                >
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-700 text-4xl rounded-full shadow-lg p-3 border border-slate-600">
                    📏
                  </div>
                  <h2 className="text-xl font-semibold mb-4 text-slate-300">{t("Total Size (L+W+H)")}</h2>
                  <p className="text-7xl font-dsdigital text-slate-100 tracking-widest">
                    {volume > 0 ? volume : "--"} <span className="text-2xl ml-2 text-slate-400">cm</span>
                  </p>
                  <div className="mt-6 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-400">{t("max")}:</p>
                      <p className="text-xl font-semibold text-slate-300">
                        {limits.maxVolume || "--"} cm
                      </p>
                    </div>
                    <div
                      className={`px-4 py-2 rounded-lg ${statusColors[volumeStatus].bg} border ${statusColors[volumeStatus].border}`}
                    >
                      <p
                        className={`text-lg font-semibold flex items-center gap-2 ${statusColors[volumeStatus].text}`}
                      >
                        <span>{statusColors[volumeStatus].icon}</span>
                        {volumeStatus === "gray"
                          ? t("noBaggage")
                          : volumeStatus === "green"
                          ? t("withinLimit")
                          : volumeStatus === "yellow"
                          ? t("slightlyOver")
                          : t("overLimit")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Individual Dimensions */}
              <div className="flex justify-between gap-4 mt-6">
                <div className="flex-1 bg-slate-800/50 text-slate-100 p-4 rounded-xl border border-slate-700/50">
                  <p className="text-sm text-slate-400 mb-2">{t("Length")}</p>
                  <p className="text-4xl font-dsdigital text-white">
                    {dimensions.length > 0 ? dimensions.length : "--"}
                  </p>
                  <span className="text-sm text-slate-500">cm</span>
                </div>
                <div className="flex-1 bg-slate-800/50 text-slate-100 p-4 rounded-xl border border-slate-700/50">
                  <p className="text-sm text-slate-400 mb-2">{t("Width")}</p>
                  <p className="text-4xl font-dsdigital text-white">
                    {dimensions.width > 0 ? dimensions.width : "--"}
                  </p>
                  <span className="text-sm text-slate-500">cm</span>
                </div>
                <div className="flex-1 bg-slate-800/50 text-slate-100 p-4 rounded-xl border border-slate-700/50">
                  <p className="text-sm text-slate-400 mb-2">{t("Height")}</p>
                  <p className="text-4xl font-dsdigital text-white">
                    {dimensions.height > 0 ? dimensions.height : "--"}
                  </p>
                  <span className="text-sm text-slate-500">cm</span>
                </div>
              </div>
            </>
          )}

          {/* Action Buttons */}
          <div className="flex gap-6 mt-10 flex-wrap justify-center">
            <button
              className="px-8 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl border border-slate-700 hover:border-slate-600 transition-all duration-200"
              onClick={() => navigate(-1)}
            >
              {t("scanAgain")}
            </button>
            <button
              className={`px-8 py-3 font-semibold rounded-xl transition-all duration-200 ${
                !isReady
                  ? "bg-slate-800/50 text-slate-500 cursor-not-allowed border border-slate-700"
                  : "bg-slate-900 hover:bg-slate-700 text-white border border-slate-700 hover:scale-105 shadow-lg shadow-slate-900/20"
              }`}
              onClick={handleCompleteCheck}
              disabled={!isReady}
            >
              {t("completeCheck")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}