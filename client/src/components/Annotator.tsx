import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Arrow, Text, Line, Circle, Group, Transformer } from 'react-konva';
import useImage from 'use-image';
import { db } from '../lib/db';
import type { Annotation } from '../lib/db';
import { useAppStore } from '../store/useStore';
import { v4 as uuidv4 } from 'uuid';
import { toAbsoluteImageUrl, extractImagePathsFromHistory, fetchDefectHistory } from '../lib/api';
import PhotoDialog from './PhotoDialog';
import DefectHistoryDialog from './DefectHistoryDialog';
import { 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  TextField,
  Button,
  Typography,
  Box,
  Checkbox,
  FormControlLabel,
  Chip,
  Divider,
  InputAdornment
} from '@mui/material';
import { Search, Download, SwapHoriz, Build, GetApp } from '@mui/icons-material';

const DEBUG_LOG = true;

type Tool = 'select' | 'leader';

function useDiagramImage(imageDataUrl: string | undefined) {
  const [img] = useImage(imageDataUrl || '');
  return img;
}

function resolvePhotoUrl(p: any): string {
  const raw = (p?.url || p?.imageUrl || p?.state || p?.data || p?.originalBase64 || p || '') as string;
  const abs = toAbsoluteImageUrl(raw);
  if (DEBUG_LOG) console.log('[Annotator] resolvePhotoUrl', { raw, abs });
  return abs;
}

