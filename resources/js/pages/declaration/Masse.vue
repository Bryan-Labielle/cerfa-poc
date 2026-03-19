<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import { router } from '@inertiajs/vue3';
import DeclarationLayout from '@/layouts/declaration/DeclarationLayout.vue';
import { StepHeader, DocumentPreview } from '@/components/declaration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useProjectState } from '@/composables/useProjectState';
import { useCotations } from '@/composables/useCotations';
import { useDocumentGeneration, type DocumentType } from '@/composables/useDocumentGeneration';
import declarationRoutes from '@/routes/declaration';
import type {
    AccessPoint,
    ProjectDefinition,
    Cotation,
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
import { Style, Fill, Stroke, RegularShape } from 'ol/style';
import Overlay from 'ol/Overlay';
import GeoJSON from 'ol/format/GeoJSON';

// Composables
const {
    declaration,
    loadFromStorage,
    saveAccessPoint,
    saveProject,
    updateProjectPosition,
    updateProjectRotation,
    saveCotation,
    removeCotation,
    hasCotationType,
    missingCotationTypes,
} = useProjectState();

const {
    drawingState,
    isDrawing: isCotationDrawing,
    startDrawing: startCotationDrawing,
    setStartPoint,
    updatePreviewEndPoint,
    finishDrawing,
    cancelDrawing,
    getTypeLabel,
    getTypeColor,
} = useCotations();

const {
    getDocument,
    generateDocument,
    downloadAsPNG,
    downloadAsSVG,
} = useDocumentGeneration();

// Sub-step wizard (1-5)
const subStep = ref(1);
const SUB_STEPS = [
    { number: 1, title: "Point d'acces", shortTitle: 'Acces' },
    { number: 2, title: 'Definition du projet', shortTitle: 'Projet' },
    { number: 3, title: 'Placement sur la parcelle', shortTitle: 'Placement' },
    { number: 4, title: 'Cotations obligatoires', shortTitle: 'Cotations' },
    { number: 5, title: 'Generation du document', shortTitle: 'Document' },
];

// Local UI state
const mapContainerRef = ref<HTMLDivElement | null>(null);
const mapRef = ref<Map | null>(null);
const isPlacingAccess = ref(false);
const isPlacingProject = ref(false);
const accessRotation = ref(0);
const projectRotation = ref(0);

// Project form state
const shapeWidth = ref(3);
const shapeLength = ref(4);
const shapeHeight = ref(2.5);
const floorHeight = ref(0.1);
const selectedShapeType = ref<ShapeType>('abri');
const selectedRoofType = ref<RoofType>('gable');

// Layers
let basemapLayer: TileLayer<WMTS> | null = null;
let cadastreLayer: TileLayer<WMTS> | null = null;
let parcelLayer: VectorLayer<VectorSource> | null = null;
let accessLayer: VectorLayer<VectorSource> | null = null;
let projectLayer: VectorLayer<VectorSource> | null = null;
let cotationLayer: VectorLayer<VectorSource> | null = null;
let previewLayer: VectorLayer<VectorSource> | null = null;

// Overlays for labels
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

const projectStyle = new Style({
    stroke: new Stroke({ color: '#dc2626', width: 2 }),
    fill: new Fill({ color: 'rgba(220, 38, 38, 0.25)' }),
});

const previewStyle = new Style({
    stroke: new Stroke({ color: '#2563eb', width: 2, lineDash: [5, 5] }),
    fill: new Fill({ color: 'rgba(37, 99, 235, 0.1)' }),
});

// Computed
const hasParcels = computed(() => (declaration.value.parcels?.length || 0) > 0);
const hasAccessPoint = computed(() => !!declaration.value.accessPoint);
const hasProject = computed(() => !!declaration.value.project && declaration.value.project.width > 0);
const hasProjectPosition = computed(() => !!declaration.value.project?.position);
const hasAllCotations = computed(() => missingCotationTypes.value.length === 0);

const dpc2Document = computed(() => getDocument('dpc2'));

const canContinueSubStep = computed(() => {
    switch (subStep.value) {
        case 1: return hasAccessPoint.value;
        case 2: return hasProject.value;
        case 3: return hasProjectPosition.value;
        case 4: return hasAllCotations.value;
        case 5: return true;
        default: return false;
    }
});

const canContinueToNext = computed(() => hasProjectPosition.value);

const projectSurface = computed(() => {
    if (!declaration.value.project) return 0;
    return declaration.value.project.width * declaration.value.project.length;
});

// Helper functions
function createWMTSTileGrid() {
    return new WMTSTileGrid({
        origin: getTopLeft(extent),
        resolutions: resolutions,
        matrixIds: matrixIds,
    });
}

function initMap() {
    if (!mapContainerRef.value) return;

    if (mapRef.value) {
        mapRef.value.setTarget(undefined);
    }

    basemapLayer = new TileLayer({
        source: new WMTS({
            url: 'https://data.geopf.fr/wmts',
            layer: 'ORTHOIMAGERY.ORTHOPHOTOS',
            matrixSet: 'PM',
            format: 'image/jpeg',
            style: 'normal',
            tileGrid: createWMTSTileGrid(),
            attributions: '&copy; IGN',
        }),
        zIndex: 0,
    });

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

    accessLayer = new VectorLayer({
        source: new VectorSource(),
        zIndex: 3,
    });

    projectLayer = new VectorLayer({
        source: new VectorSource(),
        style: projectStyle,
        zIndex: 4,
    });

    cotationLayer = new VectorLayer({
        source: new VectorSource(),
        zIndex: 5,
    });

    previewLayer = new VectorLayer({
        source: new VectorSource(),
        style: previewStyle,
        zIndex: 10,
    });

    mapRef.value = new Map({
        target: mapContainerRef.value,
        layers: [basemapLayer, cadastreLayer, parcelLayer, accessLayer, projectLayer, cotationLayer, previewLayer],
        view: new View({
            center: fromLonLat([2.3522, 48.8566]),
            zoom: 6,
        }),
    });

    mapRef.value.on('singleclick', handleMapClick);
    mapRef.value.on('pointermove', handlePointerMove);

    restoreMapState();
}

function restoreMapState() {
    if (!mapRef.value) return;

    // Display parcels
    if (declaration.value.parcels?.length > 0) {
        displayAllParcels();
    }

    // Display access point
    if (declaration.value.accessPoint) {
        accessRotation.value = declaration.value.accessPoint.rotation;
        displayAccessPoint(declaration.value.accessPoint);
    }

    // Display project
    if (declaration.value.project?.position) {
        projectRotation.value = declaration.value.project.rotation || 0;
        displayProject(declaration.value.project);
    }

    // Display cotations
    declaration.value.cotations?.forEach((cotation) => {
        displayCotation(cotation);
    });

    // Determine initial sub-step
    if (hasAllCotations.value) {
        subStep.value = 5;
    } else if (hasProjectPosition.value) {
        subStep.value = 4;
    } else if (hasProject.value) {
        subStep.value = 3;
    } else if (hasAccessPoint.value) {
        subStep.value = 2;
    } else {
        subStep.value = 1;
    }
}

function displayAllParcels() {
    if (!parcelLayer || !mapRef.value) return;

    const source = parcelLayer.getSource();
    if (!source) return;

    source.clear();

    const format = new GeoJSON();
    declaration.value.parcels?.forEach((parcel) => {
        try {
            const feature = format.readFeature(
                { type: 'Feature', geometry: parcel.geometry },
                {
                    dataProjection: 'EPSG:4326',
                    featureProjection: 'EPSG:3857',
                }
            ) as Feature;
            source.addFeature(feature);
        } catch (e) {
            console.error('Error reading parcel geometry:', e);
        }
    });

    if (source.getFeatures().length > 0) {
        const ext = source.getExtent();
        if (ext && ext.every((v) => isFinite(v))) {
            mapRef.value.getView().fit(ext, { padding: [80, 80, 80, 80], duration: 500, maxZoom: 19 });
        }
    }
}

function handleMapClick(event: any) {
    const coords = event.coordinate as Coordinate3857;

    // Sub-step 1: Access point placement
    if (subStep.value === 1 && isPlacingAccess.value) {
        placeAccessPoint(coords);
        return;
    }

    // Sub-step 3: Project placement
    if (subStep.value === 3 && isPlacingProject.value) {
        placeProject(coords);
        return;
    }

    // Sub-step 4: Cotation drawing
    if (subStep.value === 4 && isCotationDrawing.value) {
        handleCotationClick(coords);
        return;
    }
}

function handlePointerMove(event: any) {
    if (!mapRef.value) return;
    const coords = event.coordinate as Coordinate3857;

    // Preview for project placement
    if (subStep.value === 3 && isPlacingProject.value) {
        showProjectPreview(coords);
        return;
    }

    // Preview for cotation drawing
    if (subStep.value === 4 && isCotationDrawing.value && drawingState.value.startPoint) {
        updatePreviewEndPoint(coords);
        showCotationPreview(coords);
        return;
    }

    previewLayer?.getSource()?.clear();
}

// Access point functions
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
    if (!accessLayer || !mapRef.value) return;

    const feature = new Feature({
        geometry: new Point(accessPoint.position),
    });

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

    // Remove existing access label overlay
    const existingOverlays = mapRef.value.getOverlays().getArray();
    [...existingOverlays].forEach((o) => {
        const el = o.getElement();
        if (el?.classList.contains('access-label')) {
            mapRef.value?.removeOverlay(o);
        }
    });

    // Add "Accès" label
    const labelEl = document.createElement('div');
    labelEl.className = 'access-label bg-gray-800 text-white px-2 py-1 rounded text-sm font-bold shadow-lg';
    labelEl.style.fontSize = '14px';
    labelEl.style.whiteSpace = 'nowrap';
    labelEl.textContent = 'Accès';

    // Calculate label position just behind the arrow based on rotation
    const angleRad = (accessPoint.rotation * Math.PI) / 180;
    const offsetDistance = 3; // Almost touching the arrow
    const labelPosition: Coordinate3857 = [
        accessPoint.position[0] - Math.sin(angleRad) * offsetDistance,
        accessPoint.position[1] - Math.cos(angleRad) * offsetDistance,
    ];

    const accessLabelOverlay = new Overlay({
        element: labelEl,
        position: labelPosition,
        positioning: 'center-center',
    });

    mapRef.value.addOverlay(accessLabelOverlay);
}

