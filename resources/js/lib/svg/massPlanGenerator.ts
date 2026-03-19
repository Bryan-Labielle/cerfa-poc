/**
 * DPC2 - Plan de Masse (Mass Plan) Generator
 * Generates SVG top-down view of the parcel with project
 */

import type {
    Declaration,
    Parcel,
    ProjectDefinition,
    Cotation,
    AccessPoint,
    CotationType,
    Coordinate,
} from '@/types';
import { COTATION_LABELS } from '@/types/declaration';

export interface MassPlanOptions {
    width: number;
    height: number;
    scale: number;
    showCotations: boolean;
    showDimensions: boolean;
    showNorthArrow: boolean;
    showLegend: boolean;
    title?: string;
    backgroundImage?: string; // Base64 data URL of map snapshot
}

const DEFAULT_OPTIONS: MassPlanOptions = {
    width: 800,
    height: 600,
    scale: 500,
    showCotations: true,
    showDimensions: true,
    showNorthArrow: true,
    showLegend: true,
    title: 'PLAN DE MASSE - DPC2',
};

// Colors for cotation types
const COTATION_COLORS: Record<CotationType, string> = {
    to_existing_building: '#ef4444',
    to_neighbor_parcel: '#f59e0b',
    to_public_road: '#3b82f6',
};

/**
 * Generate an SVG mass plan (plan de masse) from declaration data
 */
