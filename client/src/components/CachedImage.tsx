import React, { useState, useEffect } from 'react';
import { toCachedImageUrl } from '../lib/api';
import { Box, CircularProgress, Typography } from '@mui/material';
import { BrokenImage } from '@mui/icons-material';

interface CachedImageProps {
  src: string;
  alt?: string;
  style?: React.CSSProperties;
  className?: string;
  ttlHours?: number;
  fallbackSrc?: string;
  onLoad?: () => void;
  onError?: () => void;
}

export default function CachedImage({ 
  src, 
  alt, 
  style, 
  className, 
  ttlHours = 24, 
  fallbackSrc,
  onLoad,
  onError 
}: CachedImageProps) {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!src) {
      setLoading(false);
      setError(true);
      return;
    }

    let cancelled = false;

    const loadImage = async () => {
      try {
        setLoading(true);
        setError(false);
        
        const cachedUrl = await toCachedImageUrl(src, ttlHours);
        
        if (!cancelled) {
          setImageSrc(cachedUrl);
          setLoading(false);
          onLoad?.();
        }
      } catch (err) {
        console.error('[CachedImage] Error loading image:', err);
        if (!cancelled) {
          setError(true);
          setLoading(false);
          
          // Try fallback if provided
          if (fallbackSrc) {
            setImageSrc(fallbackSrc);
            setError(false);
          }
          
          onError?.();
        }
      }
    };

    loadImage();

    return () => {
      cancelled = true;
    };
  }, [src, ttlHours, fallbackSrc, onLoad, onError]);

  if (loading) {
    return (
      <Box 
        sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          minHeight: 60,
          ...style 
        }}
        className={className}
      >
        <CircularProgress size={24} />
      </Box>
    );
  }

  if (error && !fallbackSrc) {
    return (
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center', 
          justifyContent: 'center',
          minHeight: 60,
          color: 'text.secondary',
          ...style 
        }}
        className={className}
      >
        <BrokenImage sx={{ fontSize: 32, mb: 1 }} />
        <Typography variant="caption">Image not available</Typography>
      </Box>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={alt}
      style={style}
      className={className}
      onError={() => {
        if (fallbackSrc && imageSrc !== fallbackSrc) {
          setImageSrc(fallbackSrc);
        } else {
          setError(true);
          onError?.();
        }
      }}
    />
  );
}