// Project functions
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
        materials: { facade: 'Crepi', roof: 'Tuiles' },
        rotation: 0,
    };
    saveProject(project);
    subStep.value = 3;
}

function startPlacingProject() {
    isPlacingProject.value = true;
}

function placeProject(coords: Coordinate3857) {
    if (!declaration.value.project) return;

    updateProjectPosition(coords, 0);
    displayProject(declaration.value.project);
    isPlacingProject.value = false;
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

    const corners: [number, number][] = [
        [cx - halfW, cy - halfL],
        [cx + halfW, cy - halfL],
        [cx + halfW, cy + halfL],
        [cx - halfW, cy + halfL],
    ];

    const rotatedCorners = corners.map(([x, y]) => rotatePoint(x, y, cx, cy, rotation));
    rotatedCorners.push(rotatedCorners[0]);

    const polygon = new Polygon([rotatedCorners]);
    const feature = new Feature({ geometry: polygon });

    projectLayer.getSource()?.clear();
    projectLayer.getSource()?.addFeature(feature);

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
    const halfL = project.length / 2;

    addDimensionLabel([cx, cy - halfL - 2], `${project.width.toFixed(2)}m x ${project.length.toFixed(2)}m`);
}

function addDimensionLabel(position: Coordinate3857, text: string) {
    if (!mapRef.value) return;

    const el = document.createElement('div');
    el.className = 'dimension-label bg-white px-2 py-1 rounded shadow text-sm font-medium';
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

// Cotation functions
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

    const color = getTypeColor(cotation.type);
    feature.setStyle(new Style({
        stroke: new Stroke({ color, width: 2, lineDash: [8, 4] }),
    }));

    cotationLayer.getSource()?.addFeature(feature);

    const midPoint: Coordinate3857 = [
        (cotation.startPoint[0] + cotation.endPoint[0]) / 2,
        (cotation.startPoint[1] + cotation.endPoint[1]) / 2,
    ];
    addCotationLabel(midPoint, cotation);
}

