/**
 * DPC3 - Plan de Coupe (Section Plan) Generator
 * Generates SVG section view of the construction project
 */

import type { ProjectDefinition, RoofType } from '@/types';

export interface SectionPlanOptions {
    width: number; // SVG width in pixels
    height: number; // SVG height in pixels
    scale: number; // Scale factor (e.g., 1:100 = 100)
    showDimensions: boolean;
    showGround: boolean;
    title?: string;
}

const DEFAULT_OPTIONS: SectionPlanOptions = {
    width: 800,
    height: 500,
    scale: 100,
    showDimensions: true,
    showGround: true,
    title: 'PLAN DE COUPE - DPC3',
};

/**
 * Generate an SVG section plan (plan de coupe) for a project
 */
export function generateSectionPlan(
    project: ProjectDefinition,
    options: Partial<SectionPlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    // Calculate pixel dimensions from meters
    const pixelsPerMeter = opts.width / (project.length * 1.5); // Leave margin
    const buildingWidth = project.length * pixelsPerMeter;
    const buildingHeight = project.height * pixelsPerMeter;
    const floorOffset = project.floorHeight * pixelsPerMeter;

    // Calculate heights
    const heightGouttereau = project.heightGouttereau || project.height * 0.7;
    const guttereauHeight = heightGouttereau * pixelsPerMeter;

    // Positioning
    const groundY = opts.height - 80;
    const buildingLeft = (opts.width - buildingWidth) / 2;
    const buildingRight = buildingLeft + buildingWidth;

    // Start SVG
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <defs>
    <pattern id="ground-hatch" patternUnits="userSpaceOnUse" width="8" height="8">
      <path d="M0,8 L8,0" stroke="#8B7355" stroke-width="1"/>
    </pattern>
    <pattern id="roof-hatch" patternUnits="userSpaceOnUse" width="10" height="10">
      <path d="M0,0 L10,10 M10,0 L0,10" stroke="#4a5568" stroke-width="0.5"/>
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

  <!-- Title -->
  <text x="${opts.width / 2}" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#1a202c">${opts.title || 'PLAN DE COUPE - DPC3'}</text>
`;

    // Draw ground
    if (opts.showGround) {
        svg += `
  <!-- Ground -->
  <rect x="0" y="${groundY}" width="${opts.width}" height="50" fill="url(#ground-hatch)"/>
  <line x1="0" y1="${groundY}" x2="${opts.width}" y2="${groundY}" stroke="#5D4E37" stroke-width="3"/>
  <text x="30" y="${groundY + 30}" font-family="Arial, sans-serif" font-size="12" fill="#5D4E37">TERRAIN NATUREL</text>
`;
    }

    // Draw building shape based on roof type
    const roofPath = generateRoofPath(
        project.roofType,
        buildingLeft,
        buildingRight,
        groundY - floorOffset,
        buildingHeight,
        guttereauHeight
    );

    // Building walls
    svg += `
  <!-- Building -->
  <path d="${roofPath}" fill="#f7fafc" stroke="#2d3748" stroke-width="2"/>
`;

    // Draw floor line if elevated
    if (floorOffset > 0) {
        svg += `
  <!-- Floor -->
  <rect x="${buildingLeft}" y="${groundY - floorOffset}" width="${buildingWidth}" height="${floorOffset}" fill="#e2e8f0" stroke="#2d3748" stroke-width="1"/>
  <text x="${buildingLeft + 10}" y="${groundY - floorOffset / 2 + 4}" font-family="Arial, sans-serif" font-size="10" fill="#4a5568">Plancher</text>
`;
    }

    // Dimensions
    if (opts.showDimensions) {
        // Total height dimension (right side)
        const dimX = buildingRight + 50;
        svg += `
  <!-- Total Height Dimension -->
  <line x1="${dimX}" y1="${groundY}" x2="${dimX}" y2="${groundY - buildingHeight - floorOffset}" stroke="#2563eb" stroke-width="1.5" marker-start="url(#arrow-start)" marker-end="url(#arrow)"/>
  <line x1="${buildingRight + 10}" y1="${groundY}" x2="${dimX + 10}" y2="${groundY}" stroke="#2563eb" stroke-width="0.5"/>
  <line x1="${buildingRight + 10}" y1="${groundY - buildingHeight - floorOffset}" x2="${dimX + 10}" y2="${groundY - buildingHeight - floorOffset}" stroke="#2563eb" stroke-width="0.5"/>
  <text x="${dimX + 15}" y="${groundY - (buildingHeight + floorOffset) / 2}" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#2563eb">${project.height.toFixed(2)} m</text>
  <text x="${dimX + 15}" y="${groundY - (buildingHeight + floorOffset) / 2 + 14}" font-family="Arial, sans-serif" font-size="10" fill="#2563eb">(Hauteur totale)</text>
`;

        // Gouttereau height (left side)
        const dimLeftX = buildingLeft - 50;
        svg += `
  <!-- Gouttereau Height Dimension -->
  <line x1="${dimLeftX}" y1="${groundY - floorOffset}" x2="${dimLeftX}" y2="${groundY - floorOffset - guttereauHeight}" stroke="#16a34a" stroke-width="1.5" marker-start="url(#arrow-start)" marker-end="url(#arrow)"/>
  <line x1="${dimLeftX - 10}" y1="${groundY - floorOffset}" x2="${buildingLeft - 10}" y2="${groundY - floorOffset}" stroke="#16a34a" stroke-width="0.5"/>
  <line x1="${dimLeftX - 10}" y1="${groundY - floorOffset - guttereauHeight}" x2="${buildingLeft - 10}" y2="${groundY - floorOffset - guttereauHeight}" stroke="#16a34a" stroke-width="0.5"/>
  <text x="${dimLeftX - 15}" y="${groundY - floorOffset - guttereauHeight / 2}" text-anchor="end" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#16a34a">${heightGouttereau.toFixed(2)} m</text>
  <text x="${dimLeftX - 15}" y="${groundY - floorOffset - guttereauHeight / 2 + 14}" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#16a34a">(H. gouttereau)</text>
`;

        // Width dimension (bottom)
        const dimY = groundY + 40;
        svg += `
  <!-- Width Dimension -->
  <line x1="${buildingLeft}" y1="${dimY}" x2="${buildingRight}" y2="${dimY}" stroke="#dc2626" stroke-width="1.5" marker-start="url(#arrow-start)" marker-end="url(#arrow)"/>
  <line x1="${buildingLeft}" y1="${groundY + 10}" x2="${buildingLeft}" y2="${dimY + 10}" stroke="#dc2626" stroke-width="0.5"/>
  <line x1="${buildingRight}" y1="${groundY + 10}" x2="${buildingRight}" y2="${dimY + 10}" stroke="#dc2626" stroke-width="0.5"/>
  <text x="${(buildingLeft + buildingRight) / 2}" y="${dimY - 5}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#dc2626">${project.length.toFixed(2)} m</text>
`;

        // Floor height if exists
        if (floorOffset > 0) {
            svg += `
  <!-- Floor Height -->
  <text x="${buildingRight + 15}" y="${groundY - floorOffset / 2 + 4}" font-family="Arial, sans-serif" font-size="11" fill="#4a5568">${project.floorHeight.toFixed(2)} m (plancher)</text>
`;
        }
    }

    // Scale indicator
    svg += `
  <!-- Scale -->
  <text x="${opts.width - 20}" y="${opts.height - 20}" text-anchor="end" font-family="Arial, sans-serif" font-size="12" fill="#718096">Echelle 1:${opts.scale}</text>
`;

    // Legend
    svg += `
  <!-- Legend -->
  <rect x="20" y="${opts.height - 70}" width="150" height="50" fill="#f7fafc" stroke="#e2e8f0" rx="4"/>
  <text x="30" y="${opts.height - 52}" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#1a202c">LEGENDE</text>
  <line x1="30" y1="${opts.height - 40}" x2="50" y2="${opts.height - 40}" stroke="#2563eb" stroke-width="2"/>
  <text x="55" y="${opts.height - 36}" font-family="Arial, sans-serif" font-size="9" fill="#4a5568">Hauteur totale</text>
  <line x1="30" y1="${opts.height - 28}" x2="50" y2="${opts.height - 28}" stroke="#16a34a" stroke-width="2"/>
  <text x="55" y="${opts.height - 24}" font-family="Arial, sans-serif" font-size="9" fill="#4a5568">Hauteur gouttereau</text>
`;

    svg += '\n</svg>';

    return svg;
}

/**
 * Generate roof path based on roof type
 */
function generateRoofPath(
    roofType: RoofType,
    left: number,
    right: number,
    groundY: number,
    totalHeight: number,
    guttereauHeight: number
): string {
    const width = right - left;
    const wallTop = groundY - guttereauHeight;
    const roofTop = groundY - totalHeight;
    const center = left + width / 2;

    switch (roofType) {
        case 'flat':
            // Flat roof - simple rectangle
            return `M ${left} ${groundY} L ${left} ${roofTop} L ${right} ${roofTop} L ${right} ${groundY} Z`;

        case 'gable':
            // 2-slope gable roof
            return `M ${left} ${groundY} L ${left} ${wallTop} L ${center} ${roofTop} L ${right} ${wallTop} L ${right} ${groundY} Z`;

        case 'shed':
            // Single slope (appentis)
            return `M ${left} ${groundY} L ${left} ${roofTop} L ${right} ${wallTop} L ${right} ${groundY} Z`;

        case 'hip':
            // 4-slope hip roof (simplified as gable in section view)
            return `M ${left} ${groundY} L ${left} ${wallTop} L ${center} ${roofTop} L ${right} ${wallTop} L ${right} ${groundY} Z`;

        case 'mansard':
            // Mansard roof
            const breakPoint = guttereauHeight + (totalHeight - guttereauHeight) * 0.3;
            const breakY = groundY - breakPoint;
            const inset = width * 0.15;
            return `M ${left} ${groundY} L ${left} ${wallTop} L ${left + inset} ${breakY} L ${left + inset} ${roofTop} L ${right - inset} ${roofTop} L ${right - inset} ${breakY} L ${right} ${wallTop} L ${right} ${groundY} Z`;

        default:
            return `M ${left} ${groundY} L ${left} ${roofTop} L ${right} ${roofTop} L ${right} ${groundY} Z`;
    }
}

/**
 * Export section plan as PNG data URL
 */
export function sectionPlanToPNG(svg: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 800;
            canvas.height = 500;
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
