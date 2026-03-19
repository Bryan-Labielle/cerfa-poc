import type { ComputedRef, Ref } from 'vue';
import { computed, onMounted, ref, watch } from 'vue';
import type {
    Declaration,
    Parcel,
    AccessPoint,
    ProjectDefinition,
    Cotation,
    ExistingBuilding,
    WizardStep,
    DeclarationStatus,
    CotationType,
} from '@/types';
import {
    createEmptyDeclaration,
    DECLARATION_STORAGE_KEY,
} from '@/types/declaration';

export type UseProjectStateReturn = {
    // State
    declaration: Ref<Declaration>;
    currentStep: Ref<number>;
    isDirty: Ref<boolean>;
    isLoading: Ref<boolean>;

    // Computed
    canGoToStep: (step: number) => boolean;
    isStepComplete: (step: number) => boolean;
    wizardSteps: ComputedRef<WizardStep[]>;
    completedSteps: ComputedRef<number[]>;
    hasCotationType: (type: CotationType) => boolean;
    missingCotationTypes: ComputedRef<CotationType[]>;
    totalParcelSurface: ComputedRef<number>;

    // Actions
    goToStep: (step: number) => void;
    nextStep: () => void;
    prevStep: () => void;
    saveParcel: (parcel: Parcel) => void;
    addParcel: (parcel: Parcel) => void;
    removeParcel: (reference: string) => void;
    saveAccessPoint: (accessPoint: AccessPoint) => void;
    saveProject: (project: ProjectDefinition) => void;
    updateProjectPosition: (position: [number, number], rotation?: number) => void;
    updateProjectRotation: (rotation: number) => void;
    saveCotation: (cotation: Cotation) => void;
    removeCotation: (id: string) => void;
    updateCotation: (id: string, cotation: Partial<Cotation>) => void;
    saveExistingBuilding: (building: ExistingBuilding) => void;
    updateBuildingHeight: (id: string, height: number) => void;
    removeExistingBuilding: (id: string) => void;
    resetDeclaration: () => void;
    loadFromStorage: () => void;
};

// Helper to check if parcels exist
const hasParcels = (d: Declaration): boolean => (d.parcels?.length > 0) || !!d.parcel;

// Wizard step definitions
const WIZARD_STEPS: WizardStep[] = [
    {
        number: 1,
        title: 'Sélection des parcelles',
        shortTitle: 'Parcelles',
        description: 'Recherchez une adresse et sélectionnez vos parcelles cadastrales',
        isComplete: (d) => hasParcels(d),
        canAccess: () => true,
    },
    {
        number: 2,
        title: "Point d'accès",
        shortTitle: 'Accès',
        description: "Indiquez l'emplacement de l'accès à votre parcelle",
        isComplete: (d) => !!d.accessPoint,
        canAccess: (d) => hasParcels(d),
    },
    {
        number: 3,
        title: 'Définition du projet',
        shortTitle: 'Projet',
        description: 'Définissez le type, les dimensions et la toiture de votre construction',
        isComplete: (d) => !!d.project && d.project.width > 0 && d.project.length > 0,
        canAccess: (d) => hasParcels(d) && !!d.accessPoint,
    },
    {
        number: 4,
        title: 'Placement sur la parcelle',
        shortTitle: 'Placement',
        description: 'Positionnez votre projet sur la carte',
        isComplete: (d) => !!d.project?.position,
        canAccess: (d) => !!d.project && d.project.width > 0,
    },
    {
        number: 5,
        title: 'Cotations obligatoires',
        shortTitle: 'Cotations',
        description: 'Tracez les distances réglementaires',
        isComplete: (d) => {
            const types = d.cotations.map((c) => c.type);
            return (
                types.includes('to_existing_building') &&
                types.includes('to_neighbor_parcel') &&
                types.includes('to_public_road')
            );
        },
        canAccess: (d) => !!d.project?.position,
    },
    {
        number: 6,
        title: 'Hauteur des bâtiments',
        shortTitle: 'Hauteurs',
        description: 'Indiquez la hauteur des bâtiments existants',
        isComplete: (d) =>
            d.existingBuildings.length === 0 ||
            d.existingBuildings.every((b) => b.height > 0),
        canAccess: (d) => {
            const types = d.cotations.map((c) => c.type);
            return types.length >= 3;
        },
    },
    {
        number: 7,
        title: 'Aperçu des documents',
        shortTitle: 'Aperçu',
        description: 'Visualisez et téléchargez vos plans',
        isComplete: () => true,
        canAccess: (d) => {
            const step6 = WIZARD_STEPS[5];
            return step6.canAccess(d) && step6.isComplete(d);
        },
    },
];