function addCotationLabel(position: Coordinate3857, cotation: Cotation) {
    if (!mapRef.value) return;

    const el = document.createElement('div');
    el.className = 'cotation-label bg-white px-2 py-1 rounded shadow text-xs font-medium border-2';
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

    const feature = new Feature({ geometry: line });
    feature.setStyle(new Style({
        stroke: new Stroke({ color: '#2563eb', width: 2, lineDash: [5, 5] }),
    }));
    previewLayer.getSource()?.addFeature(feature);
}

function handleDeleteCotation(type: CotationType) {
    const cotation = declaration.value.cotations?.find((c) => c.type === type);
    if (cotation) {
        removeCotation(cotation.id);
        redisplayCotations();
    }
}

function setManualCotation(type: CotationType, distance: number) {
    if (distance <= 0 || !declaration.value.project?.position) return;

    // Create a simple cotation with a fixed position (just for storage)
    const projectPos = declaration.value.project.position;
    const cotation: Cotation = {
        id: `cotation-${type}-${Date.now()}`,
        type,
        startPoint: projectPos,
        endPoint: [projectPos[0] + distance, projectPos[1]], // Simplified
        distance,
        isManual: true,
    };

    saveCotation(cotation);
    // Don't display on map for manual cotations - just store the value
}

function redisplayCotations() {
    cotationLayer?.getSource()?.clear();

    const overlays = mapRef.value?.getOverlays().getArray() || [];
    [...overlays].forEach((o) => {
        const el = o.getElement();
        if (el?.classList.contains('cotation-label')) {
            mapRef.value?.removeOverlay(o);
        }
    });

    declaration.value.cotations?.forEach((cotation) => {
        displayCotation(cotation);
    });
}

