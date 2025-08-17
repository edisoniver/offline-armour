import { create } from 'zustand';
import type { Diagram, Annotation, DefectPlacement } from '../lib/db';

type State = {
  selectedDiagramId: string | null;
  selectedAssetProfileId: string | null;
  diagrams: Diagram[];
  annotationsByDiagram: Record<string, Annotation[]>;
  defectPlacementsByDiagram: Record<string, DefectPlacement[]>;
  currentDefects: any[]; // Current defect list from queries
  currentPayloadHash: string | null;
  currentFolderName: string | null;
  currentAssetTitle: string | null;
};

type Actions = {
  setSelectedDiagramId: (id: string | null) => void;
  setSelectedAssetProfileId: (id: string | null) => void;
  setDiagrams: (diagrams: Diagram[]) => void;
  setAnnotations: (diagramId: string, ann: Annotation[]) => void;
  setDefectPlacements: (diagramId: string, placements: DefectPlacement[]) => void;
  setCurrentDefects: (defects: any[]) => void;
  setCurrentPayloadHash: (hash: string | null) => void;
  setCurrentFolderName: (name: string | null) => void;
  setCurrentAssetTitle: (title: string | null) => void;
};

export const useAppStore = create<State & Actions>((set) => ({
  selectedDiagramId: null,
  selectedAssetProfileId: null,
  diagrams: [],
  annotationsByDiagram: {},
  defectPlacementsByDiagram: {},
  currentDefects: [],
  currentPayloadHash: null,
  currentFolderName: null,
  currentAssetTitle: null,
  setSelectedDiagramId: (id) => set({ selectedDiagramId: id }),
  setSelectedAssetProfileId: (id) => set({ selectedAssetProfileId: id }),
  setDiagrams: (diagrams) => set({ diagrams }),
  setAnnotations: (diagramId, ann) =>
    set((s) => ({ annotationsByDiagram: { ...s.annotationsByDiagram, [diagramId]: ann } })),
  setDefectPlacements: (diagramId, placements) =>
    set((s) => ({ defectPlacementsByDiagram: { ...s.defectPlacementsByDiagram, [diagramId]: placements } })),
  setCurrentDefects: (defects) => set({ currentDefects: defects }),
  setCurrentPayloadHash: (hash) => set({ currentPayloadHash: hash }),
  setCurrentFolderName: (name) => set({ currentFolderName: name }),
  setCurrentAssetTitle: (title) => set({ currentAssetTitle: title }),
}));


