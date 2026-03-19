/**
 * DPC1 - Plan de Situation Generator
 * Generates situation plans at two scales (1:2000 and 1:25000)
 * Uses map tiles from IGN Géoplateforme
 */

import type { Parcel, Coordinate } from '@/types';

export interface SituationPlanOptions {
    width: number;
    height: number;
    scale: '1:2000' | '1:25000';
    showParcelOutline: boolean;
    showNorthArrow: boolean;
    showScaleBar: boolean;
    showLegend: boolean;
}

const DEFAULT_OPTIONS: SituationPlanOptions = {
    width: 800,
    height: 600,
    scale: '1:2000',
    showParcelOutline: true,
    showNorthArrow: true,
    showScaleBar: true,
    showLegend: true,
};

// Zoom levels for different scales
const SCALE_ZOOM: Record<string, number> = {
    '1:2000': 17,
    '1:25000': 14,
};

/**
 * Generate a situation plan SVG with map background
 * Note: This generates a placeholder SVG. In production, you would
 * capture the actual OpenLayers map canvas.
 */
export function generateSituationPlanSVG(
    parcels: Parcel[],
    options: Partial<SituationPlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    if (parcels.length === 0) {
        return generateEmptyPlanSVG(opts);
    }

    // Calculate bounding box of all parcels
    const bounds = calculateParcelsBounds(parcels);
    const center = [
        (bounds.minX + bounds.maxX) / 2,
        (bounds.minY + bounds.maxY) / 2,
    ] as Coordinate;

    // Determine scale factor based on selected scale
    const metersPerPixel = opts.scale === '1:2000' ? 0.5 : 6.25;
    const viewWidth = opts.width * metersPerPixel;
    const viewHeight = opts.height * metersPerPixel;

    // Create SVG
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <defs>
    <pattern id="grid-pattern" patternUnits="userSpaceOnUse" width="50" height="50">
      <rect width="50" height="50" fill="#f8fafc"/>
      <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e2e8f0" stroke-width="1"/>
    </pattern>
    <marker id="north-arrow" viewBox="0 0 10 10" refX="5" refY="10" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M5,0 L10,10 L5,7 L0,10 Z" fill="#1a202c"/>
    </marker>
  </defs>

  <!-- Background (simulated map) -->
  <rect width="${opts.width}" height="${opts.height}" fill="url(#grid-pattern)"/>

  <!-- Title bar -->
  <rect x="0" y="0" width="${opts.width}" height="50" fill="#1e40af"/>
  <text x="${opts.width / 2}" y="32" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="white">PLAN DE SITUATION - DPC1</text>
`;

    // Draw parcel outlines
    if (opts.showParcelOutline) {
        svg += drawParcelsOnSVG(parcels, opts, center, metersPerPixel);
    }

    // Add parcel marker (red dot at center)
    const centerX = opts.width / 2;
    const centerY = opts.height / 2;
    svg += `
  <!-- Parcel marker -->
  <circle cx="${centerX}" cy="${centerY}" r="8" fill="#dc2626" stroke="white" stroke-width="2"/>
  <circle cx="${centerX}" cy="${centerY}" r="15" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="5,3"/>
`;

    // North arrow
    if (opts.showNorthArrow) {
        svg += `
  <!-- North Arrow -->
  <g transform="translate(${opts.width - 60}, 80)">
    <circle cx="20" cy="20" r="25" fill="white" stroke="#1a202c" stroke-width="2"/>
    <line x1="20" y1="35" x2="20" y2="5" stroke="#1a202c" stroke-width="3" marker-end="url(#north-arrow)"/>
    <text x="20" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#1a202c">N</text>
  </g>
`;
    }

    // Scale bar
    if (opts.showScaleBar) {
        const scaleBarLength = opts.scale === '1:2000' ? 100 : 200; // meters
        const scaleBarPixels = scaleBarLength / metersPerPixel;
        svg += `
  <!-- Scale bar -->
  <g transform="translate(20, ${opts.height - 60})">
    <rect x="0" y="0" width="${scaleBarPixels}" height="10" fill="#1a202c"/>
    <rect x="0" y="0" width="${scaleBarPixels / 2}" height="10" fill="white" stroke="#1a202c" stroke-width="1"/>
    <rect x="${scaleBarPixels / 2}" y="0" width="${scaleBarPixels / 2}" height="10" fill="#1a202c"/>
    <text x="0" y="25" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">0</text>
    <text x="${scaleBarPixels / 2}" y="25" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${scaleBarLength / 2}m</text>
    <text x="${scaleBarPixels}" y="25" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${scaleBarLength}m</text>
    <text x="${scaleBarPixels / 2}" y="40" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#1a202c">Échelle ${opts.scale}</text>
  </g>
`;
    }

    // Legend
    if (opts.showLegend) {
        const primaryParcel = parcels[0];
        svg += `
  <!-- Legend -->
  <g transform="translate(20, 70)">
    <rect x="0" y="0" width="220" height="${60 + parcels.length * 18}" fill="white" stroke="#cbd5e1" stroke-width="1" rx="4"/>
    <text x="10" y="20" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#1a202c">Parcelle(s) :</text>
    ${parcels.map((p, i) => `
    <text x="20" y="${38 + i * 18}" font-family="Arial, sans-serif" font-size="10" fill="#475569">• ${p.reference} (${p.surface} m²)</text>
    `).join('')}
    <text x="10" y="${50 + parcels.length * 18}" font-family="Arial, sans-serif" font-size="10" fill="#475569">Commune: ${primaryParcel.commune}</text>
  </g>
`;
    }

    // Footer info
    svg += `
  <!-- Footer -->
  <rect x="0" y="${opts.height - 25}" width="${opts.width}" height="25" fill="#f1f5f9"/>
  <text x="10" y="${opts.height - 8}" font-family="Arial, sans-serif" font-size="9" fill="#64748b">Document généré automatiquement - POC CERFA</text>
  <text x="${opts.width - 10}" y="${opts.height - 8}" text-anchor="end" font-family="Arial, sans-serif" font-size="9" fill="#64748b">${new Date().toLocaleDateString('fr-FR')}</text>
`;

    svg += '\n</svg>';
    return svg;
}

/**
 * Draw parcels on the SVG
 */
function drawParcelsOnSVG(
    parcels: Parcel[],
    opts: SituationPlanOptions,
    center: Coordinate,
    metersPerPixel: number
): string {
    let svg = '\n  <!-- Parcels -->\n';

    parcels.forEach((parcel, index) => {
        if (!parcel.geometry?.coordinates?.[0]) return;

        const coords = parcel.geometry.coordinates[0];
        const points = coords.map(([lon, lat]) => {
            // Convert to pixel coordinates relative to center
            // Note: This is a simplified conversion, real implementation would use proper projection
            const dx = (lon - center[0]) * 111320 * Math.cos(center[1] * Math.PI / 180);
            const dy = (lat - center[1]) * 110540;
            const px = opts.width / 2 + dx / metersPerPixel;
            const py = opts.height / 2 - dy / metersPerPixel;
            return `${px},${py}`;
        }).join(' ');

        const color = index === 0 ? '#dc2626' : '#f97316';
        svg += `  <polygon points="${points}" fill="${color}" fill-opacity="0.2" stroke="${color}" stroke-width="2" stroke-dasharray="${index === 0 ? 'none' : '5,3'}"/>\n`;
    });

    return svg;
}

/**
 * Calculate bounding box of all parcels
 */
function calculateParcelsBounds(parcels: Parcel[]): {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
} {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    parcels.forEach(parcel => {
        if (parcel.center) {
            minX = Math.min(minX, parcel.center[0]);
            maxX = Math.max(maxX, parcel.center[0]);
            minY = Math.min(minY, parcel.center[1]);
            maxY = Math.max(maxY, parcel.center[1]);
        }
        if (parcel.geometry?.coordinates?.[0]) {
            parcel.geometry.coordinates[0].forEach(([lon, lat]) => {
                minX = Math.min(minX, lon);
                maxX = Math.max(maxX, lon);
                minY = Math.min(minY, lat);
                maxY = Math.max(maxY, lat);
            });
        }
    });

    return { minX, maxX, minY, maxY };
}

/**
 * Generate empty plan when no parcels selected
 */
function generateEmptyPlanSVG(opts: SituationPlanOptions): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <rect width="${opts.width}" height="${opts.height}" fill="#f8fafc"/>
  <text x="${opts.width / 2}" y="${opts.height / 2}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#94a3b8">Aucune parcelle sélectionnée</text>
</svg>`;
}

