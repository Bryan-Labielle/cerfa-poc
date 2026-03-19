<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import { Head } from '@inertiajs/vue3';

// OpenLayers imports
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import WMTS from 'ol/source/WMTS';
import WMTSTileGrid from 'ol/tilegrid/WMTS';
import { fromLonLat, toLonLat } from 'ol/proj';
import { getTopLeft } from 'ol/extent';
import Feature from 'ol/Feature';
import { Polygon, LineString, Point } from 'ol/geom';
import { Modify, Select, Translate } from 'ol/interaction';
import { Style, Fill, Stroke, Circle as CircleStyle, Text, RegularShape } from 'ol/style';
import Overlay from 'ol/Overlay';
import { getArea, getLength } from 'ol/sphere';
import GeoJSON from 'ol/format/GeoJSON';

// Composables
import { useProjectState } from '@/composables/useProjectState';
import { useCotations } from '@/composables/useCotations';
import { useDocumentGeneration, type DocumentType } from '@/composables/useDocumentGeneration';

// Types
import type {
    Parcel,
    AccessPoint,
    ProjectDefinition,
    Cotation,
    ExistingBuilding,
    ShapeType,
    RoofType,
    CotationType,
    Coordinate3857,
} from '@/types';
import {
    SHAPE_CONFIGS,
    COTATION_LABELS,
    ROOF_TYPE_LABELS,
} from '@/types/declaration';

// Initialize composables
const {
    declaration,
    currentStep,
    wizardSteps,
    completedSteps,
    canGoToStep,
    isStepComplete,
    goToStep,
    nextStep,
    prevStep,
    saveParcel,
    addParcel,
    removeParcel,
    saveAccessPoint,
    saveProject,
    updateProjectPosition,
    updateProjectRotation,
    saveCotation,
    removeCotation,
    updateCotation,
    saveExistingBuilding,
    updateBuildingHeight,
    missingCotationTypes,
    hasCotationType,
    totalParcelSurface,
    resetDeclaration,
} = useProjectState();

const {
    drawingState,
    isDrawing: isCotationDrawing,
    currentTypeLabel,
    startDrawing: startCotationDrawing,
    setStartPoint,
    updatePreviewEndPoint,
    finishDrawing,
    cancelDrawing,
    getTypeLabel,
    getTypeColor,
} = useCotations();

const {
    documents,
    isGenerating,
    currentlyGenerating,
    allDocuments,
    readyDocuments,
    hasAllRequiredDocuments,
    generationProgress,
    generateDocument,
    generateAllDocuments,
    downloadAsPNG,
    downloadAsSVG,
    getDocument,
} = useDocumentGeneration();

// Local UI state
const addressInput = ref('');
const suggestions = ref<any[]>([]);
const basemapType = ref<'ortho' | 'plan' | 'cadastre'>('ortho');
const currentScale = ref('1:500');
const isPlacingShape = ref(false);
const isPlacingAccess = ref(false);
const selectedFeature = ref<Feature | null>(null);
const accessRotation = ref(0); // Degrees 0-359
const projectRotation = ref(0); // Degrees for project rotation

// Preview state
const activeDocumentTab = ref<DocumentType>('dpc1');

// Project form state
const shapeWidth = ref(3);
const shapeLength = ref(4);
const shapeHeight = ref(2.5);
const floorHeight = ref(0.1);
const selectedShapeType = ref<ShapeType>('abri');
const selectedRoofType = ref<RoofType>('gable');

// Map refs
const mapRef = ref<Map | null>(null);
const mapContainerRef = ref<HTMLDivElement | null>(null);

// Layers
let basemapLayer: TileLayer<WMTS> | null = null;
let cadastreLayer: TileLayer<WMTS> | null = null;
let parcelLayer: VectorLayer<VectorSource> | null = null;
let accessLayer: VectorLayer<VectorSource> | null = null;
let projectLayer: VectorLayer<VectorSource> | null = null;
let cotationLayer: VectorLayer<VectorSource> | null = null;
let buildingsLayer: VectorLayer<VectorSource> | null = null;
let previewLayer: VectorLayer<VectorSource> | null = null;

// Overlays
const dimensionOverlays = ref<Overlay[]>([]);

// WMTS Config
const resolutions = [
    156543.03392804103, 78271.5169640205, 39135.75848201024,
    19567.879241005125, 9783.939620502562, 4891.969810251281,
    2445.9849051256406, 1222.9924525628203, 611.4962262814101,
    305.74811314070485, 152.87405657035254, 76.43702828517625,
    38.218514142588134, 19.109257071294063, 9.554628535647034,
    4.777314267823517, 2.3886571339117584, 1.1943285669558792,
    0.5971642834779396, 0.29858214173896974, 0.14929107086948493,
];
const matrixIds = resolutions.map((_, i) => i.toString());
const extent = [-20037508.342789244, -20037508.342789244, 20037508.342789244, 20037508.342789244];

// Styles
const parcelStyle = new Style({
    stroke: new Stroke({ color: '#f59e0b', width: 3 }),
    fill: new Fill({ color: 'rgba(245, 158, 11, 0.15)' }),
});

const accessPointStyle = new Style({
    image: new RegularShape({
        points: 3,
        radius: 15,
        fill: new Fill({ color: '#374151' }),
        stroke: new Stroke({ color: '#ffffff', width: 2 }),
        rotation: 0,
    }),
});

const projectStyle = (feature: Feature) => {
    const isSelected = feature === selectedFeature.value;
    return new Style({
        stroke: new Stroke({
            color: isSelected ? '#2563eb' : '#dc2626',
            width: isSelected ? 3 : 2,
        }),
        fill: new Fill({
            color: isSelected ? 'rgba(37, 99, 235, 0.2)' : 'rgba(220, 38, 38, 0.25)',
        }),
    });
};

const cotationStyle = (feature: Feature) => {
    const type = feature.get('cotationType') as CotationType;
    const color = getTypeColor(type);
    return new Style({
        stroke: new Stroke({
            color: color,
            width: 2,
            lineDash: [8, 4],
        }),
    });
};

const previewStyle = new Style({
    stroke: new Stroke({ color: '#2563eb', width: 2, lineDash: [5, 5] }),
    fill: new Fill({ color: 'rgba(37, 99, 235, 0.1)' }),
});

const buildingStyle = new Style({
    stroke: new Stroke({ color: '#6b7280', width: 1 }),
    fill: new Fill({ color: 'rgba(107, 114, 128, 0.3)' }),
});

// Helper functions
function createWMTSTileGrid() {
    return new WMTSTileGrid({
        origin: getTopLeft(extent),
        resolutions: resolutions,
        matrixIds: matrixIds,
    });
}

