/**
 * DPC4 - Plan des Façades (Facade Plan) Generator
 * Generates SVG views of all 4 facades (N, S, E, W)
 */

import type { ProjectDefinition, RoofType } from '@/types';

export interface FacadePlanOptions {
    width: number;
    height: number;
    scale: number;
    showDimensions: boolean;
    showMaterials: boolean;
}

const DEFAULT_OPTIONS: FacadePlanOptions = {
    width: 400,
    height: 300,
    scale: 100,
    showDimensions: true,
    showMaterials: true,
};

type FacadeDirection = 'north' | 'south' | 'east' | 'west';

const DIRECTION_LABELS: Record<FacadeDirection, string> = {
    north: 'FAÇADE NORD',
    south: 'FAÇADE SUD',
    east: 'FAÇADE EST',
    west: 'FAÇADE OUEST',
};

/**
 * Generate a single facade SVG
 */
export function generateFacade(
    project: ProjectDefinition,
    direction: FacadeDirection,
    options: Partial<FacadePlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    // Determine facade dimensions based on direction
    const isNorthSouth = direction === 'north' || direction === 'south';
    const facadeWidth = isNorthSouth ? project.width : project.length;
    const facadeHeight = project.height;
    const heightGouttereau = project.heightGouttereau || project.height * 0.7;

    // Calculate scale
    const maxDimension = Math.max(facadeWidth, facadeHeight);
    const pixelsPerMeter = Math.min(
        (opts.width - 100) / facadeWidth,
        (opts.height - 120) / facadeHeight
    );

    const buildingWidth = facadeWidth * pixelsPerMeter;
    const buildingHeight = facadeHeight * pixelsPerMeter;
    const guttereauHeight = heightGouttereau * pixelsPerMeter;

    // Positioning
    const groundY = opts.height - 60;
    const buildingLeft = (opts.width - buildingWidth) / 2;
    const buildingRight = buildingLeft + buildingWidth;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}">
  <defs>
    <pattern id="wall-pattern-${direction}" patternUnits="userSpaceOnUse" width="20" height="20">
      <rect width="20" height="20" fill="#f5f5f4"/>
      <rect x="0" y="0" width="10" height="10" fill="#e7e5e4"/>
      <rect x="10" y="10" width="10" height="10" fill="#e7e5e4"/>
    </pattern>
    <pattern id="roof-pattern-${direction}" patternUnits="userSpaceOnUse" width="15" height="8">
      <rect width="15" height="8" fill="#78716c"/>
      <path d="M0,8 Q7.5,0 15,8" stroke="#57534e" fill="none" stroke-width="1"/>
    </pattern>
  </defs>

  <!-- Background -->
  <rect width="${opts.width}" height="${opts.height}" fill="#ffffff"/>

  <!-- Title -->
  <text x="${opts.width / 2}" y="25" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#1a202c">${DIRECTION_LABELS[direction]}</text>

  <!-- Ground line -->
  <line x1="20" y1="${groundY}" x2="${opts.width - 20}" y2="${groundY}" stroke="#57534e" stroke-width="3"/>
  <text x="30" y="${groundY + 20}" font-family="Arial, sans-serif" font-size="10" fill="#78716c">TN</text>
`;

    // Draw building based on roof type
    svg += drawFacadeBuilding(
        project.roofType,
        buildingLeft,
        buildingRight,
        groundY,
        buildingHeight,
        guttereauHeight,
        direction
    );

    // Draw openings (windows/doors) on main facades
    if (isNorthSouth) {
        svg += drawOpenings(buildingLeft, buildingRight, groundY, guttereauHeight, 'main');
    } else {
        svg += drawOpenings(buildingLeft, buildingRight, groundY, guttereauHeight, 'side');
    }

    // Dimensions
    if (opts.showDimensions) {
        // Width dimension (bottom)
        svg += `
  <!-- Width -->
  <line x1="${buildingLeft}" y1="${groundY + 25}" x2="${buildingRight}" y2="${groundY + 25}" stroke="#2563eb" stroke-width="1.5"/>
  <line x1="${buildingLeft}" y1="${groundY + 5}" x2="${buildingLeft}" y2="${groundY + 35}" stroke="#2563eb" stroke-width="0.5"/>
  <line x1="${buildingRight}" y1="${groundY + 5}" x2="${buildingRight}" y2="${groundY + 35}" stroke="#2563eb" stroke-width="0.5"/>
  <text x="${(buildingLeft + buildingRight) / 2}" y="${groundY + 40}" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#2563eb">${facadeWidth.toFixed(2)} m</text>
