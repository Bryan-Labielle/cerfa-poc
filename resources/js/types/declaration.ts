/**
 * Types for the Plan de Masse (Mass Plan) editor
 * Similar to Urbassist's declaration workflow
 */

import { generateUUID } from '@/lib/utils/uuid';

// Coordinate types
export type Coordinate = [number, number]; // [longitude, latitude] WGS84
export type Coordinate3857 = [number, number]; // [x, y] EPSG:3857 (Web Mercator)

export interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: Coordinate[][];
}

export interface GeoJSONPoint {
  type: 'Point';
  coordinates: Coordinate;
}

// Enums
export type DeclarationStatus =
  | 'draft'
  | 'parcel_selected'
  | 'access_defined'
  | 'project_defined'
  | 'project_placed'
  | 'cotations_done'
  | 'heights_done'
  | 'complete';

export type CotationType =
  | 'to_existing_building'
  | 'to_neighbor_parcel'
  | 'to_public_road';

export type ShapeType =
  | 'abri'
  | 'garage'
  | 'piscine'
  | 'terrasse'
  | 'extension'
  | 'veranda'
  | 'custom';

export type RoofType =
  | 'flat'
  | 'gable' // 2 pentes
  | 'hip' // 4 pentes
  | 'shed' // 1 pente (appentis)
  | 'mansard';

// Shape type configuration
export interface ShapeTypeConfig {
  id: ShapeType;
  name: string;
  icon: string;
  defaultWidth: number;
  defaultLength: number;
  defaultHeight: number;
  defaultRoofType: RoofType;
}

// Parcel (from cadastre API)
export interface Parcel {
  reference: string; // "75-AB-123" format
  code_dep: string;
  code_com: string;
  code_insee: string;
  section: string;
  numero: string;
  commune: string;
  surface: number; // m²
  geometry: GeoJSONPolygon;
  center: Coordinate;
}

// Access point (entry from public road)
export interface AccessPoint {
  position: Coordinate3857;
  rotation: number; // degrees (0-359)
  roadName?: string;
}

// Project definition (the construction)
export interface ProjectDefinition {
  shapeType: ShapeType;
  name: string;
  width: number; // meters
  length: number; // meters
  height: number; // meters (total height to roof top)
  heightGouttereau?: number; // meters (wall height / hauteur à l'égout)
  roofType: RoofType;
  roofSlope?: number; // degrees
  floorHeight: number; // meters (hauteur plancher par rapport au sol)
  materials: {
    facade: string;
    roof: string;
  };
  // Placement data
  position?: Coordinate3857;
  rotation: number; // degrees
  geometry?: GeoJSONPolygon; // computed from position + dimensions
}

// Cotation line (distance measurement)
export interface Cotation {
  id: string; // unique identifier
  type: CotationType;
  startPoint: Coordinate3857;
  endPoint: Coordinate3857;
  distance: number; // meters (computed)
  label?: string;
  isManual?: boolean; // true if entered manually instead of drawn on map
}

// Existing building on parcel
export interface ExistingBuilding {
  id: string; // unique identifier
  name: string;
  geometry: GeoJSONPolygon;
  height: number; // meters
  heightGouttereau?: number; // meters
  isMainBuilding: boolean;
}

// Generated document preview
export interface DocumentPreview {
  type: 'dpc1' | 'dpc2' | 'dpc3a' | 'dpc3b';
  title: string;
  status: 'pending' | 'ready' | 'error';
  svgContent?: string;
  pngDataUrl?: string;
  errorMessage?: string;
}

// Main declaration state (stored in localStorage)
export interface Declaration {
  id: string; // UUID
  status: DeclarationStatus;
  currentStep: number;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date

  // Step 1 data - Support multiple parcels
  parcel?: Parcel; // Primary parcel (kept for backward compatibility)
  parcels: Parcel[]; // All selected parcels

  // Step 2 data
  accessPoint?: AccessPoint;