// Navigation
function goToSubStep(step: number) {
    if (step >= 1 && step <= 5) {
        subStep.value = step;
    }
}

function nextSubStep() {
    if (subStep.value < 5 && canContinueSubStep.value) {
        subStep.value++;
    }
}

function prevSubStep() {
    if (subStep.value > 1) {
        subStep.value--;
    }
}

async function captureMapAsImage(): Promise<string | null> {
    if (!mapRef.value) return null;

    return new Promise((resolve) => {
        mapRef.value!.once('rendercomplete', () => {
            const mapCanvas = document.createElement('canvas');
            const size = mapRef.value!.getSize();
            if (!size) {
                resolve(null);
                return;
            }

            mapCanvas.width = size[0];
            mapCanvas.height = size[1];
            const mapContext = mapCanvas.getContext('2d');
            if (!mapContext) {
                resolve(null);
                return;
            }

            // Get all canvas elements from the map
            const canvasElements = mapRef.value!.getViewport().querySelectorAll('canvas');
            canvasElements.forEach((canvas) => {
                if (canvas.width > 0) {
                    const opacity = (canvas.parentNode as HTMLElement)?.style?.opacity || '1';
                    mapContext.globalAlpha = parseFloat(opacity);
                    const transform = canvas.style.transform;
                    const matrix = transform.match(/matrix\(([^)]+)\)/);
                    if (matrix) {
                        const values = matrix[1].split(',').map(Number);
                        mapContext.setTransform(values[0], values[1], values[2], values[3], values[4], values[5]);
                    }
                    mapContext.drawImage(canvas, 0, 0);
                }
            });

            mapContext.globalAlpha = 1;
            mapContext.setTransform(1, 0, 0, 1, 0, 0);

            resolve(mapCanvas.toDataURL('image/png'));
        });

        mapRef.value!.renderSync();
    });
}

async function generateDPC2() {
    // Capture map background first
    const mapBackground = await captureMapAsImage();

    // Store in declaration for the generator
    if (mapBackground) {
        declaration.value.mapSnapshot = mapBackground;
    }

    await generateDocument('dpc2', declaration.value);
}

function handleContinue() {
    if (canContinueToNext.value) {
        router.visit(declarationRoutes.coupe());
    }
}

// Watch sub-step changes
watch(subStep, (newStep) => {
    // Generate DPC2 when entering step 5
    if (newStep === 5) {
        generateDPC2();
    }
});

onMounted(() => {
    loadFromStorage();

    // Redirect if no parcels
    if (!hasParcels.value) {
        router.visit(declarationRoutes.situation());
        return;
    }

    nextTick(() => {
        initMap();
    });

    // Restore project form values
    if (declaration.value.project) {
        shapeWidth.value = declaration.value.project.width;
        shapeLength.value = declaration.value.project.length;
        shapeHeight.value = declaration.value.project.height;
        floorHeight.value = declaration.value.project.floorHeight;
        selectedShapeType.value = declaration.value.project.shapeType;
        selectedRoofType.value = declaration.value.project.roofType;
    }
});

onUnmounted(() => {
    if (mapRef.value) {
        mapRef.value.setTarget(undefined);
        mapRef.value = null;
    }
});
</script>