function createBasemapLayer(type: 'ortho' | 'plan' | 'cadastre') {
    const configs = {
        plan: { layer: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', format: 'image/png', style: 'normal' },
        ortho: { layer: 'ORTHOIMAGERY.ORTHOPHOTOS', format: 'image/jpeg', style: 'normal' },
        cadastre: { layer: 'CADASTRALPARCELS.PARCELLAIRE_EXPRESS', format: 'image/png', style: 'PCI vecteur' },
    };
    const config = configs[type];
    return new TileLayer({
        source: new WMTS({
            url: 'https://data.geopf.fr/wmts',
            layer: config.layer,
            matrixSet: 'PM',
            format: config.format,
            style: config.style,
            tileGrid: createWMTSTileGrid(),
            attributions: '&copy; IGN',
        }),
        zIndex: 0,
    });
}

function initMap() {
    if (!mapContainerRef.value) return;

    // Clear existing map
    if (mapRef.value) {
        mapRef.value.setTarget(undefined);
    }

    // Create layers
    basemapLayer = createBasemapLayer(basemapType.value);

    cadastreLayer = new TileLayer({
        source: new WMTS({
            url: 'https://data.geopf.fr/wmts',
            layer: 'CADASTRALPARCELS.PARCELLAIRE_EXPRESS',
            matrixSet: 'PM',
            format: 'image/png',
            style: 'PCI vecteur',
            tileGrid: createWMTSTileGrid(),
        }),
        opacity: 0.7,
        zIndex: 1,
    });

    parcelLayer = new VectorLayer({
        source: new VectorSource(),
        style: parcelStyle,
        zIndex: 2,
    });

    buildingsLayer = new VectorLayer({
        source: new VectorSource(),
        style: buildingStyle,
        zIndex: 3,
    });

    accessLayer = new VectorLayer({
        source: new VectorSource(),
        style: accessPointStyle,
        zIndex: 4,
    });

    projectLayer = new VectorLayer({
        source: new VectorSource(),
        style: (feature) => projectStyle(feature as Feature),
        zIndex: 5,
    });

    cotationLayer = new VectorLayer({
        source: new VectorSource(),
        style: (feature) => cotationStyle(feature as Feature),
        zIndex: 6,
    });

    previewLayer = new VectorLayer({
        source: new VectorSource(),
        style: previewStyle,
        zIndex: 10,
    });

    // Create map
    mapRef.value = new Map({
        target: mapContainerRef.value,
        layers: [
            basemapLayer,
            cadastreLayer,
            parcelLayer,
            buildingsLayer,
            accessLayer,
            projectLayer,
            cotationLayer,
            previewLayer,
        ],
        view: new View({
            center: fromLonLat([2.3522, 48.8566]),
            zoom: 6,
        }),
    });

    // Event handlers
    mapRef.value.on('singleclick', handleMapClick);
    mapRef.value.on('pointermove', handlePointerMove);
    mapRef.value.getView().on('change:resolution', updateScale);
    updateScale();

    // Restore state if exists
    restoreMapState();
}

function restoreMapState() {
    if (!mapRef.value) return;

    // Restore all parcels
    if (declaration.value.parcels.length > 0) {
        displayAllParcels();
    } else if (declaration.value.parcel) {
        // Backward compatibility
        displayParcel(declaration.value.parcel);
    }

    // Restore access point
    if (declaration.value.accessPoint) {
        accessRotation.value = declaration.value.accessPoint.rotation;
        displayAccessPoint(declaration.value.accessPoint);
    }

    // Restore project
    if (declaration.value.project?.position) {
        projectRotation.value = declaration.value.project.rotation || 0;
        displayProject(declaration.value.project);
    }

    // Restore cotations
    declaration.value.cotations.forEach((cotation) => {
        displayCotation(cotation);
    });

    // Restore existing buildings
    declaration.value.existingBuildings.forEach((building) => {
        displayExistingBuilding(building);
    });
}

function handleMapClick(event: any) {
    const coords = event.coordinate as Coordinate3857;

    // Step 1: Parcel selection
    if (currentStep.value === 1) {
        selectParcelAtCoordinate(coords);
        return;
    }

    // Step 2: Access point placement
    if (currentStep.value === 2 && isPlacingAccess.value) {
        placeAccessPoint(coords);
        return;
    }

    // Step 4: Project placement
    if (currentStep.value === 4 && isPlacingShape.value) {
        placeProject(coords);
        return;
    }

    // Step 5: Cotation drawing
    if (currentStep.value === 5 && isCotationDrawing.value) {
        handleCotationClick(coords);
        return;
    }
}

function handlePointerMove(event: any) {
    if (!mapRef.value) return;
    const coords = event.coordinate as Coordinate3857;

    // Preview for project placement
    if (currentStep.value === 4 && isPlacingShape.value) {
        showProjectPreview(coords);
        return;
    }

    // Preview for cotation drawing
    if (currentStep.value === 5 && isCotationDrawing.value && drawingState.value.startPoint) {
        updatePreviewEndPoint(coords);
        showCotationPreview(coords);
        return;
    }

    // Clear preview otherwise
    previewLayer?.getSource()?.clear();
}

// Address search
async function searchAddress() {
    if (addressInput.value.length < 3) {
        suggestions.value = [];
        return;
    }
    try {
        const response = await fetch(
            `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(addressInput.value)}&limit=5`
        );
        const data = await response.json();
        suggestions.value = data.features || [];
    } catch (error) {
        console.error('Erreur recherche adresse:', error);
    }
}

function selectAddress(feature: any) {
    const [lon, lat] = feature.geometry.coordinates;
    addressInput.value = feature.properties.label;
    suggestions.value = [];
    mapRef.value?.getView().animate({
        center: fromLonLat([lon, lat]),
        zoom: 18,
        duration: 1000,
    });
}

async function selectParcelAtCoordinate(coords: Coordinate3857) {
    const [lon, lat] = toLonLat(coords);
    try {
        const response = await fetch(
            `https://apicarto.ign.fr/api/cadastre/parcelle?geom={"type":"Point","coordinates":[${lon},${lat}]}`
        );
        const data = await response.json();
        if (data.features && data.features.length > 0) {
            const geojsonFeature = data.features[0];
            const props = geojsonFeature.properties;

            const parcel: Parcel = {
                reference: `${props.code_dep}${props.code_com}-${props.section}-${props.numero}`,
                code_dep: props.code_dep,
                code_com: props.code_com,
                code_insee: props.code_insee || `${props.code_dep}${props.code_com}`,
                section: props.section,
                numero: props.numero,
                commune: props.nom_com || props.code_com,
                surface: props.contenance || 0,
                geometry: geojsonFeature.geometry,
                center: [lon, lat],
            };

            // Add parcel (supports multiple)
            addParcel(parcel);
            displayAllParcels();
        }
    } catch (error) {
        console.error('Erreur parcelle:', error);
    }
}

function handleRemoveParcel(reference: string) {
    removeParcel(reference);
    displayAllParcels();
}

function displayAllParcels() {
    if (!parcelLayer || !mapRef.value) return;

    const source = parcelLayer.getSource();
    if (!source) return;

    source.clear();

    const format = new GeoJSON();
    declaration.value.parcels.forEach((parcel) => {
        const feature = format.readFeature(
            { type: 'Feature', geometry: parcel.geometry },
            { featureProjection: 'EPSG:3857' }
        ) as Feature;
        feature.set('parcelRef', parcel.reference);
        feature.setStyle(parcelStyle);
        source.addFeature(feature);
    });

    // Fit view to all parcels
    if (source.getFeatures().length > 0) {
        const ext = source.getExtent();
        if (ext && !ext.every((v) => !isFinite(v))) {
            mapRef.value.getView().fit(ext, { padding: [50, 50, 50, 50], duration: 500 });
        }
    }
}

function displayParcel(parcel: Parcel) {
    if (!parcelLayer || !mapRef.value) return;

    const format = new GeoJSON();
    const feature = format.readFeature(
        { type: 'Feature', geometry: parcel.geometry },
        { featureProjection: 'EPSG:3857' }
    ) as Feature;
    feature.setStyle(parcelStyle);

    parcelLayer.getSource()?.clear();
    parcelLayer.getSource()?.addFeature(feature);

    const geom = feature.getGeometry();
    if (geom) {
        const ext = geom.getExtent();
        mapRef.value.getView().fit(ext, { padding: [50, 50, 50, 50], duration: 500 });
    }
}

// Access point
function startPlacingAccess() {
    isPlacingAccess.value = true;
}

function placeAccessPoint(coords: Coordinate3857) {
    const accessPoint: AccessPoint = {
        position: coords,
        rotation: accessRotation.value,
    };
    saveAccessPoint(accessPoint);
    displayAccessPoint(accessPoint);
    isPlacingAccess.value = false;
}

function updateAccessRotation(rotation: number) {
    accessRotation.value = rotation;
    if (declaration.value.accessPoint) {
        declaration.value.accessPoint.rotation = rotation;
        displayAccessPoint(declaration.value.accessPoint);
    }
}

function displayAccessPoint(accessPoint: AccessPoint) {
    if (!accessLayer) return;

    const feature = new Feature({
        geometry: new Point(accessPoint.position),
    });

    // Create rotated triangle style
    const style = new Style({
        image: new RegularShape({
            points: 3,
            radius: 15,
            fill: new Fill({ color: '#374151' }),
            stroke: new Stroke({ color: '#ffffff', width: 2 }),
            rotation: (accessPoint.rotation * Math.PI) / 180,
        }),
    });
    feature.setStyle(style);

    accessLayer.getSource()?.clear();
    accessLayer.getSource()?.addFeature(feature);

    // Add label overlay
    addAccessLabel(accessPoint.position);
}

function addAccessLabel(position: Coordinate3857) {
    if (!mapRef.value) return;

    const el = document.createElement('div');
    el.className = 'access-label';
    el.innerHTML = '<span>Accès</span>';

    const overlay = new Overlay({
        element: el,
        position: position,
        positioning: 'top-center',
        offset: [0, 20],
    });

    mapRef.value.addOverlay(overlay);
}

// Project shape
function selectShapeType(shape: typeof SHAPE_CONFIGS[0]) {
    selectedShapeType.value = shape.id;
    shapeWidth.value = shape.defaultWidth;
    shapeLength.value = shape.defaultLength;
    shapeHeight.value = shape.defaultHeight;
    selectedRoofType.value = shape.defaultRoofType;
}

function saveProjectDefinition() {
    const project: ProjectDefinition = {
        shapeType: selectedShapeType.value,
        name: SHAPE_CONFIGS.find((s) => s.id === selectedShapeType.value)?.name || 'Construction',
        width: shapeWidth.value,
        length: shapeLength.value,
        height: shapeHeight.value,
        heightGouttereau: shapeHeight.value * 0.7,
        roofType: selectedRoofType.value,
        floorHeight: floorHeight.value,
        materials: { facade: 'Crépi', roof: 'Tuiles' },
        rotation: 0,
    };
    saveProject(project);
    nextStep();
}

function startPlacingProject() {
    isPlacingShape.value = true;
}

function placeProject(coords: Coordinate3857) {
    if (!declaration.value.project) return;

    updateProjectPosition(coords, 0);
    displayProject(declaration.value.project);
    isPlacingShape.value = false;
    previewLayer?.getSource()?.clear();
}

function handleProjectRotation(rotation: number) {
    projectRotation.value = rotation;
    updateProjectRotation(rotation);
    if (declaration.value.project?.position) {
        displayProject(declaration.value.project);
    }
}

function rotatePoint(x: number, y: number, cx: number, cy: number, angleDeg: number): [number, number] {
    const angleRad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const dx = x - cx;
    const dy = y - cy;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

function displayProject(project: ProjectDefinition) {
    if (!projectLayer || !project.position) return;

    const [cx, cy] = project.position;
    const halfW = project.width / 2;
    const halfL = project.length / 2;
    const rotation = project.rotation || 0;

    // Create corners and rotate them
    const corners: [number, number][] = [
        [cx - halfW, cy - halfL],
        [cx + halfW, cy - halfL],
        [cx + halfW, cy + halfL],
        [cx - halfW, cy + halfL],
    ];

    const rotatedCorners = corners.map(([x, y]) => rotatePoint(x, y, cx, cy, rotation));
    rotatedCorners.push(rotatedCorners[0]); // Close the polygon

    const polygon = new Polygon([rotatedCorners]);

    const feature = new Feature({ geometry: polygon });
    feature.set('projectId', declaration.value.id);

    projectLayer.getSource()?.clear();
    projectLayer.getSource()?.addFeature(feature);

    // Add dimension labels
    addProjectDimensionLabels(project);
}

function showProjectPreview(coords: Coordinate3857) {
    if (!previewLayer || !declaration.value.project) return;

    const [cx, cy] = coords;
    const halfW = declaration.value.project.width / 2;
    const halfL = declaration.value.project.length / 2;

    const polygon = new Polygon([
        [
            [cx - halfW, cy - halfL],
            [cx + halfW, cy - halfL],
            [cx + halfW, cy + halfL],
            [cx - halfW, cy + halfL],
            [cx - halfW, cy - halfL],
        ],
    ]);

    previewLayer.getSource()?.clear();
    previewLayer.getSource()?.addFeature(new Feature({ geometry: polygon }));
}

function addProjectDimensionLabels(project: ProjectDefinition) {
    if (!mapRef.value || !project.position) return;

    clearDimensionOverlays();

    const [cx, cy] = project.position;
    const halfW = project.width / 2;
    const halfL = project.length / 2;

    // Width label (bottom)
    addDimensionLabel([cx, cy - halfL], `${project.width.toFixed(2)} m`);

    // Length label (right)
    addDimensionLabel([cx + halfW, cy], `${project.length.toFixed(2)} m`);

    // Surface label (center)
    const surface = project.width * project.length;
    addDimensionLabel([cx, cy], `${surface.toFixed(1)} m²`, 'surface-label');
}

function addDimensionLabel(position: Coordinate3857, text: string, className = 'dimension-label') {
    if (!mapRef.value) return;

    const el = document.createElement('div');
    el.className = className;
    el.innerHTML = `<span>${text}</span>`;

    const overlay = new Overlay({
        element: el,
        position: position,
        positioning: 'center-center' as const,
    });

    mapRef.value.addOverlay(overlay);
    dimensionOverlays.value.push(overlay);
}

function clearDimensionOverlays() {
    dimensionOverlays.value.forEach((o) => {
        mapRef.value?.removeOverlay(o as Overlay);
    });
    dimensionOverlays.value = [];
}

// Cotations
function startCotation(type: CotationType) {
    startCotationDrawing(type);
}

function handleCotationClick(coords: Coordinate3857) {
    if (!drawingState.value.startPoint) {
        setStartPoint(coords);
    } else {
        const cotation = finishDrawing(coords);
        if (cotation) {
            saveCotation(cotation);
            displayCotation(cotation);
        }
    }
}

function displayCotation(cotation: Cotation) {
    if (!cotationLayer) return;

    const line = new LineString([cotation.startPoint, cotation.endPoint]);
    const feature = new Feature({ geometry: line });
    feature.set('cotationId', cotation.id);
    feature.set('cotationType', cotation.type);

    cotationLayer.getSource()?.addFeature(feature);

    // Add label at midpoint
    const midPoint: Coordinate3857 = [
        (cotation.startPoint[0] + cotation.endPoint[0]) / 2,
        (cotation.startPoint[1] + cotation.endPoint[1]) / 2,
    ];
    addCotationLabel(midPoint, cotation);
}

function addCotationLabel(position: Coordinate3857, cotation: Cotation) {
    if (!mapRef.value) return;

    const el = document.createElement('div');
    el.className = 'cotation-label';
    el.style.borderColor = getTypeColor(cotation.type);
    el.innerHTML = `<span>${cotation.distance.toFixed(2)} m</span>`;

    const overlay = new Overlay({
        element: el,
        position: position,
        positioning: 'center-center',
    });

    mapRef.value.addOverlay(overlay);
}

function showCotationPreview(endPoint: Coordinate3857) {
    if (!previewLayer || !drawingState.value.startPoint) return;

    const line = new LineString([drawingState.value.startPoint, endPoint]);
    previewLayer.getSource()?.clear();
    previewLayer.getSource()?.addFeature(new Feature({ geometry: line }));
}

function deleteCotation(id: string) {
    removeCotation(id);
    // Remove from map
    const source = cotationLayer?.getSource();
    if (source) {
        const feature = source.getFeatures().find((f) => f.get('cotationId') === id);
        if (feature) {
            source.removeFeature(feature);
        }
    }
}

function handleDeleteCotation(type: CotationType) {
    const cotation = declaration.value.cotations.find((c) => c.type === type);
    if (cotation) {
        deleteCotation(cotation.id);
        // Also need to remove the overlay label - redisplay all cotations
        redisplayCotations();
    }
}

function redisplayCotations() {
    // Clear all cotation features and overlays
    cotationLayer?.getSource()?.clear();

    // Remove cotation label overlays (they have specific class)
    const overlays = mapRef.value?.getOverlays().getArray() || [];
    overlays.forEach((o) => {
        const el = o.getElement();
        if (el?.classList.contains('cotation-label')) {
            mapRef.value?.removeOverlay(o);
        }
    });

    // Re-add all cotations
    declaration.value.cotations.forEach((cotation) => {
        displayCotation(cotation);
    });
}

// Existing buildings
function displayExistingBuilding(building: ExistingBuilding) {
    if (!buildingsLayer) return;

    const format = new GeoJSON();
    const feature = format.readFeature(
        { type: 'Feature', geometry: building.geometry },
        { featureProjection: 'EPSG:3857' }
    ) as Feature;
    feature.set('buildingId', building.id);

    buildingsLayer.getSource()?.addFeature(feature);
}

// UI helpers
function updateScale() {
    if (!mapRef.value) return;
    const resolution = mapRef.value.getView().getResolution() || 1;
    const scale = Math.round(resolution * 3779.527559);
    currentScale.value = `1:${scale.toLocaleString('fr-FR')}`;
}

function changeBasemap(type: 'ortho' | 'plan' | 'cadastre') {
    basemapType.value = type;
    if (mapRef.value && basemapLayer) {
        const newLayer = createBasemapLayer(type);
        mapRef.value.getLayers().setAt(0, newLayer);
        basemapLayer = newLayer;
    }
}

function zoomToParcel() {
    if (!mapRef.value || !parcelLayer) return;
    const source = parcelLayer.getSource();
    if (source && source.getFeatures().length > 0) {
        const ext = source.getExtent();
        if (ext && !ext.every((v) => !isFinite(v))) {
            mapRef.value.getView().fit(ext, { padding: [50, 50, 50, 50], duration: 500 });
        }
    }
}

// Export map as PNG (from OpenLayers)
function exportMapPNG() {
    if (!mapRef.value) return;

    mapRef.value.once('rendercomplete', () => {
        const canvas = document.createElement('canvas');
        const size = mapRef.value!.getSize()!;
        canvas.width = size[0];
        canvas.height = size[1];
        const ctx = canvas.getContext('2d')!;

        document.querySelectorAll('.ol-layer canvas').forEach((c) => {
            const olCanvas = c as HTMLCanvasElement;
            if (olCanvas.width > 0) {
                ctx.globalAlpha = parseFloat((olCanvas.parentNode as HTMLElement).style.opacity || '1');
                const transform = olCanvas.style.transform;
                const matrix = transform
                    .match(/^matrix\(([^)]*)\)$/)?.[1]
                    .split(',')
                    .map(Number);
                if (matrix) {
                    ctx.setTransform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
                }
                ctx.drawImage(olCanvas, 0, 0);
            }
        });

        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        const link = document.createElement('a');
        link.download = 'plan-de-masse.png';
        link.href = canvas.toDataURL();
        link.click();
    });
    mapRef.value.renderSync();
}

// Generate all document previews
async function generateAllPreviews() {
    await generateAllDocuments(declaration.value);
}

// Regenerate a specific document
async function regenerateDoc(type: DocumentType) {
    await generateDocument(type, declaration.value);
}

// Download handlers
function handleDownloadPNG(type: DocumentType) {
    downloadAsPNG(type);
}

function handleDownloadSVG(type: DocumentType) {
    downloadAsSVG(type);
}

// Get document status class
function getDocumentStatusClass(status: string) {
    switch (status) {
        case 'ready': return 'status-ready';
        case 'generating': return 'status-generating';
        case 'error': return 'status-error';
        default: return 'status-pending';
    }
}

// Get document status label
function getDocumentStatusLabel(status: string) {
    switch (status) {
        case 'ready': return 'Prêt';
        case 'generating': return 'Génération...';
        case 'error': return 'Erreur';
        default: return 'En attente';
    }
}

// Computed
const stepTitle = computed(() => {
    const step = wizardSteps.value[currentStep.value - 1];
    return step?.title || '';
});

const stepDescription = computed(() => {
    const step = wizardSteps.value[currentStep.value - 1];
    return step?.description || '';
});

const canGoNext = computed(() => {
    return isStepComplete(currentStep.value) && canGoToStep(currentStep.value + 1);
});

const canGoPrev = computed(() => {
    return currentStep.value > 1;
});

const projectSurface = computed(() => {
    if (!declaration.value.project) return 0;
    return declaration.value.project.width * declaration.value.project.length;
});

// Lifecycle
onMounted(() => {
    nextTick(() => {
        initMap();
    });
});

onUnmounted(() => {
    if (mapRef.value) {
        mapRef.value.setTarget(undefined);
    }
});

// Watch step changes to adjust map and generate previews
watch(currentStep, () => {
    if (currentStep.value >= 4 && declaration.value.parcel) {
        nextTick(() => {
            zoomToParcel();
        });
    }

    // Generate all documents when entering step 7
    if (currentStep.value === 7) {
        nextTick(() => {
            generateAllPreviews();
        });
    }
});
</script>

<template>
    <Head title="Plan de Masse - Éditeur" />

    <div class="plan-masse-app">
        <!-- Header with Steps -->
        <header class="header">
            <div class="header-left">
                <h1>Plan de Masse</h1>
            </div>
            <nav class="steps-nav">
                <template v-for="(step, index) in wizardSteps" :key="step.number">
                    <button
                        class="step-item"
                        :class="{
                            active: currentStep === step.number,
                            completed: completedSteps.includes(step.number),
                            disabled: !canGoToStep(step.number),
                        }"
                        :disabled="!canGoToStep(step.number)"
                        @click="goToStep(step.number)"
                    >
                        <span class="step-num">{{ step.number }}</span>
                        <span class="step-title">{{ step.shortTitle }}</span>
                    </button>
                    <div v-if="index < wizardSteps.length - 1" class="step-connector" :class="{ active: completedSteps.includes(step.number) }"></div>
                </template>
            </nav>
            <div class="header-right">
                <button class="btn-reset" @click="resetDeclaration">Nouveau projet</button>
            </div>
        </header>

        <main class="main-content">
            <!-- Sidebar -->
            <aside class="sidebar">
                <div class="step-header">
                    <h2>{{ stepTitle }}</h2>
                    <p>{{ stepDescription }}</p>
                </div>

                <!-- Step 1: Parcel Selection -->
                <div v-if="currentStep === 1" class="step-content">
                    <div class="search-section">
                        <label>Rechercher une adresse</label>
                        <div class="search-bar">
                            <input
                                v-model="addressInput"
                                type="text"
                                placeholder="Ex: 12 rue de la Paix, Paris"
                                @input="searchAddress"
                            />
                            <button @click="searchAddress">🔍</button>
                        </div>
                        <div v-if="suggestions.length" class="suggestions">
                            <button
                                v-for="s in suggestions"
                                :key="s.properties.id"
                                class="suggestion-item"
                                @click="selectAddress(s)"
                            >
                                <strong>{{ s.properties.label }}</strong>
                                <small>{{ s.properties.context }}</small>
                            </button>
                        </div>
                    </div>

                    <!-- List of selected parcels -->
                    <div v-if="declaration.parcels.length > 0" class="parcels-list">
                        <div class="parcels-header">
                            <span class="info-badge">{{ declaration.parcels.length }} parcelle(s)</span>
                            <span class="total-surface">Total: {{ totalParcelSurface }} m²</span>
                        </div>

                        <div
                            v-for="parcel in declaration.parcels"
                            :key="parcel.reference"
                            class="parcel-card"
                        >
                            <div class="parcel-card-main">
                                <strong>{{ parcel.reference }}</strong>
                                <span class="parcel-commune">{{ parcel.commune }}</span>
                            </div>
                            <div class="parcel-card-right">
                                <span class="parcel-surface">{{ parcel.surface }} m²</span>
                                <button
                                    class="btn-remove"
                                    @click="handleRemoveParcel(parcel.reference)"
                                    title="Supprimer cette parcelle"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        <p class="hint mt-12">Cliquez sur la carte pour ajouter d'autres parcelles</p>
                    </div>

                    <p v-else class="hint">Cliquez sur la carte pour sélectionner votre parcelle</p>
                </div>

                <!-- Step 2: Access Point -->
                <div v-if="currentStep === 2" class="step-content">
                    <div v-if="declaration.accessPoint" class="access-info">
                        <div class="info-badge success">Point d'accès défini</div>

                        <div class="rotation-control">
                            <label>Orientation de l'accès</label>
                            <div class="rotation-slider-container">
                                <div class="rotation-preview" :style="{ transform: `rotate(${accessRotation}deg)` }">
                                    <svg width="40" height="40" viewBox="0 0 40 40">
                                        <polygon points="20,5 35,35 20,28 5,35" fill="#374151" stroke="#fff" stroke-width="2"/>
                                    </svg>
                                </div>
                                <div class="slider-wrapper">
                                    <input
                                        type="range"
                                        :value="accessRotation"
                                        min="0"
                                        max="359"
                                        @input="updateAccessRotation(parseInt(($event.target as HTMLInputElement).value))"
                                    />
                                    <div class="rotation-labels">
                                        <span>N</span>
                                        <span>E</span>
                                        <span>S</span>
                                        <span>O</span>
                                    </div>
                                </div>
                                <span class="rotation-value">{{ accessRotation }}°</span>
                            </div>
                        </div>

                        <button class="btn-secondary" @click="startPlacingAccess">Repositionner</button>
                    </div>
                    <div v-else>
                        <p class="hint mb-12">Cliquez sur la carte pour placer le point d'accès à votre terrain depuis la voie publique.</p>
                        <button class="btn-primary" @click="startPlacingAccess" :class="{ active: isPlacingAccess }">
                            {{ isPlacingAccess ? 'Cliquez sur la carte...' : 'Placer le point d\'accès' }}
                        </button>
                    </div>
                </div>

                <!-- Step 3: Project Definition -->
                <div v-if="currentStep === 3" class="step-content">
                    <div class="form-section">
                        <label>Type de construction</label>
                        <div class="shape-grid">
                            <button
                                v-for="shape in SHAPE_CONFIGS"
                                :key="shape.id"
                                class="shape-btn"
                                :class="{ active: selectedShapeType === shape.id }"
                                @click="selectShapeType(shape)"
                            >
                                <span class="shape-icon">{{ shape.icon }}</span>
                                <span class="shape-name">{{ shape.name }}</span>
                            </button>
                        </div>
                    </div>

                    <div class="form-section">
                        <label>Dimensions (en mètres)</label>
                        <div class="dimension-inputs">
                            <div class="input-group">
                                <label>Longueur</label>
                                <input v-model.number="shapeLength" type="number" step="0.1" min="0.5" />
                                <span>m</span>
                            </div>
                            <div class="input-group">
                                <label>Largeur</label>
                                <input v-model.number="shapeWidth" type="number" step="0.1" min="0.5" />
                                <span>m</span>
                            </div>
                            <div class="input-group">
                                <label>Hauteur totale</label>
                                <input v-model.number="shapeHeight" type="number" step="0.1" min="0.1" />
                                <span>m</span>
                            </div>
                            <div class="input-group">
                                <label>Hauteur plancher</label>
                                <input v-model.number="floorHeight" type="number" step="0.05" min="0" />
                                <span>m</span>
                            </div>
                        </div>
                        <div class="surface-display">
                            Surface : <strong>{{ (shapeWidth * shapeLength).toFixed(2) }} m²</strong>
                        </div>
                    </div>

                    <div class="form-section">
                        <label>Type de toiture</label>
                        <select v-model="selectedRoofType" class="select-input">
                            <option v-for="(label, key) in ROOF_TYPE_LABELS" :key="key" :value="key">
                                {{ label }}
                            </option>
                        </select>
                    </div>

                    <button class="btn-primary" @click="saveProjectDefinition">
                        Valider et placer sur la carte →
                    </button>
                </div>

                <!-- Step 4: Project Placement -->
                <div v-if="currentStep === 4" class="step-content">
                    <div v-if="declaration.project?.position" class="placement-info">
                        <div class="info-badge success">Projet positionné</div>
                        <div class="dimensions-summary">
                            <span>{{ declaration.project.width }} × {{ declaration.project.length }} m</span>
                            <span class="surface">{{ projectSurface.toFixed(2) }} m²</span>
                        </div>

                        <!-- Rotation Control -->
                        <div class="rotation-control">
                            <label>Rotation du bâtiment</label>
                            <div class="rotation-slider-container">
                                <div class="rotation-preview project-rotation" :style="{ transform: `rotate(${projectRotation}deg)` }">
                                    <svg width="40" height="40" viewBox="0 0 40 40">
                                        <rect x="8" y="12" width="24" height="16" fill="#dc2626" stroke="#fff" stroke-width="2"/>
                                    </svg>
                                </div>
                                <div class="slider-wrapper">
                                    <input
                                        type="range"
                                        :value="projectRotation"
                                        min="0"
                                        max="359"
                                        @input="handleProjectRotation(parseInt(($event.target as HTMLInputElement).value))"
                                    />
                                    <div class="rotation-labels">
                                        <span>0°</span>
                                        <span>90°</span>
                                        <span>180°</span>
                                        <span>270°</span>
                                    </div>
                                </div>
                                <span class="rotation-value">{{ projectRotation }}°</span>
                            </div>
                        </div>

                        <button class="btn-secondary" @click="startPlacingProject">Repositionner</button>
                    </div>
                    <div v-else>
                        <p class="hint mb-12">Cliquez sur la carte pour positionner votre construction sur la parcelle.</p>
                        <button class="btn-primary" @click="startPlacingProject" :class="{ active: isPlacingShape }">
                            {{ isPlacingShape ? 'Cliquez sur la carte...' : 'Placer le projet' }}
                        </button>
                    </div>
                </div>

                <!-- Step 5: Cotations -->
                <div v-if="currentStep === 5" class="step-content">
                    <p class="cotation-intro">Tracez les 3 cotations obligatoires :</p>

                    <div class="cotation-types">
                        <div
                            v-for="type in ['to_existing_building', 'to_neighbor_parcel', 'to_public_road'] as CotationType[]"
                            :key="type"
                            class="cotation-type-item"
                            :class="{ completed: hasCotationType(type), drawing: drawingState.currentType === type }"
                        >
                            <div class="cotation-type-header">
                                <span class="cotation-dot" :style="{ backgroundColor: getTypeColor(type) }"></span>
                                <span class="cotation-label">{{ getTypeLabel(type) }}</span>
                                <span v-if="hasCotationType(type)" class="check">✓</span>
                            </div>

                            <!-- Not yet drawn -->
                            <button
                                v-if="!hasCotationType(type)"
                                class="btn-small"
                                :class="{ active: drawingState.currentType === type }"
                                @click="startCotation(type)"
                            >
                                {{ drawingState.currentType === type ? 'Cliquez sur la carte...' : 'Tracer' }}
                            </button>

                            <!-- Already drawn - show value + edit/delete buttons -->
                            <div v-else class="cotation-actions">
                                <span class="cotation-value">
                                    {{ declaration.cotations.find(c => c.type === type)?.distance.toFixed(2) }} m
                                </span>
                                <div class="cotation-buttons">
                                    <button
                                        class="btn-edit"
                                        @click="startCotation(type)"
                                        title="Modifier"
                                    >
                                        ✎
                                    </button>
                                    <button
                                        class="btn-delete"
                                        @click="handleDeleteCotation(type)"
                                        title="Supprimer"
                                    >
                                        ✕
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div v-if="isCotationDrawing" class="drawing-hint">
                        <p>{{ drawingState.startPoint ? 'Cliquez pour terminer la cotation' : 'Cliquez pour définir le point de départ' }}</p>
                        <button class="btn-cancel" @click="cancelDrawing">Annuler</button>
                    </div>
                </div>

                <!-- Step 6: Building Heights -->
                <div v-if="currentStep === 6" class="step-content">
                    <div v-if="declaration.existingBuildings.length === 0" class="no-buildings">
                        <p>Aucun bâtiment existant détecté.</p>
                        <p class="hint">Vous pouvez passer à l'étape suivante.</p>
                    </div>
                    <div v-else class="buildings-list">
                        <div
                            v-for="building in declaration.existingBuildings"
                            :key="building.id"
                            class="building-item"
                        >
                            <span class="building-name">{{ building.name }}</span>
                            <div class="building-height-input">
                                <input
                                    :value="building.height"
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    @input="updateBuildingHeight(building.id, parseFloat(($event.target as HTMLInputElement).value))"
                                />
                                <span>m</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Step 7: Preview & Documents -->
                <div v-if="currentStep === 7" class="step-content">
                    <!-- Generation Progress -->
                    <div v-if="isGenerating" class="generation-progress">
                        <div class="progress-bar">
                            <div class="progress-fill" :style="{ width: generationProgress + '%' }"></div>
                        </div>
                        <span>Génération en cours... {{ generationProgress }}%</span>
                    </div>

                    <!-- Document Cards -->
                    <div class="documents-grid">
                        <div
                            v-for="doc in allDocuments"
                            :key="doc.type"
                            class="document-card"
                            :class="{ active: activeDocumentTab === doc.type, [getDocumentStatusClass(doc.status)]: true }"
                            @click="activeDocumentTab = doc.type"
                        >
                            <div class="doc-header">
                                <span class="doc-type">{{ doc.type.toUpperCase() }}</span>
                                <span class="doc-status" :class="getDocumentStatusClass(doc.status)">
                                    {{ getDocumentStatusLabel(doc.status) }}
                                </span>
                            </div>
                            <div class="doc-title">{{ doc.title }}</div>
                            <div class="doc-description">{{ doc.description }}</div>
                        </div>
                    </div>

                    <!-- Preview Container -->
                    <div class="preview-section">
                        <div class="preview-header">
                            <h3>{{ getDocument(activeDocumentTab)?.title }}</h3>
                            <button
                                v-if="getDocument(activeDocumentTab)?.status !== 'generating'"
                                class="btn-regenerate"
                                @click="regenerateDoc(activeDocumentTab)"
                            >
                                Régénérer
                            </button>
                        </div>

                        <div class="preview-container">
                            <!-- Loading state -->
                            <div v-if="getDocument(activeDocumentTab)?.status === 'generating'" class="preview-loading">
                                <div class="spinner"></div>
                                <span>Génération en cours...</span>
                            </div>

                            <!-- Error state -->
                            <div v-else-if="getDocument(activeDocumentTab)?.status === 'error'" class="preview-error">
                                <span class="error-icon">⚠️</span>
                                <span>{{ getDocument(activeDocumentTab)?.errorMessage }}</span>
                                <button class="btn-retry" @click="regenerateDoc(activeDocumentTab)">Réessayer</button>
                            </div>

                            <!-- Ready state -->
                            <div
                                v-else-if="getDocument(activeDocumentTab)?.svgContent"
                                class="svg-preview"
                                v-html="getDocument(activeDocumentTab)?.svgContent"
                            ></div>

                            <!-- Pending state -->
                            <div v-else class="preview-pending">
                                <span>En attente de génération</span>
                            </div>
                        </div>

                        <!-- Download Options -->
                        <div v-if="getDocument(activeDocumentTab)?.status === 'ready'" class="download-options">
                            <button class="btn-download" @click="handleDownloadPNG(activeDocumentTab)">
                                <span class="icon">📥</span> Télécharger PNG
                            </button>
                            <button class="btn-download" @click="handleDownloadSVG(activeDocumentTab)">
                                <span class="icon">📄</span> Télécharger SVG
                            </button>
                            <button v-if="activeDocumentTab === 'dpc2'" class="btn-download" @click="exportMapPNG">
                                <span class="icon">🗺️</span> Export Carte
                            </button>
                        </div>
                    </div>

                    <!-- Summary -->
                    <div class="summary-section">
                        <h3>Récapitulatif du projet</h3>
                        <div class="summary-grid">
                            <div class="summary-item">
                                <label>Parcelle(s)</label>
                                <span>{{ declaration.parcels.map(p => p.reference).join(', ') || declaration.parcel?.reference }}</span>
                            </div>
                            <div class="summary-item">
                                <label>Commune</label>
                                <span>{{ declaration.parcels[0]?.commune || declaration.parcel?.commune }}</span>
                            </div>
                            <div class="summary-item">
                                <label>Construction</label>
                                <span>{{ declaration.project?.name }}</span>
                            </div>
                            <div class="summary-item">
                                <label>Dimensions</label>
                                <span>{{ declaration.project?.width }} × {{ declaration.project?.length }} m</span>
                            </div>
                            <div class="summary-item">
                                <label>Surface</label>
                                <span>{{ projectSurface.toFixed(2) }} m²</span>
                            </div>
                            <div class="summary-item">
                                <label>Hauteur totale</label>
                                <span>{{ declaration.project?.height }} m</span>
                            </div>
                            <div class="summary-item">
                                <label>Type toiture</label>
                                <span>{{ ROOF_TYPE_LABELS[declaration.project?.roofType || 'flat'] }}</span>
                            </div>
                            <div class="summary-item">
                                <label>Documents</label>
                                <span class="docs-count" :class="{ complete: hasAllRequiredDocuments }">
                                    {{ readyDocuments.length }} / {{ allDocuments.length }} prêts
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Navigation -->
                <div class="step-navigation">
                    <button class="btn-prev" :disabled="!canGoPrev" @click="prevStep">
                        ← Retour
                    </button>
                    <button class="btn-next" :disabled="!canGoNext" @click="nextStep">
                        Continuer →
                    </button>
                </div>
            </aside>

            <!-- Map Area -->
            <div class="map-area">
                <div ref="mapContainerRef" class="map-container"></div>

                <!-- Map Controls -->
                <div class="map-controls">
                    <div class="basemap-toggle">
                        <button :class="{ active: basemapType === 'ortho' }" @click="changeBasemap('ortho')">Photo</button>
                        <button :class="{ active: basemapType === 'plan' }" @click="changeBasemap('plan')">Plan</button>
                        <button :class="{ active: basemapType === 'cadastre' }" @click="changeBasemap('cadastre')">Cadastre</button>
                    </div>
                    <div class="scale-badge">{{ currentScale }}</div>
                </div>

                <!-- Hints -->
                <div v-if="isPlacingAccess" class="map-hint">
                    Cliquez sur la carte pour placer le point d'accès
                </div>
                <div v-if="isPlacingShape" class="map-hint">
                    Cliquez sur la carte pour placer votre construction
                </div>
                <div v-if="isCotationDrawing" class="map-hint" :style="{ backgroundColor: getTypeColor(drawingState.currentType!) }">
                    {{ currentTypeLabel }} - {{ drawingState.startPoint ? 'Cliquez pour terminer' : 'Cliquez pour commencer' }}
                </div>
            </div>
        </main>
    </div>
