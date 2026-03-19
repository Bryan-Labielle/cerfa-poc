import type { Ref, ComputedRef } from 'vue';
import { ref, computed } from 'vue';
import type {
    Cotation,
    CotationType,
    CotationDrawingState,
    Coordinate3857,
} from '@/types';
import { COTATION_LABELS } from '@/types/declaration';
import { generateUUID } from '@/lib/utils/uuid';
import * as turf from '@turf/turf';
import { toLonLat } from 'ol/proj';

export type UseCotationsReturn = {
    // State
    drawingState: Ref<CotationDrawingState>;
    selectedCotation: Ref<Cotation | null>;

    // Computed
    isDrawing: ComputedRef<boolean>;
    currentTypeLabel: ComputedRef<string>;

    // Actions
    startDrawing: (type: CotationType) => void;
    setStartPoint: (point: Coordinate3857) => void;
    updatePreviewEndPoint: (point: Coordinate3857) => void;
    finishDrawing: (endPoint: Coordinate3857) => Cotation | null;
    cancelDrawing: () => void;
    calculateDistance: (start: Coordinate3857, end: Coordinate3857) => number;
    selectCotation: (cotation: Cotation | null) => void;
    getTypeLabel: (type: CotationType) => string;
    getTypeColor: (type: CotationType) => string;
};

// Cotation type colors
const TYPE_COLORS: Record<CotationType, string> = {
    to_existing_building: '#ef4444', // red
    to_neighbor_parcel: '#f59e0b', // amber
    to_public_road: '#3b82f6', // blue
};

export function useCotations(): UseCotationsReturn {
    // State
    const drawingState = ref<CotationDrawingState>({
        isDrawing: false,
        currentType: null,
        startPoint: null,
        previewEndPoint: null,
    });

    const selectedCotation = ref<Cotation | null>(null);

    // Computed
    const isDrawing = computed(() => drawingState.value.isDrawing);

    const currentTypeLabel = computed(() => {
        if (!drawingState.value.currentType) return '';
        return COTATION_LABELS[drawingState.value.currentType];
    });

    // Methods
    function startDrawing(type: CotationType): void {
        drawingState.value = {
            isDrawing: true,
            currentType: type,
            startPoint: null,
            previewEndPoint: null,
        };
        selectedCotation.value = null;
    }

    function setStartPoint(point: Coordinate3857): void {
        drawingState.value.startPoint = point;
    }

    function updatePreviewEndPoint(point: Coordinate3857): void {
        drawingState.value.previewEndPoint = point;
    }

    function calculateDistance(
        start: Coordinate3857,
        end: Coordinate3857
    ): number {
        // Convert from EPSG:3857 to WGS84 for accurate distance calculation
        const startLonLat = toLonLat(start);
        const endLonLat = toLonLat(end);

        // Use Turf.js for geodesic distance (in meters)
        const from = turf.point(startLonLat);
        const to = turf.point(endLonLat);
        const distance = turf.distance(from, to, { units: 'meters' });

        return Math.round(distance * 100) / 100; // Round to 2 decimal places
    }

    function finishDrawing(endPoint: Coordinate3857): Cotation | null {
        if (
            !drawingState.value.isDrawing ||
            !drawingState.value.currentType ||
            !drawingState.value.startPoint
        ) {
            return null;
        }

        const distance = calculateDistance(
            drawingState.value.startPoint,
            endPoint
        );

        const cotation: Cotation = {
            id: generateUUID(),
            type: drawingState.value.currentType,
            startPoint: drawingState.value.startPoint,
            endPoint: endPoint,
            distance: distance,
            label: `${distance.toFixed(2)} m`,
        };

        // Reset drawing state
        cancelDrawing();

        return cotation;
    }

    function cancelDrawing(): void {
        drawingState.value = {
            isDrawing: false,
            currentType: null,
            startPoint: null,
            previewEndPoint: null,
        };
    }

    function selectCotation(cotation: Cotation | null): void {
        selectedCotation.value = cotation;
    }

    function getTypeLabel(type: CotationType): string {
        return COTATION_LABELS[type];
    }

    function getTypeColor(type: CotationType): string {
        return TYPE_COLORS[type];
    }

    return {
        // State
        drawingState,
        selectedCotation,

        // Computed
        isDrawing,
        currentTypeLabel,

        // Actions
        startDrawing,
        setStartPoint,
        updatePreviewEndPoint,
        finishDrawing,
        cancelDrawing,
        calculateDistance,
        selectCotation,
        getTypeLabel,
        getTypeColor,
    };
}
