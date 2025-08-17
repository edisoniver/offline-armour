import { useState, useEffect } from 'react';
import { Button, Typography, Box, Divider } from '@mui/material';
import { Download, Archive } from '@mui/icons-material';
import { db, cleanupImageCache } from '../lib/db';
import { useAppStore } from '../store/useStore';

export default function ImportExport() {
  const { setDiagrams, setSelectedDiagramId, currentPayloadHash, currentAssetTitle, currentFolderName } = useAppStore();
  const [cacheStats, setCacheStats] = useState<{ count: number; size: string } | null>(null);
  async function handleExport() {
    try {
      console.log('[ImportExport] Starting export...');
      
      const [diagrams, annotations, snapshots, placements, historyCache, assetProfiles] = await Promise.all([
        db.diagrams.toArray(),
        db.annotations.toArray(),
        db.defectSnapshots.toArray(),
        (db as any).defectPlacements?.toArray?.() ?? [],
        (db as any).defectHistoryCache?.toArray?.() ?? [],
        (db as any).assetProfiles?.toArray?.() ?? [],
      ]);
      
      console.log('[ImportExport] Export data collected:', {
        diagrams: diagrams.length,
        annotations: annotations.length,
        snapshots: snapshots.length,
        placements: placements.length,
        historyCache: historyCache.length,
        assetProfiles: assetProfiles.length
      });
      
      // Verify diagrams have image data
      const diagramsWithImages = diagrams.filter(d => d.imageDataUrl);
      console.log('[ImportExport] Diagrams with images:', diagramsWithImages.length, 'of', diagrams.length);
      
      const exportData = { 
        diagrams, 
        annotations, 
        snapshots, 
        placements, 
        historyCache, 
        assetProfiles,
        exportDate: new Date().toISOString(),
        version: '1.0'
      };
      
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `offline-armour-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      
      console.log('[ImportExport] Export complete');
    } catch (error) {
      console.error('[ImportExport] Export failed:', error);
      alert('Export failed: ' + error.message);
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      
      console.log('[ImportExport] Importing data:', {
        diagrams: json.diagrams?.length || 0,
        annotations: json.annotations?.length || 0,
        snapshots: json.snapshots?.length || 0,
        placements: json.placements?.length || 0,
        historyCache: json.historyCache?.length || 0,
        assetProfiles: json.assetProfiles?.length || 0
      });
      
      // Import all data
      if (json.diagrams) {
        await db.diagrams.bulkPut(json.diagrams);
        console.log('[ImportExport] Imported diagrams:', json.diagrams.length);
      }
      if (json.annotations) {
        await db.annotations.bulkPut(json.annotations);
        console.log('[ImportExport] Imported annotations:', json.annotations.length);
      }
      if (json.snapshots) await db.defectSnapshots.bulkPut(json.snapshots);
      if (json.placements && (db as any).defectPlacements) await (db as any).defectPlacements.bulkPut(json.placements);
      if (json.historyCache && (db as any).defectHistoryCache) await (db as any).defectHistoryCache.bulkPut(json.historyCache);
      if (json.assetProfiles && (db as any).assetProfiles) await (db as any).assetProfiles.bulkPut(json.assetProfiles);
      
      // Refresh app state after import
      const importedDiagrams = await db.diagrams.orderBy('updatedAt').reverse().toArray();
      setDiagrams(importedDiagrams);
      
      // Set first diagram as selected if any were imported
      if (importedDiagrams.length > 0) {
        setSelectedDiagramId(importedDiagrams[0].id);
      }
      
      alert(`Import complete! Imported ${importedDiagrams.length} diagrams and ${json.annotations?.length || 0} annotations.`);
      
      // Force refresh of all app state
      setTimeout(() => {
        window.location.reload();
      }, 500);
      
    } catch (error) {
      console.error('[ImportExport] Import failed:', error);
      alert('Import failed: ' + error.message);
    }
  }

  async function handleClearCache() {
    const confirmed = confirm('Clear cache data? This will remove defect snapshots and history cache but keep diagrams and annotations.');
    if (!confirmed) return;
    
    try {
      console.log('[ImportExport] Clearing cache data...');
      
      // Only clear cache tables, not essential data
      await db.defectSnapshots.clear();
      if ((db as any).defectHistoryCache) await (db as any).defectHistoryCache.clear();
      
      console.log('[ImportExport] Cache cleared successfully');
      alert('Cache cleared successfully. Diagrams and annotations preserved.');
      
    } catch (error) {
      console.error('[ImportExport] Clear cache failed:', error);
      alert('Clear cache failed: ' + error.message);
    }
  }

  async function handleClearImageCache() {
    const confirmed = confirm('Clear image cache? This will remove cached images but they will be re-downloaded when needed.');
    if (!confirmed) return;
    
    try {
      await db.imageCache.clear();
      await loadCacheStats();
      alert('Image cache cleared successfully');
    } catch (error) {
      console.error('Error clearing image cache:', error);
      alert('Error clearing image cache');
    }
  }

  async function handleDownloadAssetZip() {
    if (!currentPayloadHash) {
      alert('No active asset context. Please run a query first.');
      return;
    }

    try {
      // Get diagrams for current payload
      const allDiagrams = await db.diagrams.toArray();
      const folderDiagrams = allDiagrams.filter(d => d.payloadHash === currentPayloadHash);
      
      if (folderDiagrams.length === 0) {
        alert('No diagrams found for current asset context.');
        return;
      }

      // Get annotations for these diagrams
      const allAnnotations = await db.annotations.toArray();
      const folderAnnotations = allAnnotations.filter(ann => 
        folderDiagrams.some(d => d.id === ann.diagramId)
      );

      // Create export data for this asset only
      const assetExportData = {
        diagrams: folderDiagrams,
        annotations: folderAnnotations,
        assetTitle: currentAssetTitle || currentFolderName,
        payloadHash: currentPayloadHash,
        exportDate: new Date().toISOString(),
        version: '1.0'
      };

      const fileName = `${currentAssetTitle || currentFolderName || 'asset'}-diagrams-${Date.now()}.json`;
      const blob = new Blob([JSON.stringify(assetExportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      alert(`Downloaded ${folderDiagrams.length} diagrams with ${folderAnnotations.length} annotations for ${currentAssetTitle || currentFolderName}`);
    } catch (error) {
      console.error('Error downloading asset zip:', error);
      alert('Error downloading asset data: ' + error.message);
    }
  }

  async function loadCacheStats() {
    try {
      const entries = await db.imageCache.toArray();
      const totalSize = entries.reduce((sum, entry) => sum + entry.size, 0);
      const sizeStr = totalSize > 1024 * 1024 
        ? `${Math.round(totalSize / 1024 / 1024)}MB`
        : `${Math.round(totalSize / 1024)}KB`;
      
      setCacheStats({
        count: entries.length,
        size: sizeStr
      });
    } catch (error) {
      console.error('Error loading cache stats:', error);
      setCacheStats(null);
    }
  }

  // Load cache stats on mount
  useEffect(() => {
    loadCacheStats();
  }, []);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button 
          onClick={handleDownloadAssetZip}
          variant="contained"
          color="primary"
          size="small"
          startIcon={<Archive />}
          disabled={!currentPayloadHash}
        >
          Download Asset
        </Button>
        <Button 
          onClick={handleExport}
          variant="outlined"
          color="success"
          size="small"
          startIcon={<Download />}
        >
          Export All
        </Button>
        <Button
          component="label"
          variant="outlined"
          color="primary"
          size="small"
        >
          Import
          <input type="file" accept="application/json" hidden onChange={handleImport} />
        </Button>
      </Box>
      
      <Divider sx={{ my: 1 }} />
      
      <Typography variant="subtitle2" gutterBottom>
        Cache Management
      </Typography>
      
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button 
          onClick={handleClearCache}
          variant="outlined"
          color="warning"
          size="small"
        >
          Clear Data Cache
        </Button>
        <Button 
          onClick={handleClearImageCache}
          variant="outlined"
          color="error"
          size="small"
        >
          Clear Images
        </Button>
      </Box>
      
      {cacheStats && (
        <Typography variant="caption" color="text.secondary">
          Image Cache: {cacheStats.count} images ({cacheStats.size})
        </Typography>
      )}
    </Box>
  );
}