</template>

<style scoped>
.plan-masse-app {
    --primary: #2563eb;
    --primary-dark: #1d4ed8;
    --success: #16a34a;
    --danger: #dc2626;
    --warning: #f59e0b;
    --gray-50: #f9fafb;
    --gray-100: #f3f4f6;
    --gray-200: #e5e7eb;
    --gray-300: #d1d5db;
    --gray-500: #6b7280;
    --gray-700: #374151;
    --gray-900: #111827;

    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--gray-100);
}

/* Header */
.header {
    background: white;
    padding: 12px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--gray-200);
    gap: 24px;
}

.header h1 {
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--gray-900);
    margin: 0;
    white-space: nowrap;
}

.steps-nav {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    justify-content: center;
}

.step-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: none;
    background: var(--gray-100);
    border-radius: 20px;
    font-size: 0.75rem;
    color: var(--gray-500);
    cursor: pointer;
    transition: all 0.2s;
}

.step-item:hover:not(:disabled) {
    background: var(--gray-200);
}

.step-item.active {
    background: var(--primary);
    color: white;
}

.step-item.completed {
    background: var(--success);
    color: white;
}

.step-item.disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.step-num {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.25);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: 0.7rem;
}

.step-connector {
    width: 20px;
    height: 2px;
    background: var(--gray-300);
}