`;

        // Height dimension (right)
        const dimX = buildingRight + 30;
        svg += `
  <!-- Total Height -->
  <line x1="${dimX}" y1="${groundY}" x2="${dimX}" y2="${groundY - buildingHeight}" stroke="#dc2626" stroke-width="1.5"/>
  <line x1="${buildingRight + 10}" y1="${groundY}" x2="${dimX + 10}" y2="${groundY}" stroke="#dc2626" stroke-width="0.5"/>
  <line x1="${buildingRight + 10}" y1="${groundY - buildingHeight}" x2="${dimX + 10}" y2="${groundY - buildingHeight}" stroke="#dc2626" stroke-width="0.5"/>
  <text x="${dimX + 15}" y="${groundY - buildingHeight / 2}" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#dc2626">${facadeHeight.toFixed(2)} m</text>
`;

        // Gouttereau height (left) if applicable
        if (project.roofType !== 'flat' && heightGouttereau < facadeHeight) {
            const dimLeftX = buildingLeft - 30;
            svg += `
  <!-- Gouttereau Height -->
  <line x1="${dimLeftX}" y1="${groundY}" x2="${dimLeftX}" y2="${groundY - guttereauHeight}" stroke="#16a34a" stroke-width="1.5"/>
  <line x1="${dimLeftX - 10}" y1="${groundY}" x2="${buildingLeft - 10}" y2="${groundY}" stroke="#16a34a" stroke-width="0.5"/>
  <line x1="${dimLeftX - 10}" y1="${groundY - guttereauHeight}" x2="${buildingLeft - 10}" y2="${groundY - guttereauHeight}" stroke="#16a34a" stroke-width="0.5"/>
  <text x="${dimLeftX - 15}" y="${groundY - guttereauHeight / 2}" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#16a34a">${heightGouttereau.toFixed(2)} m</text>
`;
        }
    }

    // Materials legend
    if (opts.showMaterials && project.materials) {
        svg += `
  <!-- Materials -->
  <text x="20" y="${opts.height - 25}" font-family="Arial, sans-serif" font-size="9" fill="#78716c">Façade: ${project.materials.facade} | Toiture: ${project.materials.roof}</text>
`;
    }

    // Scale
    svg += `
  <text x="${opts.width - 20}" y="${opts.height - 10}" text-anchor="end" font-family="Arial, sans-serif" font-size="9" fill="#a1a1aa">Échelle 1:${opts.scale}</text>
`;

    svg += '\n</svg>';
    return svg;
}

/**
 * Draw facade building shape based on roof type
 */
function drawFacadeBuilding(
    roofType: RoofType,
    left: number,
    right: number,
    groundY: number,
    totalHeight: number,
    guttereauHeight: number,
    direction: FacadeDirection
): string {
    const width = right - left;
    const wallTop = groundY - guttereauHeight;
    const roofTop = groundY - totalHeight;
    const center = left + width / 2;

    // Wall
    let svg = `
  <!-- Wall -->
  <rect x="${left}" y="${wallTop}" width="${width}" height="${guttereauHeight}" fill="url(#wall-pattern-${direction})" stroke="#57534e" stroke-width="2"/>
`;

    // Roof based on type
    switch (roofType) {
        case 'flat':
            svg += `
  <!-- Flat Roof -->
  <rect x="${left - 5}" y="${roofTop}" width="${width + 10}" height="10" fill="#78716c" stroke="#57534e" stroke-width="1"/>
`;
            break;

        case 'gable':
            svg += `
  <!-- Gable Roof -->
  <polygon points="${left - 10},${wallTop} ${center},${roofTop} ${right + 10},${wallTop}" fill="url(#roof-pattern-${direction})" stroke="#57534e" stroke-width="2"/>
`;
            break;

        case 'shed':
            svg += `
  <!-- Shed Roof -->
  <polygon points="${left - 10},${roofTop} ${right + 10},${wallTop} ${right + 10},${wallTop + 5} ${left - 10},${roofTop + 5}" fill="url(#roof-pattern-${direction})" stroke="#57534e" stroke-width="2"/>
`;
            break;

        case 'hip':
            // Hip roof looks like gable from front, slightly different from side
            svg += `
  <!-- Hip Roof -->
  <polygon points="${left - 10},${wallTop} ${center},${roofTop} ${right + 10},${wallTop}" fill="url(#roof-pattern-${direction})" stroke="#57534e" stroke-width="2"/>
`;
            break;

        case 'mansard':
            const breakY = wallTop - (totalHeight - guttereauHeight) * 0.4;
            const inset = width * 0.1;
            svg += `
  <!-- Mansard Roof -->
  <polygon points="${left - 5},${wallTop} ${left + inset},${breakY} ${right - inset},${breakY} ${right + 5},${wallTop}" fill="url(#roof-pattern-${direction})" stroke="#57534e" stroke-width="2"/>
  <rect x="${left + inset}" y="${roofTop}" width="${width - inset * 2}" height="${breakY - roofTop}" fill="#a1a1aa" stroke="#57534e" stroke-width="1"/>
