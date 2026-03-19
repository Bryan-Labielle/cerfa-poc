import type { ComputedRef, Ref } from 'vue';
import { computed, ref } from 'vue';
import type { Declaration } from '@/types';
import { generateSituationPlanSVG, situationPlanToPNG } from '@/lib/svg/situationPlanGenerator';
import { generateMassPlan, massPlanToPNG } from '@/lib/svg/massPlanGenerator';
import { generateSectionPlan, sectionPlanToPNG } from '@/lib/svg/sectionPlanGenerator';
import { generateAllFacades, facadePlanToPNG } from '@/lib/svg/facadePlanGenerator';

export interface DocumentGenerationOptions {
    autoGenerate: boolean;
    includeScale1_2000: boolean;
    includeScale1_25000: boolean;
}

export type DocumentType = 'dpc1' | 'dpc1_25000' | 'dpc2' | 'dpc3' | 'dpc4';

export interface GeneratedDocument {
    type: DocumentType;
    title: string;
    description: string;
    status: 'pending' | 'generating' | 'ready' | 'error';
    svgContent?: string;
    pngDataUrl?: string;
    errorMessage?: string;
    lastGenerated?: Date;
}

const DOCUMENT_CONFIGS: Record<DocumentType, { title: string; description: string }> = {
    dpc1: {
        title: 'DPC1 - Plan de Situation (1:2000)',
        description: 'Plan de situation à l\'échelle 1:2000 montrant la localisation du terrain',
    },
    dpc1_25000: {
        title: 'DPC1 - Plan de Situation (1:25000)',
        description: 'Plan de situation à l\'échelle 1:25000 pour le contexte régional',
    },
    dpc2: {
        title: 'DPC2 - Plan de Masse',
        description: 'Plan de masse avec cotations, accès et implantation du projet',
    },
    dpc3: {
        title: 'DPC3 - Plan de Coupe',
        description: 'Coupe transversale montrant le profil du terrain et du projet',
    },
    dpc4: {
        title: 'DPC4 - Plan des Façades',
        description: 'Élévations des 4 façades (Nord, Sud, Est, Ouest)',
    },
};

export type UseDocumentGenerationReturn = {
    // State
    documents: Ref<Map<DocumentType, GeneratedDocument>>;
    isGenerating: Ref<boolean>;
    currentlyGenerating: Ref<DocumentType | null>;

    // Computed
    allDocuments: ComputedRef<GeneratedDocument[]>;
    readyDocuments: ComputedRef<GeneratedDocument[]>;
    hasAllRequiredDocuments: ComputedRef<boolean>;
    generationProgress: ComputedRef<number>;

    // Actions
    generateDocument: (type: DocumentType, declaration: Declaration) => Promise<void>;
    generateAllDocuments: (declaration: Declaration) => Promise<void>;
    regenerateDocument: (type: DocumentType, declaration: Declaration) => Promise<void>;
    downloadAsPNG: (type: DocumentType) => Promise<void>;
    downloadAsSVG: (type: DocumentType) => void;
    downloadAllAsZip: () => Promise<void>;
    getDocument: (type: DocumentType) => GeneratedDocument | undefined;
    resetDocuments: () => void;
};

