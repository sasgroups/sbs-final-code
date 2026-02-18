import React, { useEffect, useState, useRef, useCallback } from "react";
import axios from "axios";

const API_URL = process.env.REACT_APP_API_URL;

export default function AdBanner() {
  const [ads, setAds] = useState([]);
  const [currentAdIndex, setCurrentAdIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [KIOSK_ID, setKioskId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const mediaCache = useRef(new Map());
  const nextAdTimer = useRef(null);
  const videoRef = useRef(null);
  const imageRef = useRef(null);

  // Get KIOSK_ID from localStorage on component mount
  useEffect(() => {
    const kioskId = localStorage.getItem("kiosk_id");
    if (kioskId) {
      setKioskId(kioskId);
    } else {
      console.warn("No KIOSK_ID found in localStorage");
      setError("Kiosk ID not found. Please set up the kiosk.");
      setIsLoading(false);
    }
  }, []);

  // Function to get ad source with fallback
  const getAdSource = useCallback((ad) => {
    if (!ad) return "";
    
    // If ad has direct URL (from backend), use it
    if (ad.url) {
      return ad.url;
    }
    
    // If ad is marked as fallback or default
    if (ad.is_fallback || ad.is_default) {
      return `${API_URL}/uploads/${ad.filename}`;
    }
    
    // Normal ad
    return `${API_URL}/uploads/${ad.filename}`;
  }, [API_URL]);

  // Determine if ad is video
  const isAdVideo = useCallback((ad) => {
    return ad.type?.toLowerCase() === "video" || 
           ad.filename?.endsWith(".mp4") ||
           ad.filename?.endsWith(".webm") ||
           ad.filename?.endsWith(".mov");
  }, []);

  // Preload media and store in cache
  const preloadMedia = useCallback((ad) => {
    const adSource = getAdSource(ad);
    const isVideo = isAdVideo(ad);
    
    return new Promise((resolve) => {
      if (isVideo) {
        const video = document.createElement("video");
        video.src = adSource;
        video.preload = "auto";
        video.muted = true;
        
        video.addEventListener("loadeddata", () => {
          mediaCache.current.set(ad.filename, {
            type: "video",
            element: video,
            duration: video.duration * 1000 || 15000,
            loaded: true,
            ad: ad,
            source: adSource
          });
          resolve(true);
        });
        
        video.addEventListener("error", () => {
          console.warn(`Failed to load video: ${adSource}`);
          mediaCache.current.set(ad.filename, {
            type: "image",
            element: null,
            duration: 7000,
            loaded: false,
            ad: ad,
            source: adSource
          });
          resolve(false);
        });
        
        video.load();
      } else {
        const img = new Image();
        img.src = adSource;
        
        img.onload = () => {
          mediaCache.current.set(ad.filename, {
            type: "image",
            element: img,
            duration: 7000,
            loaded: true,
            ad: ad,
            source: adSource
          });
          resolve(true);
        };
        
        img.onerror = () => {
          console.warn(`Failed to load image: ${adSource}`);
          mediaCache.current.set(ad.filename, {
            type: "image",
            element: null,
            duration: 7000,
            loaded: false,
            ad: ad,
            source: adSource
          });
          resolve(false);
        };
      }
    });
  }, [isAdVideo, getAdSource]);

  // Preload all ads
  const preloadAllAds = useCallback(async (adsList) => {
    const preloadPromises = adsList.map(ad => preloadMedia(ad));
    await Promise.all(preloadPromises);
  }, [preloadMedia]);

  // Fetch ads for the specific kiosk
  useEffect(() => {
    if (!KIOSK_ID) return;

    const fetchAds = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        console.log(`Loading ads for kiosk: ${KIOSK_ID}`);
        
        const response = await axios.get(`${API_URL}/api/ads/kiosk/${KIOSK_ID}`, {
          timeout: 10000,
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          }
        });
        
        let adsData = [];
        
        if (response.data && response.data.success === true) {
          adsData = response.data.ads || [];
          console.log(`Extracted ${adsData.length} ads from response`);
        } else {
          throw new Error('Invalid response format');
        }
        
        // If no ads, use default ad
        if (!adsData.length) {
          adsData = [{
            id: 0,
            filename: "default-ad.png",
            type: "image",
            title: "Welcome",
            is_default: true
          }];
        }
        
        setAds(adsData);
        
        // Preload ads
        await preloadAllAds(adsData);
        
        // Start playing immediately after preloading
        if (adsData.length > 0) {
          playCurrentAd(adsData[0]);
        }
        
      } catch (error) {
        console.error("Failed to fetch ads:", error);
        setError("Failed to load advertisements");
        
        // Fallback to default ad
        const defaultAd = [{
          id: 0,
          filename: "default-ad.png",
          type: "image",
          title: "Welcome",
          is_default: true
        }];
        
        setAds(defaultAd);
        await preloadAllAds(defaultAd);
        
        if (defaultAd.length > 0) {
          playCurrentAd(defaultAd[0]);
        }
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchAds();
    
    // Auto-refresh ads every 5 minutes
    const refreshInterval = setInterval(fetchAds, 5 * 60 * 1000);
    
    return () => {
      if (nextAdTimer.current) clearTimeout(nextAdTimer.current);
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.src = "";
      }
      mediaCache.current.clear();
      clearInterval(refreshInterval);
    };
  }, [KIOSK_ID, preloadAllAds]);

  // Play current ad
  const playCurrentAd = useCallback((ad) => {
    if (!ad) return;
    
    const cachedAd = mediaCache.current.get(ad.filename);
    const isVideo = isAdVideo(ad);
    
    // Clear previous timer
    if (nextAdTimer.current) clearTimeout(nextAdTimer.current);
    
    if (isVideo && videoRef.current) {
      const adSource = getAdSource(ad);
      
      // Set video source and play
      videoRef.current.src = adSource;
      videoRef.current.load();
      
      const playPromise = videoRef.current.play();
      
      if (playPromise !== undefined) {
        playPromise.then(() => {
          setIsPlaying(true);
          
          // Set timer based on video duration
          const duration = cachedAd?.duration || 15000;
          nextAdTimer.current = setTimeout(() => {
            // Video will trigger ended event, but this is a backup
            if (videoRef.current && !videoRef.current.ended) {
              setCurrentAdIndex(prev => (prev + 1) % ads.length);
            }
          }, duration);
        }).catch((e) => {
          console.error("Video play failed:", e);
          // If video fails to play, fallback to next ad
          setCurrentAdIndex(prev => (prev + 1) % ads.length);
        });
      }
    } else {
      // For images, just set the timer
      const duration = cachedAd?.duration || 7000;
      nextAdTimer.current = setTimeout(() => {
        setCurrentAdIndex(prev => (prev + 1) % ads.length);
      }, duration);
      setIsPlaying(false);
    }
  }, [ads.length, getAdSource, isAdVideo]);

  // Handle video events
  const handleVideoEnded = useCallback(() => {
    if (nextAdTimer.current) clearTimeout(nextAdTimer.current);
    setCurrentAdIndex(prev => (prev + 1) % ads.length);
  }, [ads.length]);

  const handleVideoError = useCallback((e) => {
    console.error("Video error:", e);
    setIsPlaying(false);
    if (nextAdTimer.current) clearTimeout(nextAdTimer.current);
    setCurrentAdIndex(prev => (prev + 1) % ads.length);
  }, [ads.length]);

  const handleVideoCanPlay = useCallback(() => {
    console.log("Video can play through");
    setIsPlaying(true);
  }, []);

  // Handle image error
  const handleImageError = useCallback((e) => {
    console.error("Image load error");
    e.target.src = `${API_URL}/uploads/default-ad.png`;
  }, [API_URL]);

  // Handle ad rotation
  useEffect(() => {
    if (!ads.length || isLoading || !KIOSK_ID) return;
    
    const currentAd = ads[currentAdIndex];
    if (!currentAd) return;
    
    playCurrentAd(currentAd);
    
    return () => {
      if (nextAdTimer.current) clearTimeout(nextAdTimer.current);
    };
  }, [currentAdIndex, ads, isLoading, KIOSK_ID, playCurrentAd]);


  if (!KIOSK_ID && !isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="text-center p-4">
          <div className="text-red-400 mb-2">
            <svg className="w-12 h-12 mx-auto" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          </div>
          <p className="text-xl font-semibold">Kiosk Not Configured</p>
          <p className="text-gray-400 mt-2">Please set up the kiosk ID in settings</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="flex flex-col items-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-white mb-4"></div>
          <p>Loading advertisements...</p>
        </div>
      </div>
    );
  }

  if (!ads.length) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black text-white">
        <div className="text-center">
          <p className="text-2xl">No advertisements available.</p>
        </div>
      </div>
    );
  }

  const currentAd = ads[currentAdIndex];
  const cachedAd = mediaCache.current.get(currentAd.filename);
  const isVideo = isAdVideo(currentAd);
  const adSource = getAdSource(currentAd);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">

      {/* Error overlay */}
      {error && (
        <div className="absolute top-4 left-4 right-4 bg-red-500/80 text-white p-3 rounded z-10">
          <div className="flex items-center">
            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            {error}
          </div>
        </div>
      )}

      {/* Always render video element (hidden when not used) */}
      <video
        ref={videoRef}
        className={`w-full h-full object-contain ${isVideo ? 'block' : 'hidden'}`}
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        onEnded={handleVideoEnded}
        onError={handleVideoError}
        onCanPlayThrough={handleVideoCanPlay}
      />

      {/* Always render image element (hidden when not used) */}
      {!isVideo && (
        <img
          ref={imageRef}
          src={adSource}
          alt={currentAd.title || "Ad"}
          className="w-full h-full object-contain"
          onError={handleImageError}
        />
      )}
      
      {/* Preload indicator */}
      {cachedAd && !cachedAd.loaded && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <div className="flex flex-col items-center">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-white mb-2"></div>
            <div className="text-white text-sm">Buffering...</div>
          </div>
        </div>
      )}
    
    </div>
  );
}