// Shared state (singleton)
const declaration = ref<Declaration>(createEmptyDeclaration());
const currentStep = ref(1);
const isDirty = ref(false);
const isLoading = ref(false);

// Auto-save to localStorage
function saveToStorage(): void {
    if (typeof window === 'undefined') return;

    declaration.value.updatedAt = new Date().toISOString();
    localStorage.setItem(
        DECLARATION_STORAGE_KEY,
        JSON.stringify(declaration.value)
    );
    isDirty.value = false;
}

// Load from localStorage
function loadFromStorage(): void {
    if (typeof window === 'undefined') return;

    const stored = localStorage.getItem(DECLARATION_STORAGE_KEY);
    if (stored) {
        try {
            const parsed = JSON.parse(stored) as Declaration;

            // Migration: ensure parcels array exists
            if (!parsed.parcels) {
                parsed.parcels = [];
                // Migrate single parcel to parcels array
                if (parsed.parcel) {
                    parsed.parcels.push(parsed.parcel);
                }
            }

            // Ensure other arrays exist
            if (!parsed.cotations) parsed.cotations = [];
            if (!parsed.existingBuildings) parsed.existingBuildings = [];
            if (!parsed.documents) parsed.documents = [];

            declaration.value = parsed;
            currentStep.value = parsed.currentStep;
        } catch (e) {
            console.error('Failed to parse stored declaration:', e);
        }
    }
}

// Update status based on completed steps
function updateStatus(): void {
    const d = declaration.value;

    if (WIZARD_STEPS[6].isComplete(d) && WIZARD_STEPS[6].canAccess(d)) {
        d.status = 'complete';
    } else if (WIZARD_STEPS[5].isComplete(d) && WIZARD_STEPS[5].canAccess(d)) {
        d.status = 'heights_done';
    } else if (WIZARD_STEPS[4].isComplete(d)) {
        d.status = 'cotations_done';
    } else if (WIZARD_STEPS[3].isComplete(d)) {
        d.status = 'project_placed';
    } else if (WIZARD_STEPS[2].isComplete(d)) {
        d.status = 'project_defined';
    } else if (WIZARD_STEPS[1].isComplete(d)) {
        d.status = 'access_defined';
    } else if (WIZARD_STEPS[0].isComplete(d)) {
        d.status = 'parcel_selected';
    } else {
        d.status = 'draft';
    }
}