`;
            break;
    }

    return svg;
}

/**
 * Draw windows and doors
 */
function drawOpenings(
    left: number,
    right: number,
    groundY: number,
    wallHeight: number,
    type: 'main' | 'side'
): string {
    const width = right - left;
    let svg = '';

    if (type === 'main' && width > 80) {
        // Main facade: door + window(s)
        const doorWidth = Math.min(30, width * 0.2);
        const doorHeight = wallHeight * 0.7;
        const doorX = left + width * 0.3 - doorWidth / 2;

        svg += `
  <!-- Door -->
  <rect x="${doorX}" y="${groundY - doorHeight}" width="${doorWidth}" height="${doorHeight}" fill="#44403c" stroke="#292524" stroke-width="2"/>
  <circle cx="${doorX + doorWidth - 8}" cy="${groundY - doorHeight / 2}" r="3" fill="#a8a29e"/>
`;

        // Window
        if (width > 120) {
            const windowWidth = Math.min(35, width * 0.25);
            const windowHeight = wallHeight * 0.4;
            const windowX = left + width * 0.7 - windowWidth / 2;
            const windowY = groundY - wallHeight * 0.7;

            svg += `
  <!-- Window -->
  <rect x="${windowX}" y="${windowY}" width="${windowWidth}" height="${windowHeight}" fill="#bfdbfe" stroke="#1e40af" stroke-width="2"/>
  <line x1="${windowX + windowWidth / 2}" y1="${windowY}" x2="${windowX + windowWidth / 2}" y2="${windowY + windowHeight}" stroke="#1e40af" stroke-width="1"/>
  <line x1="${windowX}" y1="${windowY + windowHeight / 2}" x2="${windowX + windowWidth}" y2="${windowY + windowHeight / 2}" stroke="#1e40af" stroke-width="1"/>
`;
        }
    } else if (type === 'side' && width > 60) {
        // Side facade: small window
        const windowWidth = Math.min(25, width * 0.3);
        const windowHeight = wallHeight * 0.35;
        const windowX = left + width / 2 - windowWidth / 2;
        const windowY = groundY - wallHeight * 0.65;

        svg += `
  <!-- Side Window -->
  <rect x="${windowX}" y="${windowY}" width="${windowWidth}" height="${windowHeight}" fill="#bfdbfe" stroke="#1e40af" stroke-width="2"/>
  <line x1="${windowX + windowWidth / 2}" y1="${windowY}" x2="${windowX + windowWidth / 2}" y2="${windowY + windowHeight}" stroke="#1e40af" stroke-width="1"/>
`;
    }

    return svg;
}

/**
 * Generate all 4 facades as a combined SVG
 */
export function generateAllFacades(
    project: ProjectDefinition,
    options: Partial<FacadePlanOptions> = {}
): string {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const singleWidth = opts.width;
    const singleHeight = opts.height;
    const totalWidth = singleWidth * 2 + 40;
    const totalHeight = singleHeight * 2 + 80;

    const northSvg = generateFacade(project, 'north', opts);
    const southSvg = generateFacade(project, 'south', opts);
    const eastSvg = generateFacade(project, 'east', opts);
    const westSvg = generateFacade(project, 'west', opts);

    // Extract inner content (remove svg wrapper)
    const extractContent = (svg: string) => {
        return svg.replace(/<\?xml[^?]*\?>/g, '')
            .replace(/<svg[^>]*>/g, '')
            .replace(/<\/svg>/g, '');
    };

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}">
  <!-- Background -->
  <rect width="${totalWidth}" height="${totalHeight}" fill="#ffffff"/>

  <!-- Title -->
  <text x="${totalWidth / 2}" y="30" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#1a202c">PLAN DES FAÇADES - DPC4</text>
  <text x="${totalWidth / 2}" y="50" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#71717a">${project.name || 'Projet'}</text>

  <!-- North -->
  <g transform="translate(20, 60)">
    ${extractContent(northSvg)}
  </g>

  <!-- South -->
  <g transform="translate(${singleWidth + 20}, 60)">
    ${extractContent(southSvg)}
  </g>

  <!-- East -->
  <g transform="translate(20, ${singleHeight + 70})">
    ${extractContent(eastSvg)}
  </g>

  <!-- West -->
  <g transform="translate(${singleWidth + 20}, ${singleHeight + 70})">
    ${extractContent(westSvg)}
  </g>

  <!-- Scale and info -->
  <text x="${totalWidth - 20}" y="${totalHeight - 15}" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#71717a">Échelle 1:${opts.scale}</text>
</svg>`;
}

/**
 * Export facade plan as PNG
 */
export function facadePlanToPNG(svg: string, width = 840, height = 680): Promise<string> {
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