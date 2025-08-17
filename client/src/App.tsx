import { useEffect, useState } from 'react';
import './App.css'
import DiagramUploader from './components/DiagramUploader';
import Annotator from './components/Annotator';
import DefectList from './components/DefectList';
import ImportExport from './components/ImportExport';
import AssetProfiles from './components/AssetProfiles';
import ErrorBoundary from './components/ErrorBoundary';
import { 
  AppBar, 
  Toolbar, 
  Typography, 
  Box, 
  Paper, 
  Drawer,
  TextField,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  IconButton,
  Menu,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions
} from '@mui/material';
import { Menu as MenuIcon, Delete, Upload, Folder, Edit } from '@mui/icons-material';
import { db } from './lib/db';
import { useAppStore } from './store/useStore';

const DRAWER_WIDTH = 360;

function App() {
  const { 
    diagrams, 
    setDiagrams, 
    selectedDiagramId, 
    setSelectedDiagramId,
    currentPayloadHash,
    currentFolderName,
    currentAssetTitle
  } = useAppStore();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [diagramMenuAnchor, setDiagramMenuAnchor] = useState<null | HTMLElement>(null);
  const [uploaderOpen, setUploaderOpen] = useState(false);
  const [currentPayload, setCurrentPayload] = useState<string>('');
  const [currentAssetProfileName, setCurrentAssetProfileName] = useState<string>('');
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [newDiagramName, setNewDiagramName] = useState('');

  // Load all diagrams on mount
  useEffect(() => {
    (async () => {
      const all = await db.diagrams.orderBy('updatedAt').reverse().toArray();
      setDiagrams(all);
    })();
  }, []);

  // Filter diagrams by current payload hash
  const filteredDiagrams = diagrams.filter(d => 
    currentPayloadHash ? d.payloadHash === currentPayloadHash : !d.payloadHash
  );

  // Auto-select first diagram when payload context changes
  useEffect(() => {
    const availableDiagrams = diagrams.filter(d => 
      currentPayloadHash ? d.payloadHash === currentPayloadHash : !d.payloadHash
    );
    
    if (availableDiagrams.length > 0 && !availableDiagrams.find(d => d.id === selectedDiagramId)) {
      setSelectedDiagramId(availableDiagrams[0].id);
    } else if (availableDiagrams.length === 0 && selectedDiagramId !== null) {
      setSelectedDiagramId(null);
    }
  }, [currentPayloadHash, diagrams.length]); // Remove selectedDiagramId and setSelectedDiagramId from deps

  const handleDeleteDiagram = async () => {
    if (selectedDiagramId) {
      await db.diagrams.delete(selectedDiagramId);
      const remaining = await db.diagrams.orderBy('updatedAt').reverse().toArray();
      setDiagrams(remaining);
      setSelectedDiagramId(remaining.length > 0 ? remaining[0].id : null);
    }
    setDiagramMenuAnchor(null);
  };

  const handleRenameDiagram = () => {
    if (selectedDiagram) {
      setNewDiagramName(selectedDiagram.name);
      setRenameDialogOpen(true);
    }
    setDiagramMenuAnchor(null);
  };

  const handleConfirmRename = async () => {
    if (selectedDiagramId && newDiagramName.trim()) {
      await db.diagrams.update(selectedDiagramId, { 
        name: newDiagramName.trim(),
        updatedAt: new Date()
      });
      const updated = await db.diagrams.orderBy('updatedAt').reverse().toArray();
      setDiagrams(updated);
    }
    setRenameDialogOpen(false);
    setNewDiagramName('');
  };

  const selectedDiagram = filteredDiagrams.find(d => d.id === selectedDiagramId);

  return (
    <Box sx={{ display: 'flex', height: '100vh' }}>
      {/* App Bar */}
      <AppBar 
        position="fixed" 
        sx={{ 
          zIndex: (theme) => theme.zIndex.drawer + 1,
          bgcolor: 'primary.main',
          boxShadow: 3
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="toggle drawer"
            onClick={() => setDrawerOpen(!drawerOpen)}
            edge="start"
            sx={{ mr: 2 }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" component="div">
              Offline Armour
            </Typography>
            {(currentAssetTitle || currentFolderName) && (
              <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)' }}>
                Asset: {currentAssetTitle || currentFolderName}
              </Typography>
            )}
          </Box>
          
          {/* Diagram Title in Navbar */}
          {selectedDiagram && (
            <Box sx={{ textAlign: 'center', mx: 2 }}>
              <Typography variant="h6" component="div" sx={{ color: 'white' }}>
                {selectedDiagram.name}
              </Typography>
              {(currentAssetTitle || currentFolderName) && (
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)' }}>
                  Folder: {currentAssetTitle || currentFolderName}
                </Typography>
              )}
            </Box>
          )}
          
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <Select
                value={selectedDiagramId || ''}
                onChange={(e) => setSelectedDiagramId(e.target.value || null)}
                disabled={filteredDiagrams.length === 0}
                sx={{
                  color: 'white',
                  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.3)' },
                  '& .MuiSvgIcon-root': { color: 'white' },
                }}
              >
                {filteredDiagrams.length === 0 ? (
                  <MenuItem disabled>
                    {currentFolderName ? `No diagrams in ${currentFolderName}` : 'No diagrams available'}
                  </MenuItem>
                ) : (
                  filteredDiagrams.map((d) => (
                    <MenuItem key={d.id} value={d.id}>
                      {d.name}
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
            
            <IconButton onClick={() => setUploaderOpen(true)} sx={{ color: 'white' }}>
              <Upload />
            </IconButton>
            
            <IconButton 
              onClick={(e) => setDiagramMenuAnchor(e.currentTarget)} 
              disabled={!selectedDiagramId}
              sx={{ color: 'white' }}
            >
              <Folder />
            </IconButton>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Left Sidebar - Defect List */}
      <Drawer
        variant="persistent"
        anchor="left"
        open={drawerOpen}
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            boxSizing: 'border-box',
            bgcolor: 'background.default',
            borderRight: '1px solid',
            borderColor: 'divider',
          },
        }}
      >
        <Toolbar />
        <Box sx={{ overflow: 'auto', p: 2, height: '100%', bgcolor: 'grey.50' }}>
          <Typography variant="h6" sx={{ mb: 2, color: 'primary.main', fontWeight: 'bold' }}>
            Asset Queries & Defects
          </Typography>
          <ErrorBoundary>
            <DefectList 
              externalPayload={currentPayload} 
              onPayloadChange={setCurrentPayload}
              assetProfileName={currentAssetProfileName}
            />
          </ErrorBoundary>
          
          <Box sx={{ mt: 3 }}>
            <Typography variant="h6" sx={{ mb: 1, color: 'primary.main', fontWeight: 'bold' }}>
              Asset Profiles
            </Typography>
            <AssetProfiles 
              onUse={(payload, profileName) => {
                const payloadString = JSON.stringify(payload, null, 2);
                setCurrentPayload(payloadString);
                setCurrentAssetProfileName(profileName || '');
              }} 
            />
          </Box>
          
          <Box sx={{ mt: 3 }}>
            <Typography variant="h6" sx={{ mb: 1, color: 'primary.main', fontWeight: 'bold' }}>
              Data Management
            </Typography>
            <ImportExport />
          </Box>
        </Box>
      </Drawer>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 2,
          bgcolor: 'grey.100',
          transition: (theme) => theme.transitions.create('margin', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
          marginLeft: drawerOpen ? 0 : `-${DRAWER_WIDTH}px`,
        }}
      >
        <Toolbar />
        
        {uploaderOpen && (
          <Paper sx={{ p: 2, mb: 2, bgcolor: 'background.default' }}>
            <Typography variant="h6" gutterBottom>
              Upload Diagrams
            </Typography>
            <DiagramUploader assetProfileId={null} />
            <Button onClick={() => setUploaderOpen(false)} sx={{ mt: 1 }} variant="outlined">
              Close
            </Button>
          </Paper>
        )}

        {/* Diagram Menu */}
        <Menu
          anchorEl={diagramMenuAnchor}
          open={Boolean(diagramMenuAnchor)}
          onClose={() => setDiagramMenuAnchor(null)}
        >
          <MenuItem onClick={() => setUploaderOpen(true)}>
            <Upload sx={{ mr: 1 }} /> Upload New
          </MenuItem>
          <MenuItem onClick={handleRenameDiagram} disabled={!selectedDiagramId}>
            <Edit sx={{ mr: 1 }} /> Rename Current
          </MenuItem>
          <MenuItem onClick={handleDeleteDiagram} disabled={!selectedDiagramId}>
            <Delete sx={{ mr: 1 }} /> Delete Current
          </MenuItem>
        </Menu>

        {/* Rename Dialog */}
        <Dialog 
          open={renameDialogOpen} 
          onClose={() => setRenameDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Rename Diagram</DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              margin="dense"
              label="Diagram Name"
              fullWidth
              variant="outlined"
              value={newDiagramName}
              onChange={(e) => setNewDiagramName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleConfirmRename();
                }
              }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setRenameDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handleConfirmRename} 
              variant="contained"
              disabled={!newDiagramName.trim()}
            >
              Rename
            </Button>
          </DialogActions>
        </Dialog>

        {/* Annotator */}
        <Paper 
          elevation={2}
          sx={{ 
            p: 1, 
            height: 'calc(100vh - 120px)', 
            overflow: 'auto',
            bgcolor: 'background.paper',
            borderRadius: 2
          }}
        >
          <Annotator />
        </Paper>
      </Box>
    </Box>
  )
}

export default App
