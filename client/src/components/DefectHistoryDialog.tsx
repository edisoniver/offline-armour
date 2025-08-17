import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Typography,
  Box,
  Chip,
  CircularProgress,
  Tooltip
} from '@mui/material';
import { fetchDefectHistory, fetchDefectPhotos, toAbsoluteImageUrl } from '../lib/api';

interface DefectHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  parentCrackId: string;
  currentDefectId: string;
  onSelectDefect: (defect: any) => void;
}

export default function DefectHistoryDialog({
  open,
  onClose,
  parentCrackId,
  currentDefectId,
  onSelectDefect
}: DefectHistoryDialogProps) {
  const [loading, setLoading] = useState(false);
  const [historyData, setHistoryData] = useState<any>(null);
  const [defects, setDefects] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actualParentId, setActualParentId] = useState<string>('');
  const [actualCurrentId, setActualCurrentId] = useState<string>('');
  
  // Photos for each defect
  const [defectPhotos, setDefectPhotos] = useState<Map<string, any[]>>(new Map());

  useEffect(() => {
    if (open && parentCrackId) {
      console.log('[DefectHistoryDialog] Opening dialog with:', { parentCrackId, currentDefectId });
      loadHistory();
    }
  }, [open, parentCrackId, currentDefectId]);

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      console.log('[DefectHistoryDialog] Loading history for parent:', parentCrackId);
      const data = await fetchDefectHistory(parentCrackId);
      console.log('[DefectHistoryDialog] History data:', data);
      
      setHistoryData(data);
      
      if (data && data.data) {
        const allDefects = [];
        
        console.log('[DefectHistoryDialog] Raw API data:', {
          mainDefectId: data.data.id,
          mainDefectStatus: data.data.status,
          defectCracksArray: data.data.defectCracks?.map((c: any) => ({ id: c.id, status: c.status })) || []
        });
        
        // Add the main defect record (data.data)
        if (data.data.id) {
          const mainDefect = {
            id: data.data.id,
            defectId: data.data.id,
            length: data.data.length,
            status: data.data.status,
            dateRecorded: data.data.dateRecorded,
            createdAt: data.data.createdAt,
            customerNote: data.data.customerNote,
            name: data.data.name,
            images: data.data.images // Include images from history data
          };
          allDefects.push(mainDefect);
          console.log('[DefectHistoryDialog] Added main defect:', mainDefect);
        }
        
        // Add all defect crack records (data.data.defectCracks)
        if (data.data.defectCracks && Array.isArray(data.data.defectCracks)) {
          data.data.defectCracks.forEach((crack: any, index: number) => {
            const crackDefect = {
              id: crack.id,
              defectId: crack.id,
              length: crack.length,
              status: crack.status,
              dateRecorded: crack.dateRecorded,
              createdAt: crack.createdAt,
              customerNote: crack.customerNote,
              name: crack.name,
              images: crack.images // Include images from history data
            };
            allDefects.push(crackDefect);
            console.log(`[DefectHistoryDialog] Added defectCrack ${index}:`, crackDefect);
          });
        }
        
        // Sort by ID (newest first for display)
        const sortedDefects = allDefects.sort((a: any, b: any) => {
          const aId = parseInt(a.id || '0');
          const bId = parseInt(b.id || '0');
          return bId - aId;
        });
        
        // Find the actual parent (oldest) and current (newest) IDs by sorting ALL defects by ID
        const sortedForParentChild = [...allDefects].sort((a: any, b: any) => {
          return parseInt(a.id || '0') - parseInt(b.id || '0'); // Ascending (oldest first)
        });
        
        const oldestDefect = sortedForParentChild[0]; // First = oldest (smallest ID)
        const newestDefect = sortedForParentChild[sortedForParentChild.length - 1]; // Last = newest (largest ID)
        
        console.log('[DefectHistoryDialog] All defect records found:', {
          mainDefectId: data.data.id,
          defectCracksCount: data.data.defectCracks?.length || 0,
          totalDefects: sortedDefects.length,
          allDefectIds: allDefects.map(d => d.id),
          sortedForParentChild: sortedForParentChild.map(d => d.id),
          actualParentId: oldestDefect?.id,
          actualCurrentId: newestDefect?.id,
          passedParentCrackId: parentCrackId,
          areSame: oldestDefect?.id === newestDefect?.id
        });
        
        // Set the actual calculated parent and current IDs
        setActualParentId(oldestDefect?.id || parentCrackId);
        setActualCurrentId(newestDefect?.id || currentDefectId);
        setDefects(sortedDefects);
        
        // Load photos for each defect
        loadPhotosForDefects(sortedDefects);
      } else {
        console.log('[DefectHistoryDialog] No data found in response');
        setDefects([]);
        setActualParentId('');
        setActualCurrentId('');
        setDefectPhotos(new Map());
      }
    } catch (err) {
      console.error('[DefectHistoryDialog] Error loading history:', err);
      setError(err instanceof Error ? err.message : 'Failed to load defect history');
      setDefects([]);
      setActualParentId('');
      setActualCurrentId('');
      setDefectPhotos(new Map());
    } finally {
      setLoading(false);
    }
  };

  const loadPhotosForDefects = async (defects: any[]) => {
    const photosMap = new Map<string, any[]>();
    
    for (const defect of defects) {
      const defectId = String(defect.id || defect.defectId);
      try {
        console.log('[DefectHistoryDialog] Loading photos for defect:', defectId);
        console.log('[DefectHistoryDialog] Defect data:', defect);
        
        let processedPhotos: any[] = [];
        
        // Check if defect already has images in the history data
        if (defect.images && Array.isArray(defect.images)) {
          console.log('[DefectHistoryDialog] Found images in defect data:', defect.images);
          processedPhotos = defect.images;
          photosMap.set(defectId, processedPhotos);
          console.log('[DefectHistoryDialog] Used defect images:', defectId, 'count:', processedPhotos.length);
          continue;
        }
        
        // If no images in defect data, set empty array (skip API call as it's returning auth errors)
        console.log('[DefectHistoryDialog] No images found in defect data for:', defectId);
        photosMap.set(defectId, []);
        
      } catch (error) {
        console.warn('[DefectHistoryDialog] Error processing photos for defect:', defectId, error);
        photosMap.set(defectId, []);
      }
    }
    
    setDefectPhotos(photosMap);
  };

  const handleSelectDefect = (defect: any) => {
    onSelectDefect(defect);
    onClose();
  };

  const getStatusColor = (status: string) => {
    if (!status) return '#2196f3';
    const s = status.toLowerCase();
    if (s === 'new') return '#f44336';
    if (s === 'static') return '#2196f3';
    if (s === 'repaired') return '#4caf50';
    if (s === 'not inspected') return '#9e9e9e';
    if (s === 'increased') return '#ff9800';
    return '#2196f3';
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box>
          <Typography variant="h6">Defect History</Typography>
          <Typography variant="body2" color="text.secondary">
            Parent Crack ID: {actualParentId || parentCrackId}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Current ID: {actualCurrentId || currentDefectId}
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
          Select a defect from the history to update the leader line to that current ID. Photos are shown below each defect.
        </Typography>

        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {error && (
          <Typography variant="body1" color="error" sx={{ textAlign: 'center', py: 2 }}>
            {error}
          </Typography>
        )}

        {!loading && !error && defects.length === 0 && (
          <Typography variant="body1" sx={{ textAlign: 'center', py: 4 }}>
            No defect history found for this parent crack ID.
          </Typography>
        )}

        {!loading && defects.length > 0 && (
          <List sx={{ maxHeight: 400, overflow: 'auto' }}>
            {defects.map((defect, index) => {
              const defectId = String(defect.id || defect.defectId);
              const length = defect.length || defect.crackLength || 'N/A';
              const status = defect.status?.name || defect.status || 'Unknown';
              // Check if this is the current defect by comparing with the passed currentDefectId
              const isCurrentDefect = defectId === String(currentDefectId);
              
              if (index === 0) {
                console.log('[DefectHistoryDialog] Comparison check:', {
                  defectId,
                  currentDefectId,
                  currentDefectIdString: String(currentDefectId),
                  isCurrentDefect
                });
              }
              const dateRecorded = defect.dateRecorded || defect.createdAt || 'Unknown date';
              
              return (
                <ListItem key={index} disablePadding sx={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <ListItemButton
                    onClick={() => handleSelectDefect(defect)}
                    disabled={isCurrentDefect}
                    sx={{
                      borderLeft: `4px solid ${getStatusColor(status)}`,
                      pl: 2,
                      backgroundColor: isCurrentDefect ? 'action.selected' : 'transparent',
                      '&:hover': {
                        backgroundColor: isCurrentDefect ? 'action.selected' : 'action.hover'
                      }
                    }}
                  >
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="subtitle1">
                            Current ID: {defectId}
                          </Typography>
                          {isCurrentDefect && (
                            <Chip label="Current" size="small" color="primary" />
                          )}
                          <Chip 
                            label={status} 
                            size="small" 
                            sx={{ 
                              backgroundColor: getStatusColor(status), 
                              color: 'white' 
                            }} 
                          />
                        </Box>
                      }
                      secondary={
                        <>
                          <Typography variant="body2" component="span">
                            Length: {length} • Date: {dateRecorded}
                          </Typography>
                          {defect.customerNote && (
                            <Typography variant="body2" component="div" sx={{ mt: 0.5, fontStyle: 'italic' }}>
                              Note: {defect.customerNote}
                            </Typography>
                          )}
                        </>
                      }
                    />
                  </ListItemButton>
                  
                  {/* Photos for this defect */}
                  {(() => {
                    const photos = defectPhotos.get(defectId) || [];
                    if (photos.length > 0) {
                      return (
                        <Box sx={{ px: 2, pb: 2 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                            Photos ({photos.length}):
                          </Typography>
                          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            {photos.slice(0, 4).map((photo: any, photoIndex: number) => {
                              // Handle the image data structure: photos have a "data" property with the image path
                              const photoPath = photo?.data || photo?.url || photo?.imageUrl || photo?.state || '';
                              const photoUrl = toAbsoluteImageUrl(photoPath);
                              console.log('[DefectHistoryDialog] Photo:', photo, 'Path:', photoPath, 'URL:', photoUrl);
                              return (
                                <img
                                  key={photoIndex}
                                  src={photoUrl}
                                  alt={photo?.text || `Photo ${photoIndex + 1}`}
                                  style={{
                                    width: 80,
                                    height: 60,
                                    objectFit: 'cover',
                                    borderRadius: 4,
                                    border: '1px solid #ddd'
                                  }}
                                  onError={(e) => {
                                    console.warn('[DefectHistoryDialog] Photo failed to load:', photoUrl);
                                    (e.target as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              );
                            })}
                            {photos.length > 4 && (
                              <Box sx={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'center',
                                width: 80,
                                height: 60,
                                bgcolor: 'grey.100',
                                borderRadius: 1,
                                border: '1px solid #ddd'
                              }}>
                                <Typography variant="caption" color="text.secondary">
                                  +{photos.length - 4}
                                </Typography>
                              </Box>
                            )}
                          </Box>
                        </Box>
                      );
                    } else {
                      return (
                        <Box sx={{ px: 2, pb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            No photos available
                          </Typography>
                        </Box>
                      );
                    }
                  })()}
                </ListItem>
              );
            })}
          </List>
        )}

        {historyData && historyData.data && (
          <Box sx={{ mt: 2, p: 2, backgroundColor: 'grey.50', borderRadius: 1 }}>
            <Typography variant="subtitle2" gutterBottom>
              Additional Information:
            </Typography>
            {historyData.data.name && (
              <Typography variant="body2">
                Name: {historyData.data.name}
              </Typography>
            )}
            {historyData.data.positionCode && (
              <Typography variant="body2">
                Position: {historyData.data.positionCode}
              </Typography>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
}