.step-connector.active {
    background: var(--success);
}

.btn-reset {
    padding: 8px 16px;
    background: var(--gray-100);
    border: none;
    border-radius: 6px;
    font-size: 0.8rem;
    color: var(--gray-700);
    cursor: pointer;
}

.btn-reset:hover {
    background: var(--gray-200);
}

/* Main Content */
.main-content {
    flex: 1;
    display: flex;
    overflow: hidden;
}

/* Sidebar */
.sidebar {
    width: 360px;
    background: white;
    border-right: 1px solid var(--gray-200);
    display: flex;
    flex-direction: column;
    overflow-y: auto;
}

.step-header {
    padding: 20px;
    border-bottom: 1px solid var(--gray-200);
}

.step-header h2 {
    font-size: 1.125rem;
    font-weight: 600;
    margin: 0 0 4px;
    color: var(--gray-900);
}

.step-header p {
    font-size: 0.875rem;
    color: var(--gray-500);
    margin: 0;
}

.step-content {
    flex: 1;
    padding: 20px;
    overflow-y: auto;
}

.step-navigation {
    padding: 16px 20px;
    border-top: 1px solid var(--gray-200);
    display: flex;
    gap: 12px;
}

.btn-prev,
.btn-next {
    flex: 1;
    padding: 12px;
    border: none;
    border-radius: 8px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
}