export function generateMassPlan(
    declaration: Declaration,
    options: Partial<MassPlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    if (!declaration.parcel || !declaration.project?.position) {
        return generateEmptyPlan(opts);
    }

    // Calculate bounding box and scale
    const { parcelBounds, pixelsPerMeter, offsetX, offsetY } = calculateBounds(
        declaration.parcel,
        opts
    );

    // Start SVG
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <defs>
    <pattern id="parcel-fill" patternUnits="userSpaceOnUse" width="10" height="10">
      <rect width="10" height="10" fill="#fef3c7"/>
    </pattern>
    <pattern id="project-fill" patternUnits="userSpaceOnUse" width="6" height="6">
      <path d="M0,0 L6,6 M6,0 L0,6" stroke="#dc2626" stroke-width="0.5"/>
    </pattern>
    <marker id="arrow" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
      <polygon points="0 0, 10 3.5, 0 7" fill="#2563eb"/>
    </marker>
    <marker id="arrow-start" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
      <polygon points="10 0, 0 3.5, 10 7" fill="#2563eb"/>
    </marker>
  </defs>

  <!-- Background -->
  <rect width="${opts.width}" height="${opts.height}" fill="#ffffff"/>
  ${opts.backgroundImage ? `<image href="${opts.backgroundImage}" x="0" y="60" width="${opts.width}" height="${opts.height - 120}" preserveAspectRatio="xMidYMid slice" opacity="0.6"/>` : ''}

  <!-- Title -->
  <text x="${opts.width / 2}" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#1a202c">${opts.title || 'PLAN DE MASSE - DPC2'}</text>
  <text x="${opts.width / 2}" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#4a5568">Parcelle ${declaration.parcel.reference} - ${declaration.parcel.commune}</text>
`;

    // Draw parcel
    svg += drawParcel(declaration.parcel, pixelsPerMeter, offsetX, offsetY);

    // Draw project
    if (declaration.project.position) {
        svg += drawProject(
            declaration.project,
            pixelsPerMeter,
            offsetX,
            offsetY,
            opts.showDimensions
        );
    }

    // Draw access point
    if (declaration.accessPoint) {
        svg += drawAccessPoint(
            declaration.accessPoint,
            pixelsPerMeter,
            offsetX,
            offsetY
        );
    }

    // Draw cotations
    if (opts.showCotations && declaration.cotations.length > 0) {
        declaration.cotations.forEach((cotation) => {
            svg += drawCotation(cotation, pixelsPerMeter, offsetX, offsetY);
        });
    }

    // North arrow
    if (opts.showNorthArrow) {
        svg += `
  <!-- North Arrow -->
  <g transform="translate(${opts.width - 50}, 80)">
    <circle cx="0" cy="0" r="20" fill="none" stroke="#374151" stroke-width="1"/>
    <polygon points="0,-18 -6,5 0,-2 6,5" fill="#374151"/>
    <text x="0" y="-22" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#374151">N</text>
  </g>
`;
    }

    // Legend
    if (opts.showLegend) {
        svg += drawLegend(declaration, opts);
    }

    // Scale bar
    svg += drawScaleBar(opts.scale, opts.width, opts.height);

    // Parcel info
    svg += `
  <!-- Parcel Info -->
  <text x="20" y="${opts.height - 40}" font-family="Arial, sans-serif" font-size="10" fill="#4a5568">Surface parcelle: ${declaration.parcel.surface} m²</text>
  <text x="20" y="${opts.height - 25}" font-family="Arial, sans-serif" font-size="10" fill="#4a5568">Surface projet: ${(declaration.project.width * declaration.project.length).toFixed(2)} m²</text>
`;

    svg += '\n</svg>';

    return svg;
}

/**
 * Calculate bounds and scaling for the parcel
 */
function calculateBounds(
    parcel: Parcel,
    opts: MassPlanOptions
): {
    parcelBounds: { minX: number; maxX: number; minY: number; maxY: number };
    pixelsPerMeter: number;
    offsetX: number;
    offsetY: number;
} {
    // Get parcel coordinates (first ring of polygon)
    const coords = parcel.geometry.coordinates[0];

    // Find bounds in WGS84
    let minLon = Infinity,
        maxLon = -Infinity,
        minLat = Infinity,
        maxLat = -Infinity;
    coords.forEach(([lon, lat]) => {
        minLon = Math.min(minLon, lon);
        maxLon = Math.max(maxLon, lon);
        minLat = Math.min(minLat, lat);
        maxLat = Math.max(maxLat, lat);
    });

    // Calculate approximate meters per degree at this latitude
    const centerLat = (minLat + maxLat) / 2;
    const metersPerDegreeLon = 111320 * Math.cos((centerLat * Math.PI) / 180);
    const metersPerDegreeLat = 110540;

    // Convert to meters
    const widthMeters = (maxLon - minLon) * metersPerDegreeLon;
    const heightMeters = (maxLat - minLat) * metersPerDegreeLat;

    // Calculate scale to fit in view with padding
    const availableWidth = opts.width - 120;
    const availableHeight = opts.height - 180;
    const scaleX = availableWidth / widthMeters;
    const scaleY = availableHeight / heightMeters;
    const pixelsPerMeter = Math.min(scaleX, scaleY);

    // Calculate offsets to center the parcel
    const parcelPixelWidth = widthMeters * pixelsPerMeter;
    const parcelPixelHeight = heightMeters * pixelsPerMeter;
    const offsetX = (opts.width - parcelPixelWidth) / 2 - minLon * metersPerDegreeLon * pixelsPerMeter;
    const offsetY = opts.height - 80 + minLat * metersPerDegreeLat * pixelsPerMeter;

    return {
        parcelBounds: { minX: minLon, maxX: maxLon, minY: minLat, maxY: maxLat },
        pixelsPerMeter,
        offsetX,
        offsetY,
    };
}

/**
 * Convert WGS84 coordinate to SVG pixel position
 */
function coordToPixel(
    coord: Coordinate,
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number,
    centerLat: number = 48.8566
): [number, number] {
    const metersPerDegreeLon = 111320 * Math.cos((centerLat * Math.PI) / 180);
    const metersPerDegreeLat = 110540;

    const x = coord[0] * metersPerDegreeLon * pixelsPerMeter + offsetX;
    const y = offsetY - coord[1] * metersPerDegreeLat * pixelsPerMeter;

    return [x, y];
}

/**
 * Convert EPSG:3857 coordinate to SVG pixel position
 */
function coord3857ToPixel(
    coord: [number, number],
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number,
    parcelCenter: Coordinate
): [number, number] {
    // Convert 3857 to approximate WGS84
    const lon = (coord[0] / 20037508.34) * 180;
    const lat =
        (Math.atan(Math.exp((coord[1] / 20037508.34) * Math.PI)) * 360) / Math.PI - 90;

    return coordToPixel([lon, lat], pixelsPerMeter, offsetX, offsetY, parcelCenter[1]);
}

/**
 * Draw parcel polygon
 */
function drawParcel(
    parcel: Parcel,
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number
): string {
    const coords = parcel.geometry.coordinates[0];
    const centerLat = parcel.center[1];

    const points = coords
        .map((c) => coordToPixel(c as Coordinate, pixelsPerMeter, offsetX, offsetY, centerLat))
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

    return `
  <!-- Parcel -->
  <polygon points="${points}" fill="url(#parcel-fill)" stroke="#f59e0b" stroke-width="3"/>
  <text x="${coordToPixel(parcel.center, pixelsPerMeter, offsetX, offsetY, centerLat)[0]}" y="${coordToPixel(parcel.center, pixelsPerMeter, offsetX, offsetY, centerLat)[1] - 30}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#92400e">LIMITE DE PROPRIETE</text>
`;
}

/**
 * Draw project rectangle
 */
function drawProject(
    project: ProjectDefinition,
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number,
    showDimensions: boolean
): string {
    if (!project.position) return '';

    // Project position is in EPSG:3857, need to convert
    const [cx, cy] = project.position;

    // Calculate corners in 3857
    const halfW = project.width / 2;
    const halfL = project.length / 2;

    // Convert 3857 center to approximate WGS84 for pixel calculation
    const centerLon = (cx / 20037508.34) * 180;
    const centerLat =
        (Math.atan(Math.exp((cy / 20037508.34) * Math.PI)) * 360) / Math.PI - 90;

    // Calculate pixel position
    const [pixelX, pixelY] = coordToPixel(
        [centerLon, centerLat],
        pixelsPerMeter,
        offsetX,
        offsetY,
        centerLat
    );

    // Scale dimensions to pixels
    const pixelWidth = project.width * pixelsPerMeter;
    const pixelLength = project.length * pixelsPerMeter;

    let svg = `
  <!-- Project -->
  <rect x="${pixelX - pixelWidth / 2}" y="${pixelY - pixelLength / 2}" width="${pixelWidth}" height="${pixelLength}" fill="url(#project-fill)" stroke="#dc2626" stroke-width="2" transform="rotate(${project.rotation}, ${pixelX}, ${pixelY})"/>
  <text x="${pixelX}" y="${pixelY + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#dc2626">${project.name || 'PROJET'}</text>
`;

    if (showDimensions) {
        svg += `
  <!-- Project Dimensions -->
  <text x="${pixelX}" y="${pixelY + pixelLength / 2 + 15}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#dc2626">${project.width.toFixed(2)}m x ${project.length.toFixed(2)}m</text>
  <text x="${pixelX}" y="${pixelY + pixelLength / 2 + 27}" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" fill="#dc2626">(${(project.width * project.length).toFixed(2)} m²)</text>
`;
    }

    return svg;
}

/**
 * Draw access point marker
 */
function drawAccessPoint(
    accessPoint: AccessPoint,
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number
): string {
    const [x, y] = accessPoint.position;

    // Convert 3857 to WGS84
    const lon = (x / 20037508.34) * 180;
    const lat = (Math.atan(Math.exp((y / 20037508.34) * Math.PI)) * 360) / Math.PI - 90;

    const [pixelX, pixelY] = coordToPixel([lon, lat], pixelsPerMeter, offsetX, offsetY, lat);

    return `
  <!-- Access Point -->
  <g transform="translate(${pixelX}, ${pixelY}) rotate(${accessPoint.rotation})">
    <polygon points="0,-15 -10,10 10,10" fill="#374151" stroke="#ffffff" stroke-width="2"/>
  </g>
  <text x="${pixelX}" y="${pixelY + 25}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#374151">ACCES</text>
`;
}

/**
 * Draw cotation line
 */
function drawCotation(
    cotation: Cotation,
    pixelsPerMeter: number,
    offsetX: number,
    offsetY: number
): string {
    // Convert coordinates
    const start3857 = cotation.startPoint;
    const end3857 = cotation.endPoint;

    const startLon = (start3857[0] / 20037508.34) * 180;
    const startLat =
        (Math.atan(Math.exp((start3857[1] / 20037508.34) * Math.PI)) * 360) / Math.PI - 90;
    const endLon = (end3857[0] / 20037508.34) * 180;
    const endLat =
        (Math.atan(Math.exp((end3857[1] / 20037508.34) * Math.PI)) * 360) / Math.PI - 90;

    const [x1, y1] = coordToPixel([startLon, startLat], pixelsPerMeter, offsetX, offsetY, startLat);
    const [x2, y2] = coordToPixel([endLon, endLat], pixelsPerMeter, offsetX, offsetY, endLat);

    const color = COTATION_COLORS[cotation.type];
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;

    return `
  <!-- Cotation: ${cotation.type} -->
  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2" stroke-dasharray="8,4"/>
  <circle cx="${x1}" cy="${y1}" r="4" fill="${color}"/>
  <circle cx="${x2}" cy="${y2}" r="4" fill="${color}"/>
  <rect x="${midX - 25}" y="${midY - 10}" width="50" height="20" fill="white" stroke="${color}" rx="2"/>
  <text x="${midX}" y="${midY + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="${color}">${cotation.distance.toFixed(2)}m</text>
`;
}

/**
 * Draw legend
 */
function drawLegend(declaration: Declaration, opts: MassPlanOptions): string {
    const legendX = opts.width - 170;
    const legendY = opts.height - 130;

    let svg = `
  <!-- Legend -->
  <rect x="${legendX}" y="${legendY}" width="160" height="110" fill="#f7fafc" stroke="#e2e8f0" rx="4"/>
  <text x="${legendX + 10}" y="${legendY + 18}" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#1a202c">LEGENDE</text>
`;

    let offsetY = 35;

    // Parcel
    svg += `
  <line x1="${legendX + 10}" y1="${legendY + offsetY}" x2="${legendX + 30}" y2="${legendY + offsetY}" stroke="#f59e0b" stroke-width="3"/>
  <text x="${legendX + 35}" y="${legendY + offsetY + 4}" font-family="Arial, sans-serif" font-size="9" fill="#4a5568">Limite parcelle</text>
`;
    offsetY += 18;

    // Project
    svg += `
  <rect x="${legendX + 10}" y="${legendY + offsetY - 6}" width="20" height="12" fill="none" stroke="#dc2626" stroke-width="2"/>
  <text x="${legendX + 35}" y="${legendY + offsetY + 4}" font-family="Arial, sans-serif" font-size="9" fill="#4a5568">Projet</text>
`;
    offsetY += 18;

    // Cotations
    if (declaration.cotations.length > 0) {
        const types = [...new Set(declaration.cotations.map((c) => c.type))];
        types.forEach((type) => {
            svg += `
  <line x1="${legendX + 10}" y1="${legendY + offsetY}" x2="${legendX + 30}" y2="${legendY + offsetY}" stroke="${COTATION_COLORS[type]}" stroke-width="2" stroke-dasharray="4,2"/>
  <text x="${legendX + 35}" y="${legendY + offsetY + 4}" font-family="Arial, sans-serif" font-size="8" fill="#4a5568">${COTATION_LABELS[type].substring(0, 20)}...</text>
`;
            offsetY += 16;
        });
    }

    return svg;
}

/**
 * Draw scale bar
 */
function drawScaleBar(scale: number, width: number, height: number): string {
    const barLength = 100;
    const metersRepresented = (barLength * scale) / 1000; // Approximate

    return `
  <!-- Scale Bar -->
  <g transform="translate(${width - 130}, ${height - 50})">
    <rect x="0" y="0" width="${barLength}" height="8" fill="#1a202c"/>
    <rect x="0" y="0" width="${barLength / 2}" height="8" fill="#ffffff" stroke="#1a202c"/>
    <text x="0" y="20" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">0</text>
    <text x="${barLength / 2}" y="20" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${Math.round(metersRepresented / 2)}m</text>
    <text x="${barLength}" y="20" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${Math.round(metersRepresented)}m</text>
    <text x="${barLength + 10}" y="6" font-family="Arial, sans-serif" font-size="9" fill="#718096">1:${scale}</text>
  </g>
`;
}

/**
 * Generate empty plan placeholder
 */
function generateEmptyPlan(opts: MassPlanOptions): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <rect width="${opts.width}" height="${opts.height}" fill="#f7fafc"/>
  <text x="${opts.width / 2}" y="${opts.height / 2}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#a0aec0">Aucune parcelle sélectionnée</text>
</svg>`;
}

/**
 * Export mass plan as PNG data URL
 */
export function massPlanToPNG(svg: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 800;
            canvas.height = 600;
            const ctx = canvas.getContext('2d');

            if (!ctx) {
                reject(new Error('Failed to get canvas context'));
                return;
            }

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);

            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/png'));
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to load SVG'));
        };

        img.src = url;
    });
}