/**
 * Capture OpenLayers map canvas as PNG data URL
 * This should be called from the Vue component with access to the map instance
 */
export async function captureMapAsImage(
    mapElement: HTMLElement,
    options: { width?: number; height?: number } = {}
): Promise<string> {
    return new Promise((resolve, reject) => {
        const canvas = mapElement.querySelector('canvas');
        if (!canvas) {
            reject(new Error('Map canvas not found'));
            return;
        }

        try {
            const dataUrl = canvas.toDataURL('image/png');
            resolve(dataUrl);
        } catch (e) {
            reject(new Error('Failed to capture map canvas'));
        }
    });
}

/**
 * Generate situation plan with actual map capture
 * Returns SVG with embedded map image
 */
export function generateSituationPlanWithMap(
    mapImageDataUrl: string,
    parcels: Parcel[],
    options: Partial<SituationPlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <defs>
    <marker id="north-arrow-map" viewBox="0 0 10 10" refX="5" refY="10" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M5,0 L10,10 L5,7 L0,10 Z" fill="#1a202c"/>
    </marker>
  </defs>

  <!-- Map background -->
  <image xlink:href="${mapImageDataUrl}" x="0" y="50" width="${opts.width}" height="${opts.height - 75}" preserveAspectRatio="xMidYMid slice"/>

  <!-- Title bar -->
  <rect x="0" y="0" width="${opts.width}" height="50" fill="#1e40af"/>
  <text x="${opts.width / 2}" y="32" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="white">PLAN DE SITUATION - DPC1 (${opts.scale})</text>
`;

    // Parcel marker at center
    const centerX = opts.width / 2;
    const centerY = (opts.height - 25) / 2 + 25;
    svg += `
  <!-- Parcel marker -->
  <circle cx="${centerX}" cy="${centerY}" r="10" fill="#dc2626" stroke="white" stroke-width="3"/>
  <circle cx="${centerX}" cy="${centerY}" r="20" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="8,4"/>
`;

    // North arrow
    if (opts.showNorthArrow) {
        svg += `
  <!-- North Arrow -->
  <g transform="translate(${opts.width - 60}, 70)">
    <circle cx="20" cy="20" r="25" fill="white" stroke="#1a202c" stroke-width="2"/>
    <line x1="20" y1="35" x2="20" y2="5" stroke="#1a202c" stroke-width="3" marker-end="url(#north-arrow-map)"/>
    <text x="20" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#1a202c">N</text>
  </g>
`;
    }

    // Scale bar
    if (opts.showScaleBar) {
        const metersPerPixel = opts.scale === '1:2000' ? 0.5 : 6.25;
        const scaleBarLength = opts.scale === '1:2000' ? 100 : 500;
        const scaleBarPixels = scaleBarLength / metersPerPixel;
        svg += `
  <!-- Scale bar -->
  <g transform="translate(20, ${opts.height - 80})">
    <rect x="-5" y="-10" width="${scaleBarPixels + 10}" height="50" fill="white" fill-opacity="0.9" rx="4"/>
    <rect x="0" y="0" width="${scaleBarPixels}" height="10" fill="#1a202c"/>
    <rect x="0" y="0" width="${scaleBarPixels / 2}" height="10" fill="white" stroke="#1a202c" stroke-width="1"/>
    <text x="0" y="25" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">0</text>
    <text x="${scaleBarPixels / 2}" y="25" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${scaleBarLength / 2}m</text>
    <text x="${scaleBarPixels}" y="25" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#1a202c">${scaleBarLength}m</text>
    <text x="${scaleBarPixels / 2}" y="38" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#1a202c">Échelle ${opts.scale}</text>
  </g>
`;
    }

    // Legend
    if (opts.showLegend && parcels.length > 0) {
        const primaryParcel = parcels[0];
        svg += `
  <!-- Legend -->
  <g transform="translate(20, 70)">
    <rect x="0" y="0" width="200" height="${50 + parcels.length * 16}" fill="white" fill-opacity="0.95" stroke="#cbd5e1" stroke-width="1" rx="4"/>
    <text x="10" y="18" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#1a202c">Parcelle(s) concernée(s) :</text>
    ${parcels.map((p, i) => `
    <text x="15" y="${34 + i * 16}" font-family="Arial, sans-serif" font-size="9" fill="#475569">• ${p.reference}</text>
    `).join('')}
    <text x="10" y="${42 + parcels.length * 16}" font-family="Arial, sans-serif" font-size="9" fill="#64748b">${primaryParcel.commune}</text>
  </g>
`;
    }

    // Footer
    svg += `
  <!-- Footer -->
  <rect x="0" y="${opts.height - 25}" width="${opts.width}" height="25" fill="#f1f5f9"/>
  <text x="10" y="${opts.height - 8}" font-family="Arial, sans-serif" font-size="9" fill="#64748b">Plan de situation - Déclaration préalable</text>
  <text x="${opts.width - 10}" y="${opts.height - 8}" text-anchor="end" font-family="Arial, sans-serif" font-size="9" fill="#64748b">${new Date().toLocaleDateString('fr-FR')}</text>
`;

    svg += '\n</svg>';
    return svg;
}

/**
 * Export situation plan as PNG
 */
export function situationPlanToPNG(svg: string, width = 800, height = 600): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');

            if (!ctx) {
                reject(new Error('Failed to get canvas context'));
                return;
            }

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, width, height);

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
