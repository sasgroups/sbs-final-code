// WelcomeAdPage.js - With Polling for Real-time Updates
import React, { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API_URL = process.env.REACT_APP_API_URL;

export default function WelcomeAdPage() {
  const navigate = useNavigate();
  const [ads, setAds] = useState([]);
  const [adIndex, setAdIndex] = useState(0);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [KIOSK_ID, setKioskId] = useState(null);
  const [lastUpdateTime, setLastUpdateTime] = useState(null);
  const videoRef = useRef(null);
  const imageRef = useRef(null);
  
  // Refs for polling
  const pollIntervalRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem("kioskToken");
    const id = localStorage.getItem("kiosk_id");

    if (!token || !id) {
      navigate("/");
      return;
    }

    setKioskId(id);
    
    // Cleanup on unmount
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [navigate]);

  // Carousel data
  const carouselData = [
    {
      title: "Welcome to Smart Baggage Check",
      description: "Fast, accurate weight and dimension measurement for all airlines",
    },
    {
      title: "Touch Screen to Begin",
      description: "Place your baggage on the scale and follow the instructions",
    },
    {
      title: "Multiple Airlines Supported",
      description: "Real-time baggage limit checking for over 50 airlines worldwide",
    },
  ];

  // Function to get ad source with fallback
  const getAdSource = useCallback((ad) => {
    if (!ad) return "/default-ad.png";
    
    if (ad.is_fallback || ad.is_default) {
      return "/default-ad.png";
    }
    
    if (ad.url) {
      return ad.url;
    }
    
    if (ad.filename) {
      return `${API_URL}/uploads/${ad.filename}`;
    }
    
    return "/default-ad.png";
  }, [API_URL]);

  // Function to check if ads have changed
  const compareAds = (oldAds, newAds) => {
    if (!oldAds || !newAds) return true;
    if (oldAds.length !== newAds.length) return true;
    
    // Compare IDs
    const oldIds = oldAds.map(ad => ad.id).sort().join(',');
    const newIds = newAds.map(ad => ad.id).sort().join(',');
    
    if (oldIds !== newIds) return true;
    
    return false;
  };

  // Function to load ads with polling - SIMPLIFIED VERSION
  const loadAds = async (showLoading = true) => {
    if (!KIOSK_ID) {
      console.log("Waiting for kiosk ID...");
      return;
    }
    
    try {
      if (showLoading) setIsLoading(true);
      
      const response = await axios.get(`${API_URL}/api/ads/kiosk/${KIOSK_ID}`, {
        params: {
          t: Date.now(), // Cache busting parameter
        },
        timeout: 5000,
      });
      
      console.log("API Response:", response.data);
      
      if (response.data && response.data.success === true) {
        const adsArray = response.data.ads || [];
        console.log(`Received ${adsArray.length} ads`);
        
        if (adsArray.length > 0) {
          setAds(prevAds => {
            const hasChanged = compareAds(prevAds, adsArray);
            if (hasChanged) {
              console.log("Ads changed, updating...");
              setLastUpdateTime(new Date().toLocaleTimeString());
              // Reset to first ad when ads change
              setAdIndex(0);
              return adsArray;
            }
            return prevAds;
          });
        } else {
          console.log("No ads found, using fallback");
          // Fallback to default ad
          setAds([{
            id: 0,
            filename: "default-ad.png",
            type: "image",
            title: "Welcome to Baggage Check",
            is_default: true,
            kiosk_id: null
          }]);
        }
      } else {
        console.error("Invalid API response format:", response.data);
      }
    } catch (error) {
      console.error("Error loading ads:", error.message);
      // Don't set error state to avoid showing error message
      
      // Only set fallback if we have no ads at all
      if (ads.length === 0) {
        setAds([{
          id: 0,
          filename: "default-ad.png",
          type: "image",
          title: "Welcome to Baggage Check",
          is_default: true,
          kiosk_id: null
        }]);
      }
    } finally {
      if (showLoading) {
        setIsLoading(false);
        console.log("Loading finished");
      }
    }
  };

  // Initial load and setup polling - SIMPLIFIED
  useEffect(() => {
    if (!KIOSK_ID) return;
    
    console.log("Starting ad loading for kiosk:", KIOSK_ID);
    
    // Initial load
    loadAds(true);
    
    // Start polling every 10 seconds for new ads
    pollIntervalRef.current = setInterval(() => {
      console.log("Polling for new ads...");
      loadAds(false); // Don't show loading indicator for polls
    }, 10000); // Poll every 10 seconds
    
    // Cleanup
    return () => {
      console.log("Cleaning up polling interval");
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [KIOSK_ID]);

  // Carousel auto-slide
  useEffect(() => {
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselData.length);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Ad rotation logic
  useEffect(() => {
    if (ads.length <= 1) return;
    
    const currentAd = ads[adIndex];
    
    if (currentAd?.type === "image") {
      // Show image for 7 seconds
      const timer = setTimeout(() => {
        setAdIndex((prev) => (prev + 1) % ads.length);
      }, 7000);
      
      return () => clearTimeout(timer);
    }
    
    // For videos, handle in onEnded event
  }, [ads, adIndex]);

  // Handle video end
  const handleVideoEnded = () => {
    setAdIndex((prev) => (prev + 1) % ads.length);
  };

  // Handle video errors
  const handleVideoError = (e) => {
    console.error("Video playback error:", e);
    
    // Try to play next ad
    setTimeout(() => {
      setAdIndex((prev) => (prev + 1) % ads.length);
    }, 1000);
  };

  // Handle image errors
  const handleImageError = (e) => {
    console.error("Image load error:", e);
    
    // Use relative path for default image in public folder
    e.target.src = "/default-ad.png";
    
    // If default also fails, go to next ad
    e.target.onerror = () => {
      console.error("Default ad image also failed to load");
      setTimeout(() => {
        setAdIndex((prev) => (prev + 1) % ads.length);
      }, 1000);
    };
  };

  // Navigate on click
  const handleClick = () => {
    navigate("/home");
  };

  // Safely get current ad with fallback
  const currentAd = ads[adIndex] || {
    id: 0,
    filename: "default-ad.png",
    type: "image",
    title: "Welcome to Baggage Check",
    is_default: true
  };

  // Get ad source safely
  const adSource = getAdSource(currentAd);
  const isImage = currentAd.type === "image";
  const isVideo = currentAd.type === "video";
  const hasAds = ads.length > 0;

  // If still loading after 5 seconds, show something anyway
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isLoading) {
        console.log("Loading timeout - showing default content");
        setIsLoading(false);
        if (ads.length === 0) {
          setAds([{
            id: 0,
            filename: "default-ad.png",
            type: "image",
            title: "Welcome to Baggage Check",
            is_default: true,
            kiosk_id: null
          }]);
        }
      }
    }, 5000);
    
    return () => clearTimeout(timer);
  }, [isLoading, ads.length]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col cursor-pointer bg-black"
      onClick={handleClick}
    >
      {/* Loading screen - ONLY show for initial load */}
      {isLoading && (
        <div className="fixed inset-0 flex items-center justify-center bg-black z-50">
          <div className="text-white text-2xl flex flex-col items-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-white mb-4"></div>
            Loading advertisements...
            <div className="text-sm text-gray-400 mt-2">Kiosk ID: {KIOSK_ID}</div>
          </div>
        </div>
      )}

      {/* Top Carousel */}
      <div className="h-[11%] min-h-[120px] pb-6 flex flex-col items-center justify-center bg-gradient-to-b from-slate-900 to-slate-800 text-white p-2">
        <div className="w-full h-full flex flex-col items-center justify-center text-center">
          <h1 className="text-3xl font-bold mb-1 tracking-tight">
            {carouselData[carouselIndex].title}
          </h1>
          <p className="text-lg mb-2 text-slate-200">{carouselData[carouselIndex].description}</p>
          <p className="text-xl text-amber-400 font-semibold">
            Touch anywhere to continue
          </p>
        </div>

        <div className="flex mt-2 gap-2">
          {carouselData.map((_, idx) => (
            <button
              key={idx}
              onClick={(e) => {
                e.stopPropagation();
                setCarouselIndex(idx);
              }}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${
                idx === carouselIndex 
                  ? "bg-white scale-110" 
                  : "bg-gray-500 hover:bg-gray-400"
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            ></button>
          ))}
        </div>
      </div>

      {/* Ad Display Area */}
      <div className="flex-1 relative bg-black overflow-hidden">
        {hasAds ? (
          isImage ? (
            <div className="w-full h-full flex items-center justify-center">
              <img
                ref={imageRef}
                src={adSource}
                className="w-full h-full object-cover"
                alt={currentAd.title || "Advertisement"}
                loading="eager"
                onError={handleImageError}
                onLoad={() => console.log(`Image loaded: ${currentAd.filename || 'default'}`)}
              />
            </div>
          ) : isVideo ? (
            <div className="w-full h-full">
              <video
                ref={videoRef}
                src={adSource}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
                onEnded={handleVideoEnded}
                onError={handleVideoError}
                onCanPlayThrough={() => {
                  console.log(`Video ready: ${currentAd.filename || 'default'}`);
                }}
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
              />
              
              <div className="absolute top-0 left-0 w-full h-16 bg-gradient-to-b from-black/50 to-transparent"></div>
              <div className="absolute bottom-0 left-0 w-full h-16 bg-gradient-to-t from-black/50 to-transparent"></div>
              
              {currentAd.title && (
                <div className="absolute bottom-4 left-4 bg-black/50 text-white px-3 py-1.5 rounded text-sm backdrop-blur-sm">
                  {currentAd.title}
                </div>
              )}
            </div>
          ) : (
            // Unknown type, show default
            <div className="w-full h-full flex flex-col items-center justify-center text-white">
              <img
                src="/default-ad.png"
                alt="Default Advertisement"
                className="w-full h-full object-cover"
              />
            </div>
          )
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white">
            <img
              src="/default-ad.png"
              alt="Default Advertisement"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-10 text-center">
              <p className="text-2xl">No advertisements available.</p>
              <p className="text-lg mt-2 text-gray-400">Touch screen to continue</p>
            </div>
          </div>
        )}
      </div>
      

      {/* <div style={{ display: 'none' }}>
        <div>Kiosk ID: {KIOSK_ID}</div>
        <div>Ads Count: {ads.length}</div>
        <div>Current Index: {adIndex}</div>
        <div>Loading: {isLoading ? 'Yes' : 'No'}</div>
        <div>Last Update: {lastUpdateTime || 'Never'}</div>
      </div>
       */}
      {/* Styles */}
      <style>{`
        @keyframes progress {
          from { width: 100%; }
          to { width: 0%; }
        }
        
        video {
          transform: translateZ(0);
          backface-visibility: hidden;
          perspective: 1000;
          -webkit-transform: translateZ(0);
          -webkit-backface-visibility: hidden;
          -webkit-perspective: 1000;
        }
        
        * {
          user-select: none;
          -webkit-user-select: none;
          -webkit-tap-highlight-color: transparent;
        }
        
        /* Optimize for 4K displays */
        @media (min-width: 3840px) {
          .text-3xl { font-size: 2.5rem; }
          .text-xl { font-size: 1.75rem; }
          .text-lg { font-size: 1.5rem; }
          .text-sm { font-size: 1rem; }
        }
        
        /* Force hardware acceleration */
        .bg-black {
          -webkit-transform: translate3d(0,0,0);
          transform: translate3d(0,0,0);
        }
      `}</style>
    </div>
  );
}