.btn-prev {
    background: var(--gray-100);
    color: var(--gray-700);
}

.btn-prev:hover:not(:disabled) {
    background: var(--gray-200);
}

.btn-next {
    background: var(--primary);
    color: white;
}

.btn-next:hover:not(:disabled) {
    background: var(--primary-dark);
}

.btn-prev:disabled,
.btn-next:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

/* Form Elements */
.search-section {
    margin-bottom: 20px;
}

.search-section label {
    display: block;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--gray-500);
    text-transform: uppercase;
    margin-bottom: 8px;
}

.search-bar {
    display: flex;
    gap: 8px;
}

.search-bar input {
    flex: 1;
    padding: 12px;
    border: 2px solid var(--gray-200);
    border-radius: 8px;
    font-size: 0.9rem;
}

.search-bar input:focus {
    outline: none;
    border-color: var(--primary);
}

.search-bar button {
    padding: 12px 16px;
    background: var(--primary);
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
}

.suggestions {
    margin-top: 8px;
    border: 1px solid var(--gray-200);
    border-radius: 8px;
    overflow: hidden;
}

.suggestion-item {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 12px;
    border: none;
    background: white;
    text-align: left;
    cursor: pointer;
    border-bottom: 1px solid var(--gray-100);
}

.suggestion-item:hover {
    background: var(--gray-50);
}