<template>
    <DeclarationLayout
        title="Plan de Masse"
        :current-step="2"
        :can-go-back="true"
        :can-continue="canContinueToNext"
        :back-route="declarationRoutes.situation()"
        @continue="handleContinue"
    >
        <StepHeader
            title="Plan de Masse"
            description="Definissez et positionnez votre construction sur la parcelle"
            :step-number="2"
            document-code="DPC2"
        />

        <!-- Sub-step navigation -->
        <div class="mb-6">
            <div class="flex items-center gap-2 overflow-x-auto pb-2">
                <button
                    v-for="step in SUB_STEPS"
                    :key="step.number"
                    class="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                    :class="{
                        'bg-blue-600 text-white': subStep === step.number,
                        'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700': subStep !== step.number,
                    }"
                    @click="goToSubStep(step.number)"
                >
                    <span
                        class="flex h-6 w-6 items-center justify-center rounded-full text-xs"
                        :class="{
                            'bg-white text-blue-600': subStep === step.number,
                            'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300': subStep !== step.number,
                        }"
                    >
                        {{ step.number }}
                    </span>
                    {{ step.shortTitle }}
                </button>
            </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-3">
            <!-- Left column: Map -->
            <div class="lg:col-span-2">
                <Card class="overflow-hidden">
                    <div
                        ref="mapContainerRef"
                        class="h-[400px] w-full lg:h-[600px]"
                    />
                </Card>
            </div>

            <!-- Right column: Step content -->
            <div class="space-y-4">
                <!-- Sub-step 1: Access Point -->
                <Card v-if="subStep === 1">
                    <CardHeader>
                        <CardTitle class="text-base">Point d'acces</CardTitle>
                        <CardDescription>
                            Placez le point d'acces depuis la voie publique
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div v-if="hasAccessPoint" class="space-y-4">
                            <div class="flex items-center gap-2 rounded-lg bg-green-50 p-3 dark:bg-green-900/20">
                                <svg class="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                </svg>
                                <span class="text-sm font-medium text-green-700 dark:text-green-300">Point d'acces defini</span>
                            </div>

                            <div>
                                <Label>Orientation ({{ accessRotation }}deg)</Label>
                                <input
                                    type="range"
                                    :value="accessRotation"
                                    min="0"
                                    max="359"
                                    class="mt-2 w-full"
                                    @input="updateAccessRotation(parseInt(($event.target as HTMLInputElement).value))"
                                />
                            </div>

                            <Button variant="outline" class="w-full" @click="startPlacingAccess">
                                Repositionner
                            </Button>
                        </div>
                        <div v-else class="space-y-4">
                            <p class="text-sm text-gray-500 dark:text-gray-400">
                                Cliquez sur la carte pour placer le point d'acces a votre terrain.
                            </p>
                            <Button
                                class="w-full"
                                :variant="isPlacingAccess ? 'secondary' : 'default'"
                                @click="startPlacingAccess"
                            >
                                {{ isPlacingAccess ? 'Cliquez sur la carte...' : 'Placer le point d\'acces' }}
                            </Button>
                        </div>

                        <Button
                            v-if="hasAccessPoint"
                            class="w-full"
                            @click="nextSubStep"
                        >
                            Continuer
                        </Button>
                    </CardContent>
                </Card>

                <!-- Sub-step 2: Project Definition -->
                <Card v-if="subStep === 2">
                    <CardHeader>
                        <CardTitle class="text-base">Definition du projet</CardTitle>
                        <CardDescription>
                            Definissez le type et les dimensions de votre construction
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div>
                            <Label>Type de construction</Label>
                            <div class="mt-2 grid grid-cols-3 gap-2">
                                <button
                                    v-for="shape in SHAPE_CONFIGS"
                                    :key="shape.id"
                                    class="flex flex-col items-center gap-1 rounded-lg border p-2 text-center transition-colors"
                                    :class="{
                                        'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedShapeType === shape.id,
                                        'border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600': selectedShapeType !== shape.id,
                                    }"
                                    @click="selectShapeType(shape)"
                                >
                                    <span class="text-xl">{{ shape.icon }}</span>
                                    <span class="text-xs">{{ shape.name }}</span>
                                </button>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <Label>Largeur (m)</Label>
                                <Input v-model.number="shapeWidth" type="number" step="0.1" min="0.5" class="mt-1" />
                            </div>
                            <div>
                                <Label>Longueur (m)</Label>
                                <Input v-model.number="shapeLength" type="number" step="0.1" min="0.5" class="mt-1" />
                            </div>
                            <div>
                                <Label>Hauteur (m)</Label>
                                <Input v-model.number="shapeHeight" type="number" step="0.1" min="0.1" class="mt-1" />
                            </div>
                            <div>
                                <Label>Plancher (m)</Label>
                                <Input v-model.number="floorHeight" type="number" step="0.05" min="0" class="mt-1" />
                            </div>
                        </div>

                        <div>
                            <Label>Type de toiture</Label>
                            <div class="mt-2 grid grid-cols-2 gap-2">
                                <button
                                    v-for="(label, type) in ROOF_TYPE_LABELS"
                                    :key="type"
                                    class="rounded-lg border p-2 text-center text-sm transition-colors"
                                    :class="{
                                        'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedRoofType === type,
                                        'border-gray-200 hover:border-gray-300 dark:border-gray-700': selectedRoofType !== type,
                                    }"
                                    @click="selectedRoofType = type as RoofType"
                                >
                                    {{ label }}
                                </button>
                            </div>
                        </div>

                        <div class="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                            <span class="text-sm text-gray-500 dark:text-gray-400">Surface au sol:</span>
                            <span class="ml-2 text-lg font-bold text-gray-900 dark:text-white">
                                {{ (shapeWidth * shapeLength).toFixed(2) }} m²
                            </span>
                        </div>

                        <Button class="w-full" @click="saveProjectDefinition">
                            Valider et continuer
                        </Button>
                    </CardContent>
                </Card>

                <!-- Sub-step 3: Project Placement -->
                <Card v-if="subStep === 3">
                    <CardHeader>
                        <CardTitle class="text-base">Placement du projet</CardTitle>
                        <CardDescription>
                            Positionnez votre construction sur la parcelle
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div v-if="hasProjectPosition" class="space-y-4">
                            <div class="flex items-center gap-2 rounded-lg bg-green-50 p-3 dark:bg-green-900/20">
                                <svg class="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                </svg>
                                <span class="text-sm font-medium text-green-700 dark:text-green-300">Projet positionne</span>
                            </div>

                            <div>
                                <Label>Rotation ({{ projectRotation }}deg)</Label>
                                <input
                                    type="range"
                                    :value="projectRotation"
                                    min="0"
                                    max="359"
                                    class="mt-2 w-full"
                                    @input="handleProjectRotation(parseInt(($event.target as HTMLInputElement).value))"
                                />
                            </div>

                            <Button variant="outline" class="w-full" @click="startPlacingProject">
                                Repositionner
                            </Button>
                        </div>
                        <div v-else class="space-y-4">
                            <p class="text-sm text-gray-500 dark:text-gray-400">
                                Cliquez sur la carte pour positionner votre projet.
                            </p>
                            <Button
                                class="w-full"
                                :variant="isPlacingProject ? 'secondary' : 'default'"
                                @click="startPlacingProject"
                            >
                                {{ isPlacingProject ? 'Cliquez sur la carte...' : 'Placer le projet' }}
                            </Button>
                        </div>

                        <Button
                            v-if="hasProjectPosition"
                            class="w-full"
                            @click="nextSubStep"
                        >
                            Continuer
                        </Button>
                    </CardContent>
                </Card>

                <!-- Sub-step 4: Cotations -->
                <Card v-if="subStep === 4">
                    <CardHeader>
                        <CardTitle class="text-base">Cotations obligatoires</CardTitle>
                        <CardDescription>
                            Tracez sur la carte ou saisissez manuellement les distances
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div
                            v-for="(label, type) in COTATION_LABELS"
                            :key="type"
                            class="rounded-lg border p-3"
                            :class="{
                                'border-green-500 bg-green-50 dark:bg-green-900/20': hasCotationType(type as CotationType),
                                'border-gray-200 dark:border-gray-700': !hasCotationType(type as CotationType),
                            }"
                        >
                            <div class="flex items-center justify-between">
                                <div class="flex items-center gap-2">
                                    <div
                                        class="h-3 w-3 rounded-full"
                                        :style="{ backgroundColor: getTypeColor(type as CotationType) }"
                                    />
                                    <span class="text-sm">{{ label }}</span>
                                </div>
                                <Button
                                    v-if="hasCotationType(type as CotationType)"
                                    variant="ghost"
                                    size="sm"
                                    @click="handleDeleteCotation(type as CotationType)"
                                >
                                    <svg class="h-4 w-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </Button>
                            </div>

                            <!-- Value display or input -->
                            <div class="mt-2 flex items-center gap-2">
                                <template v-if="hasCotationType(type as CotationType)">
                                    <span class="flex-1 text-sm font-medium text-green-600">
                                        {{ declaration.cotations?.find(c => c.type === type)?.distance.toFixed(2) }} m
                                        <span
                                            v-if="declaration.cotations?.find(c => c.type === type)?.isManual"
                                            class="text-xs text-gray-500"
                                        >(manuel)</span>
                                    </span>
                                </template>
                                <template v-else>
                                    <div class="flex flex-1 items-center gap-2">
                                        <Input
                                            :id="`cotation-${type}`"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            placeholder="Distance"
                                            class="h-8 w-24 text-sm"
                                            @keyup.enter="(e: Event) => {
                                                const value = parseFloat((e.target as HTMLInputElement).value);
                                                if (value > 0) {
                                                    setManualCotation(type as CotationType, value);
                                                    (e.target as HTMLInputElement).value = '';
                                                }
                                            }"
                                        />
                                        <span class="text-sm text-gray-500">m</span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            @click="() => {
                                                const input = document.getElementById(`cotation-${type}`) as HTMLInputElement;
                                                const value = parseFloat(input?.value || '0');
                                                if (value > 0) {
                                                    setManualCotation(type as CotationType, value);
                                                    input.value = '';
                                                }
                                            }"
                                        >
                                            OK
                                        </Button>
                                    </div>
                                    <span class="text-gray-400">ou</span>
                                    <Button
                                        size="sm"
                                        @click="startCotation(type as CotationType)"
                                    >
                                        Tracer
                                    </Button>
                                </template>
                            </div>
                        </div>

                        <div v-if="isCotationDrawing" class="rounded-lg bg-blue-50 p-3 text-center dark:bg-blue-900/20">
                            <p class="text-sm text-blue-700 dark:text-blue-300">
                                Cliquez sur la carte pour definir les 2 points de la cotation
                            </p>
                            <Button variant="outline" size="sm" class="mt-2" @click="cancelDrawing">
                                Annuler
                            </Button>
                        </div>

                        <Button
                            v-if="hasAllCotations"
                            class="w-full"
                            @click="nextSubStep"
                        >
                            Continuer
                        </Button>
                    </CardContent>
                </Card>

                <!-- Sub-step 5: Document Preview -->
                <template v-if="subStep === 5">
                    <DocumentPreview
                        title="Plan de Masse (DPC2)"
                        description="Plan avec cotations, acces et projet"
                        :svg-content="dpc2Document?.svgContent"
                        :status="dpc2Document?.status || 'pending'"
                        :error-message="dpc2Document?.errorMessage"
                        @regenerate="generateDPC2"
                        @download-png="downloadAsPNG('dpc2')"
                        @download-svg="downloadAsSVG('dpc2')"
                    />

                    <Card>
                        <CardContent class="pt-6">
                            <div class="space-y-3 text-sm">
                                <div class="flex justify-between">
                                    <span class="text-gray-500">Surface parcelle:</span>
                                    <span class="font-medium">
                                        {{ declaration.parcels?.reduce((s, p) => s + (p.surface || 0), 0).toLocaleString() }} m²
                                    </span>
                                </div>
                                <div class="flex justify-between">
                                    <span class="text-gray-500">Surface projet:</span>
                                    <span class="font-medium">{{ projectSurface.toFixed(2) }} m²</span>
                                </div>
                                <div class="flex justify-between">
                                    <span class="text-gray-500">Cotations:</span>
                                    <span class="font-medium">{{ declaration.cotations?.length || 0 }} / 3</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </template>
            </div>
        </div>
    </DeclarationLayout>
</template>

<style scoped>
:deep(.ol-viewport) {
    border-radius: 0.5rem;
}

:deep(.ol-control) {
    background-color: rgba(255, 255, 255, 0.9);
    border-radius: 0.375rem;
    padding: 0.25rem;
}

:deep(.ol-control button) {
    background-color: white;
    color: #374151;
    border-radius: 0.25rem;
}

:deep(.ol-control button:hover) {
    background-color: #f3f4f6;
}
</style>
