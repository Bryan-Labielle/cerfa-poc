<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { router } from '@inertiajs/vue3';
import DeclarationLayout from '@/layouts/declaration/DeclarationLayout.vue';
import { StepHeader, DocumentPreview } from '@/components/declaration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useProjectState } from '@/composables/useProjectState';
import { useDocumentGeneration, type DocumentType } from '@/composables/useDocumentGeneration';
import { home } from '@/routes';
import declarationRoutes from '@/routes/declaration';
import type { Parcel, Coordinate3857 } from '@/types';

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
import { Style, Fill, Stroke } from 'ol/style';
import GeoJSON from 'ol/format/GeoJSON';

// Composables
const {
    declaration,
    addParcel,
    removeParcel,
    loadFromStorage,
    resetDeclaration,
} = useProjectState();

const {
    getDocument,
    generateDocument,
    downloadAsPNG,
    downloadAsSVG,
} = useDocumentGeneration();

// Local state
const addressInput = ref('');
const suggestions = ref<any[]>([]);
const isSearching = ref(false);
const mapContainerRef = ref<HTMLDivElement | null>(null);
const mapRef = ref<Map | null>(null);

// Layers
let basemapLayer: TileLayer<WMTS> | null = null;
let cadastreLayer: TileLayer<WMTS> | null = null;
let parcelLayer: VectorLayer<VectorSource> | null = null;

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

// Computed
const hasParcels = computed(() => (declaration.value.parcels?.length || 0) > 0);
const totalSurface = computed(() => {
    return declaration.value.parcels?.reduce((sum, p) => sum + (p.surface || 0), 0) || 0;
});

const dpc1Document = computed(() => getDocument('dpc1'));
const dpc1_25000Document = computed(() => getDocument('dpc1_25000'));

const canContinue = computed(() => hasParcels.value);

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

    mapRef.value = new Map({
        target: mapContainerRef.value,
        layers: [basemapLayer, cadastreLayer, parcelLayer],
        view: new View({
            center: fromLonLat([2.3522, 48.8566]),
            zoom: 6,
        }),
    });

    mapRef.value.on('singleclick', handleMapClick);

    // Restore parcels if any
    if (declaration.value.parcels?.length > 0) {
        displayAllParcels();
    }
}

async function searchAddress() {
    if (addressInput.value.length < 3) {
        suggestions.value = [];
        return;
    }

    isSearching.value = true;
    try {
        const response = await fetch(
            `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(addressInput.value)}&limit=5`
        );
        const data = await response.json();
        suggestions.value = data.features || [];
    } catch (error) {
        console.error('Erreur recherche adresse:', error);
    } finally {
        isSearching.value = false;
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

async function handleMapClick(event: any) {
    const coords = event.coordinate as Coordinate3857;
    await selectParcelAtCoordinate(coords);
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

            addParcel(parcel);
            displayAllParcels();
        }
    } catch (error) {
        console.error('Erreur parcelle:', error);
    }
}

function displayAllParcels() {
    if (!parcelLayer || !mapRef.value) return;

    const source = parcelLayer.getSource();
    if (!source) return;

    source.clear();

    const format = new GeoJSON();
    const validParcels: typeof declaration.value.parcels = [];

    declaration.value.parcels?.forEach((parcel) => {
        try {
            // Validate geometry before adding
            if (!parcel.geometry || !parcel.geometry.type || !parcel.geometry.coordinates) {
                console.warn('Invalid parcel geometry:', parcel.reference);
                return;
            }

            const feature = format.readFeature(
                { type: 'Feature', geometry: parcel.geometry },
                { featureProjection: 'EPSG:3857' }
            ) as Feature;
            feature.set('parcelRef', parcel.reference);
            source.addFeature(feature);
            validParcels.push(parcel);
        } catch (error) {
            console.error('Error displaying parcel:', parcel.reference, error);
        }
    });

    if (source.getFeatures().length > 0) {
        try {
            const ext = source.getExtent();
            if (ext && ext.every((v) => isFinite(v))) {
                mapRef.value.getView().fit(ext, { padding: [50, 50, 50, 50], duration: 500 });
            }
        } catch (error) {
            console.error('Error fitting map extent:', error);
        }
    }
}

function handleRemoveParcel(reference: string) {
    removeParcel(reference);
    displayAllParcels();
}

async function generateDPC1Documents() {
    if (!hasParcels.value) return;

    await generateDocument('dpc1', declaration.value);
    await generateDocument('dpc1_25000', declaration.value);
}

function handleContinue() {
    if (canContinue.value) {
        router.visit(declarationRoutes.masse());
    }
}

// Watch for parcel changes to auto-generate documents
watch(
    () => declaration.value.parcels?.length,
    async (newLength) => {
        if (newLength && newLength > 0) {
            await generateDPC1Documents();
        }
    },
    { immediate: false }
);