.suggestion-item small {
    color: var(--gray-500);
    font-size: 0.8rem;
}

/* Info Cards */
.parcel-info,
.access-info,
.placement-info {
    background: var(--gray-50);
    border-radius: 12px;
    padding: 16px;
}

.info-badge {
    display: inline-block;
    padding: 4px 12px;
    background: var(--primary);
    color: white;
    border-radius: 12px;
    font-size: 0.75rem;
    font-weight: 500;
    margin-bottom: 12px;
}

.info-badge.success {
    background: var(--success);
}

.info-grid {
    display: grid;
    gap: 12px;
}

.info-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.info-item label {
    font-size: 0.7rem;
    color: var(--gray-500);
    text-transform: uppercase;
}

.hint {
    color: var(--gray-500);
    font-size: 0.875rem;
    font-style: italic;
}

.hint.mb-12 {
    margin-bottom: 12px;
}

.hint.mt-12 {
    margin-top: 12px;
}

/* Parcels List */
.parcels-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.parcels-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
}

.total-surface {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--gray-700);
}

.parcel-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px;
    background: var(--gray-50);
    border-radius: 8px;
    border: 1px solid var(--gray-200);
}

.parcel-card-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.parcel-card-main strong {
    font-size: 0.9rem;
    color: var(--gray-900);
}