export function useProjectState(): UseProjectStateReturn {
    // Load from storage on mount
    onMounted(() => {
        loadFromStorage();
    });

    // Auto-save on changes (debounced)
    let saveTimeout: ReturnType<typeof setTimeout> | null = null;
    watch(
        declaration,
        () => {
            isDirty.value = true;
            if (saveTimeout) clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                updateStatus();
                saveToStorage();
            }, 500);
        },
        { deep: true }
    );

    // Computed
    const wizardSteps = computed(() => WIZARD_STEPS);

    const completedSteps = computed(() => {
        return WIZARD_STEPS.filter((step) =>
            step.isComplete(declaration.value)
        ).map((step) => step.number);
    });

    const missingCotationTypes = computed(() => {
        const existingTypes = (declaration.value.cotations || []).map((c) => c.type);
        const allTypes: CotationType[] = [
            'to_existing_building',
            'to_neighbor_parcel',
            'to_public_road',
        ];
        return allTypes.filter((t) => !existingTypes.includes(t));
    });

    const totalParcelSurface = computed(() => {
        return (declaration.value.parcels || []).reduce((sum, p) => sum + (p.surface || 0), 0);
    });

    // Methods
    function canGoToStep(step: number): boolean {
        const stepDef = WIZARD_STEPS[step - 1];
        return stepDef ? stepDef.canAccess(declaration.value) : false;
    }

    function isStepComplete(step: number): boolean {
        const stepDef = WIZARD_STEPS[step - 1];
        return stepDef ? stepDef.isComplete(declaration.value) : false;
    }

    function hasCotationType(type: CotationType): boolean {
        return (declaration.value.cotations || []).some((c) => c.type === type);
    }

    function goToStep(step: number): void {
        if (step >= 1 && step <= 7 && canGoToStep(step)) {
            currentStep.value = step;
            declaration.value.currentStep = step;
        }
    }

    function nextStep(): void {
        if (currentStep.value < 7) {
            goToStep(currentStep.value + 1);
        }
    }

    function prevStep(): void {
        if (currentStep.value > 1) {
            goToStep(currentStep.value - 1);
        }
    }

    function saveParcel(parcel: Parcel): void {
        declaration.value.parcel = parcel;
        // Also add to parcels array if not already there
        if (!declaration.value.parcels.some((p) => p.reference === parcel.reference)) {
            declaration.value.parcels.push(parcel);
        }
    }

    function addParcel(parcel: Parcel): void {
        // Check if parcel already exists
        if (declaration.value.parcels.some((p) => p.reference === parcel.reference)) {
            return;
        }
        declaration.value.parcels.push(parcel);
        // Set first parcel as primary if none set
        if (!declaration.value.parcel) {
            declaration.value.parcel = parcel;
        }
    }

    function removeParcel(reference: string): void {
        declaration.value.parcels = declaration.value.parcels.filter(
            (p) => p.reference !== reference
        );
        // Update primary parcel if removed
        if (declaration.value.parcel?.reference === reference) {
            declaration.value.parcel = declaration.value.parcels[0] || undefined;
        }
    }

    function saveAccessPoint(accessPoint: AccessPoint): void {
        declaration.value.accessPoint = accessPoint;
    }

    function saveProject(project: ProjectDefinition): void {
        declaration.value.project = project;
    }

    function updateProjectPosition(
        position: [number, number],
        rotation?: number
    ): void {
        if (declaration.value.project) {
            declaration.value.project.position = position;
            if (rotation !== undefined) {
                declaration.value.project.rotation = rotation;
            }
        }
    }

    function updateProjectRotation(rotation: number): void {
        if (declaration.value.project) {
            declaration.value.project.rotation = rotation;
        }
    }

    function saveCotation(cotation: Cotation): void {
        // Replace existing cotation of same type or add new
        const existingIndex = declaration.value.cotations.findIndex(
            (c) => c.type === cotation.type
        );
        if (existingIndex >= 0) {
            declaration.value.cotations[existingIndex] = cotation;
        } else {
            declaration.value.cotations.push(cotation);
        }
    }

    function removeCotation(id: string): void {
        declaration.value.cotations = declaration.value.cotations.filter(
            (c) => c.id !== id
        );
    }

    function updateCotation(id: string, updates: Partial<Cotation>): void {
        const cotation = declaration.value.cotations.find((c) => c.id === id);
        if (cotation) {
            Object.assign(cotation, updates);
        }
    }

    function saveExistingBuilding(building: ExistingBuilding): void {
        const existingIndex = declaration.value.existingBuildings.findIndex(
            (b) => b.id === building.id
        );
        if (existingIndex >= 0) {
            declaration.value.existingBuildings[existingIndex] = building;
        } else {
            declaration.value.existingBuildings.push(building);
        }
    }

    function updateBuildingHeight(id: string, height: number): void {
        const building = declaration.value.existingBuildings.find(
            (b) => b.id === id
        );
        if (building) {
            building.height = height;
        }
    }

    function removeExistingBuilding(id: string): void {
        declaration.value.existingBuildings =
            declaration.value.existingBuildings.filter((b) => b.id !== id);
    }

    function resetDeclaration(): void {
        declaration.value = createEmptyDeclaration();
        currentStep.value = 1;
        saveToStorage();
    }

    return {
        // State
        declaration,
        currentStep,
        isDirty,
        isLoading,

        // Computed
        canGoToStep,
        isStepComplete,
        wizardSteps,
        completedSteps,
        hasCotationType,
        missingCotationTypes,
        totalParcelSurface,

        // Actions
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
        removeExistingBuilding,
        resetDeclaration,
        loadFromStorage,
    };
}