onMounted(() => {
    // Check if starting a new declaration
    const urlParams = new URLSearchParams(window.location.search);
    const isNewDeclaration = urlParams.get('new') === 'true';

    if (isNewDeclaration) {
        // Reset declaration data for new project
        resetDeclaration();

        // Remove query parameter from URL without reload
        const url = new URL(window.location.href);
        url.searchParams.delete('new');
        window.history.replaceState({}, '', url.pathname);
    } else {
        // Load existing declaration from storage
        loadFromStorage();
    }

    // Initialize map after state is ready
    initMap();

    // Generate documents if parcels already exist (only for resumed projects)
    if (!isNewDeclaration && hasParcels.value) {
        generateDPC1Documents();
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
        title="Plan de Situation"
        :current-step="1"
        :can-go-back="true"
        :can-continue="canContinue"
        :back-route="home()"
        back-label="Accueil"
        @continue="handleContinue"
    >
        <StepHeader
            title="Plan de Situation"
            description="Recherchez votre adresse et selectionnez vos parcelles cadastrales sur la carte"
            :step-number="1"
            document-code="DPC1"
        />

        <div class="grid gap-6 lg:grid-cols-3">
            <!-- Left column: Map and search -->
            <div class="lg:col-span-2 space-y-4">
                <!-- Address Search -->
                <Card>
                    <CardHeader class="pb-3">
                        <CardTitle class="text-base">Recherche d'adresse</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="relative">
                            <div class="flex gap-2">
                                <div class="relative flex-1">
                                    <Input
                                        v-model="addressInput"
                                        placeholder="Entrez une adresse..."
                                        @input="searchAddress"
                                    />
                                    <div
                                        v-if="isSearching"
                                        class="absolute right-3 top-1/2 -translate-y-1/2"
                                    >
                                        <svg class="h-4 w-4 animate-spin text-gray-400" fill="none" viewBox="0 0 24 24">
                                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                    </div>
                                </div>
                            </div>

                            <!-- Suggestions dropdown -->
                            <div
                                v-if="suggestions.length > 0"
                                class="absolute z-50 mt-1 w-full rounded-md border bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800"
                            >
                                <ul class="max-h-60 overflow-auto py-1">
                                    <li
                                        v-for="suggestion in suggestions"
                                        :key="suggestion.properties.id"
                                        class="cursor-pointer px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700"
                                        @click="selectAddress(suggestion)"
                                    >
                                        <p class="text-sm font-medium text-gray-900 dark:text-white">
                                            {{ suggestion.properties.label }}
                                        </p>
                                        <p class="text-xs text-gray-500 dark:text-gray-400">
                                            {{ suggestion.properties.context }}
                                        </p>
                                    </li>
                                </ul>
                            </div>
                        </div>

                        <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
                            Cliquez sur la carte pour selectionner une parcelle cadastrale
                        </p>
                    </CardContent>
                </Card>

                <!-- Map -->
                <Card class="overflow-hidden">
                    <div
                        ref="mapContainerRef"
                        class="h-[400px] w-full lg:h-[500px]"
                    />
                </Card>
            </div>

            <!-- Right column: Selected parcels and documents -->
            <div class="space-y-4">
                <!-- Selected Parcels -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Parcelles selectionnees</CardTitle>
                        <CardDescription>
                            {{ declaration.parcels?.length || 0 }} parcelle(s) - {{ totalSurface.toLocaleString() }} m²
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div v-if="!hasParcels" class="rounded-lg border-2 border-dashed border-gray-200 p-6 text-center dark:border-gray-700">
                            <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                            </svg>
                            <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
                                Cliquez sur la carte pour selectionner une parcelle
                            </p>
                        </div>

                        <ul v-else class="space-y-2">
                            <li
                                v-for="parcel in declaration.parcels"
                                :key="parcel.reference"
                                class="flex items-center justify-between rounded-lg border bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800"
                            >
                                <div>
                                    <p class="font-medium text-gray-900 dark:text-white">
                                        {{ parcel.reference }}
                                    </p>
                                    <p class="text-sm text-gray-500 dark:text-gray-400">
                                        {{ parcel.commune }} - {{ parcel.surface?.toLocaleString() }} m²
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    @click="handleRemoveParcel(parcel.reference)"
                                >
                                    <svg class="h-4 w-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </Button>
                            </li>
                        </ul>
                    </CardContent>
                </Card>

                <!-- DPC1 Preview -->
                <DocumentPreview
                    v-if="hasParcels"
                    title="Plan de Situation (1:2000)"
                    description="Vue rapprochee du terrain"
                    :svg-content="dpc1Document?.svgContent"
                    :status="dpc1Document?.status || 'pending'"
                    :error-message="dpc1Document?.errorMessage"
                    @regenerate="generateDocument('dpc1', declaration)"
                    @download-png="downloadAsPNG('dpc1')"
                    @download-svg="downloadAsSVG('dpc1')"
                />

                <DocumentPreview
                    v-if="hasParcels"
                    title="Plan de Situation (1:25000)"
                    description="Vue elargie du contexte"
                    :svg-content="dpc1_25000Document?.svgContent"
                    :status="dpc1_25000Document?.status || 'pending'"
                    :error-message="dpc1_25000Document?.errorMessage"
                    @regenerate="generateDocument('dpc1_25000', declaration)"
                    @download-png="downloadAsPNG('dpc1_25000')"
                    @download-svg="downloadAsSVG('dpc1_25000')"
                />
            </div>
        </div>
    </DeclarationLayout>
</template>

<style scoped>
/* OpenLayers map styling */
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