export default function Annotator() {
  const { selectedDiagramId, diagrams, annotationsByDiagram, setAnnotations, currentDefects } = useAppStore();
  const diagram = useMemo(() => diagrams.find((d) => d.id === selectedDiagramId), [diagrams, selectedDiagramId]);
  const image = useDiagramImage(diagram?.imageDataUrl);
  const [tool, setTool] = useState<Tool>('select');
  const layerRef = useRef<any>(null);
  const stageRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoSource, setPhotoSource] = useState<{ defectId?: string | number; parentCrackId?: string | number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; defectId: string } | null>(null);
  const [selectedAnnotation, setSelectedAnnotation] = useState<string | null>(null);
  const transformerRef = useRef<any>(null);
  const [defectSelectorOpen, setDefectSelectorOpen] = useState(false);
  const [pendingLeaderData, setPendingLeaderData] = useState<any>(null);
  const [availableDefects, setAvailableDefects] = useState<any[]>([]);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [selectedAnnotationForHistory, setSelectedAnnotationForHistory] = useState<any>(null);
  const [hoveredAnnotation, setHoveredAnnotation] = useState<string | null>(null);
  const [displayScale, setDisplayScale] = useState(1);
  const [containerDimensions, setContainerDimensions] = useState({ width: 800, height: 600 });
  const [imageNaturalSize, setImageNaturalSize] = useState({ width: 800, height: 600 });
  const [leaderDirection, setLeaderDirection] = useState<'left' | 'right'>('left');
  
  // Defect selector filters and search
  const [defectSearchTerm, setDefectSearchTerm] = useState('');
  const [filterAlreadyPlaced, setFilterAlreadyPlaced] = useState(false);
  const [filterRepaired, setFilterRepaired] = useState(true);
  const [filterNotInspected, setFilterNotInspected] = useState(true);
  const [filterMissed, setFilterMissed] = useState(true);

  useEffect(() => {
    if (!diagram) return;
    (async () => {
      const items = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
      setAnnotations(diagram.id, items);
      const placements = await (db as any).defectPlacements?.where('diagramId')?.equals(diagram.id)?.sortBy('updatedAt');
      if (DEBUG_LOG) console.log('[Annotator] loaded placements', { diagramId: diagram.id, count: placements?.length });
      if (placements) {
        (useAppStore.getState().setDefectPlacements as any)?.(diagram.id, placements);
      }
    })();
  }, [diagram?.id]);

  // Responsive sizing effect
  useEffect(() => {
    const updateDisplayScale = () => {
      if (!image || !containerRef.current) return;

      const container = containerRef.current;
      const containerRect = container.getBoundingClientRect();
      
      // Store image natural size (including padding)
      const imageWithPadding = { width: image.width + 600, height: image.height + 600 };
      setImageNaturalSize({ width: image.width, height: image.height });
      
      // Reserve space for toolbar (40px) and some padding
      const availableWidth = containerRect.width - 20;
      const availableHeight = containerRect.height - 60;
      
      // Calculate scale to fit image with padding in available space
      const scaleX = availableWidth / imageWithPadding.width;
      const scaleY = availableHeight / imageWithPadding.height;
      const fittingScale = Math.min(scaleX, scaleY);
      
      // Use the fitting scale, but cap it at 1.0 (never scale up beyond original size)
      // and ensure minimum readability (never smaller than 30%)
      const scale = Math.min(Math.max(fittingScale, 0.3), 1.0);
      
      setDisplayScale(scale);
      setContainerDimensions({ width: containerRect.width, height: containerRect.height });
      
      if (DEBUG_LOG) {
        console.log('[Annotator] Display Sizing:', {
          container: { width: containerRect.width, height: containerRect.height },
          available: { width: availableWidth, height: availableHeight },
          imageNatural: { width: image.width, height: image.height },
          imageWithPadding: imageWithPadding,
          fittingScale: fittingScale,
          actualScale: scale,
          displaySize: { width: imageWithPadding.width * scale, height: imageWithPadding.height * scale },
          willNeedScrolling: {
            horizontal: imageWithPadding.width * scale > availableWidth,
            vertical: imageWithPadding.height * scale > availableHeight
          }
        });
      }
    };

    updateDisplayScale();
    
    // Update on window resize
    window.addEventListener('resize', updateDisplayScale);
    return () => window.removeEventListener('resize', updateDisplayScale);
  }, [image]);

  // Update transformer when selection changes
  useEffect(() => {
    if (selectedAnnotation && transformerRef.current) {
      const selectedNode = layerRef.current?.findOne(`#${selectedAnnotation}`);
      if (selectedNode) {
        // For leader lines, enable specific transformation controls
        transformerRef.current.nodes([selectedNode]);
        transformerRef.current.enabledAnchors(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
        transformerRef.current.rotateEnabled(true);
        transformerRef.current.getLayer().batchDraw();
      }
    } else if (transformerRef.current) {
      transformerRef.current.nodes([]);
      transformerRef.current.getLayer().batchDraw();
    }
  }, [selectedAnnotation]);



  // Get available defects from the global store - automatically updated when queries are run
  useEffect(() => {
    setAvailableDefects(currentDefects);
    console.log('[Annotator] Updated available defects from store:', currentDefects.length);
    
    // Update existing leader line annotations with correct parent/current IDs
    if (currentDefects.length > 0 && diagram) {
      updateExistingLeaderLines();
    }
  }, [currentDefects]);

  // Function to update existing leader line annotations with correct parent/current IDs
  const updateExistingLeaderLines = async () => {
    if (!diagram) return;
    
    try {
      const annotations = annotationsByDiagram[diagram.id] || [];
      const leaderAnnotations = annotations.filter((ann: any) => ann.data?.type === 'leader' || ann.type === 'leader');
      
      console.log('[Annotator] Found leader annotations to update:', leaderAnnotations.length);
      console.log('[Annotator] Available currentDefects:', currentDefects.map(d => ({
        id: d.id,
        parentCrackId: d.parentCrackId,
        currentCrackId: d.currentCrackId,
        length: d.length,
        status: d.status?.name || d.status
      })));
      
      for (const annotation of leaderAnnotations) {
        const currentDefectId = annotation.data?.defectId || annotation.data?.currentId;
        console.log('[Annotator] Processing leader annotation:', {
          id: annotation.id,
          currentDefectId,
          defectInfo: annotation.data?.defectInfo,
          parentCrackId: annotation.data?.parentCrackId,
          currentId: annotation.data?.currentId
        });
        
        if (!currentDefectId) {
          console.log('[Annotator] Skipping annotation - no defectId');
          continue;
        }
        
        // Find the defect in currentDefects that matches this leader line
        // Try multiple strategies to find the matching defect
        let matchingDefect = currentDefects.find((defect: any) => {
          const defectCurrentId = String(defect.currentCrackId ?? defect.id);
          const defectParentId = String(defect.parentCrackId ?? defect.id);
          const matches = defectCurrentId === String(currentDefectId) || defectParentId === String(currentDefectId);
          console.log('[Annotator] Checking defect match (strategy 1):', {
            defectCurrentId,
            defectParentId,
            searchingFor: String(currentDefectId),
            matches
          });
          return matches;
        });
        
        // If no match found, try looking for any defect that has this ID in its history
        if (!matchingDefect) {
          console.log('[Annotator] No direct match found, trying broader search...');
          matchingDefect = currentDefects.find((defect: any) => {
            // Check if this defect has the target ID anywhere in its data
            const possibleIds = [
              defect.id,
              defect.currentCrackId,
              defect.parentCrackId,
              defect.defectId
            ].filter(Boolean).map(String);
            
            console.log('[Annotator] Checking defect (strategy 2):', {
              defectPossibleIds: possibleIds,
              searchingFor: String(currentDefectId),
              matches: possibleIds.includes(String(currentDefectId))
            });
            
            return possibleIds.includes(String(currentDefectId));
          });
        }
        
        console.log('[Annotator] Found matching defect:', matchingDefect ? {
          id: matchingDefect.id,
          parentCrackId: matchingDefect.parentCrackId,
          currentCrackId: matchingDefect.currentCrackId,
          length: matchingDefect.length
        } : 'None');
        
        if (matchingDefect) {
          const parentCrackId = String(matchingDefect.parentCrackId ?? matchingDefect.id);
          const currentCrackId = String(matchingDefect.currentCrackId ?? matchingDefect.id);
          const length = matchingDefect.length ?? matchingDefect.crackLength ?? 'N/A';
          const status = matchingDefect.status?.name ?? matchingDefect.status ?? 'Unknown';
          
          console.log('[Annotator] Computed IDs for update:', {
            parentCrackId,
            currentCrackId,
            areTheSame: parentCrackId === currentCrackId,
            currentAnnotationParent: annotation.data?.parentCrackId,
            currentAnnotationCurrent: annotation.data?.currentId,
            needsUpdate: parentCrackId !== currentCrackId || annotation.data?.parentCrackId !== parentCrackId || annotation.data?.currentId !== currentCrackId
          });
          
          // Update if IDs are different OR if annotation has incorrect IDs
          if (parentCrackId !== currentCrackId || 
              annotation.data?.parentCrackId !== parentCrackId || 
              annotation.data?.currentId !== currentCrackId) {
            
            const updatedDefectInfo = `Parent: ${parentCrackId}\nCurrent: ${currentCrackId}\nLength: ${length}`;
            
            const updatedAnnotation = {
              ...annotation,
              data: {
                ...annotation.data,
                defectId: currentCrackId,
                defectInfo: updatedDefectInfo,
                parentCrackId: parentCrackId,
                currentId: currentCrackId,
                length: length,
                status: status
              },
              updatedAt: Date.now()
            };
            
            await db.annotations.put(updatedAnnotation);
            console.log('[Annotator] ✅ Updated leader line annotation:', {
              id: annotation.id,
              oldParent: annotation.data?.parentCrackId,
              newParent: parentCrackId,
              oldCurrent: annotation.data?.currentId,
              newCurrent: currentCrackId,
              oldDefectInfo: annotation.data?.defectInfo,
              newDefectInfo: updatedDefectInfo
            });
          } else {
            console.log('[Annotator] ⏭️ Skipping update - annotation already correct');
          }
        } else {
          console.log('[Annotator] ❌ No matching defect found for leader line');
        }
      }
      
      // Refresh annotations after updates
      const updatedItems = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
      setAnnotations(diagram.id, updatedItems);
      
    } catch (error) {
      console.error('[Annotator] Error updating leader lines:', error);
    }
  };

  // Function to check if a defect is already placed on current diagram
  const isDefectPlacedOnDiagram = (defectId: string): boolean => {
    if (!diagram) return false;
    const annotations = annotationsByDiagram[diagram.id] || [];
    return annotations.some((ann: any) => {
      const annDefectId = String(ann.data?.defectId || ann.data?.currentId || '');
      const annParentId = String(ann.data?.parentCrackId || '');
      return annDefectId === String(defectId) || annParentId === String(defectId);
    });
  };

  // Function to check if a defect is placed on ANY diagram
  const [defectPlacements, setDefectPlacements] = useState<Map<string, string[]>>(new Map());

  useEffect(() => {
    // Load all defect placements to track usage across diagrams
    const loadPlacements = async () => {
      try {
        const placements = await (db as any).defectPlacements?.toArray() || [];
        const placementMap = new Map<string, string[]>();
        
        placements.forEach((placement: any) => {
          if (!placementMap.has(placement.defectId)) {
            placementMap.set(placement.defectId, []);
          }
          placementMap.get(placement.defectId)!.push(placement.diagramId);
        });
        
        setDefectPlacements(placementMap);
        console.log('[Annotator] Loaded defect placements:', placementMap);
      } catch (error) {
        console.error('[Annotator] Error loading defect placements:', error);
      }
    };
    
    loadPlacements();
  }, [annotationsByDiagram]); // Reload when annotations change

  // Function to filter defects based on search term and filters
  const getFilteredDefects = () => {
    let filtered = availableDefects;

    // Search filter
    if (defectSearchTerm.trim()) {
      const searchLower = defectSearchTerm.toLowerCase();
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
        return !isDefectPlacedOnDiagram(defectId) && !isDefectPlacedOnDiagram(parentId);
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

  async function addAnnotation(ann: Omit<Annotation, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = Date.now();
    const full: Annotation = { id: uuidv4(), createdAt: now, updatedAt: now, ...ann } as Annotation;
    await db.annotations.put(full);
    
    // Track defect placement if this is a leader line with defect data
    if (ann.type === 'leader' && ann.data && (ann.data as any).defectId) {
      const defectId = String((ann.data as any).defectId);
      const parentCrackId = String((ann.data as any).parentCrackId || '');
      
      // Create placement records for both current and parent IDs
      const placements = [];
      if (defectId) {
        placements.push({
          id: `${ann.diagramId}-${defectId}`,
          diagramId: ann.diagramId,
          defectId: defectId,
          annotationId: full.id,
          placedAt: now,
          updatedAt: now
        });
      }
      if (parentCrackId && parentCrackId !== defectId) {
        placements.push({
          id: `${ann.diagramId}-${parentCrackId}`,
          diagramId: ann.diagramId,
          defectId: parentCrackId,
          annotationId: full.id,
          placedAt: now,
          updatedAt: now
        });
      }
      
      for (const placement of placements) {
        await (db as any).defectPlacements?.put(placement);
        console.log('[Annotator] Tracked defect placement:', placement);
      }
    }
    
    const items = await db.annotations.where('diagramId').equals(ann.diagramId).sortBy('updatedAt');
    setAnnotations(ann.diagramId, items);
  }

  async function deleteAnnotation(annotationId: string) {
    if (!diagram) return;
    
    // Remove defect placement tracking for this annotation
    const annotation = (annotationsByDiagram[diagram.id] || []).find((ann: any) => ann.id === annotationId);
    if (annotation && annotation.data && (annotation.data as any).defectId) {
      const defectId = String((annotation.data as any).defectId);
      const parentCrackId = String((annotation.data as any).parentCrackId || '');
      
      // Remove placement records
      const placementIds = [
        `${diagram.id}-${defectId}`,
        `${diagram.id}-${parentCrackId}`
      ].filter(Boolean);
      
      for (const placementId of placementIds) {
        await (db as any).defectPlacements?.delete(placementId);
        console.log('[Annotator] Removed defect placement:', placementId);
      }
    }
    
    await db.annotations.delete(annotationId);
    const items = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
    setAnnotations(diagram.id, items);
    setSelectedAnnotation(null);
    
    // Clear hover state
    if (hoveredAnnotation === annotationId) {
      setHoveredAnnotation(null);
    }
  }

  function handleStageClick(e: any) {
    if (!diagram || !image) return;
    setContextMenu(null); // Close context menu on any click
    
    // Clear selection if clicking on empty space
    if (e.target === e.target.getStage() || e.target.getClassName() === 'Image') {
      setSelectedAnnotation(null);
    }
    
    const pos = e.target.getStage().getPointerPosition();
    if (!pos) return;
    
    if (tool === 'leader') {
      // Create leader line and open defect selector
      const direction = leaderDirection;
      const horizontalOffset = direction === 'left' ? 120 : -120;
      const bendOffset = direction === 'left' ? 60 : -60;
      const textOffset = direction === 'left' ? 125 : -125;
      
      const leaderData = {
        points: [pos.x, pos.y, pos.x + bendOffset, pos.y - 40, pos.x + horizontalOffset, pos.y - 40], 
        stroke: '#2196f3',
        strokeWidth: 3,
        textX: pos.x + textOffset,
        textY: pos.y - 50,
        defectId: null,
        defectInfo: 'Select Defect',
        direction: direction
      };
      setPendingLeaderData({ diagramId: diagram.id, type: 'leader' as any, data: leaderData });
      setDefectSelectorOpen(true);
    }
  }

  const handleDefectSelection = async (defect: any) => {
    if (pendingLeaderData) {
      const defectId = String(defect.defectId ?? defect.id ?? defect.DefectID);
      const parentCrackId = String(defect.parentCrackId ?? defect.parentId ?? defect.ParentID ?? '');
      const length = defect.length ?? defect.crackLength ?? defect.CrackLength ?? 'N/A';
      const status = defect.status?.name ?? defect.status ?? defect.Status ?? 'Unknown';
      
      const defectInfo = `Parent: ${parentCrackId}\nCurrent: ${defectId}\nLength: ${length}`;
      
      const updatedData = {
        ...pendingLeaderData.data,
        defectId,
        defectInfo,
        parentCrackId,
        currentId: defectId,
        length,
        status
      };
      
      await addAnnotation({
        ...pendingLeaderData,
        data: updatedData
      });
    }
    
    setDefectSelectorOpen(false);
    setPendingLeaderData(null);
  };

  // Function to open history dialog for defect selection
  const openDefectHistoryDialog = (annotation: any) => {
    console.log('[Annotator] Opening history dialog for annotation:', annotation.id);
    setSelectedAnnotationForHistory(annotation);
    setHistoryDialogOpen(true);
  };

  const flipSelectedLeaderLine = async () => {
    if (!selectedAnnotation || !diagram) return;
    
    const annotation = (annotationsByDiagram[diagram.id] || []).find((ann: any) => ann.id === selectedAnnotation);
    if (!annotation || annotation.type !== 'leader') return;
    
    const { points, textX, textY } = annotation.data;
    if (!points || points.length < 6) return;
    
    // Calculate current direction
    const startX = points[0];
    const endX = points[4]; // End point X
    const currentDirection = endX > startX ? 'left' : 'right';
    const newDirection = currentDirection === 'left' ? 'right' : 'left';
    
    // Calculate new points
    const horizontalOffset = newDirection === 'left' ? 120 : -120;
    const bendOffset = newDirection === 'left' ? 60 : -60;
    const textOffset = newDirection === 'left' ? 125 : -125;
    
    const newPoints = [
      startX, points[1], // Keep start point
      startX + bendOffset, points[3], // Bend point
      startX + horizontalOffset, points[5] // End point
    ];
    
    const newTextX = startX + textOffset;
    
    // Update annotation
    const updated = { 
      ...annotation, 
      data: { 
        ...annotation.data, 
        points: newPoints, 
        textX: newTextX,
        direction: newDirection
      }, 
      updatedAt: Date.now() 
    };
    
    await db.annotations.put(updated);
    const items = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
    setAnnotations(diagram.id, items);
  };

  const downloadHighResImage = () => {
    if (!stageRef.current) return;
    
    const stage = stageRef.current;
    
    // Temporarily reset scale to 1 for high-res export
    const originalScaleX = stage.scaleX();
    const originalScaleY = stage.scaleY();
    
    stage.scaleX(1);
    stage.scaleY(1);
    stage.width(imageNaturalSize.width + 600);
    stage.height(imageNaturalSize.height + 600);
    
    const dataURL = stage.toDataURL({
      mimeType: 'image/png',
      quality: 1.0,
      pixelRatio: 1
    });
    
    // Restore original scale
    stage.scaleX(originalScaleX);
    stage.scaleY(originalScaleY);
    stage.width((imageNaturalSize.width + 600) * displayScale);
    stage.height((imageNaturalSize.height + 600) * displayScale);
    
    const link = document.createElement('a');
    link.download = `${diagram?.name || 'diagram'}-annotated.png`;
    link.href = dataURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Function to update annotation with selected defect from history
  const updateAnnotationWithSelectedDefect = async (selectedDefect: any) => {
    if (!selectedAnnotationForHistory) return;
    
    try {
      const annotation = selectedAnnotationForHistory;
      const { parentCrackId } = annotation.data;
      
      const newDefectId = String(selectedDefect.id || selectedDefect.defectId);
      const newLength = selectedDefect.length || selectedDefect.crackLength || 'N/A';
      const newStatus = selectedDefect.status?.name || selectedDefect.status || 'Unknown';
      
      // Update the annotation with selected defect data
      const updatedInfo = `Parent: ${parentCrackId}\nCurrent: ${newDefectId}\nLength: ${newLength}`;
      
      const updatedAnnotation = {
        ...annotation,
        data: {
          ...annotation.data,
          defectId: newDefectId,
          currentId: newDefectId,
          length: newLength,
          status: newStatus,
          defectInfo: updatedInfo
        },
        updatedAt: Date.now()
      };
      
      await db.annotations.put(updatedAnnotation);
      
      // Refresh annotations
      if (diagram) {
        const items = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
        setAnnotations(diagram.id, items);
      }
      
      console.log('[Annotator] Updated annotation with selected defect:', { 
        annotationId: annotation.id,
        oldId: annotation.data.defectId, 
        newId: newDefectId, 
        newLength, 
        newStatus 
      });
      
      setSelectedAnnotationForHistory(null);
    } catch (error) {
      console.error('[Annotator] Error updating annotation with selected defect:', error);
    }
  };

  // Mouse handlers simplified for leader lines only
  function onMouseDown(e: any) {
    // Leader line creation is handled in handleStageClick
  }

  function onMouseMove(e: any) {
    // No dynamic drawing needed for leader lines
  }

  function onMouseUp() {
    // No mouse up handling needed for leader lines
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!diagram) return;
    const payloadStr = e.dataTransfer.getData('application/json');
    if (!payloadStr) return;
    const payload = JSON.parse(payloadStr);
    const container = e.currentTarget as HTMLDivElement;
    const rect = container.getBoundingClientRect();
    
    // Calculate drop position relative to the Stage
    const stageRect = e.currentTarget.querySelector('canvas')?.getBoundingClientRect();
    if (!stageRect) return;
    
    const stageX = (e.clientX - stageRect.left) / displayScale;
    const stageY = (e.clientY - stageRect.top) / displayScale;
    
    if (DEBUG_LOG) console.log('[Annotator] drop payload', payload, 'at stage position:', { stageX, stageY });
    
    // Create leader line annotation automatically
    createLeaderLineFromDrop(stageX, stageY, payload);
  }

  async function createLeaderLineFromDrop(x: number, y: number, defectPayload: any) {
    if (!diagram) return;
    
    const defectId = String(defectPayload.defectId ?? defectPayload.id ?? defectPayload.DefectID);
    const parentCrackId = String(defectPayload.parentCrackId ?? defectPayload.parentId ?? defectPayload.ParentID ?? '');
    const length = defectPayload.length ?? defectPayload.crackLength ?? defectPayload.CrackLength ?? 'N/A';
    const status = defectPayload.raw?.status?.name ?? defectPayload.raw?.status ?? defectPayload.status ?? 'Unknown';
    
    // Create leader line with current direction setting
    const direction = leaderDirection;
    const horizontalOffset = direction === 'left' ? 120 : -120;
    const bendOffset = direction === 'left' ? 60 : -60;
    const textOffset = direction === 'left' ? 125 : -125;
    
    const defectInfo = `Parent: ${parentCrackId}\nCurrent: ${defectId}\nLength: ${length}`;
    
    const leaderData = {
      points: [x, y, x + bendOffset, y - 40, x + horizontalOffset, y - 40],
      stroke: '#2196f3',
      strokeWidth: 3,
      textX: x + textOffset,
      textY: y - 50,
      defectId: defectId,
      defectInfo: defectInfo,
      parentCrackId: parentCrackId,
      currentId: defectId,
      length: length,
      status: status,
      direction: direction
    };

    // Create the annotation
    const now = Date.now();
    const annotation: Annotation = {
      id: uuidv4(),
      diagramId: diagram.id,
      type: 'leader' as any,
      data: leaderData,
      createdAt: now,
      updatedAt: now
    };

    await addAnnotation(annotation);
    
    console.log('[Annotator] Created leader line from drag-drop:', {
      defectId,
      parentCrackId,
      position: { x, y },
      direction
    });
  }

  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  const ann = diagram ? annotationsByDiagram[diagram.id] || [] : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Box sx={{ 
        display: 'flex', 
        gap: 1, 
        alignItems: 'center', 
        flexWrap: 'wrap',
        p: 1.5,
        bgcolor: 'background.default',
        borderRadius: 2,
        boxShadow: 1,
        border: '1px solid',
        borderColor: 'divider',
        mb: 1
      }}>
        <Button 
          onClick={() => setTool('select')} 
          variant={tool === 'select' ? 'contained' : 'outlined'}
          size="small"
          sx={{ 
            boxShadow: tool === 'select' ? 2 : 0,
            fontWeight: tool === 'select' ? 'bold' : 'normal'
          }}
        >
          🖱️ Select & Edit
        </Button>
        <Button 
          onClick={() => setTool('leader')} 
          variant={tool === 'leader' ? 'contained' : 'outlined'}
          size="small"
          sx={{ 
            boxShadow: tool === 'leader' ? 2 : 0,
            fontWeight: tool === 'leader' ? 'bold' : 'normal'
          }}
        >
          📋 Leader Line with Defect
        </Button>
        <Button 
          onClick={() => {
            console.log('[Annotator] Manual leader line update triggered');
            updateExistingLeaderLines();
          }}
          variant="contained"
          color="success"
          size="small"
          startIcon={<Build />}
          sx={{ boxShadow: 2 }}
          title="Update all leader lines with correct parent/current IDs"
        >
          Fix Parent IDs
        </Button>
        <Button 
          onClick={downloadHighResImage} 
          variant="contained"
          color="primary"
          size="small"
          startIcon={<GetApp />}
          sx={{ boxShadow: 2 }}
          title="Download high-resolution annotated image"
        >
          Download Hi-Res
        </Button>
      </Box>

      <Box sx={{ mb: 1 }}>
        {selectedAnnotation && (() => {
            const selectedAnn = (annotationsByDiagram[diagram?.id || ''] || []).find((ann: any) => ann.id === selectedAnnotation);
            return selectedAnn?.type === 'leader';
          })() && (
            <button 
              onClick={flipSelectedLeaderLine}
              style={{ 
                margin: '4px', 
                padding: '6px 12px', 
                borderRadius: 4, 
                background: '#e91e63', 
                color: 'white', 
                border: 'none', 
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
              title="Flip direction of selected leader line"
            >
              <SwapHoriz style={{ fontSize: 16 }} /> Flip Selected
            </button>
          )}
          {tool === 'leader' && (
            <div style={{ background: '#e3f2fd', padding: '4px 8px', borderRadius: 4, fontSize: 12, color: '#1976d2' }}>
              Click on diagram to place leader line, then select a defect. New lines will point {leaderDirection}.
            </div>
          )}
          {tool === 'select' && (
            <div style={{ background: '#f3e5f5', padding: '4px 8px', borderRadius: 4, fontSize: 12, color: '#7b1fa2' }}>
              Click leader lines to select, drag colored control points to adjust. Double-click to view history and select defect.
            </div>
          )}
      </Box>

      <div 
        ref={containerRef}
        style={{ 
          position: 'relative', 
          border: '1px solid #333',
          width: '100%', 
          background: '#f5f5f5',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          paddingTop: '20px'
        }} 
        onDrop={onDrop} 
        onDragOver={onDragOver}
      >
        {diagram && image && (
          <div style={{
            width: (imageNaturalSize.width + 600) * displayScale,
            height: (imageNaturalSize.height + 600) * displayScale,
            background: 'white',
            position: 'relative',
            // Centered by parent flex container
          }}>
            <Stage 
              ref={stageRef}
              width={(imageNaturalSize.width + 600) * displayScale}
              height={(imageNaturalSize.height + 600) * displayScale}
              scaleX={displayScale}
              scaleY={displayScale}
              onMouseDown={(e) => { handleStageClick(e); onMouseDown(e); }} 
              onMouseMove={onMouseMove} 
              onMouseUp={onMouseUp}
              style={{ background: 'white' }}
            >
            <Layer ref={layerRef}>
              {/* White background for the entire Stage area */}
              <Rect
                x={0}
                y={0}
                width={imageNaturalSize.width + 600}
                height={imageNaturalSize.height + 600}
                fill="white"
              />
              <KonvaImage 
                image={image} 
                x={300} // 300px padding from left
                y={300} // 300px padding from top
              />
              {ann.map((a) => {
                const updateAnnotation = async (newData: any) => {
                  const updated = { ...a, data: { ...a.data, ...newData }, updatedAt: Date.now() };
                  await db.annotations.put(updated);
                  const items = await db.annotations.where('diagramId').equals(diagram.id).sortBy('updatedAt');
                  setAnnotations(diagram.id, items);
                };

                if ((a as any).type === 'leader') {
                  const { points, stroke, strokeWidth, textX, textY, defectInfo, defectId, status } = a.data as any;
                  const isSelected = selectedAnnotation === a.id;
                  
                  // Color based on defect status
                  const getStatusColor = (status: string) => {
                    if (!status) return '#2196f3'; // Default blue
                    const s = status.toLowerCase();
                    if (s === 'new') return '#f44336'; // Red
                    if (s === 'static') return '#2196f3'; // Blue
                    if (s === 'repaired') return '#4caf50'; // Green
                    if (s === 'not inspected') return '#9e9e9e'; // Grey
                    if (s === 'increased') return '#ff9800'; // Orange
                    return '#2196f3'; // Default blue
                  };
                  
                  const color = getStatusColor(status) || stroke || '#2196f3';
                  const isHovered = hoveredAnnotation === a.id;
                  
                  return (
                    <>
                      <Group 
                        key={a.id} 
                        id={a.id}
                        draggable={!isSelected} // Only draggable when not selected to avoid conflicts
                        onClick={() => setSelectedAnnotation(a.id)}
                        onDblClick={() => {
                          console.log('[Annotator] Double-clicked leader line, opening history dialog...');
                          openDefectHistoryDialog(a);
                        }}
                        onMouseEnter={() => setHoveredAnnotation(a.id)}
                        onMouseLeave={() => setHoveredAnnotation(null)}
                        onDragEnd={(e) => {
                          const deltaX = e.target.x();
                          const deltaY = e.target.y();
                          const newPoints = points.map((p: number, i: number) => i % 2 === 0 ? p + deltaX : p + deltaY);
                          updateAnnotation({ points: newPoints, textX: textX + deltaX, textY: textY + deltaY });
                          e.target.position({ x: 0, y: 0 });
                        }}
                      >
                      {/* Leader line with 90-degree bend */}
                      <Line 
                        points={points} 
                        stroke={color} 
                        strokeWidth={strokeWidth || 3}
                        opacity={isSelected ? 0.9 : 1}
                      />
                      {/* Helper lines when selected to show adjustability */}
                      {isSelected && points.length >= 6 && (
                        <>
                          <Line 
                            points={points} 
                            stroke={color} 
                            strokeWidth={1}
                            dash={[3, 3]}
                            opacity={0.5}
                          />
                        </>
                      )}
                      {/* Starting point dot */}
                      <Circle 
                        x={points[0]} 
                        y={points[1]} 
                        radius={isSelected ? 8 : 6} 
                        fill={color}
                        stroke={isSelected ? '#ffffff' : 'none'}
                        strokeWidth={isSelected ? 3 : 0}
                      />

                      {/* Calculate text dimensions for proper box sizing */}
                      {(() => {
                        const text = defectInfo || 'Select Defect';
                        const lines = text.split('\n');
                        const maxLineLength = Math.max(...lines.map(line => line.length));
                        const textWidth = maxLineLength * 8.5 + 10; // Character width approximation + padding
                        const textHeight = lines.length * 18 + 8; // Line height * number of lines + padding
                        
                        // Determine if this is a right-facing leader line
                        const direction = (a.data as any).direction || 
                          (points.length >= 6 && points[4] < points[0] ? 'right' : 'left');
                        
                        // Adjust text position for right-facing lines
                        const adjustedTextX = direction === 'right' ? textX - textWidth : textX;
                        
                        return (
                          <>
                            {/* Text background for better readability */}
                            <Rect
                              x={adjustedTextX - 4}
                              y={textY - 2}
                              width={textWidth}
                              height={textHeight}
                              fill="white"
                              stroke={color}
                              strokeWidth={1}
                              cornerRadius={3}
                              opacity={0.95}
                            />
                            {/* Defect information text */}
                            <Text 
                              x={adjustedTextX} 
                              y={textY + 2} 
                              text={text} 
                              fontSize={14} 
                              fill={color}
                              fontFamily="Arial, sans-serif"
                              align="left"
                              verticalAlign="top"
                              padding={2}
                              lineHeight={1.3}
                            />
                            
                            {/* Delete button on hover */}
                            {isHovered && (
                              <>
                                <Circle
                                  x={adjustedTextX + textWidth - 8}
                                  y={textY - 8}
                                  radius={8}
                                  fill="#f44336"
                                  stroke="white"
                                  strokeWidth={1}
                                  opacity={0.9}
                                  onClick={(e) => {
                                    e.cancelBubble = true;
                                    e.evt.stopPropagation();
                                    deleteAnnotation(a.id);
                                  }}
                                />
                                <Text
                                  x={adjustedTextX + textWidth - 12}
                                  y={textY - 12}
                                  text="×"
                                  fontSize={12}
                                  fill="white"
                                  fontFamily="Arial, sans-serif"
                                  align="center"
                                  onClick={(e) => {
                                    e.cancelBubble = true;
                                    e.evt.stopPropagation();
                                    deleteAnnotation(a.id);
                                  }}
                                />
                              </>
                            )}
                          </>
                        );
                      })()}
                      </Group>
                      
                      {/* Control points when selected - placed outside group to avoid transformation conflicts */}
                      {isSelected && points.length >= 6 && (
                        <>
                          {/* Starting point control */}
                          <Circle 
                            x={points[0]} 
                            y={points[1]} 
                            radius={8} 
                            fill="#ff4444"
                            stroke="white"
                            strokeWidth={3}
                            draggable
                            onDragEnd={(e) => {
                              const newX = e.target.x();
                              const newY = e.target.y();
                              const newPoints = [...points];
                              newPoints[0] = newX;
                              newPoints[1] = newY;
                              updateAnnotation({ points: newPoints });
                              // Reset control point drag position to prevent lag
                              e.target.position({ x: 0, y: 0 });
                            }}
                          />
                          {/* Middle bend point control */}
                          <Circle 
                            x={points[2]} 
                            y={points[3]} 
                            radius={8} 
                            fill="#44ff44"
                            stroke="white"
                            strokeWidth={3}
                            draggable
                            onDragEnd={(e) => {
                              const newX = e.target.x();
                              const newY = e.target.y();
                              const newPoints = [...points];
                              newPoints[2] = newX;
                              newPoints[3] = newY;
                              updateAnnotation({ points: newPoints });
                              // Reset control point drag position to prevent lag
                              e.target.position({ x: 0, y: 0 });
                            }}
                          />
                          {/* End point control */}
                          <Circle 
                            x={points[4]} 
                            y={points[5]} 
                            radius={8} 
                            fill="#4444ff"
                            stroke="white"
                            strokeWidth={3}
                            draggable
                            onDragEnd={(e) => {
                              const newX = e.target.x();
                              const newY = e.target.y();
                              const newPoints = [...points];
                              newPoints[4] = newX;
                              newPoints[5] = newY;
                              // Update text position relative to endpoint
                              updateAnnotation({ 
                                points: newPoints,
                                textX: newX + 5,
                                textY: newY - 8
                              });
                              // Reset control point drag position to prevent lag
                              e.target.position({ x: 0, y: 0 });
                            }}
                          />
                        </>
                      )}
                    </>
                  );
                }
                return null;
              })}

              {(useAppStore.getState().defectPlacementsByDiagram[diagram.id] || []).map((p: any) => {
                // Ensure p has required properties
                if (!p || !p.id) return null;
                
                // Get status color
                const status = p.meta?.status?.name || p.meta?.status || 'Unknown';
                const getStatusColor = (status: string) => {
                  const s = status.toLowerCase();
                  if (s === 'new') return '#f44336'; // Red
                  if (s === 'static') return '#2196f3'; // Blue
                  if (s === 'repaired') return '#4caf50'; // Green
                  if (s === 'not inspected') return '#9e9e9e'; // Grey
                  if (s === 'increased') return '#ff9800'; // Orange
                  return '#9e9e9e'; // Default grey
                };
                
                return (
                  <>
                    {/* Background rectangle */}
                    <Rect
                      key={`bg-${p.id}`}
                      x={(p.x || 0) - 4}
                      y={(p.y || 0) - 4}
                      width={(p.label?.length || 0) * 9 + 8}
                      height={24}
                      fill={getStatusColor(status)}
                      stroke="#333"
                      strokeWidth={1}
                      cornerRadius={8}
                      opacity={0.9}
                      draggable
                      onDragEnd={async (evt) => {
                        const node = evt.target;
                        const nx = node.x() + 4; // Adjust for offset
                        const ny = node.y() + 4;
                        const now = Date.now();
                        await (db as any).defectPlacements?.update?.(p.id, { x: nx, y: ny, updatedAt: now });
                        const placements = await (db as any).defectPlacements?.where('diagramId')?.equals(diagram.id)?.sortBy('updatedAt');
                        if (placements) (useAppStore.getState().setDefectPlacements as any)?.(diagram.id, placements);
                      }}
                      onDblClick={(evt) => {
                        const stage = evt.target.getStage();
                        const pointerPosition = stage.getPointerPosition();
                        if (pointerPosition) {
                          setContextMenu({
                            x: pointerPosition.x + 10,
                            y: pointerPosition.y + 10,
                            defectId: p.id
                          });
                        }
                      }}
                    />
                    {/* Text label */}
                    <Text
                      key={p.id}
                      x={p.x || 0}
                      y={p.y || 0}
                      text={p.label || `Defect ${p.id}`}
                      fontSize={16}
                      fill="white"
                      fontStyle="bold"
                      strokeWidth={0.5}
                      stroke="black"
                      listening={false} // Prevent interference with background rect
                    />
                  </>
                );
              })}
              {/* Transformer for resizing selected annotations */}
              <Transformer
                ref={transformerRef}
                boundBoxFunc={(oldBox, newBox) => {
                  // Limit resize to prevent negative dimensions
                  if (newBox.width < 5 || newBox.height < 5) {
                    return oldBox;
                  }
                  return newBox;
                }}
                enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center', 'bottom-center', 'middle-left', 'middle-right']}
                rotateEnabled={true}
                borderStroke="#4A90E2"
                borderStrokeWidth={1}
                anchorFill="#4A90E2"
                anchorStroke="#ffffff"
                anchorStrokeWidth={1}
                anchorSize={8}
              />
            </Layer>
          </Stage>
          </div>
        )}

        {/* Context Menu */}
        {contextMenu && (
          <div 
            style={{
              position: 'absolute',
              left: contextMenu.x,
              top: contextMenu.y,
              background: '#333',
              border: '1px solid #555',
              borderRadius: 4,
              padding: 8,
              zIndex: 1000,
              color: 'white'
            }}
          >
            <button
              style={{
                background: '#1976d2',
                color: 'white',
                border: 'none',
                padding: '8px 12px',
                borderRadius: 4,
                cursor: 'pointer',
                marginRight: 8
              }}
              onClick={() => {
                const placement = (useAppStore.getState().defectPlacementsByDiagram[diagram?.id || ''] || [])
                  .find((p: any) => p.id === contextMenu.defectId);
                if (placement) {
                  setPhotoSource({ defectId: placement.defectId, parentCrackId: placement.meta?.parentCrackId });
                  setPhotoOpen(true);
                }
                setContextMenu(null);
              }}
            >
              📷 View Photos
            </button>
            <button
              style={{
                background: '#d32f2f',
                color: 'white',
                border: 'none',
                padding: '8px 12px',
                borderRadius: 4,
                cursor: 'pointer'
              }}
              onClick={async () => {
                if (diagram) {
                  await (db as any).defectPlacements?.delete?.(contextMenu.defectId);
                  const placements = await (db as any).defectPlacements?.where('diagramId')?.equals(diagram.id)?.sortBy('updatedAt');
                  if (placements) (useAppStore.getState().setDefectPlacements as any)?.(diagram.id, placements);
                }
                setContextMenu(null);
              }}
            >
              🗑️ Delete
            </button>
          </div>
        )}

        {/* Defect Selector Dialog */}
        <Dialog 
          open={defectSelectorOpen} 
          onClose={() => {
            setDefectSelectorOpen(false);
            setPendingLeaderData(null);
            setDefectSearchTerm('');
          }}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>Select Defect for Leader Line Note</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
              Choose a defect to display its Parent ID, Current ID, and Length in the leader line note.
            </Typography>
            
            {/* Search Field */}
            <TextField
              fullWidth
              placeholder="Search by crack ID, parent ID, current ID, or description..."
              value={defectSearchTerm}
              onChange={(e) => setDefectSearchTerm(e.target.value)}
              sx={{ mb: 2 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
              }}
            />
            
            {/* Filter Controls */}
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Filters:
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
            
            <Divider sx={{ mb: 2 }} />
            {(() => {
              const filteredDefects = getFilteredDefects();
              
              if (availableDefects.length === 0) {
                return (
                  <Typography variant="body1" sx={{ textAlign: 'center', py: 4 }}>
                    No defects available. Please run a query first to load defects.
                  </Typography>
                );
              }
              
              if (filteredDefects.length === 0) {
                return (
                  <Typography variant="body1" sx={{ textAlign: 'center', py: 4 }}>
                    No defects match the current filters. Try adjusting your search or filter settings.
                  </Typography>
                );
              }
              
              return (
                <>
                  <Typography variant="body2" sx={{ mb: 1, color: 'text.secondary' }}>
                    Showing {filteredDefects.length} of {availableDefects.length} defects
                  </Typography>
                  <List sx={{ maxHeight: 400, overflow: 'auto' }}>
                    {filteredDefects.map((defect, index) => {
                      const defectId = String(defect.defectId ?? defect.id ?? defect.DefectID);
                      const parentCrackId = String(defect.parentCrackId ?? defect.parentId ?? defect.ParentID ?? '');
                      const length = defect.length ?? defect.crackLength ?? defect.CrackLength ?? 'N/A';
                      const status = defect.status?.name ?? defect.status ?? defect.Status ?? 'Unknown';
                      const description = defect.positionCode ?? defect.description ?? `Defect ${defectId}`;
                      const isPlaced = isDefectPlacedOnDiagram(defectId) || isDefectPlacedOnDiagram(parentCrackId);
                      
                      // Get status color for the list item
                      const getStatusColor = (status: string) => {
                        const s = status.toLowerCase();
                        if (s === 'new') return '#f44336';
                        if (s === 'static') return '#2196f3';
                        if (s === 'repaired') return '#4caf50';
                        if (s === 'not inspected') return '#9e9e9e';
                        if (s === 'increased') return '#ff9800';
                        return '#2196f3';
                      };
                      
                      return (
                        <ListItem key={index} disablePadding>
                          <ListItemButton 
                            onClick={() => handleDefectSelection(defect)}
                            disabled={isPlaced}
                            sx={{ 
                              borderLeft: `4px solid ${getStatusColor(status)}`,
                              pl: 2,
                              opacity: isPlaced ? 0.6 : 1
                            }}
                          >
                            <ListItemText
                              primary={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                  <Typography variant="subtitle2">{description}</Typography>
                                  {isPlaced && (
                                    <Chip 
                                      label="Placed" 
                                      size="small" 
                                      color="info" 
                                      variant="outlined"
                                    />
                                  )}
                                </Box>
                              }
                              secondary={`Parent: ${parentCrackId} • Current: ${defectId} • Length: ${length} • Status: ${status}`}
                            />
                          </ListItemButton>
                        </ListItem>
                      );
                    })}
                  </List>
                </>
              );
            })()}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => {
              setDefectSelectorOpen(false);
              setPendingLeaderData(null);
            }}>
              Cancel
            </Button>
          </DialogActions>
        </Dialog>

        {/* Defect History Dialog */}
        <DefectHistoryDialog
          open={historyDialogOpen}
          onClose={() => {
            setHistoryDialogOpen(false);
            setSelectedAnnotationForHistory(null);
          }}
          parentCrackId={selectedAnnotationForHistory?.data?.parentCrackId || ''}
          currentDefectId={selectedAnnotationForHistory?.data?.currentId || selectedAnnotationForHistory?.data?.defectId || ''}
          onSelectDefect={updateAnnotationWithSelectedDefect}
        />
        
        <PhotoDialog open={photoOpen} onClose={() => setPhotoOpen(false)} source={photoSource} />
      </div>
    </div>
  );
}