.parcel-commune {
    font-size: 0.75rem;
    color: var(--gray-500);
}

.parcel-card-right {
    display: flex;
    align-items: center;
    gap: 12px;
}

.parcel-surface {
    font-size: 0.8rem;
    color: var(--gray-600);
    font-weight: 500;
}

.btn-remove {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: var(--gray-200);
    color: var(--gray-600);
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.75rem;
    transition: all 0.15s;
}

.btn-remove:hover {
    background: var(--danger);
    color: white;
}

/* Cotation Actions */
.cotation-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.cotation-buttons {
    display: flex;
    gap: 4px;
}

.btn-edit,
.btn-delete {
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.8rem;
    transition: all 0.15s;
}

.btn-edit {
    background: var(--gray-200);
    color: var(--gray-700);
}

.btn-edit:hover {
    background: var(--primary);
    color: white;
}

.btn-delete {
    background: var(--gray-200);
    color: var(--gray-600);
}

.btn-delete:hover {
    background: var(--danger);
    color: white;
}

/* Project rotation preview */
.rotation-preview.project-rotation {
    background: rgba(220, 38, 38, 0.1);
}

/* Rotation Control */
.rotation-control {
    margin: 16px 0;
}

.rotation-control > label {
    display: block;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--gray-500);
    text-transform: uppercase;
    margin-bottom: 12px;
}

.rotation-slider-container {
    display: flex;
    align-items: center;
    gap: 16px;
}

.rotation-preview {
    width: 50px;
    height: 50px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--gray-100);
    border-radius: 50%;
    transition: transform 0.15s ease;
}

.slider-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.slider-wrapper input[type="range"] {
    width: 100%;
    height: 6px;
    border-radius: 3px;
    background: var(--gray-200);
    appearance: none;
    cursor: pointer;
}

.slider-wrapper input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--primary);
    cursor: pointer;
}

.rotation-labels {
    display: flex;
    justify-content: space-between;
    font-size: 0.65rem;
    color: var(--gray-500);
}

.rotation-value {
    min-width: 40px;
    text-align: right;
    font-family: monospace;
    font-weight: 600;
    font-size: 0.9rem;
}

/* Buttons */
.btn-primary {
    width: 100%;
    padding: 14px;
    background: var(--primary);
    color: white;
    border: none;
    border-radius: 8px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
}

.btn-primary:hover {
    background: var(--primary-dark);
}

.btn-primary.active {
    background: var(--warning);
}

.btn-secondary {
    width: 100%;
    padding: 10px;
    background: var(--gray-100);
    color: var(--gray-700);
    border: none;
    border-radius: 6px;
    font-size: 0.875rem;
    cursor: pointer;
    margin-top: 8px;
}

.btn-secondary:hover {
    background: var(--gray-200);
}

.btn-small {
    padding: 6px 12px;
    background: var(--primary);
    color: white;
    border: none;
    border-radius: 4px;
    font-size: 0.75rem;
    cursor: pointer;
}

.btn-small:disabled {
    background: var(--gray-300);
    cursor: not-allowed;
}

.btn-small.active {
    background: var(--warning);
}

.btn-cancel {
    padding: 8px 16px;
    background: var(--danger);
    color: white;
    border: none;
    border-radius: 6px;
    font-size: 0.8rem;
    cursor: pointer;
}

/* Form Sections */
.form-section {
    margin-bottom: 20px;
}

.form-section > label {
    display: block;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--gray-500);
    text-transform: uppercase;
    margin-bottom: 8px;
}

.shape-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
}

.shape-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 8px;
    border: 2px solid var(--gray-200);
    border-radius: 8px;
    background: white;
    cursor: pointer;
    transition: all 0.15s;
}

.shape-btn:hover {
    border-color: var(--primary);
}

.shape-btn.active {
    border-color: var(--primary);
    background: rgba(37, 99, 235, 0.05);
}

.shape-icon {
    font-size: 1.5rem;
}

.shape-name {
    font-size: 0.7rem;
    color: var(--gray-700);
}

.dimension-inputs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
}

.input-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.input-group label {
    font-size: 0.7rem;
    color: var(--gray-500);
}

.input-group input {
    padding: 10px;
    border: 1px solid var(--gray-200);
    border-radius: 6px;
    font-size: 0.9rem;
}

.input-group input:focus {
    outline: none;
    border-color: var(--primary);
}

.input-group span {
    font-size: 0.75rem;
    color: var(--gray-500);
}

.surface-display {
    margin-top: 12px;
    padding: 10px;
    background: var(--gray-50);
    border-radius: 6px;
    font-size: 0.9rem;
    text-align: center;
}

.select-input {
    width: 100%;
    padding: 10px;
    border: 1px solid var(--gray-200);
    border-radius: 6px;
    font-size: 0.9rem;
    background: white;
}