export function useDocumentGeneration(): UseDocumentGenerationReturn {
    // State
    const documents = ref<Map<DocumentType, GeneratedDocument>>(new Map());
    const isGenerating = ref(false);
    const currentlyGenerating = ref<DocumentType | null>(null);

    // Initialize empty documents
    function initializeDocuments(): void {
        for (const [type, config] of Object.entries(DOCUMENT_CONFIGS)) {
            documents.value.set(type as DocumentType, {
                type: type as DocumentType,
                title: config.title,
                description: config.description,
                status: 'pending',
            });
        }
    }

    // Initialize on creation
    initializeDocuments();

    // Computed
    const allDocuments = computed(() => Array.from(documents.value.values()));

    const readyDocuments = computed(() =>
        allDocuments.value.filter((doc) => doc.status === 'ready')
    );

    const hasAllRequiredDocuments = computed(() => {
        const requiredTypes: DocumentType[] = ['dpc1', 'dpc2', 'dpc3', 'dpc4'];
        return requiredTypes.every(
            (type) => documents.value.get(type)?.status === 'ready'
        );
    });

    const generationProgress = computed(() => {
        const total = documents.value.size;
        const ready = readyDocuments.value.length;
        return total > 0 ? Math.round((ready / total) * 100) : 0;
    });

    // Document generation functions
    async function generateDPC1(
        declaration: Declaration,
        scale: '1:2000' | '1:25000'
    ): Promise<{ svg: string; png: string }> {
        const parcels = declaration.parcels || [];
        if (parcels.length === 0 && declaration.parcel) {
            parcels.push(declaration.parcel);
        }

        const svg = generateSituationPlanSVG(parcels, {
            scale,
            width: 800,
            height: 600,
        });

        const png = await situationPlanToPNG(svg, 800, 600);
        return { svg, png };
    }

    async function generateDPC2(
        declaration: Declaration
    ): Promise<{ svg: string; png: string }> {
        const svg = generateMassPlan(declaration, {
            width: 800,
            height: 600,
            title: `PLAN DE MASSE - ${declaration.parcel?.reference || 'DPC2'}`,
            backgroundImage: declaration.mapSnapshot,
        });

        const png = await massPlanToPNG(svg);
        return { svg, png };
    }

    async function generateDPC3(
        declaration: Declaration
    ): Promise<{ svg: string; png: string }> {
        if (!declaration.project) {
            throw new Error('Project definition required for DPC3');
        }

        const svg = generateSectionPlan(declaration.project, {
            width: 800,
            height: 500,
            title: `PLAN DE COUPE - ${declaration.project.name || 'DPC3'}`,
        });

        const png = await sectionPlanToPNG(svg);
        return { svg, png };
    }

    async function generateDPC4(
        declaration: Declaration
    ): Promise<{ svg: string; png: string }> {
        if (!declaration.project) {
            throw new Error('Project definition required for DPC4');
        }

        // Add default materials if not present
        const projectWithDefaults = {
            ...declaration.project,
            materials: declaration.project.materials || {
                facade: 'Crépi',
                roof: 'Tuiles',
            },
        };

        const svg = generateAllFacades(projectWithDefaults, {
            width: 400,
            height: 300,
        });

        const png = await facadePlanToPNG(svg, 840, 680);
        return { svg, png };
    }

    // Actions
    async function generateDocument(
        type: DocumentType,
        declaration: Declaration
    ): Promise<void> {
        const doc = documents.value.get(type);
        if (!doc) return;

        doc.status = 'generating';
        currentlyGenerating.value = type;
        isGenerating.value = true;

        try {
            let result: { svg: string; png: string };

            switch (type) {
                case 'dpc1':
                    result = await generateDPC1(declaration, '1:2000');
                    break;
                case 'dpc1_25000':
                    result = await generateDPC1(declaration, '1:25000');
                    break;
                case 'dpc2':
                    result = await generateDPC2(declaration);
                    break;
                case 'dpc3':
                    result = await generateDPC3(declaration);
                    break;
                case 'dpc4':
                    result = await generateDPC4(declaration);
                    break;
                default:
                    throw new Error(`Unknown document type: ${type}`);
            }

            doc.svgContent = result.svg;
            doc.pngDataUrl = result.png;
            doc.status = 'ready';
            doc.lastGenerated = new Date();
            doc.errorMessage = undefined;
        } catch (error) {
            doc.status = 'error';
            doc.errorMessage =
                error instanceof Error ? error.message : 'Generation failed';
            console.error(`Failed to generate ${type}:`, error);
        } finally {
            currentlyGenerating.value = null;
            isGenerating.value = false;
        }
    }

    async function generateAllDocuments(declaration: Declaration): Promise<void> {
        isGenerating.value = true;

        const types: DocumentType[] = [
            'dpc1',
            'dpc1_25000',
            'dpc2',
            'dpc3',
            'dpc4',
        ];

        for (const type of types) {
            // Skip DPC3 and DPC4 if no project defined
            if ((type === 'dpc3' || type === 'dpc4') && !declaration.project) {
                const doc = documents.value.get(type);
                if (doc) {
                    doc.status = 'error';
                    doc.errorMessage = 'Projet non défini';
                }
                continue;
            }

            await generateDocument(type, declaration);
        }

        isGenerating.value = false;
    }

    async function regenerateDocument(
        type: DocumentType,
        declaration: Declaration
    ): Promise<void> {
        const doc = documents.value.get(type);
        if (doc) {
            doc.status = 'pending';
            doc.svgContent = undefined;
            doc.pngDataUrl = undefined;
        }
        await generateDocument(type, declaration);
    }

    async function downloadAsPNG(type: DocumentType): Promise<void> {
        const doc = documents.value.get(type);
        if (!doc?.pngDataUrl) {
            console.warn(`No PNG available for ${type}`);
            return;
        }

        const link = document.createElement('a');
        link.download = `${type.toUpperCase()}_${Date.now()}.png`;
        link.href = doc.pngDataUrl;
        link.click();
    }

    function downloadAsSVG(type: DocumentType): void {
        const doc = documents.value.get(type);
        if (!doc?.svgContent) {
            console.warn(`No SVG available for ${type}`);
            return;
        }

        const blob = new Blob([doc.svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = `${type.toUpperCase()}_${Date.now()}.svg`;
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
    }

    async function downloadAllAsZip(): Promise<void> {
        // Simple implementation - downloads files individually
        // For a proper ZIP, you'd use a library like JSZip
        for (const doc of readyDocuments.value) {
            await downloadAsPNG(doc.type);
            // Add small delay between downloads
            await new Promise((resolve) => setTimeout(resolve, 300));
        }
    }

    function getDocument(type: DocumentType): GeneratedDocument | undefined {
        return documents.value.get(type);
    }

    function resetDocuments(): void {
        initializeDocuments();
    }

    return {
        // State
        documents,
        isGenerating,
        currentlyGenerating,

        // Computed
        allDocuments,
        readyDocuments,
        hasAllRequiredDocuments,
        generationProgress,

        // Actions
        generateDocument,
        generateAllDocuments,
        regenerateDocument,
        downloadAsPNG,
        downloadAsSVG,
        downloadAllAsZip,
        getDocument,
        resetDocuments,
    };
}
