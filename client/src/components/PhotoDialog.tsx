import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { fetchDefectPhotos, fetchDefectHistory } from '../lib/api';
import CachedImage from './CachedImage';

type Source = { defectId?: string | number; parentCrackId?: string | number };

export default function PhotoDialog({ open, onClose, source }: { open: boolean; onClose: () => void; source: Source | null }) {
  const [photos, setPhotos] = useState<any[]>([]);

  useEffect(() => {
    if (!open || !source) return;
    (async () => {
      try {
        let imgs: any[] = [];
        if (source.defectId) {
          const p = await fetchDefectPhotos(source.defectId);
          if (Array.isArray(p)) imgs = p;
        }
        if (imgs.length === 0 && source.parentCrackId) {
          const h = await fetchDefectHistory(source.parentCrackId);
          imgs = (h?.data?.images ?? []) as any[];
        }
        setPhotos(imgs);
      } catch {
        setPhotos([]);
      }
    })();
  }, [open, JSON.stringify(source || {})]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        Photos
        <IconButton onClick={onClose} size="small"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((p, i) => (
            <CachedImage 
              key={i} 
              src={p?.url || p?.imageUrl || p?.state || p?.data || ''} 
              alt="defect photo"
              style={{ width: 220, height: 160, objectFit: 'cover', borderRadius: 4 }} 
              ttlHours={48} // Cache defect photos for 2 days
            />
          ))}
          {photos.length === 0 && (
            <div>No photos available</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}


