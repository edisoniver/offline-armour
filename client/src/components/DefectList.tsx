import { useEffect, useMemo, useState } from 'react';
import { fetchDefects, fetchDefectHistory, searchDefects, fetchDefectPhotos } from '../lib/api';
import { db } from '../lib/db';
import { 
  Box, Button, Divider, List, ListItem, ListItemButton, ListItemText, TextField, Typography, 
  IconButton, Tooltip, Menu, MenuItem, Chip, FormControlLabel, Checkbox, InputAdornment,
  Avatar, ListItemAvatar
} from '@mui/material';
import { 
  Search, FilterList, Info, Visibility, MoreVert, 
  Warning, CheckCircle, Error, Schedule, Build, Cancel,
  CameraAlt, LocationOn, BugReport, Engineering,
  ExpandMore, ExpandLess, Code, Business, CheckCircleOutline
} from '@mui/icons-material';
import { toProxiedImageUrl } from '../lib/api';
import PhotoDialog from './PhotoDialog';
import CachedImage from './CachedImage';
import { useAppStore } from '../store/useStore';
import { generatePayloadHash, generateFolderName } from '../lib/db';

type DefectItem = any;

interface DefectListProps {
  externalPayload?: string;
  onPayloadChange?: (payload: string) => void;
  assetProfileName?: string;
}

// Function to get status color
function getStatusColor(status: string): string {
  if (!status) return '#9e9e9e'; // Default grey
  const s = status.toLowerCase();
  if (s === 'new') return '#f44336'; // Red
  if (s === 'static') return '#2196f3'; // Blue
  if (s === 'repaired') return '#4caf50'; // Green
  if (s === 'not inspected') return '#9e9e9e'; // Grey
  if (s === 'increased') return '#ff9800'; // Orange
  return '#9e9e9e'; // Default grey
}

// Function to get status icon
function getStatusIcon(status: string) {
  if (!status) return <Schedule />;
  const s = status.toLowerCase();
  if (s === 'new') return <Warning />;
  if (s === 'static') return <BugReport />;
  if (s === 'repaired') return <CheckCircle />;
  if (s === 'not inspected') return <Schedule />;
  if (s === 'increased') return <Error />;
  if (s === 'missed') return <Cancel />;
  return <BugReport />;
}

// Function to get defect severity color based on length
function getSeverityColor(length: any): string {
  if (!length || isNaN(parseFloat(length))) return '#9e9e9e';
  const len = parseFloat(length);
  if (len < 10) return '#4caf50'; // Green - minor
  if (len < 50) return '#ff9800'; // Orange - moderate
  return '#f44336'; // Red - severe
}