  // Step 3-4 data
  project?: ProjectDefinition;

  // Step 5 data
  cotations: Cotation[];

  // Step 6 data
  existingBuildings: ExistingBuilding[];

  // Step 7 data
  documents: DocumentPreview[];

  // Map snapshot for DPC2 background (not persisted)
  mapSnapshot?: string;
}

// Wizard step definition
export interface WizardStep {
  number: number;
  title: string;
  shortTitle: string;
  description: string;
  isComplete: (declaration: Declaration) => boolean;
  canAccess: (declaration: Declaration) => boolean;
}

// Wizard state (for useProjectState composable)
export interface WizardState {
  currentStep: number;
  declaration: Declaration;
  isDirty: boolean;
  isLoading: boolean;
  errors: Record<string, string[]>;
}

// Map interaction modes
export type MapInteractionMode =
  | 'none'
  | 'select_parcel'
  | 'place_access'
  | 'place_project'
  | 'rotate_project'
  | 'draw_cotation'
  | 'select_building';

// Cotation drawing state
export interface CotationDrawingState {
  isDrawing: boolean;
  currentType: CotationType | null;
  startPoint: Coordinate3857 | null;
  previewEndPoint: Coordinate3857 | null;
}

// Default shape configurations
export const SHAPE_CONFIGS: ShapeTypeConfig[] = [
  {
    id: 'abri',
    name: 'Abri de jardin',
    icon: '🏠',
    defaultWidth: 3,
    defaultLength: 4,
    defaultHeight: 2.5,
    defaultRoofType: 'gable',
  },
  {
    id: 'garage',
    name: 'Garage',
    icon: '🚗',
    defaultWidth: 6,
    defaultLength: 3,
    defaultHeight: 3,
    defaultRoofType: 'flat',
  },
  {
    id: 'piscine',
    name: 'Piscine',
    icon: '🏊',
    defaultWidth: 4,
    defaultLength: 8,
    defaultHeight: 0,
    defaultRoofType: 'flat',
  },
  {
    id: 'terrasse',
    name: 'Terrasse',
    icon: '🪵',
    defaultWidth: 4,
    defaultLength: 4,
    defaultHeight: 0.2,
    defaultRoofType: 'flat',
  },
  {
    id: 'extension',
    name: 'Extension',
    icon: '🏗️',
    defaultWidth: 5,
    defaultLength: 6,
    defaultHeight: 3.5,
    defaultRoofType: 'gable',
  },
  {
    id: 'veranda',
    name: 'Véranda',
    icon: '🪟',
    defaultWidth: 4,
    defaultLength: 5,
    defaultHeight: 3,
    defaultRoofType: 'shed',
  },
  {
    id: 'custom',
    name: 'Personnalisé',
    icon: '⬜',
    defaultWidth: 4,
    defaultLength: 4,
    defaultHeight: 2.5,
    defaultRoofType: 'flat',
  },
];

// Cotation type labels
export const COTATION_LABELS: Record<CotationType, string> = {
  to_existing_building: 'Distance au bâti existant',
  to_neighbor_parcel: 'Distance à la limite de propriété',
  to_public_road: 'Distance à la voie publique',
};

// Roof type labels
export const ROOF_TYPE_LABELS: Record<RoofType, string> = {
  flat: 'Toit plat',
  gable: 'Toit 2 pentes',
  hip: 'Toit 4 pentes (croupe)',
  shed: 'Toit 1 pente (appentis)',
  mansard: 'Toit mansardé',
};

// Create empty declaration
export function createEmptyDeclaration(): Declaration {
  const now = new Date().toISOString();
  return {
    id: generateUUID(),
    status: 'draft',
    currentStep: 1,
    createdAt: now,
    updatedAt: now,
    parcels: [],
    cotations: [],
    existingBuildings: [],
    documents: [],
  };
}

// LocalStorage key
export const DECLARATION_STORAGE_KEY = 'poc-cerfa-declaration';