/* Cotations */
.cotation-intro {
    font-size: 0.875rem;
    color: var(--gray-700);
    margin-bottom: 16px;
}

.cotation-types {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.cotation-type-item {
    padding: 12px;
    background: var(--gray-50);
    border-radius: 8px;
    border: 2px solid transparent;
}

.cotation-type-item.drawing {
    border-color: var(--warning);
    background: rgba(245, 158, 11, 0.1);
}

.cotation-type-item.completed {
    border-color: var(--success);
    background: rgba(22, 163, 74, 0.05);
}

.cotation-type-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
}

.cotation-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
}

.cotation-label {
    flex: 1;
    font-size: 0.85rem;
    font-weight: 500;
}

.check {
    color: var(--success);
    font-weight: bold;
}

.cotation-value {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--gray-900);
}

.drawing-hint {
    margin-top: 16px;
    padding: 12px;
    background: rgba(245, 158, 11, 0.1);
    border-radius: 8px;
    text-align: center;
}

.drawing-hint p {
    margin: 0 0 8px;
    font-size: 0.875rem;
}

/* Preview */
.preview-tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 12px;
}

.preview-tabs button {
    flex: 1;
    padding: 10px;
    border: none;
    background: var(--gray-100);
    color: var(--gray-700);
    font-size: 0.75rem;
    font-weight: 500;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
}

.preview-tabs button:hover {
    background: var(--gray-200);
}

.preview-tabs button.active {
    background: var(--primary);
    color: white;
}

.preview-container {
    background: var(--gray-100);
    border-radius: 8px;
    padding: 8px;
    margin-bottom: 12px;
    min-height: 200px;
    overflow: hidden;
}

.svg-preview {
    width: 100%;
    border-radius: 6px;
    overflow: hidden;
}

.svg-preview :deep(svg) {
    width: 100%;
    height: auto;
    display: block;
}

.preview-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 200px;
    color: var(--gray-500);
    font-size: 0.875rem;
}

.download-options {
    display: flex;
    gap: 8px;
    margin-bottom: 20px;
}

.btn-download {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px;
    background: var(--gray-700);
    color: white;
    border: none;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
}

.btn-download:hover {
    background: var(--gray-900);
}

.btn-download .icon {
    font-size: 1rem;
}

.summary-section {
    margin-bottom: 20px;
}

.summary-section h3 {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--gray-700);
    margin: 0 0 12px;
}

.summary-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
}

.summary-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.summary-item label {
    font-size: 0.7rem;
    color: var(--gray-500);
    text-transform: uppercase;
}

.summary-item span {
    font-size: 0.875rem;
    font-weight: 500;
}

.cotations-count {
    color: var(--warning);
}

.cotations-count.complete,
.docs-count.complete {
    color: var(--success);
}

/* Document Generation */
.generation-progress {
    margin-bottom: 16px;
    text-align: center;
}

.progress-bar {
    height: 6px;
    background: var(--gray-200);
    border-radius: 3px;
    overflow: hidden;
    margin-bottom: 8px;
}

.progress-fill {
    height: 100%;
    background: var(--primary);
    transition: width 0.3s ease;
}

.generation-progress span {
    font-size: 0.75rem;
    color: var(--gray-500);
}

/* Documents Grid */
.documents-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    margin-bottom: 16px;
}

.document-card {
    padding: 10px;
    border: 2px solid var(--gray-200);
    border-radius: 8px;
    background: white;
    cursor: pointer;
    transition: all 0.15s;
}

.document-card:hover {
    border-color: var(--gray-300);
}

.document-card.active {
    border-color: var(--primary);
    background: rgba(37, 99, 235, 0.05);
}

.document-card.status-ready {
    border-left: 3px solid var(--success);
}

.document-card.status-generating {
    border-left: 3px solid var(--warning);
}

.document-card.status-error {
    border-left: 3px solid var(--danger);
}

.doc-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 4px;
}

.doc-type {
    font-size: 0.65rem;
    font-weight: 700;
    color: var(--primary);
    text-transform: uppercase;
}

.doc-status {
    font-size: 0.6rem;
    padding: 2px 6px;
    border-radius: 8px;
    font-weight: 500;
}

.doc-status.status-ready {
    background: rgba(22, 163, 74, 0.1);
    color: var(--success);
}

.doc-status.status-generating {
    background: rgba(245, 158, 11, 0.1);
    color: var(--warning);
}

.doc-status.status-error {
    background: rgba(220, 38, 38, 0.1);
    color: var(--danger);
}

.doc-status.status-pending {
    background: var(--gray-100);
    color: var(--gray-500);
}

.doc-title {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--gray-900);
    margin-bottom: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.doc-description {
    font-size: 0.65rem;
    color: var(--gray-500);
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

/* Preview Section */
.preview-section {
    margin-bottom: 16px;
}

.preview-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
}

.preview-header h3 {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--gray-700);
    margin: 0;
}

.btn-regenerate {
    padding: 4px 10px;
    background: var(--gray-100);
    border: none;
    border-radius: 4px;
    font-size: 0.7rem;
    color: var(--gray-600);
    cursor: pointer;
}

.btn-regenerate:hover {
    background: var(--gray-200);
}

.preview-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 200px;
    gap: 8px;
}

.error-icon {
    font-size: 2rem;
}

.preview-error span {
    color: var(--gray-600);
    font-size: 0.875rem;
}

.btn-retry {
    padding: 8px 16px;
    background: var(--primary);
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.8rem;
}

.btn-retry:hover {
    background: var(--primary-dark);
}

.preview-pending {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 200px;
    color: var(--gray-400);
    font-size: 0.875rem;
}

.spinner {
    width: 32px;
    height: 32px;
    border: 3px solid var(--gray-200);
    border-top-color: var(--primary);
    border-radius: 50%;
    animation: spin 1s linear infinite;
}

@keyframes spin {
    to { transform: rotate(360deg); }
}

/* Map */
.map-area {
    flex: 1;
    position: relative;
}

.map-container {
    width: 100%;
    height: 100%;
    background: var(--gray-200);
}

.map-controls {
    position: absolute;
    top: 16px;
    right: 16px;
    display: flex;
    gap: 12px;
    z-index: 10;
}

.basemap-toggle {
    display: flex;
    background: white;
    border-radius: 8px;
    overflow: hidden;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.basemap-toggle button {
    padding: 10px 16px;
    border: none;
    background: white;
    font-size: 0.8rem;
    cursor: pointer;
    color: var(--gray-700);
}

.basemap-toggle button:hover {
    background: var(--gray-50);
}

.basemap-toggle button.active {
    background: var(--primary);
    color: white;
}

.scale-badge {
    background: white;
    padding: 10px 16px;
    border-radius: 8px;
    font-family: monospace;
    font-weight: 600;
    font-size: 0.85rem;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.map-hint {
    position: absolute;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--primary);
    color: white;
    padding: 12px 24px;
    border-radius: 24px;
    font-weight: 500;
    font-size: 0.875rem;
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
    z-index: 10;
}

/* Dimension Labels (global) */
:global(.dimension-label),
:global(.surface-label),
:global(.cotation-label),
:global(.access-label) {
    background: white;
    padding: 4px 10px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
    white-space: nowrap;
    pointer-events: none;
}

:global(.dimension-label) {
    color: var(--primary);
    border: 2px solid var(--primary);
}

:global(.surface-label) {
    color: var(--danger);
    border: 2px solid var(--danger);
    font-size: 14px;
}

:global(.cotation-label) {
    color: var(--gray-900);
    border: 2px solid;
}

:global(.access-label) {
    color: var(--gray-700);
    border: 2px solid var(--gray-700);
}

/* Responsive */
@media (max-width: 900px) {
    .header {
        flex-wrap: wrap;
    }

    .steps-nav {
        order: 3;
        width: 100%;
        overflow-x: auto;
        padding: 8px 0;
    }

    .main-content {
        flex-direction: column;
    }

    .sidebar {
        width: 100%;
        max-height: 40vh;
    }

    .map-area {
        min-height: 50vh;
    }
}
</style>