export default function DefectList({ externalPayload, onPayloadChange, assetProfileName }: DefectListProps = {}) {
  const { setCurrentDefects, setCurrentPayloadHash, setCurrentFolderName, setCurrentAssetTitle, currentFolderName, currentAssetTitle } = useAppStore();
  const [defects, setDefects] = useState<DefectItem[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payloadJson, setPayloadJson] = useState<string>(externalPayload || '');
  const [hover, setHover] = useState<{ x: number; y: number; photos: any[] } | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoSource, setPhotoSource] = useState<{ defectId?: string | number; parentCrackId?: string | number } | null>(null);
  
  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; defect: any } | null>(null);
  
  // Filter and search state
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showPayload, setShowPayload] = useState(false);
  const [filterAlreadyPlaced, setFilterAlreadyPlaced] = useState(false);
  const [filterRepaired, setFilterRepaired] = useState(true);
  const [filterNotInspected, setFilterNotInspected] = useState(true);
  const [filterMissed, setFilterMissed] = useState(true);
  
  // Defect placement tracking
  const [defectPlacements, setDefectPlacements] = useState<Map<string, string[]>>(new Map());
  const [diagramNames, setDiagramNames] = useState<Map<string, string>>(new Map());

  // Sync with external payload
  useEffect(() => {
    if (externalPayload !== undefined) {
      setPayloadJson(externalPayload);
    }
  }, [externalPayload]);

  // Notify parent of payload changes
  const handlePayloadChange = (newPayload: string) => {
    setPayloadJson(newPayload);
    onPayloadChange?.(newPayload);
  };

  // Function to load placements and diagram names
  const loadPlacementsAndDiagrams = async () => {
    try {
      console.log('[DefectList] Loading defect placements...');
      const placements = await (db as any).defectPlacements?.toArray() || [];
      console.log('[DefectList] Found placements:', placements);
      
      const placementMap = new Map<string, string[]>();
      
      placements.forEach((placement: any) => {
        if (!placementMap.has(placement.defectId)) {
          placementMap.set(placement.defectId, []);
        }
        placementMap.get(placement.defectId)!.push(placement.diagramId);
      });
      
      console.log('[DefectList] Placement map:', placementMap);
      setDefectPlacements(placementMap);

      // Load diagram names
      const diagrams = await (db as any).diagrams?.toArray() || [];
      const nameMap = new Map<string, string>();
      
      diagrams.forEach((diagram: any) => {
        nameMap.set(diagram.id, diagram.name || `Diagram ${diagram.id.slice(0, 8)}`);
      });
      
      setDiagramNames(nameMap);
    } catch (error) {
      console.error('[DefectList] Error loading defect placements:', error);
    }
  };

  // Load defect placements and diagram names from database
  useEffect(() => {
    loadPlacementsAndDiagrams();
  }, [defects.length]); // Only depend on length to avoid infinite loops

  // Also reload placements when component mounts or when we need to refresh
  useEffect(() => {
    const interval = setInterval(() => {
      loadPlacementsAndDiagrams();
    }, 5000); // Refresh every 5 seconds

    return () => clearInterval(interval);
  }, []);

  // Function to filter defects based on search term and filters
  const getFilteredDefects = () => {
    let filtered = defects;

    // Search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((defect: any) => {
        const defectId = String(defect.defectId ?? defect.id ?? '');
        const parentId = String(defect.parentCrackId ?? '');
        const currentId = String(defect.currentCrackId ?? '');
        const description = String(defect.positionCode ?? defect.description ?? '');
        
        return defectId.toLowerCase().includes(searchLower) ||
               parentId.toLowerCase().includes(searchLower) ||
               currentId.toLowerCase().includes(searchLower) ||
               description.toLowerCase().includes(searchLower);
      });
    }

    // Already placed filter
    if (filterAlreadyPlaced) {
      filtered = filtered.filter((defect: any) => {
        const defectId = String(defect.defectId ?? defect.id ?? '');
        const parentId = String(defect.parentCrackId ?? '');
        return !defectPlacements.has(defectId) && !defectPlacements.has(parentId);
      });
    }

    // Status filters
    filtered = filtered.filter((defect: any) => {
      const status = (defect.status?.name ?? defect.status ?? '').toLowerCase();
      
      if (status === 'repaired' && !filterRepaired) return false;
      if (status === 'not inspected' && !filterNotInspected) return false;
      if (status === 'missed' && !filterMissed) return false;
      
      return true;
    });

    return filtered;
  };

  // Function to process defect data and extract current crack IDs
  const processDefectData = async (rawDefects: any[]): Promise<any[]> => {
    const processedDefects = [];
    
    for (let index = 0; index < rawDefects.length; index++) {
      const defect = rawDefects[index];
      console.log(`[DefectList] Raw defect ${index}:`, {
        id: defect.id,
        length: defect.length,
        status: defect.status,
        defectCracksCount: defect.defectCracks?.length || 0,
        defectCracksIds: defect.defectCracks?.map((c: any) => c.id) || []
      });
      
      // Collect ALL defect records (main + defectCracks) to find oldest and newest
      const allDefectRecords = [];
      
      // Add the main defect record
      allDefectRecords.push({
        id: defect.id,
        length: defect.length,
        status: defect.status,
        dateRecorded: defect.dateRecorded,
        customerNote: defect.customerNote,
        createdAt: defect.createdAt
      });
      
      // Add all defectCracks records
      if (defect.defectCracks && Array.isArray(defect.defectCracks)) {
        defect.defectCracks.forEach((crack: any, crackIndex: number) => {
          console.log(`[DefectList] DefectCrack ${crackIndex}:`, {
            id: crack.id,
            length: crack.length,
            status: crack.status
          });
          allDefectRecords.push({
            id: crack.id,
            length: crack.length,
            status: crack.status,
            dateRecorded: crack.dateRecorded,
            customerNote: crack.customerNote,
            createdAt: crack.createdAt
          });
        });
      } else {
        console.log('[DefectList] No defectCracks found for defect:', defect.id);
        
        // If no defectCracks, try to fetch full history to get complete data
        try {
          console.log('[DefectList] Fetching full history for defect:', defect.id);
          const historyData = await fetchDefectHistory(defect.id);
          
          if (historyData?.data?.defectCracks && Array.isArray(historyData.data.defectCracks)) {
            console.log('[DefectList] Found history data with defectCracks:', historyData.data.defectCracks.map((c: any) => c.id));
            
            // Add the main record from history
            if (historyData.data.id) {
              allDefectRecords.push({
                id: historyData.data.id,
                length: historyData.data.length,
                status: historyData.data.status,
                dateRecorded: historyData.data.dateRecorded,
                customerNote: historyData.data.customerNote,
                createdAt: historyData.data.createdAt
              });
            }
            
            // Add all defectCracks from history
            historyData.data.defectCracks.forEach((crack: any, crackIndex: number) => {
              console.log(`[DefectList] History DefectCrack ${crackIndex}:`, {
                id: crack.id,
                length: crack.length,
                status: crack.status
              });
              allDefectRecords.push({
                id: crack.id,
                length: crack.length,
                status: crack.status,
                dateRecorded: crack.dateRecorded,
                customerNote: crack.customerNote,
                createdAt: crack.createdAt
              });
            });
          }
        } catch (historyError) {
          console.warn('[DefectList] Failed to fetch history for defect:', defect.id, historyError);
        }
      }
      
      // Sort ALL records by ID to find oldest and newest
      const sortedRecords = allDefectRecords.sort((a: any, b: any) => {
        return parseInt(a.id || '0') - parseInt(b.id || '0'); // Ascending (oldest first)
      });
      
      // Parent crack ID = OLDEST defect ID (first in sorted array)
      const parentCrackId = sortedRecords[0].id;
      
      // Current crack ID = NEWEST defect ID (last in sorted array)  
      const newestRecord = sortedRecords[sortedRecords.length - 1];
      const currentCrackId = newestRecord.id;
      
      console.log('[DefectList] Processing defect:', {
        parentCrackId: parentCrackId,
        currentCrackId: currentCrackId,
        allRecordIds: allDefectRecords.map(r => r.id),
        sortedIds: sortedRecords.map(r => r.id),
        totalRecords: allDefectRecords.length
      });
      
      // Return processed defect with current crack information
      const processedDefect = {
        ...defect,
        // Keep original defect data but override key fields with newest record data
        currentCrackId: currentCrackId,
        parentCrackId: parentCrackId,
        length: newestRecord.length || defect.length,
        status: newestRecord.status || defect.status,
        dateRecorded: newestRecord.dateRecorded || defect.dateRecorded,
        customerNote: newestRecord.customerNote || defect.customerNote,
        // For drag and drop, we want to use the current crack ID as the defectId
        defectId: currentCrackId,
        id: currentCrackId // Override the ID to show current crack ID
      };
      
      processedDefects.push(processedDefect);
    }
    
    return processedDefects;
  };

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDefects();
      let defectsArray: any[] = [];
      if (Array.isArray(data)) defectsArray = data;
      else if (data && typeof data === 'object' && Array.isArray((data as any).data)) defectsArray = (data as any).data;
      
      // Process defects to extract current crack IDs
      const processedDefects = await processDefectData(defectsArray);
      setDefects(processedDefects);
      setCurrentDefects(processedDefects); // Update global store
      await db.defectSnapshots.put({ id: String(Date.now()), fetchedAt: Date.now(), defects: data });
    } catch (err) {
      console.error('Error loading defects:', err);
      setError(err instanceof Error ? err.message : 'Failed to load defects');
      setDefects([]);
      setCurrentDefects([]); // Clear global store on error
    } finally {
      setLoading(false);
    }
  }

  async function runQuery(body?: any) {
    setLoading(true);
    setError(null);
    try {
      const parsed = body ?? (payloadJson?.trim() ? JSON.parse(payloadJson) : {});
      const payloadString = JSON.stringify(parsed);
      
      // Generate payload hash and folder name for this query
      const payloadHash = generatePayloadHash(payloadString);
      const folderName = generateFolderName(payloadString);
      
      // Update global store with current payload info
      setCurrentPayloadHash(payloadHash);
      setCurrentFolderName(folderName);
      setCurrentAssetTitle(assetProfileName || null);
      
      const data = await searchDefects(parsed);
      const arr = Array.isArray((data as any).data) ? (data as any).data : Array.isArray(data) ? data : [];
      
      // Process defects to extract current crack IDs  
      const processedDefects = await processDefectData(arr);
      console.log('[DefectList] Processed defects with current crack IDs:', processedDefects.map(d => ({ 
        parentCrackId: d.parentCrackId, 
        currentCrackId: d.currentCrackId, 
        id: d.id 
      })));
      setDefects(processedDefects);
      setCurrentDefects(processedDefects); // Update global store
      console.log('[DefectList] Updated current defects in store:', processedDefects.length);
      console.log('[DefectList] Set folder context:', { payloadHash, folderName });
      await db.defectSnapshots.put({ id: String(Date.now()), fetchedAt: Date.now(), defects: data });
    } catch (err) {
      console.error('Error querying defects:', err);
      setError(err instanceof Error ? err.message : 'Failed to query defects');
      setDefects([]);
      setCurrentDefects([]); // Clear global store on error
    } finally {
      setLoading(false);
    }
  }

  // Removed automatic loading on mount - defects only load when user runs a query

  const filtered = useMemo(() => {
    return getFilteredDefects();
  }, [defects, searchTerm, filterAlreadyPlaced, filterRepaired, filterNotInspected, filterMissed, defectPlacements]);

  async function prefetchHistory(d: any) {
    const id = String(d.id ?? d.defectId ?? d.DefectID);
    const cacheId = id;
    const has = await db.table('defectHistoryCache').get(cacheId);
    if (!has) {
      const history = await fetchDefectHistory(id);
      await db.table('defectHistoryCache').put({ id: cacheId, defectId: id, fetchedAt: Date.now(), history });
    }
  }

  function onDragStart(e: React.DragEvent, d: any) {
    const currentCrackId = String(d.currentCrackId ?? d.id);
    const parentCrackId = String(d.parentCrackId ?? d.id);
    const crackLength = d.length ?? d.crackLength ?? d.CrackLength ?? 'N/A';
    const payload = { 
      id: currentCrackId, 
      defectId: currentCrackId,
      parentCrackId, 
      crackId: currentCrackId, 
      crackLength, 
      raw: d 
    };
    console.log('[DefectList] Drag payload:', payload);
    e.dataTransfer.setData('application/json', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
    prefetchHistory(d).catch(() => {});
  }

  async function onItemEnter(e: React.MouseEvent, d: any) {
    const x = e.clientX + 12; const y = e.clientY + 12;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    (e.currentTarget as HTMLElement).addEventListener('mouseleave', cancel, { once: true });
    try {
      const parentCrackId = String(d.parentCrackId ?? '');
      let photos: any[] = [];
      if (parentCrackId) {
        const hist = await fetchDefectHistory(parentCrackId);
        photos = (hist?.data?.images ?? []) as any[];
      }
      if ((!photos || photos.length === 0) && (d.defectId || d.id)) {
        const defectId = String(d.defectId ?? d.id);
        const p = await fetchDefectPhotos(defectId);
        if (Array.isArray(p)) photos = p;
      }
      if (!cancelled) setHover({ x, y, photos });
    } catch {
      if (!cancelled) setHover(null);
    }
  }

  function onItemLeave() {
    setHover(null);
  }

  return (
    <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 1 }}>
      {/* Active Asset/Payload Indicator */}
      {currentAssetTitle || currentFolderName ? (
        <Box 
          sx={{ 
            p: 2, 
            mb: 2,
            bgcolor: 'primary.main', 
            color: 'primary.contrastText',
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            boxShadow: 2
          }}
        >
          <Business />
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle1" fontWeight="bold">
              Active Asset Context
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              {currentAssetTitle || currentFolderName}
            </Typography>
          </Box>
          <CheckCircleOutline sx={{ color: 'success.light' }} />
        </Box>
      ) : (
        <Box 
          sx={{ 
            p: 2, 
            mb: 2,
            bgcolor: 'grey.100', 
            color: 'text.secondary',
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            border: '1px dashed',
            borderColor: 'grey.300'
          }}
        >
          <Business sx={{ opacity: 0.5 }} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle2" fontWeight="medium">
              No Asset Context Active
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.8 }}>
              Run a query to set the active asset context
            </Typography>
          </Box>
        </Box>
      )}
      
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6">Query & Filter</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            startIcon={<Code />}
            endIcon={showPayload ? <ExpandLess /> : <ExpandMore />}
            onClick={() => setShowPayload(!showPayload)}
            variant={showPayload ? "contained" : "outlined"}
            size="small"
            sx={{ minWidth: 'auto' }}
          >
            {showPayload ? 'Hide' : 'Show'} Query
          </Button>
          <Button
            onClick={loadPlacementsAndDiagrams}
            variant="outlined"
            size="small"
            sx={{ minWidth: 'auto' }}
          >
            🔄
          </Button>
        </Box>
      </Box>
      
      {showPayload && (
        <>
          <TextField 
            size="small" 
            label="Query payload (JSON)" 
            placeholder="Paste asset payload here" 
            value={payloadJson} 
            onChange={(e) => handlePayloadChange(e.target.value)} 
            multiline 
            minRows={2}
            sx={{ mb: 1 }}
          />
          
          <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
            <Button onClick={() => runQuery()} disabled={loading} size="small" variant="contained" sx={{ flex: 1 }}>
              {loading ? 'Loading...' : 'Run Query'}
            </Button>
            <Button onClick={load} disabled={loading} size="small" variant="outlined">
              Refresh
            </Button>
          </Box>
        </>
      )}
      
      {!showPayload && (
        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
          <Button onClick={() => runQuery()} disabled={loading} size="small" variant="contained" sx={{ flex: 1 }}>
            {loading ? 'Loading...' : 'Run Query'}
          </Button>
          <Button onClick={load} disabled={loading} size="small" variant="outlined">
            Refresh
          </Button>
        </Box>
      )}

      {/* Search Field */}
      <TextField
        size="small"
        placeholder="Search by crack ID, parent ID, current ID, or description..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        sx={{ mb: 1 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Search />
            </InputAdornment>
          ),
        }}
      />
      
      {/* Filter Toggle and Controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Button
          startIcon={<FilterList />}
          onClick={() => setShowFilters(!showFilters)}
          variant={showFilters ? "contained" : "outlined"}
          size="small"
        >
          Filters
        </Button>
        {(() => {
          const filteredCount = getFilteredDefects().length;
          return filteredCount !== defects.length ? (
            <Chip
              label={`${filteredCount} of ${defects.length}`}
              color="primary"
              variant="outlined"
              size="small"
            />
          ) : null;
        })()}
      </Box>
      
      {/* Filter Controls */}
      {showFilters && (
        <Box sx={{ p: 2, bgcolor: 'grey.50', borderRadius: 1, border: '1px solid', borderColor: 'grey.200', mb: 1 }}>
          <Typography variant="subtitle2" gutterBottom>
            Filter Options:
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={filterAlreadyPlaced}
                  onChange={(e) => setFilterAlreadyPlaced(e.target.checked)}
                  size="small"
                />
              }
              label="Hide already placed"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={filterRepaired}
                  onChange={(e) => setFilterRepaired(e.target.checked)}
                  size="small"
                />
              }
              label="Include repaired"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={filterNotInspected}
                  onChange={(e) => setFilterNotInspected(e.target.checked)}
                  size="small"
                />
              }
              label="Include not inspected"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={filterMissed}
                  onChange={(e) => setFilterMissed(e.target.checked)}
                  size="small"
                />
              }
              label="Include missed"
            />
          </Box>
        </Box>
      )}
      
      {error && (
        <Typography color="error" variant="body2" sx={{ p: 1, bgcolor: 'error.light', borderRadius: 1, mb: 1 }}>
          {error}
        </Typography>
      )}
      
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <BugReport color="primary" />
        <Typography variant="subtitle2" fontWeight="bold">
          Defects ({Array.isArray(filtered) ? filtered.length : 0})
        </Typography>
        {filtered.length > 0 && (
          <Chip
            label={`${filtered.filter((d: any) => {
              const status = (d.status?.name ?? d.status ?? '').toLowerCase();
              return status === 'new' || status === 'increased';
            }).length} Critical`}
            size="small"
            color="error"
            variant="outlined"
          />
        )}
      </Box>
      
      <List 
        dense 
        sx={{ 
          maxHeight: 500, 
          overflow: 'auto', 
          border: '1px solid', 
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'background.paper',
          '& .MuiListItem-root': {
            borderBottom: '1px solid',
            borderColor: 'divider',
            '&:last-child': { borderBottom: 'none' },
            '&:hover': { bgcolor: 'action.hover' }
          }
        }}
      >
        {Array.isArray(filtered) && filtered.length > 0 ? filtered.map((d: any) => {
          const currentId = String(d.currentCrackId ?? d.id);
          const parentId = String(d.parentCrackId ?? d.id);
          const label = String(d.positionCode ?? d.description ?? currentId);
          const crackLength = d.length ?? d.crackLength ?? d.CrackLength ?? '';
          const status = d.status?.name ?? d.status ?? '';
          const note = d.customerNote ?? '';
          return (
            <ListItem 
              key={currentId} 
              disablePadding 
              draggable 
              onDragStart={(e) => onDragStart(e, d)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({
                  mouseX: e.clientX - 2,
                  mouseY: e.clientY - 4,
                  defect: d
                });
              }}
              secondaryAction={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {/* Placement indicator */}
                  {(() => {
                    const isPlaced = defectPlacements.has(currentId) || defectPlacements.has(parentId);
                    
                    // Debug logging
                    if (currentId === '193041' || parentId === '153617') {
                      console.log('[DefectList] Checking placement for defect:', {
                        currentId,
                        parentId,
                        isPlaced,
                        hasCurrentId: defectPlacements.has(currentId),
                        hasParentId: defectPlacements.has(parentId),
                        placementKeys: Array.from(defectPlacements.keys()),
                        placementMap: defectPlacements
                      });
                    }
                    
                    if (isPlaced) {
                      const diagrams = [
                        ...(defectPlacements.get(currentId) || []),
                        ...(defectPlacements.get(parentId) || [])
                      ];
                      const uniqueDiagrams = [...new Set(diagrams)];
                      const diagramNamesForTooltip = uniqueDiagrams.map(id => diagramNames.get(id) || `Diagram ${id.slice(0, 8)}`);
                      return (
                        <Tooltip title={`Placed in ${uniqueDiagrams.length} diagram(s): ${diagramNamesForTooltip.join(', ')}`}>
                          <Chip 
                            icon={<LocationOn sx={{ fontSize: '0.8rem !important' }} />}
                            label={uniqueDiagrams.length}
                            size="small" 
                            color="success" 
                            variant="outlined"
                            sx={{ 
                              minWidth: 'auto', 
                              height: 22, 
                              fontSize: '0.7rem',
                              '& .MuiChip-icon': { fontSize: '0.8rem' }
                            }}
                          />
                        </Tooltip>
                      );
                    }
                    return null;
                  })()}
                  
                  <Tooltip title="View Photos & History">
                    <IconButton 
                      size="small" 
                      sx={{ 
                        bgcolor: 'action.hover',
                        '&:hover': { bgcolor: 'primary.light', color: 'primary.contrastText' }
                      }}
                      onClick={() => {
                        setPhotoSource({ 
                          defectId: d.currentCrackId ?? d.id, 
                          parentCrackId: d.parentCrackId ?? d.id 
                        });
                        setPhotoOpen(true);
                      }}
                    >
                      <CameraAlt />
                    </IconButton>
                  </Tooltip>
                </Box>
              }
            >
              <ListItemButton onMouseEnter={(e) => onItemEnter(e, d)} onMouseLeave={onItemLeave}>
                <ListItemAvatar>
                  <Avatar 
                    sx={{ 
                      bgcolor: getSeverityColor(crackLength), 
                      width: 36, 
                      height: 36,
                      fontSize: '0.8rem'
                    }}
                  >
                    {getStatusIcon(status)}
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography variant="body2" fontWeight="medium">
                        {label}
                      </Typography>
                      <Chip
                        label={status || 'Unknown'}
                        size="small"
                        sx={{
                          bgcolor: getStatusColor(status),
                          color: 'white',
                          fontWeight: 'bold',
                          fontSize: '0.7rem',
                          height: 20
                        }}
                      />
                      {crackLength && (
                        <Chip
                          label={`${crackLength}mm`}
                          size="small"
                          variant="outlined"
                          sx={{
                            borderColor: getSeverityColor(crackLength),
                            color: getSeverityColor(crackLength),
                            fontSize: '0.7rem',
                            height: 20
                          }}
                        />
                      )}
                    </Box>
                  }
                  secondary={
                    <Box sx={{ mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">
                        Parent: <strong>{parentId}</strong> • Current: <strong>{currentId}</strong>
                      </Typography>
                      {note && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          📝 {note}
                        </Typography>
                      )}
                    </Box>
                  }
                />
              </ListItemButton>
            </ListItem>
          );
        }) : (
          <ListItem>
            <ListItemAvatar>
              <Avatar sx={{ bgcolor: 'grey.300' }}>
                {loading ? <Schedule /> : defects.length === 0 ? <BugReport /> : <Search />}
              </Avatar>
            </ListItemAvatar>
            <ListItemText 
              primary={loading ? "Loading defects..." : defects.length === 0 ? "No defects loaded" : "No defects found"} 
              secondary={
                loading 
                  ? "Fetching defect data from the server..." 
                  : defects.length === 0
                    ? "Click 'Run Query' to load defects for an asset"
                    : searchTerm 
                      ? "Try adjusting your search terms or filters"
                      : "No defects match the current filters"
              } 
            />
          </ListItem>
        )}
      </List>
      {hover && (
        <Box 
          sx={{ 
            position: 'fixed', 
            left: hover.x, 
            top: hover.y, 
            background: 'rgba(0,0,0,0.9)', 
            border: '1px solid', 
            borderColor: 'grey.600',
            p: 1.5, 
            borderRadius: 2, 
            maxWidth: 600, 
            zIndex: 2000,
            boxShadow: 4
          }}
        >
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {hover.photos.slice(0, 4).map((ph: any, idx: number) => (
              <CachedImage 
                key={idx} 
                src={ph?.url || ph?.imageUrl || ph?.state || ph?.data || ''} 
                alt="defect photo" 
                style={{ width: 180, height: 135, objectFit: 'cover', borderRadius: 8 }}
                ttlHours={48} // Cache defect photos for 2 days
              />
            ))}
            {hover.photos.length === 0 && (
              <Typography variant="body2" color="white">
                No photos available
              </Typography>
            )}
          </Box>
        </Box>
      )}
      
      {/* Context Menu */}
      <Menu
        open={contextMenu !== null}
        onClose={() => setContextMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : undefined
        }
      >
        <MenuItem 
          onClick={() => {
            if (contextMenu?.defect) {
              // TODO: Open defect usage dialog
              console.log('View defect usage:', contextMenu.defect);
            }
            setContextMenu(null);
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LocationOn fontSize="small" />
            View Placement Usage
          </Box>
        </MenuItem>
        <MenuItem 
          onClick={() => {
            if (contextMenu?.defect) {
              // TODO: Open defect details dialog
              console.log('View defect details:', contextMenu.defect);
            }
            setContextMenu(null);
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Engineering fontSize="small" />
            View Technical Details
          </Box>
        </MenuItem>
      </Menu>
      
      <PhotoDialog open={photoOpen} onClose={() => setPhotoOpen(false)} source={photoSource} />
    </Box>
  );
}


